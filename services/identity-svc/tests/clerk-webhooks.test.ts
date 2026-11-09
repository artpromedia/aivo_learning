/**
 * Clerk webhook endpoint tests (ADR 0022, Phase 13 — backend "webhooks").
 *
 * Signatures are REAL: each delivery is signed with the svix scheme
 * (v1,base64(hmac-sha256(base64decode(secret), `${id}.${timestamp}.${body}`)))
 * against CLERK_WEBHOOK_SIGNING_SECRET, so the route's official
 * @clerk/backend verifyWebhook path verifies genuinely.
 *
 * Covered: projection sync, signature refusal writes NOTHING, duplicate
 * delivery idempotency, out-of-order watermark, user.deleted governance
 * (unlink only), transient processing failure → 500 → successful retry, and
 * the hard rule that no webhook ever touches role/tenant/school.
 *
 * DB-backed; skips when DATABASE_URL is unset.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto, { generateKeyPairSync } from "node:crypto";

const SKIP = !process.env.DATABASE_URL;

const ISSUER = "https://clerk.test.aivo";
const AZP = "https://app.test.aivo";
const SIGNING_KEY = crypto.randomBytes(32);

const { publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
process.env.AUTH_PROVIDER = "dual";
process.env.CLERK_SECRET_KEY = "sk_test_webhook_suite";
process.env.CLERK_JWT_KEY = publicKey.export({ type: "spki", format: "pem" }) as string;
process.env.CLERK_ISSUER = ISSUER;
process.env.CLERK_AUTHORIZED_PARTIES = AZP;
process.env.CLERK_WEBHOOK_SIGNING_SECRET = `whsec_${SIGNING_KEY.toString("base64")}`;

function stamp(): string {
  return `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
}

function newSubject(): string {
  return `user_2wh${crypto.randomBytes(9).toString("hex")}`;
}

/** Real svix signature headers for a delivery. */
function svixHeaders(
  payload: string,
  opts: { id?: string; timestampSeconds?: number; key?: Buffer } = {},
): Record<string, string> {
  const id = opts.id ?? `msg_${crypto.randomBytes(12).toString("hex")}`;
  const timestamp = opts.timestampSeconds ?? Math.floor(Date.now() / 1000);
  const signature = crypto
    .createHmac("sha256", opts.key ?? SIGNING_KEY)
    .update(`${id}.${timestamp}.${payload}`)
    .digest("base64");
  return {
    "content-type": "application/json",
    "svix-id": id,
    "svix-timestamp": String(timestamp),
    "svix-signature": `v1,${signature}`,
  };
}

async function deliver(
  app: any,
  event: Record<string, unknown>,
  opts: { id?: string; key?: Buffer } = {},
) {
  const payload = JSON.stringify(event);
  const headers = svixHeaders(payload, opts);
  const res = await app.inject({
    method: "POST",
    url: "/api/auth/clerk/webhooks",
    headers,
    payload,
  });
  return { res, svixId: headers["svix-id"]! };
}

function userUpdatedEvent(
  subject: string,
  input: {
    email: string;
    firstName?: string;
    lastName?: string;
    updatedAtMs: number;
    extra?: Record<string, unknown>;
  },
): Record<string, unknown> {
  return {
    type: "user.updated",
    data: {
      id: subject,
      email_addresses: [
        {
          id: `idn_${crypto.randomBytes(6).toString("hex")}`,
          email_address: input.email,
          verification: { status: "verified" },
        },
      ],
      primary_email_address_id: null,
      phone_numbers: [],
      first_name: input.firstName ?? "Hook",
      last_name: input.lastName ?? "Updated",
      image_url: null,
      updated_at: input.updatedAtMs,
      ...(input.extra ?? {}),
    },
  };
}

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const { createDb } = await import("@aivo/db");
  const { registerClerkWebhookRoutes } = await import("../src/routes/clerk-webhooks.js");
  const { _resetClerkConfigCache } = await import("../src/lib/clerk/config.js");
  _resetClerkConfigCache();
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  (app as any).db = db;
  await registerClerkWebhookRoutes(app);
  await app.ready();
  return { app, db };
}

async function teardown(app: any, db: any) {
  const { closeDb } = await import("@aivo/db");
  await app.close();
  await closeDb(db);
}

