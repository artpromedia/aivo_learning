/**
 * POST /api/family/internal/tutor/consent/verify — the generic per-tutor
 * family-consent gate tutor-svc calls before planning a consent-gated tutor
 * session (services/tutor-svc/src/lib/familyConsent.ts verifyTutorConsent,
 * called from routes/tutorSession.ts).
 *
 * Before this route existed every call 404'd, so tutor-svc answered
 * "No consent on file" for every learner whatever their guardian had
 * decided. The route answers from the canonical consent ledger (`consents`)
 * — the guardian's `child_data_collection` decision for the learner, in the
 * learner's own tenant — and never invents a grant:
 *
 *  - key gate: 401 without / with a wrong x-internal-key, before any query;
 *  - granted, in effect, in the learner's tenant → 200 with the record id;
 *  - nothing on file → 404 reason no_record; latest decision withdrawn
 *    (granted=false) / revoked / expired / not yet effective → 403 with the
 *    typed reason;
 *  - tenant-scoped: a learner of another tenant is 404 learner_not_found and
 *    a grant recorded under another tenant authorizes nothing;
 *  - a different consent type (ai_personalization, speech_capture) is not
 *    the tutor-session consent;
 *  - the real tutor-svc client, pointed at this route, gets the record id on
 *    a grant and a typed 403 ConsentError on a refusal.
 *
 * Skipped without DATABASE_URL (repo pattern) except the key-gate case.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();
const KEY = "tutor-consent-internal-test-key";
const ROUTE = "/api/family/internal/tutor/consent/verify";

let _shared: { app: any; db: any; baseUrl: string } | null = null;
let _teardown: (() => Promise<void>) | null = null;

async function bootstrap() {
  if (_shared) return _shared;
  process.env.INTERNAL_SERVICE_KEY = KEY;
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { registerTutorConsentRoutes } = await import("../src/routes/tutor-consent.js");
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerTutorConsentRoutes(app);
  const baseUrl = await app.listen({ port: 0, host: "127.0.0.1" });
  _teardown = async () => {
    await app.close();
    await teardown();
  };
  _shared = { app, db, baseUrl };
  return _shared;
}

after(async () => {
  if (_teardown) await _teardown();
  _shared = null;
  _teardown = null;
});

let counter = 0;
function uniq(p: string) {
  counter += 1;
  return `${p}-${Date.now()}-${counter}`;
}

async function seedLearner(db: any) {
  const { tenants, users, learners } = await import("@aivo/db");
  const [tenant] = await db
    .insert(tenants)
    .values({ name: uniq("tutor-consent"), type: "B2C_FAMILY" } as any)
    .returning();
  const mkUser = async (name: string) => {
    const [u] = await db
      .insert(users)
      .values({
        tenantId: tenant.id,
        name,
        role: "PARENT",
        email: `${uniq(name)}@test.local`,
        emailVerified: true,
      } as any)
      .returning();
    return u as { id: string };
  };
  const parent = await mkUser("tc-parent");
  const kid = await mkUser("tc-kid");
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: tenant.id, userId: kid.id, parentId: parent.id, name: "Consent Kid" } as any)
    .returning();
  return { tenantId: tenant.id as string, learnerId: learner.id as string, parentId: parent.id };
}

async function recordConsent(
  db: any,
  row: {
    tenantId: string | null;
    subjectId: string;
    consentType?: string;
    granted: boolean;
    actorId?: string;
    revokedAt?: Date | null;
    effectiveFrom?: Date | null;
    effectiveUntil?: Date | null;
    createdAt?: Date;
  },
) {
  const { consents } = await import("@aivo/db");
  const [inserted] = await db
    .insert(consents)
    .values({
      tenantId: row.tenantId,
      subjectId: row.subjectId,
      subjectType: "learner",
      consentType: row.consentType ?? "child_data_collection",
      granted: row.granted,
      actorId: row.actorId ?? null,
      actorRole: "parent",
      method: "signed_form",
      revokedAt: row.revokedAt ?? null,
      effectiveFrom: row.effectiveFrom ?? null,
      effectiveUntil: row.effectiveUntil ?? null,
      ...(row.createdAt ? { createdAt: row.createdAt } : {}),
    } as any)
    .returning();
  return inserted as { id: string };
}

function verify(app: any, body: Record<string, unknown>, key: string | null = KEY) {
  return app.inject({
    method: "POST",
    url: ROUTE,
    headers: {
      "content-type": "application/json",
      ...(key === null ? {} : { "x-internal-key": key }),
    },
    payload: body,
  });
}

test("tutor consent verify: 401 without or with a wrong internal key, before any query", async () => {
  process.env.INTERNAL_SERVICE_KEY = KEY;
  const Fastify = (await import("fastify")).default;
  const { registerTutorConsentRoutes } = await import("../src/routes/tutor-consent.js");
  const app = Fastify({ logger: false });
  (app as any).db = {
    transaction() {
      throw new Error("no query should run on a refused request");
    },
    select() {
      throw new Error("no query should run on a refused request");
    },
  };
  await registerTutorConsentRoutes(app);
  await app.ready();
  try {
    const body = {
      tenantId: "22222222-2222-4222-8222-222222222222",
      learnerId: "11111111-1111-4111-8111-111111111111",
      tutorKey: "harmony",
    };
    const none = await verify(app, body, null);
    assert.equal(none.statusCode, 401);
    const empty = await verify(app, body, "");
    assert.equal(empty.statusCode, 401);
    const wrong = await verify(app, body, "nope");
    assert.equal(wrong.statusCode, 401);
    assert.equal(wrong.json().error, "Unauthorized");
  } finally {
    await app.close();
  }
});

test("tutor consent verify: 400 when tenantId / learnerId / tutorKey are missing or malformed", { skip: SKIP }, async () => {
  const { app } = await bootstrap();
  for (const body of [
    {},
    { learnerId: "11111111-1111-4111-8111-111111111111", tutorKey: "harmony" },
    { tenantId: "22222222-2222-4222-8222-222222222222", tutorKey: "harmony" },
    { tenantId: "22222222-2222-4222-8222-222222222222", learnerId: "11111111-1111-4111-8111-111111111111" },
    {
      tenantId: "22222222-2222-4222-8222-222222222222",
      learnerId: "11111111-1111-4111-8111-111111111111",
      tutorKey: "harmony",
      ageBand: "99-100",
    },
  ]) {
    const res = await verify(app, body);
    assert.equal(res.statusCode, 400, `${JSON.stringify(body)} → ${res.payload}`);
  }
});

test("tutor consent verify: an active guardian grant in the learner's tenant → 200 with the record", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { tenantId, learnerId, parentId } = await seedLearner(db);
  const grant = await recordConsent(db, { tenantId, subjectId: learnerId, granted: true, actorId: parentId });

  const res = await verify(app, { tenantId, learnerId, tutorKey: "harmony", ageBand: "6-9" });
  assert.equal(res.statusCode, 200, res.payload);
  const body = res.json();
  assert.equal(body.granted, true);
  assert.equal(body.consentRecordId, grant.id);
  assert.equal(body.consentType, "child_data_collection");
  assert.equal(body.tutorKey, "harmony");
});

test("tutor consent verify: nothing on file → 404 no_record; other consent types are not the tutor consent", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { tenantId, learnerId } = await seedLearner(db);

  const none = await verify(app, { tenantId, learnerId, tutorKey: "harmony" });
  assert.equal(none.statusCode, 404, none.payload);
  assert.equal(none.json().granted, false);
  assert.equal(none.json().code, "tutor_consent_required");
  assert.equal(none.json().reason, "no_record");

  // Optional-memory and microphone consents are separate purposes; neither
  // stands in for the guardian's consent to the tutoring service itself.
  await recordConsent(db, { tenantId, subjectId: learnerId, granted: true, consentType: "ai_personalization" });
  await recordConsent(db, { tenantId, subjectId: learnerId, granted: true, consentType: "speech_capture" });
  const other = await verify(app, { tenantId, learnerId, tutorKey: "harmony" });
  assert.equal(other.statusCode, 404, other.payload);
  assert.equal(other.json().reason, "no_record");
});

test("tutor consent verify: withdrawn / revoked / expired / not-yet-effective → 403 typed refusal", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();

  // Withdrawn: the latest decision is a refusal, even after an earlier grant.
  {
    const { tenantId, learnerId } = await seedLearner(db);
    await recordConsent(db, { tenantId, subjectId: learnerId, granted: true, createdAt: new Date(Date.now() - 60_000) });
    await recordConsent(db, { tenantId, subjectId: learnerId, granted: false });
    const res = await verify(app, { tenantId, learnerId, tutorKey: "compass" });
    assert.equal(res.statusCode, 403, res.payload);
    assert.deepEqual(
      { granted: res.json().granted, code: res.json().code, reason: res.json().reason },
      { granted: false, code: "tutor_consent_required", reason: "withdrawn" },
    );
    assert.equal(res.json().consentRecordId, undefined, "a refusal never carries a usable record id");
  }
  // Revoked: the grant row itself carries revoked_at.
  {
    const { tenantId, learnerId } = await seedLearner(db);
    await recordConsent(db, { tenantId, subjectId: learnerId, granted: true, revokedAt: new Date() });
    const res = await verify(app, { tenantId, learnerId, tutorKey: "compass" });
    assert.equal(res.statusCode, 403, res.payload);
    assert.equal(res.json().reason, "revoked");
  }
  // Expired: past its effective window.
  {
    const { tenantId, learnerId } = await seedLearner(db);
    await recordConsent(db, {
      tenantId,
      subjectId: learnerId,
      granted: true,
      effectiveUntil: new Date(Date.now() - 1000),
    });
    const res = await verify(app, { tenantId, learnerId, tutorKey: "compass" });
    assert.equal(res.statusCode, 403, res.payload);
    assert.equal(res.json().reason, "expired");
  }
  // Not yet effective.
  {
    const { tenantId, learnerId } = await seedLearner(db);
    await recordConsent(db, {
      tenantId,
      subjectId: learnerId,
      granted: true,
      effectiveFrom: new Date(Date.now() + 86_400_000),
    });
    const res = await verify(app, { tenantId, learnerId, tutorKey: "compass" });
    assert.equal(res.statusCode, 403, res.payload);
    assert.equal(res.json().reason, "not_yet_effective");
  }
  // Re-grant after a withdrawal reopens the gate (latest decision wins).
  {
    const { tenantId, learnerId } = await seedLearner(db);
    await recordConsent(db, { tenantId, subjectId: learnerId, granted: false, createdAt: new Date(Date.now() - 60_000) });
    const regrant = await recordConsent(db, { tenantId, subjectId: learnerId, granted: true });
    const res = await verify(app, { tenantId, learnerId, tutorKey: "compass" });
    assert.equal(res.statusCode, 200, res.payload);
    assert.equal(res.json().consentRecordId, regrant.id);
  }
});

test("tutor consent verify: tenant-scoped — another tenant's learner or grant authorizes nothing", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const a = await seedLearner(db);
  const b = await seedLearner(db);
  await recordConsent(db, { tenantId: a.tenantId, subjectId: a.learnerId, granted: true });

  // Learner A asked about under tenant B: not this tenant's learner.
  const crossTenant = await verify(app, { tenantId: b.tenantId, learnerId: a.learnerId, tutorKey: "harmony" });
  assert.equal(crossTenant.statusCode, 404, crossTenant.payload);
  assert.equal(crossTenant.json().reason, "learner_not_found");
  assert.equal(crossTenant.json().consentRecordId, undefined);

  // A grant for learner B recorded under tenant A (or with no tenant) does not count for B.
  await recordConsent(db, { tenantId: a.tenantId, subjectId: b.learnerId, granted: true });
  await recordConsent(db, { tenantId: null, subjectId: b.learnerId, granted: true });
  const foreignGrant = await verify(app, { tenantId: b.tenantId, learnerId: b.learnerId, tutorKey: "harmony" });
  assert.equal(foreignGrant.statusCode, 404, foreignGrant.payload);
  assert.equal(foreignGrant.json().reason, "no_record");

  // Non-uuid ids are not this tenant's learner either.
  const junk = await verify(app, { tenantId: "tenant1", learnerId: "learner1", tutorKey: "harmony" });
  assert.equal(junk.statusCode, 404, junk.payload);
  assert.equal(junk.json().reason, "learner_not_found");
});

test("tutor consent verify: the real tutor-svc client gets the record on a grant and a typed refusal otherwise", { skip: SKIP }, async () => {
  const { db, baseUrl } = await bootstrap();
  // The client resolves its target and key per call; aim it at this route.
  const prevUrl = process.env.FAMILY_SVC_URL;
  process.env.FAMILY_SVC_URL = baseUrl;
  delete process.env.TUTOR_DEV_CONSENTS;
  delete process.env.SPEECH_BUDDY_DEV_CONSENTS;
  try {
    const { verifyTutorConsent, ConsentError } = await import(
      "../../tutor-svc/src/lib/familyConsent.js"
    );
    const granted = await seedLearner(db);
    const grant = await recordConsent(db, { tenantId: granted.tenantId, subjectId: granted.learnerId, granted: true });
    const id = await verifyTutorConsent({
      tenantId: granted.tenantId,
      learnerId: granted.learnerId,
      tutorKey: "harmony",
      ageBand: "6-9",
    });
    assert.equal(id, grant.id);

    const withdrawn = await seedLearner(db);
    await recordConsent(db, { tenantId: withdrawn.tenantId, subjectId: withdrawn.learnerId, granted: false });
    await assert.rejects(
      verifyTutorConsent({ tenantId: withdrawn.tenantId, learnerId: withdrawn.learnerId, tutorKey: "harmony" }),
      (err: unknown) =>
        err instanceof ConsentError && err.status === 403 && (err as any).reason === "withdrawn",
    );

    const none = await seedLearner(db);
    await assert.rejects(
      verifyTutorConsent({ tenantId: none.tenantId, learnerId: none.learnerId, tutorKey: "harmony" }),
      (err: unknown) =>
        err instanceof ConsentError && err.status === 403 && (err as any).reason === "no_record",
    );
  } finally {
    if (prevUrl === undefined) delete process.env.FAMILY_SVC_URL;
    else process.env.FAMILY_SVC_URL = prevUrl;
  }
});
