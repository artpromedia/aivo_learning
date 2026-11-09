/**
 * GET /api/auth/invite/:token — consumed collaboration tokens stay routable.
 *
 * Deploy — Staging journey evidence (collaboration "lost success response"
 * and "revoked invitation"): accepting, declining or cancelling a family-svc
 * access invitation clears its `token_hash`, after which this preview no
 * longer recognised the token as a collaboration invite and answered the
 * plain 404 the invite gate renders as the terminal "unknown" dead end — the
 * intended recipient could neither see that they had already accepted nor
 * that the link was revoked. family-svc now records the consumed fingerprint
 * (`consumed_token_hash`, migration 0301) and `collaborationTokenExists`
 * matches it, so the response carries `code: NOT_IDENTITY_INVITE` exactly as
 * for a live token and the gate routes the holder to the signed-in
 * collaboration surface. Recognition only: the copy stays byte-identical to
 * the unknown-token copy (DDR-0001), no row data leaks, and the token can
 * still accept nothing (family-svc gates acceptance on status).
 *
 * DB-backed; skips when DATABASE_URL is unset (mirrors the other
 * identity-svc tests).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

const SKIP = !process.env.DATABASE_URL;

function hashToken(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const cookie = (await import("@fastify/cookie")).default;
  const { createDb } = await import("@aivo/db");
  const { registerAuthRoutes } = await import("../src/routes/auth");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  await app.register(cookie);
  (app as any).db = db;
  await registerAuthRoutes(app);
  await app.ready();
  return { app, db };
}

async function teardown(app: any, db: any) {
  const { closeDb } = await import("@aivo/db");
  await app.close();
  await closeDb(db);
}

test(
  "a consumed access-invitation token previews as NOT_IDENTITY_INVITE (collaboration), never as unknown",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    try {
      const { resetInviteRateLimitsForTest } = await import("../src/lib/invite-rate-limit");
      await resetInviteRateLimitsForTest(db);
      const { tenants, users, learners, accessInvitations } = await import("@aivo/db");
      const stamp = `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
      const [tenant] = await db
        .insert(tenants)
        .values({ name: `consumed-token-${stamp}`, type: "B2C_FAMILY" } as any)
        .returning();
      const [parent] = await db
        .insert(users)
        .values({ tenantId: tenant.id, name: "parent", role: "PARENT", email: `parent-${stamp}@test.local` } as any)
        .returning();
      const [learnerUser] = await db
        .insert(users)
        .values({ tenantId: tenant.id, name: "learner", role: "LEARNER", email: `learner-${stamp}@test.local` } as any)
        .returning();
      const [learner] = await db
        .insert(learners)
        .values({ tenantId: tenant.id, userId: learnerUser.id, parentId: parent.id, name: "Kid" } as any)
        .returning();

      const live = crypto.randomBytes(32).toString("base64url");
      const consumed = crypto.randomBytes(32).toString("base64url");
      const unknown = crypto.randomBytes(32).toString("base64url");
      const base = {
        tenantId: tenant.id,
        learnerId: learner.id,
        relationship: "caregiver",
        invitationSource: "parent_invited",
        invitedBy: parent.id,
        permissions: [],
      };
      await db.insert(accessInvitations).values({
        ...base,
        recipientEmail: `live-${stamp}@test.local`,
        status: "PENDING",
        tokenHash: hashToken(live),
      } as any);
      // The revoked shape the fixture controller's cleanup produces: status
      // CANCELLED, live hash cleared, consumed fingerprint recorded.
      await db.insert(accessInvitations).values({
        ...base,
        recipientEmail: `consumed-${stamp}@test.local`,
        status: "CANCELLED",
        tokenHash: null,
        consumedTokenHash: hashToken(consumed),
        cancelledAt: new Date(),
      } as any);

      const preview = (token: string) =>
        app.inject({ method: "GET", url: `/api/auth/invite/${encodeURIComponent(token)}` });

      const liveRes = await preview(live);
      assert.equal(liveRes.statusCode, 404, liveRes.body);
      assert.equal((liveRes.json() as any).code, "NOT_IDENTITY_INVITE");

      const consumedRes = await preview(consumed);
      assert.equal(consumedRes.statusCode, 404, consumedRes.body);
      assert.equal(
        (consumedRes.json() as any).code,
        "NOT_IDENTITY_INVITE",
        "a consumed collaboration link must still route to the collaboration surface",
      );

      const unknownRes = await preview(unknown);
      assert.equal(unknownRes.statusCode, 404, unknownRes.body);
      assert.equal((unknownRes.json() as any).code, undefined, "garbage stays code-less");

      // Enumeration-safe: byte-identical copy for all three; no row data.
      const bodies = [liveRes, consumedRes, unknownRes].map((r) => r.json() as { error: string });
      assert.equal(bodies[0].error, bodies[1].error);
      assert.equal(bodies[1].error, bodies[2].error);
      for (const r of [liveRes, consumedRes, unknownRes]) {
        const raw = r.body.toLowerCase();
        for (const word of ["learner", "school", "district", "tenant", stamp]) {
          assert.ok(!raw.includes(word), `preview body must not mention "${word}": ${r.body}`);
        }
      }
    } finally {
      await teardown(app, db);
    }
  },
);