/** Linked adult seed: tenant + user + active clerk identity link. */
async function seedLinkedUser(db: any, over: Record<string, unknown> = {}) {
  const { tenants, users, identityLinks } = await import("@aivo/db");
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `Clerk Webhook ${stamp()}`, type: "B2C_FAMILY" } as any)
    .returning();
  const [user] = await db
    .insert(users)
    .values({
      tenantId: tenant.id,
      email: `clerk-wh-${stamp()}@example.test`,
      name: "Hook Original",
      role: "PARENT",
      emailVerified: true,
      ...over,
    } as any)
    .returning();
  const subject = newSubject();
  const [link] = await db
    .insert(identityLinks)
    .values({
      userId: user.id,
      tenantId: tenant.id,
      provider: "clerk",
      issuer: ISSUER,
      externalId: subject,
      status: "active",
      migrationSource: "migration",
      email: user.email,
      emailVerified: true,
    } as any)
    .returning();
  return { tenant, user, link, subject };
}

async function cleanup(
  db: any,
  ids: { userIds?: string[]; tenantIds?: string[]; eventIds?: string[] },
) {
  const { users, tenants, learners, clerkWebhookEvents } = await import("@aivo/db");
  const { inArray } = await import("drizzle-orm");
  const userIds = (ids.userIds ?? []).filter(Boolean);
  const tenantIds = (ids.tenantIds ?? []).filter(Boolean);
  const eventIds = (ids.eventIds ?? []).filter(Boolean);
  if (tenantIds.length > 0) {
    await db.delete(learners).where(inArray(learners.tenantId, tenantIds));
  }
  if (userIds.length > 0) {
    await db.delete(users).where(inArray(users.id, userIds));
  }
  if (tenantIds.length > 0) {
    await db.delete(tenants).where(inArray(tenants.id, tenantIds));
  }
  if (eventIds.length > 0) {
    await db.delete(clerkWebhookEvents).where(inArray(clerkWebhookEvents.eventId, eventIds));
  }
}

async function loadLedgerRow(db: any, eventId: string) {
  const { clerkWebhookEvents } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db
    .select()
    .from(clerkWebhookEvents)
    .where(eq(clerkWebhookEvents.eventId, eventId))
    .limit(1);
  return row ?? null;
}

test(
  "valid user.updated: projection + contact methods sync, watermark set, ledger processed",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { users, identityLinks, userContactMethods } = await import("@aivo/db");
    const { eq, and } = await import("drizzle-orm");
    const { tenant, user, link, subject } = await seedLinkedUser(db);
    const newEmail = `clerk-wh-new-${stamp()}@example.test`;
    const updatedAtMs = Date.now();
    const eventIds: string[] = [];
    try {
      const { res, svixId } = await deliver(
        app,
        userUpdatedEvent(subject, {
          email: newEmail,
          firstName: "Fresh",
          lastName: "Name",
          updatedAtMs,
        }),
      );
      eventIds.push(svixId);
      assert.equal(res.statusCode, 200, res.body);
      assert.deepEqual(res.json(), { ok: true });

      const [userRow] = await db.select().from(users).where(eq(users.id, user.id)).limit(1);
      assert.equal(userRow.email, newEmail, "primary email projected");
      assert.equal(userRow.emailVerified, true);
      assert.equal(userRow.name, "Fresh Name");

      const contacts = await db
        .select()
        .from(userContactMethods)
        .where(
          and(
            eq(userContactMethods.userId, user.id),
            eq(userContactMethods.type, "email"),
            eq(userContactMethods.valueNormalized, newEmail),
          ),
        );
      assert.equal(contacts.length, 1, "verified contact method upserted");
      assert.ok(contacts[0].verifiedAt);

      const [linkRow] = await db
        .select()
        .from(identityLinks)
        .where(eq(identityLinks.id, link.id))
        .limit(1);
      assert.equal((linkRow.metadata as any).lastEventMs, updatedAtMs, "watermark persisted");
      assert.equal(linkRow.email, newEmail);

      const ledger = await loadLedgerRow(db, svixId);
      assert.ok(ledger);
      assert.equal(ledger.status, "processed");
      assert.equal(ledger.attemptCount, 1);
      assert.ok(ledger.processedAt);
      assert.equal(ledger.failureReason, null);
    } finally {
      await cleanup(db, { userIds: [user.id], tenantIds: [tenant.id], eventIds });
      await teardown(app, db);
    }
  },
);

