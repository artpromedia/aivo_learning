/**
 * Identity-review request intake tests (design contract spec/08, screens
 * N1/N2) — POST /api/auth/clerk/review + reviewReference.
 *
 * Same full-fidelity Clerk simulation as clerk-exchange.test.ts: session
 * tokens are signed in-test with a local RSA key whose PUBLIC PEM is exported
 * into CLERK_JWT_KEY, so the route runs the REAL @clerk/backend networkless
 * verification path.
 *
 * DB-backed; skips when DATABASE_URL is unset (mirrors the other
 * identity-svc tests).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto, { generateKeyPairSync } from "node:crypto";
import { SignJWT, importPKCS8 } from "jose";

const SKIP = !process.env.DATABASE_URL;

const ISSUER = "https://clerk.test.aivo";
const AZP = "https://app.test.aivo";
/** Crockford-style alphabet — no I/L/O/U (see reviewReference). */
const REVIEW_REF_RE = /^IR-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/;

const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
process.env.AUTH_PROVIDER = "dual";
process.env.CLERK_SECRET_KEY = "sk_test_review_suite";
process.env.CLERK_JWT_KEY = publicKey.export({ type: "spki", format: "pem" }) as string;
process.env.CLERK_ISSUER = ISSUER;
process.env.CLERK_AUTHORIZED_PARTIES = AZP;
delete process.env.CLERK_AUDIENCE;
const PRIVATE_PEM = privateKey.export({ type: "pkcs8", format: "pem" }) as string;

function newSubject(): string {
  return `user_2r${crypto.randomBytes(9).toString("hex")}`;
}

async function signSessionToken(subject: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({ sid: `sess_2r${crypto.randomBytes(8).toString("hex")}`, azp: AZP })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setSubject(subject)
    .setIssuer(ISSUER)
    .setIssuedAt(now - 5)
    .setNotBefore(now - 5)
    .setExpirationTime(now + 600)
    .sign(await importPKCS8(PRIVATE_PEM, "RS256"));
}

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const cookie = (await import("@fastify/cookie")).default;
  const { createDb } = await import("@aivo/db");
  const { registerClerkReviewRoutes } = await import("../src/routes/clerk-review.js");
  const { _resetClerkConfigCache } = await import("../src/lib/clerk/config.js");
  _resetClerkConfigCache();
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  await app.register(cookie);
  (app as any).db = db;
  await registerClerkReviewRoutes(app);
  await app.ready();
  return { app, db };
}

async function teardown(app: any, db: any) {
  const { closeDb } = await import("@aivo/db");
  const { _resetClerkReviewLimiter } = await import("../src/routes/clerk-review.js");
  _resetClerkReviewLimiter();
  await app.close();
  await closeDb(db);
}

/** Seed a collision audit row exactly as the resolution service writes it. */
async function seedCollision(db: any, subject: string): Promise<{ id: string }> {
  const { auditEvents, appendAudit } = await import("@aivo/db");
  const row = await appendAudit(db, "audit_events", auditEvents, {
    tenantId: null,
    userId: null,
    eventType: "CLERK_IDENTITY_COLLISION",
    resourceType: "identity_link",
    resourceId: subject,
    details: { kind: "email", issuer: ISSUER },
    ipAddress: null,
    userAgent: null,
  });
  return { id: String((row as any).id) };
}

async function requestReview(app: any, token: string | null, body: Record<string, unknown> = {}) {
  return app.inject({
    method: "POST",
    url: "/api/auth/clerk/review",
    ...(token ? { headers: { authorization: `Bearer ${token}` } } : {}),
    payload: body,
  });
}

async function reviewRowsFor(db: any, subject: string) {
  const { auditEvents } = await import("@aivo/db");
  const { eq, and } = await import("drizzle-orm");
  return db
    .select()
    .from(auditEvents)
    .where(
      and(
        eq(auditEvents.eventType, "CLERK_IDENTITY_REVIEW_REQUESTED"),
        eq(auditEvents.resourceId, subject),
      ),
    );
}