test(
  "invalid signature: 400 and NOTHING written — no ledger row, projection untouched",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { users } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const { tenant, user, subject } = await seedLinkedUser(db);
    try {
      const evilKey = crypto.randomBytes(32);
      const { res, svixId } = await deliver(
        app,
        userUpdatedEvent(subject, {
          email: `clerk-wh-evil-${stamp()}@example.test`,
          updatedAtMs: Date.now(),
        }),
        { key: evilKey },
      );
      assert.equal(res.statusCode, 400, res.body);
      assert.deepEqual(res.json(), { error: "invalid_webhook" });

      assert.equal(await loadLedgerRow(db, svixId), null, "refused before any write");
      const [userRow] = await db.select().from(users).where(eq(users.id, user.id)).limit(1);
      assert.equal(userRow.email, user.email, "projection untouched");
      assert.equal(userRow.name, user.name);

      // Missing headers are refused the same way.
      const bare = await app.inject({
        method: "POST",
        url: "/api/auth/clerk/webhooks",
        headers: { "content-type": "application/json" },
        payload: JSON.stringify({ type: "user.updated", data: { id: subject } }),
      });
      assert.equal(bare.statusCode, 400, bare.body);
    } finally {
      await cleanup(db, { userIds: [user.id], tenantIds: [tenant.id] });
      await teardown(app, db);
    }
  },
);

test(
  "duplicate delivery of a processed event: 200 duplicate:true, no reprocessing",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { users } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const { tenant, user, subject } = await seedLinkedUser(db);
    const eventIds: string[] = [];
    try {
      const emailOne = `clerk-wh-dup-${stamp()}@example.test`;
      const event = userUpdatedEvent(subject, { email: emailOne, updatedAtMs: Date.now() });
      const payload = JSON.stringify(event);
      const headers = svixHeaders(payload);
      eventIds.push(headers["svix-id"]!);

      const first = await app.inject({
        method: "POST",
        url: "/api/auth/clerk/webhooks",
        headers,
        payload,
      });
      assert.equal(first.statusCode, 200, first.body);
      assert.deepEqual(first.json(), { ok: true });

      // Redeliver the byte-identical request (same svix-id + signature).
      const second = await app.inject({
        method: "POST",
        url: "/api/auth/clerk/webhooks",
        headers,
        payload,
      });
      assert.equal(second.statusCode, 200, second.body);
      assert.deepEqual(second.json(), { ok: true, duplicate: true });

      const ledger = await loadLedgerRow(db, headers["svix-id"]!);
      assert.equal(ledger.status, "processed");
      assert.equal(ledger.attemptCount, 1, "duplicate must NOT bump the attempt count");

      const [userRow] = await db.select().from(users).where(eq(users.id, user.id)).limit(1);
      assert.equal(userRow.email, emailOne);
    } finally {
      await cleanup(db, { userIds: [user.id], tenantIds: [tenant.id], eventIds });
      await teardown(app, db);
    }
  },
);

test(
  "out-of-order delivery: an older update_at never regresses the projection",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { users, identityLinks } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const { tenant, user, link, subject } = await seedLinkedUser(db);
    const eventIds: string[] = [];
    const tNewer = Date.now();
    const tOlder = tNewer - 60_000;
    const newerEmail = `clerk-wh-newer-${stamp()}@example.test`;
    const olderEmail = `clerk-wh-older-${stamp()}@example.test`;
    try {
      const newer = await deliver(
        app,
        userUpdatedEvent(subject, { email: newerEmail, firstName: "Newer", updatedAtMs: tNewer }),
      );
      eventIds.push(newer.svixId);
      assert.equal(newer.res.statusCode, 200, newer.res.body);

      // The stale event arrives late, under its own svix id — acknowledged
      // (Clerk must not retry it) but dropped by the watermark.
      const older = await deliver(
        app,
        userUpdatedEvent(subject, { email: olderEmail, firstName: "Older", updatedAtMs: tOlder }),
      );
      eventIds.push(older.svixId);
      assert.equal(older.res.statusCode, 200, older.res.body);
      assert.deepEqual(older.res.json(), { ok: true });
      const olderLedger = await loadLedgerRow(db, older.svixId);
      assert.equal(olderLedger.status, "processed");

      const [userRow] = await db.select().from(users).where(eq(users.id, user.id)).limit(1);
      assert.equal(userRow.email, newerEmail, "projection NOT regressed");
      assert.equal(userRow.name, "Newer Updated");
      const [linkRow] = await db
        .select()
        .from(identityLinks)
        .where(eq(identityLinks.id, link.id))
        .limit(1);
      assert.equal((linkRow.metadata as any).lastEventMs, tNewer, "watermark stays at the max");
    } finally {
      await cleanup(db, { userIds: [user.id], tenantIds: [tenant.id], eventIds });
      await teardown(app, db);
    }
  },
);

test(
  "user.deleted: link unlinked, AIVO user + learners untouched, governance audit written",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { users, learners, identityLinks, auditEvents } = await import("@aivo/db");
    const { eq, and } = await import("drizzle-orm");
    const { tenant, user, link, subject } = await seedLinkedUser(db);
    const eventIds: string[] = [];
    // A child under this parent — deletion must never touch it.
    const [learnerUser] = await db
      .insert(users)
      .values({
        tenantId: tenant.id,
        email: `clerk-wh-kid-${stamp()}@example.test`,
        name: "Kid",
        role: "LEARNER",
      } as any)
      .returning();
    const [learner] = await db
      .insert(learners)
      .values({ tenantId: tenant.id, parentId: user.id, userId: learnerUser.id, name: "Kid W" } as any)
      .returning();
    try {
      const { res, svixId } = await deliver(app, {
        type: "user.deleted",
        data: { id: subject, deleted: true },
      });
      eventIds.push(svixId);
      assert.equal(res.statusCode, 200, res.body);

      const [linkRow] = await db
        .select()
        .from(identityLinks)
        .where(eq(identityLinks.id, link.id))
        .limit(1);
      assert.equal(linkRow.status, "unlinked", "link marked unlinked — never deleted");

      const [userRow] = await db.select().from(users).where(eq(users.id, user.id)).limit(1);
      assert.ok(userRow, "AIVO user row survives a Clerk deletion");
      assert.equal(userRow.deactivatedAt, null, "webhook does not deactivate");
      const [learnerRow] = await db
        .select()
        .from(learners)
        .where(eq(learners.id, learner.id))
        .limit(1);
      assert.ok(learnerRow, "learner rows untouched");

      const audits = await db
        .select()
        .from(auditEvents)
        .where(
          and(
            eq(auditEvents.eventType, "CLERK_USER_DELETED"),
            eq(auditEvents.resourceId, link.id),
          ),
        );
      assert.equal(audits.length, 1, "governance audit written exactly once");
      assert.equal(audits[0].userId, user.id);
    } finally {
      await cleanup(db, {
        userIds: [learnerUser.id, user.id],
        tenantIds: [tenant.id],
        eventIds,
      });
      await teardown(app, db);
    }
  },
);

test(
  "processing failure: 500 + ledger failed with redacted reason; retry of the SAME delivery succeeds",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { users } = await import("@aivo/db");
    const { eq, sql } = await import("drizzle-orm");
    const { tenant, user, subject } = await seedLinkedUser(db);
    const eventIds: string[] = [];
    const suffix = crypto.randomBytes(4).toString("hex");
    const fnName = `clerk_test_fail_${suffix}`;
    const trgName = `clerk_test_fail_trg_${suffix}`;
    const retryEmail = `clerk-wh-retry-${stamp()}@example.test`;
    try {
      // A transient, test-user-scoped fault: contact-method writes for THIS
      // user fail until the trigger is dropped — a stand-in for any
      // constraint/outage error inside processEvent.
      await db.execute(
        sql.raw(
          `CREATE FUNCTION ${fnName}() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'clerk_test_forced_failure'; END $$ LANGUAGE plpgsql`,
        ),
      );
      await db.execute(
        sql.raw(
          `CREATE TRIGGER ${trgName} BEFORE INSERT OR UPDATE ON user_contact_methods FOR EACH ROW WHEN (NEW.user_id = '${user.id}'::uuid) EXECUTE FUNCTION ${fnName}()`,
        ),
      );

      const event = userUpdatedEvent(subject, { email: retryEmail, updatedAtMs: Date.now() });
      const payload = JSON.stringify(event);
      const headers = svixHeaders(payload);
      eventIds.push(headers["svix-id"]!);

      const failing = await app.inject({
        method: "POST",
        url: "/api/auth/clerk/webhooks",
        headers,
        payload,
      });
      assert.equal(failing.statusCode, 500, failing.body);
      assert.deepEqual(failing.json(), { error: "processing_failed" });

      const failed = await loadLedgerRow(db, headers["svix-id"]!);
      assert.equal(failed.status, "failed");
      assert.equal(failed.attemptCount, 1);
      assert.ok(failed.failureReason, "failure reason recorded");
      assert.ok(
        !String(failed.failureReason).includes(retryEmail),
        "failure reason is redacted — payload identifiers never persisted",
      );

      // Fault clears (trigger dropped) → Clerk redelivers the SAME event.
      await db.execute(sql.raw(`DROP TRIGGER ${trgName} ON user_contact_methods`));
      const retry = await app.inject({
        method: "POST",
        url: "/api/auth/clerk/webhooks",
        headers,
        payload,
      });
      assert.equal(retry.statusCode, 200, retry.body);
      assert.deepEqual(retry.json(), { ok: true });

      const processed = await loadLedgerRow(db, headers["svix-id"]!);
      assert.equal(processed.status, "processed");
      assert.equal(processed.attemptCount, 2, "retry bumped the attempt count");
      assert.equal(processed.failureReason, null, "failure reason cleared on success");
      const [userRow] = await db.select().from(users).where(eq(users.id, user.id)).limit(1);
      assert.equal(userRow.email, retryEmail, "retry completed the projection");
    } finally {
      const { sql } = await import("drizzle-orm");
      await db
        .execute(sql.raw(`DROP TRIGGER IF EXISTS ${trgName} ON user_contact_methods`))
        .catch(() => {});
      await db.execute(sql.raw(`DROP FUNCTION IF EXISTS ${fnName}()`)).catch(() => {});
      await cleanup(db, { userIds: [user.id], tenantIds: [tenant.id], eventIds });
      await teardown(app, db);
    }
  },
);