test("intake without a bearer is a generic 401", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  try {
    const res = await requestReview(app, null, { surface: "blocked_screen" });
    assert.equal(res.statusCode, 401, res.body);
    assert.deepEqual(res.json(), { error: "unauthorized" });
  } finally {
    await teardown(app, db);
  }
});

test(
  "valid token + prior collision → 200 {reference}; audit row links the collision and carries no identifiers",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const subject = newSubject();
    const collision = await seedCollision(db, subject);
    try {
      const res = await requestReview(app, await signSessionToken(subject), {
        surface: "blocked_screen",
      });
      assert.equal(res.statusCode, 200, res.body);
      const body = res.json() as any;
      assert.match(String(body.reference), REVIEW_REF_RE);
      assert.deepEqual(Object.keys(body), ["reference"], "the reference is the WHOLE body");

      const rows = await reviewRowsFor(db, subject);
      assert.equal(rows.length, 1, "exactly one review-request audit row");
      assert.equal(rows[0].resourceId, subject);
      const details = rows[0].details as Record<string, unknown>;
      assert.equal(details.collisionEventId, collision.id, "linked to THE collision event");
      assert.equal(details.surface, "blocked_screen");
      assert.equal(details.issuer, ISSUER);
      assert.deepEqual(
        Object.keys(details).sort(),
        ["collisionEventId", "issuer", "surface"],
        "issuer/surface/collision id ONLY — no raw identifiers",
      );

      // Round trip: the returned reference derives from THIS audit row's id.
      const { reviewReference } = await import("../src/routes/clerk-review.js");
      assert.equal(body.reference, reviewReference(String(rows[0].id)));
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "idempotency: a re-tap returns the SAME reference and mints no second queue item",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const subject = newSubject();
    await seedCollision(db, subject);
    try {
      const token = await signSessionToken(subject);
      const first = await requestReview(app, token, { surface: "blocked_screen" });
      assert.equal(first.statusCode, 200, first.body);
      const second = await requestReview(app, token, { surface: "recovery_menu" });
      assert.equal(second.statusCode, 200, second.body);
      assert.equal(
        (second.json() as any).reference,
        (first.json() as any).reference,
        "same reference on the re-tap",
      );
      const rows = await reviewRowsFor(db, subject);
      assert.equal(rows.length, 1, "no second REVIEW_REQUESTED row");
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "no prior collision (recovery-menu origin) still gets a reference; collisionEventId is null",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const subject = newSubject();
    try {
      const res = await requestReview(app, await signSessionToken(subject), {
        surface: "recovery_menu",
      });
      assert.equal(res.statusCode, 200, res.body);
      assert.match(String((res.json() as any).reference), REVIEW_REF_RE);
      const rows = await reviewRowsFor(db, subject);
      assert.equal(rows.length, 1);
      const details = rows[0].details as Record<string, unknown>;
      assert.equal(details.collisionEventId, null);
      assert.equal(details.surface, "recovery_menu");
    } finally {
      await teardown(app, db);
    }
  },
);

// Pure — no DB, so no skip: the derivation itself is the contract.
test("reviewReference is deterministic and derived from the event id alone", async () => {
  const { reviewReference } = await import("../src/routes/clerk-review.js");
  // Pinned vectors: the derivation may never drift — a reference printed on
  // screen N2 yesterday must still find its queue item tomorrow.
  assert.equal(reviewReference("00000000-0000-4000-8000-000000000001"), "IR-EDH0-JRJ1");
  assert.equal(reviewReference("00000000-0000-4000-8000-000000000002"), "IR-0FGJ-8Y28");
  // Stable across calls, format-locked, distinct ids → distinct references.
  const id = crypto.randomUUID();
  assert.equal(reviewReference(id), reviewReference(id));
  assert.match(reviewReference(id), REVIEW_REF_RE);
  assert.notEqual(
    reviewReference("00000000-0000-4000-8000-000000000001"),
    reviewReference("00000000-0000-4000-8000-000000000002"),
  );
});