test(
  "no webhook ever changes role/tenant/school; session + unknown events are acknowledged inert",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { users } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    // A staff user makes an authorization change unmistakable.
    const { tenant, user, subject } = await seedLinkedUser(db, { role: "TEACHER" });
    const eventIds: string[] = [];
    try {
      // Hostile payload: authorization-shaped junk rides along the profile
      // sync. None of it may land — sync scope is profile-only.
      const { res, svixId } = await deliver(
        app,
        userUpdatedEvent(subject, {
          email: `clerk-wh-authz-${stamp()}@example.test`,
          updatedAtMs: Date.now(),
          extra: {
            role: "PLATFORM_ADMIN",
            tenant_id: "33333333-3333-3333-3333-333333333333",
            school_id: "44444444-4444-4444-4444-444444444444",
            public_metadata: { role: "PLATFORM_ADMIN", tenantId: tenant.id },
            unsafe_metadata: { role: "DISTRICT_ADMIN" },
          },
        }),
      );
      eventIds.push(svixId);
      assert.equal(res.statusCode, 200, res.body);
      const [afterUpdate] = await db.select().from(users).where(eq(users.id, user.id)).limit(1);
      assert.equal(afterUpdate.role, "TEACHER", "role never written by a webhook");
      assert.equal(afterUpdate.tenantId, tenant.id, "tenant never written by a webhook");
      assert.equal(afterUpdate.schoolId, null, "school never written by a webhook");

      // session.revoked: acknowledged (metrics only), nothing persisted.
      const session = await deliver(app, {
        type: "session.revoked",
        data: { id: `sess_${crypto.randomBytes(8).toString("hex")}`, user_id: subject },
      });
      eventIds.push(session.svixId);
      assert.equal(session.res.statusCode, 200, session.res.body);
      assert.deepEqual(session.res.json(), { ok: true });
      assert.equal((await loadLedgerRow(db, session.svixId)).status, "processed");

      // An unhandled event type is ledgered as skipped, not an error.
      const unknown = await deliver(app, {
        type: "organization.created",
        data: { id: `org_${crypto.randomBytes(8).toString("hex")}` },
      });
      eventIds.push(unknown.svixId);
      assert.equal(unknown.res.statusCode, 200, unknown.res.body);
      assert.deepEqual(unknown.res.json(), { ok: true, skipped: true });
      assert.equal((await loadLedgerRow(db, unknown.svixId)).status, "skipped");

      const [finalRow] = await db.select().from(users).where(eq(users.id, user.id)).limit(1);
      assert.equal(finalRow.role, "TEACHER");
      assert.equal(finalRow.tenantId, tenant.id);
    } finally {
      await cleanup(db, { userIds: [user.id], tenantIds: [tenant.id], eventIds });
      await teardown(app, db);
    }
  },
);
