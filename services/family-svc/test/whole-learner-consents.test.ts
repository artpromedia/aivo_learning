/**
 * Whole-learner (health & SEL) parent consents + PPRA inspection
 * (routes/whole-learner-consents.ts; design §4–§6, plan WP2) — real Postgres.
 *
 *   GET /api/family/learners/:learnerId/whole-learner/consents
 *   PUT /api/family/learners/:learnerId/whole-learner/consents
 *   GET /api/family/learners/:learnerId/whole-learner/materials?topic=
 *
 * What this pins:
 *   • the six topics in client order; `offered` only under jurisdiction +
 *     active pack + active district version + enabled topic + learner band;
 *   • the guardian's grant / revoke round-trip, written THROUGH
 *     data-governance-svc's internal upsert (a stand-in asserts the exact
 *     service envelope and body, `policyVersion` = the active version id);
 *   • stale version → 409 policy.version_conflict{currentVersion};
 *     disabled topic → 409 consent.not_required; bad body → 400;
 *   • teachers are 403 (the policy denial body — never 404); an accepted
 *     co-parent seat reads like the owner;
 *   • rights transfer (acceptance 6): at 18 the guardian is refused
 *     (consent.rights_transferred) and the student's own token decides;
 *     under 18 the student is refused (consent.guardian_required);
 *   • no active version → every topic offered:false;
 *   • a ledger outage is 503 consent.store_unavailable and changes nothing;
 *   • materials: approved instruments only, projected without answer keys,
 *     drafts and other topics excluded, 400 consent.invalid_topic;
 *   • materialsHref is an ABSOLUTE web URL (mobile opens it with Linking).
 *
 * The release flag AIVO_FEATURE_WHOLE_LEARNER_HEALTH_SEL is never read or
 * set here. Skipped without DATABASE_URL (repo pattern).
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { and, desc, eq, isNull } from "drizzle-orm";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();
const SERVICE_TOKEN = "wl-consent-internal-service-token";
const APP_URL = "https://app.aivo.test";

interface GovernanceCall {
  headers: Record<string, unknown>;
  body: Record<string, unknown>;
}

interface Shared {
  app: any;
  db: any;
  governance: { calls: GovernanceCall[]; failWith: number | null };
}

let _shared: Shared | null = null;
let _teardown: (() => Promise<void>) | null = null;
let createdFederalPackId: string | null = null;

async function bootstrap(): Promise<Shared> {
  if (_shared) return _shared;
  process.env.INTERNAL_SERVICE_TOKEN = SERVICE_TOKEN;
  process.env.APP_URL = APP_URL;
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase, consents } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();

  // A stand-in for data-governance-svc's internal upsert with the SAME ledger
  // semantics as PostgresConsentStore (grant refreshes the latest row for the
  // subject/type or inserts; revoke closes every active row and appends a
  // revocation record), so the route's re-read reflects what it wrote.
  const governance: Shared["governance"] = { calls: [], failWith: null };
  const stub = Fastify({ logger: false });
  stub.post("/api/data-governance/internal/consents", async (req: any, reply: any) => {
    governance.calls.push({ headers: req.headers, body: req.body });
    if (governance.failWith) return reply.code(governance.failWith).send({ error: "ledger down" });
    if (req.headers["x-service-token"] !== SERVICE_TOKEN) return reply.code(401).send({ error: "service token required" });
    const body = req.body as {
      subjectId: string;
      consentTypes: string[];
      granted: boolean;
      policyVersion?: string | null;
      source?: string;
      actorId?: string;
      actorRole?: string;
      tenantId?: string | null;
    };
    let updated = 0;
    for (const consentType of body.consentTypes) {
      if (body.granted) {
        const [latest] = await db
          .select()
          .from(consents)
          .where(and(eq(consents.subjectId, body.subjectId), eq(consents.consentType, consentType)))
          .orderBy(desc(consents.createdAt))
          .limit(1);
        if (latest) {
          await db
            .update(consents)
            .set({
              granted: true,
              revokedAt: null,
              tenantId: body.tenantId ?? latest.tenantId,
              actorId: body.actorId ?? null,
              actorRole: body.actorRole ?? "parent",
              method: body.source ?? "internal",
              policyVersion: body.policyVersion ?? latest.policyVersion,
              purpose: "runtime-personalization",
            })
            .where(eq(consents.id, latest.id));
        } else {
          await db.insert(consents).values({
            tenantId: body.tenantId ?? null,
            subjectId: body.subjectId,
            subjectType: "learner",
            consentType,
            granted: true,
            actorId: body.actorId ?? null,
            actorRole: body.actorRole ?? "parent",
            method: body.source ?? "internal",
            policyVersion: body.policyVersion ?? null,
            purpose: "runtime-personalization",
          } as any);
        }
        updated += 1;
      } else {
        const now = new Date();
        await db
          .update(consents)
          .set({ granted: false, revokedAt: now })
          .where(and(eq(consents.subjectId, body.subjectId), eq(consents.consentType, consentType), isNull(consents.revokedAt)));
        await db.insert(consents).values({
          tenantId: body.tenantId ?? null,
          subjectId: body.subjectId,
          subjectType: "learner",
          consentType,
          granted: false,
          actorId: body.actorId ?? null,
          actorRole: body.actorRole ?? "parent",
          method: "revocation",
          policyVersion: null,
          revokedAt: now,
        } as any);
        updated += 1;
      }
    }
    return reply.code(200).send({ ok: true, subjectId: body.subjectId, granted: body.granted, updated, consents: [] });
  });
  const governanceUrl = await stub.listen({ port: 0, host: "127.0.0.1" });
  process.env.DATA_GOVERNANCE_SVC_URL = governanceUrl;

  const { registerWholeLearnerConsentRoutes } = await import("../src/routes/whole-learner-consents.js");
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerWholeLearnerConsentRoutes(app);
  await app.ready();

  _teardown = async () => {
    await app.close();
    await stub.close();
    await teardown();
  };
  _shared = { app, db, governance };
  return _shared;
}

after(async () => {
  try {
    if (_shared && createdFederalPackId) {
      const { wholeLearnerPolicyPacks } = await import("@aivo/db");
      await _shared.db
        .update(wholeLearnerPolicyPacks)
        .set({ state: "retired" })
        .where(and(eq(wholeLearnerPolicyPacks.id, createdFederalPackId), eq(wholeLearnerPolicyPacks.state, "active")));
    }
  } finally {
    if (_teardown) await _teardown();
    _shared = null;
    _teardown = null;
    createdFederalPackId = null;
  }
});

let counter = 0;
function uniq(p: string) {
  counter += 1;
  return `${p}-${Date.now()}-${process.pid}-${counter}`;
}

async function tokenFor(claims: Record<string, unknown>): Promise<string> {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims as any, "10m");
}

/** A YYYY-MM-DD calendar day, the shape `learners.date_of_birth` stores since migration 0382. */
function yearsAgo(years: number, extraDays = 0): string {
  const d = new Date();
  d.setUTCFullYear(d.getUTCFullYear() - years);
  d.setUTCDate(d.getUTCDate() - extraDays);
  return d.toISOString().slice(0, 10);
}

/** The one active US / federal_baseline pack row (a partial unique index allows one per jurisdiction+layer). */
async function ensureActiveFederalPack(db: any): Promise<string> {
  const { wholeLearnerPolicyPacks, US_FEDERAL_BASELINE_PACK } = await import("@aivo/db");
  const [existing] = await db
    .select({ id: wholeLearnerPolicyPacks.id })
    .from(wholeLearnerPolicyPacks)
    .where(
      and(
        eq(wholeLearnerPolicyPacks.domain, "whole_learner"),
        eq(wholeLearnerPolicyPacks.jurisdiction, "US"),
        eq(wholeLearnerPolicyPacks.layer, "federal_baseline"),
        eq(wholeLearnerPolicyPacks.state, "active"),
      ),
    )
    .limit(1);
  if (existing) return existing.id as string;
  const [row] = await db
    .insert(wholeLearnerPolicyPacks)
    .values({
      domain: US_FEDERAL_BASELINE_PACK.domain,
      jurisdiction: US_FEDERAL_BASELINE_PACK.jurisdiction,
      layer: US_FEDERAL_BASELINE_PACK.layer,
      version: uniq("test-active"),
      state: "active",
      sourceAuthority: US_FEDERAL_BASELINE_PACK.sourceAuthority,
      rules: US_FEDERAL_BASELINE_PACK.rules,
      legalReview: { approverName: "Test Counsel", approverRole: "counsel", approvedAt: new Date().toISOString(), sourceDocuments: ["test"] },
      activatedAt: new Date(),
    } as any)
    .returning();
  createdFederalPackId = row.id as string;
  return row.id as string;
}

const ALL_BANDS = ["k2", "g35", "g68", "g912"];

/** The district's active version: written opt-in feelings check-ins for every band and mental-health literacy for 3+, nothing else. */
function districtTopics() {
  return [
    { topic: "feelings_checkin", enabled: true, gradeBands: ALL_BANDS, consentMode: "parent_opt_in_written", noticeLeadDays: 0 },
    { topic: "mental_health_literacy", enabled: true, gradeBands: ["g35", "g68", "g912"], consentMode: "parent_opt_in_written", noticeLeadDays: 0 },
    { topic: "human_growth_puberty", enabled: false, gradeBands: [], consentMode: "parent_opt_in_written", noticeLeadDays: 0 },
    { topic: "relationships_sexual_health", enabled: false, gradeBands: [], consentMode: "parent_opt_in_written", noticeLeadDays: 0 },
    { topic: "substance_use", enabled: false, gradeBands: [], consentMode: "parent_opt_in_written", noticeLeadDays: 0 },
    { topic: "personal_safety_abuse_prevention", enabled: false, gradeBands: [], consentMode: "parent_opt_in_written", noticeLeadDays: 0 },
  ];
}

interface Fixture {
  tenantId: string;
  packId: string;
  activeVersionId: string | null;
  parent: { id: string; token: string };
  coParent: { id: string; token: string };
  teacher: { id: string; token: string };
  /** Grade 7 (g68), 12 years old. */
  learner: { id: string; userId: string; token: string };
  /** Grade 12 (g912), 18 years old — rights transferred under the federal floor. */
  adult: { id: string; userId: string; token: string };
}

async function seed(db: any, opts: { activeVersion: boolean }): Promise<Fixture> {
  const { tenants, users, learners, districtSettings, districtWholeLearnerPolicies, learnerTeachers, learnerParents } = await import("@aivo/db");
  const packId = await ensureActiveFederalPack(db);
  const [tenant] = await db.insert(tenants).values({ name: uniq("wl-consent"), type: "B2C_FAMILY" } as any).returning();
  const tenantId = tenant.id as string;
  await db.insert(districtSettings).values({ tenantId, jurisdictionCountry: "US", jurisdictionSubdivision: null, jurisdictionSetAt: new Date() } as any);

  const mkUser = async (role: string, name: string) => {
    const [u] = await db
      .insert(users)
      .values({ tenantId, name, role, email: `${uniq(name)}@test.local`, emailVerified: true } as any)
      .returning();
    return u as { id: string; email: string };
  };
  const parent = await mkUser("PARENT", "wl-parent");
  const coParent = await mkUser("PARENT", "wl-coparent");
  const teacher = await mkUser("TEACHER", "wl-teacher");
  const kidUser = await mkUser("LEARNER", "wl-kid");
  const adultUser = await mkUser("LEARNER", "wl-adult");

  const [learner] = await db
    .insert(learners)
    .values({ tenantId, userId: kidUser.id, parentId: parent.id, name: "Consent Kid", gradeLevel: "7", dateOfBirth: yearsAgo(12, 30) } as any)
    .returning();
  const [adult] = await db
    .insert(learners)
    .values({ tenantId, userId: adultUser.id, parentId: parent.id, name: "Consent Adult", gradeLevel: "12", dateOfBirth: yearsAgo(18, 2) } as any)
    .returning();

  await db.insert(learnerTeachers).values({
    tenantId,
    learnerId: learner.id,
    teacherEmail: teacher.email,
    teacherUserId: teacher.id,
    invitedBy: parent.id,
    status: "ACCEPTED",
    acceptedAt: new Date(),
  } as any);
  await db.insert(learnerParents).values({
    tenantId,
    learnerId: learner.id,
    userId: coParent.id,
    parentEmail: coParent.email,
    isPrimary: false,
    source: "family_invitation",
    status: "ACCEPTED",
    invitedBy: parent.id,
    acceptedAt: new Date(),
  } as any);

  let activeVersionId: string | null = null;
  if (opts.activeVersion) {
    const [version] = await db
      .insert(districtWholeLearnerPolicies)
      .values({
        tenantId,
        version: 1,
        state: "active",
        jurisdictionCountry: "US",
        jurisdictionSubdivision: null,
        packIds: [packId],
        floorSnapshot: [],
        topics: districtTopics(),
        crisisProtocol: { responderRole: "School counselor", hours: "08:00-16:00", afterHoursFallback: "988 Suicide & Crisis Lifeline" },
        boardPolicyRef: "BP 5141.1",
        titleIvFunded: false,
        dpiaOnFile: false,
        attestation: { text: "I am authorized to adopt this on behalf of the district", version: "1", acceptedAt: new Date().toISOString() },
        proposedBy: randomUUID(),
        proposedByName: "Proposing Admin",
        decidedBy: randomUUID(),
        decidedByName: "Approving Officer",
        decidedAt: new Date(),
        decision: "approve",
        effectiveFrom: new Date(),
      } as any)
      .returning();
    activeVersionId = version.id as string;
  }

  return {
    tenantId,
    packId,
    activeVersionId,
    parent: { id: parent.id, token: await tokenFor({ sub: parent.id, tenantId, role: "PARENT", email: parent.email }) },
    coParent: { id: coParent.id, token: await tokenFor({ sub: coParent.id, tenantId, role: "PARENT", email: coParent.email }) },
    teacher: { id: teacher.id, token: await tokenFor({ sub: teacher.id, tenantId, role: "TEACHER", email: teacher.email }) },
    learner: { id: learner.id, userId: kidUser.id, token: await tokenFor({ sub: kidUser.id, tenantId, role: "LEARNER", learnerId: learner.id }) },
    adult: { id: adult.id, userId: adultUser.id, token: await tokenFor({ sub: adultUser.id, tenantId, role: "LEARNER", learnerId: adult.id }) },
  };
}

let _fixture: Fixture | null = null;
async function fixture(): Promise<Fixture> {
  if (_fixture) return _fixture;
  const { db } = await bootstrap();
  _fixture = await seed(db, { activeVersion: true });
  return _fixture;
}

const consentsPath = (learnerId: string) => `/api/family/learners/${learnerId}/whole-learner/consents`;
const materialsPath = (learnerId: string, topic: string) => `/api/family/learners/${learnerId}/whole-learner/materials?topic=${encodeURIComponent(topic)}`;

function get(app: any, url: string, token: string) {
  return app.inject({ method: "GET", url, headers: { authorization: `Bearer ${token}` } });
}

function put(app: any, learnerId: string, token: string, body: unknown) {
  return app.inject({
    method: "PUT",
    url: consentsPath(learnerId),
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    payload: body,
  });
}

function topicOf(body: { topics: any[] }, topic: string) {
  const found = body.topics.find((t) => t.topic === topic);
  assert.ok(found, `topic ${topic} present`);
  return found;
}

const CLIENT_ORDER = [
  "feelings_checkin",
  "mental_health_literacy",
  "human_growth_puberty",
  "relationships_sexual_health",
  "substance_use",
  "personal_safety_abuse_prevention",
];

test("guardian GET: six topics in client order; feelings offered + not_granted; substance not offered; absolute materialsHref", { skip: SKIP }, async () => {
  const { app } = await bootstrap();
  const fx = await fixture();
  const res = await get(app, consentsPath(fx.learner.id), fx.parent.token);
  assert.equal(res.statusCode, 200, res.payload);
  const body = res.json();
  assert.deepEqual(
    body.topics.map((t: any) => t.topic),
    CLIENT_ORDER,
    "the six sensitive topics in the client's order",
  );
  for (const t of body.topics) {
    assert.deepEqual(Object.keys(t).sort(), ["consentMode", "materialsHref", "offered", "policyVersion", "state", "topic"], "exact client wire keys");
  }
  const feelings = topicOf(body, "feelings_checkin");
  assert.equal(feelings.offered, true);
  assert.equal(feelings.consentMode, "parent_opt_in_written");
  assert.equal(feelings.state, "not_granted");
  assert.equal(feelings.policyVersion, fx.activeVersionId);
  assert.equal(feelings.materialsHref, `${APP_URL}/parent/learners/${fx.learner.id}/whole-learner/materials?topic=feelings_checkin`);
  assert.match(feelings.materialsHref, /^https:\/\//, "materialsHref is an absolute URL (mobile opens it with Linking.openURL)");

  // Grade 7 is g68: mental-health literacy (3-5, 6-8, 9-12) is offered too.
  const mhl = topicOf(body, "mental_health_literacy");
  assert.equal(mhl.offered, true);
  assert.equal(mhl.state, "not_granted");

  const substance = topicOf(body, "substance_use");
  assert.deepEqual(substance, {
    topic: "substance_use",
    offered: false,
    consentMode: null,
    state: null,
    policyVersion: null,
    materialsHref: null,
  });
  for (const topic of ["human_growth_puberty", "relationships_sexual_health", "personal_safety_abuse_prevention"]) {
    assert.equal(topicOf(body, topic).offered, false, `${topic} is disabled in the district version`);
  }
});

test("guardian PUT grant → granted; data-governance received the service envelope and policyVersion = active id; audited", { skip: SKIP }, async () => {
  const { app, db, governance } = await bootstrap();
  const fx = await fixture();
  const before = governance.calls.length;

  const res = await put(app, fx.learner.id, fx.parent.token, { topic: "feelings_checkin", granted: true, policyVersion: fx.activeVersionId });
  assert.equal(res.statusCode, 200, res.payload);
  const body = res.json();
  assert.equal(body.topic, "feelings_checkin");
  assert.equal(body.offered, true);
  assert.equal(body.state, "granted");
  assert.equal(body.consentMode, "parent_opt_in_written");
  assert.equal(body.policyVersion, fx.activeVersionId);
  assert.match(body.materialsHref, /^https:\/\/app\.aivo\.test\/parent\/learners\//);

  assert.equal(governance.calls.length, before + 1, "exactly one ledger write");
  const call = governance.calls[governance.calls.length - 1];
  assert.equal(call.headers["x-service-token"], SERVICE_TOKEN);
  assert.equal(call.headers["x-internal-service"], "family-svc");
  assert.equal(call.headers["x-aivo-audience"], "data-governance-svc");
  assert.equal(call.headers["x-tenant-id"], fx.tenantId);
  assert.match(String(call.headers["content-type"]), /application\/json/);
  assert.deepEqual(call.body, {
    subjectId: fx.learner.id,
    consentTypes: ["whole_learner.feelings_checkin"],
    granted: true,
    policyVersion: fx.activeVersionId,
    source: "parent_app",
    actorId: fx.parent.id,
    actorRole: "parent",
    tenantId: fx.tenantId,
  });

  // The ledger row is bound to the active version in the learner's tenant.
  const { consents, auditEvents } = await import("@aivo/db");
  const rows = await db
    .select()
    .from(consents)
    .where(and(eq(consents.subjectId, fx.learner.id), eq(consents.consentType, "whole_learner.feelings_checkin")));
  assert.equal(rows.length, 1);
  assert.equal(rows[0].granted, true);
  assert.equal(rows[0].policyVersion, fx.activeVersionId);
  assert.equal(rows[0].tenantId, fx.tenantId);
  assert.equal(rows[0].revokedAt, null);

  const audits = await db
    .select()
    .from(auditEvents)
    .where(and(eq(auditEvents.eventType, "WHOLE_LEARNER_CONSENT_CHANGED"), eq(auditEvents.tenantId, fx.tenantId)));
  assert.ok(audits.length >= 1, "WHOLE_LEARNER_CONSENT_CHANGED audit row written");
  const details = audits[audits.length - 1].details as Record<string, unknown>;
  assert.equal(details.topic, "feelings_checkin");
  assert.equal(details.granted, true);
  assert.equal(details.policyVersion, fx.activeVersionId);
  assert.equal(details.learnerId, fx.learner.id);
  assert.equal(audits[audits.length - 1].userId, fx.parent.id);

  const view = await get(app, consentsPath(fx.learner.id), fx.parent.token);
  assert.equal(topicOf(view.json(), "feelings_checkin").state, "granted");
  assert.equal(topicOf(view.json(), "mental_health_literacy").state, "not_granted", "the grant is per topic");
});

test("guardian PUT revoke → not_granted; the ledger's active rows are closed; stub saw granted:false", { skip: SKIP }, async () => {
  const { app, db, governance } = await bootstrap();
  const fx = await fixture();
  // Make sure a grant stands first (test order independence).
  const grant = await put(app, fx.learner.id, fx.parent.token, { topic: "feelings_checkin", granted: true, policyVersion: fx.activeVersionId });
  assert.equal(grant.statusCode, 200, grant.payload);

  const res = await put(app, fx.learner.id, fx.parent.token, { topic: "feelings_checkin", granted: false, policyVersion: fx.activeVersionId });
  assert.equal(res.statusCode, 200, res.payload);
  assert.equal(res.json().state, "not_granted");
  assert.equal(res.json().offered, true);
  const call = governance.calls[governance.calls.length - 1];
  assert.equal(call.body.granted, false);
  assert.equal(call.body.policyVersion, fx.activeVersionId);
  assert.deepEqual(call.body.consentTypes, ["whole_learner.feelings_checkin"]);

  const { consents } = await import("@aivo/db");
  const active = await db
    .select()
    .from(consents)
    .where(and(eq(consents.subjectId, fx.learner.id), eq(consents.consentType, "whole_learner.feelings_checkin"), eq(consents.granted, true), isNull(consents.revokedAt)));
  assert.equal(active.length, 0, "no granted+unrevoked row remains");

  const view = await get(app, consentsPath(fx.learner.id), fx.parent.token);
  assert.equal(topicOf(view.json(), "feelings_checkin").state, "not_granted");
});

test("stale policyVersion → 409 policy.version_conflict with currentVersion; nothing written", { skip: SKIP }, async () => {
  const { app, governance } = await bootstrap();
  const fx = await fixture();
  const before = governance.calls.length;
  const res = await put(app, fx.learner.id, fx.parent.token, { topic: "feelings_checkin", granted: true, policyVersion: randomUUID() });
  assert.equal(res.statusCode, 409, res.payload);
  assert.equal(res.json().error.code, "policy.version_conflict");
  assert.equal(res.json().error.currentVersion, fx.activeVersionId);
  assert.equal(typeof res.json().error.message, "string");
  assert.equal(governance.calls.length, before, "no ledger write on a version conflict");
});

test("disabled topic → 409 consent.not_required; nothing written", { skip: SKIP }, async () => {
  const { app, governance } = await bootstrap();
  const fx = await fixture();
  const before = governance.calls.length;
  const res = await put(app, fx.learner.id, fx.parent.token, { topic: "substance_use", granted: true, policyVersion: fx.activeVersionId });
  assert.equal(res.statusCode, 409, res.payload);
  assert.equal(res.json().error.code, "consent.not_required");
  assert.equal(res.json().error.topic, "substance_use");
  assert.equal(res.json().error.reason, "topic_not_enabled");
  assert.equal(governance.calls.length, before);
});

test("teacher: GET, PUT and materials are 403 with the policy denial body — never 404", { skip: SKIP }, async () => {
  const { app, governance } = await bootstrap();
  const fx = await fixture();
  const before = governance.calls.length;

  const read = await get(app, consentsPath(fx.learner.id), fx.teacher.token);
  assert.equal(read.statusCode, 403, read.payload);
  assert.deepEqual(read.json(), { error: "Access denied", code: "policy.denied_no_grant" });

  const write = await put(app, fx.learner.id, fx.teacher.token, { topic: "feelings_checkin", granted: true, policyVersion: fx.activeVersionId });
  assert.equal(write.statusCode, 403, write.payload);
  assert.equal(write.json().code, "policy.denied_no_grant");

  const materials = await get(app, materialsPath(fx.learner.id, "feelings_checkin"), fx.teacher.token);
  assert.equal(materials.statusCode, 403, materials.payload);
  assert.equal(materials.json().code, "policy.denied_no_grant");

  // An unknown learner id is the SAME denial, not a 404 the client reads as "not live".
  const ghost = await get(app, consentsPath(randomUUID()), fx.teacher.token);
  assert.equal(ghost.statusCode, 403, ghost.payload);
  assert.equal(governance.calls.length, before);

  // No token at all: 401, before any lookup.
  const anon = await app.inject({ method: "GET", url: consentsPath(fx.learner.id) });
  assert.equal(anon.statusCode, 401);
});

test("co-parent with an ACCEPTED seat reads like the owner", { skip: SKIP }, async () => {
  const { app } = await bootstrap();
  const fx = await fixture();
  const res = await get(app, consentsPath(fx.learner.id), fx.coParent.token);
  assert.equal(res.statusCode, 200, res.payload);
  const feelings = topicOf(res.json(), "feelings_checkin");
  assert.equal(feelings.offered, true);
  assert.equal(feelings.policyVersion, fx.activeVersionId);
});

test("learner self under the rights-transfer age: GET 200 as the learner viewer; PUT → 403 consent.guardian_required", { skip: SKIP }, async () => {
  const { app, governance } = await bootstrap();
  const fx = await fixture();
  const read = await get(app, consentsPath(fx.learner.id), fx.learner.token);
  assert.equal(read.statusCode, 200, read.payload);
  const feelings = topicOf(read.json(), "feelings_checkin");
  assert.equal(feelings.offered, true);
  assert.ok(feelings.state === "not_granted" || feelings.state === "granted", "the student sees the guardian's standing decision");

  const before = governance.calls.length;
  const write = await put(app, fx.learner.id, fx.learner.token, { topic: "feelings_checkin", granted: true, policyVersion: fx.activeVersionId });
  assert.equal(write.statusCode, 403, write.payload);
  assert.equal(write.json().error.code, "consent.guardian_required");
  assert.equal(write.json().error.rightsTransferAge, 18);
  assert.equal(governance.calls.length, before, "a refused student write never reaches the ledger");
});

test("rights transfer at 18 (acceptance 6): guardian sees rights_transferred and is refused; the student's own token decides", { skip: SKIP }, async () => {
  const { app, governance } = await bootstrap();
  const fx = await fixture();

  const guardianView = await get(app, consentsPath(fx.adult.id), fx.parent.token);
  assert.equal(guardianView.statusCode, 200, guardianView.payload);
  const guardianFeelings = topicOf(guardianView.json(), "feelings_checkin");
  assert.equal(guardianFeelings.offered, true);
  assert.equal(guardianFeelings.state, "rights_transferred");

  const before = governance.calls.length;
  const guardianWrite = await put(app, fx.adult.id, fx.parent.token, { topic: "feelings_checkin", granted: true, policyVersion: fx.activeVersionId });
  assert.equal(guardianWrite.statusCode, 403, guardianWrite.payload);
  assert.equal(guardianWrite.json().error.code, "consent.rights_transferred");
  assert.equal(guardianWrite.json().error.rightsTransferAge, 18);
  assert.equal(governance.calls.length, before, "the guardian's refused write never reaches the ledger");

  const studentWrite = await put(app, fx.adult.id, fx.adult.token, { topic: "feelings_checkin", granted: true, policyVersion: fx.activeVersionId });
  assert.equal(studentWrite.statusCode, 200, studentWrite.payload);
  assert.equal(studentWrite.json().state, "granted");
  assert.equal(studentWrite.json().policyVersion, fx.activeVersionId);
  const call = governance.calls[governance.calls.length - 1];
  assert.equal(call.body.source, "learner_self");
  assert.equal(call.body.actorRole, "learner");
  assert.equal(call.body.actorId, fx.adult.userId);
  assert.equal(call.body.subjectId, fx.adult.id);
  assert.equal(call.body.policyVersion, fx.activeVersionId);

  // The student's view shows their grant; the guardian's still reads rights_transferred.
  const studentView = await get(app, consentsPath(fx.adult.id), fx.adult.token);
  assert.equal(topicOf(studentView.json(), "feelings_checkin").state, "granted");
  const guardianAfter = await get(app, consentsPath(fx.adult.id), fx.parent.token);
  assert.equal(topicOf(guardianAfter.json(), "feelings_checkin").state, "rights_transferred");
});

test("no active district version → every topic offered:false with null fields; PUT → 409 consent.not_required", { skip: SKIP }, async () => {
  const { app, db, governance } = await bootstrap();
  const fx = await seed(db, { activeVersion: false });
  const res = await get(app, consentsPath(fx.learner.id), fx.parent.token);
  assert.equal(res.statusCode, 200, res.payload);
  const body = res.json();
  assert.equal(body.topics.length, 6);
  for (const t of body.topics) {
    assert.equal(t.offered, false, `${t.topic} not offered without an active version`);
    assert.equal(t.consentMode, null);
    assert.equal(t.state, null);
    assert.equal(t.policyVersion, null);
    assert.equal(t.materialsHref, null);
  }
  const before = governance.calls.length;
  const write = await put(app, fx.learner.id, fx.parent.token, { topic: "feelings_checkin", granted: true, policyVersion: randomUUID() });
  assert.equal(write.statusCode, 409, write.payload);
  assert.equal(write.json().error.code, "consent.not_required");
  assert.equal(write.json().error.reason, "no_active_version");
  assert.equal(governance.calls.length, before);
});

test("invalid body → 400 consent.invalid_body (nested envelope); nothing written", { skip: SKIP }, async () => {
  const { app, governance } = await bootstrap();
  const fx = await fixture();
  const before = governance.calls.length;
  for (const body of [
    {},
    { topic: "feelings_checkin", granted: true },
    { topic: "feelings_checkin", policyVersion: fx.activeVersionId },
    { topic: "feelings_checkin", granted: "yes", policyVersion: fx.activeVersionId },
    { topic: "nutrition_general", granted: true, policyVersion: fx.activeVersionId },
    { topic: "not_a_topic", granted: true, policyVersion: fx.activeVersionId },
    { topic: "feelings_checkin", granted: true, policyVersion: "" },
  ]) {
    const res = await put(app, fx.learner.id, fx.parent.token, body);
    assert.equal(res.statusCode, 400, `${JSON.stringify(body)} → ${res.payload}`);
    assert.equal(res.json().error.code, "consent.invalid_body");
  }
  assert.equal(governance.calls.length, before);
});

test("ledger outage → 503 consent.store_unavailable; the decision is not reported and the state is unchanged", { skip: SKIP }, async () => {
  const { app, db, governance } = await bootstrap();
  const fx = await fixture();
  const { consents } = await import("@aivo/db");
  const rowsBefore = await db
    .select()
    .from(consents)
    .where(and(eq(consents.subjectId, fx.learner.id), eq(consents.consentType, "whole_learner.mental_health_literacy")));
  assert.equal(rowsBefore.length, 0);

  governance.failWith = 500;
  try {
    const res = await put(app, fx.learner.id, fx.parent.token, { topic: "mental_health_literacy", granted: true, policyVersion: fx.activeVersionId });
    assert.equal(res.statusCode, 503, res.payload);
    assert.equal(res.json().error.code, "consent.store_unavailable");
    assert.equal(res.json().error.retryable, true);
  } finally {
    governance.failWith = null;
  }
  const rowsAfter = await db
    .select()
    .from(consents)
    .where(and(eq(consents.subjectId, fx.learner.id), eq(consents.consentType, "whole_learner.mental_health_literacy")));
  assert.equal(rowsAfter.length, 0, "a failed upsert never leaves a row");
  const view = await get(app, consentsPath(fx.learner.id), fx.parent.token);
  assert.equal(topicOf(view.json(), "mental_health_literacy").state, "not_granted");

  // Unconfigured ledger URL in production is the same fail-closed refusal.
  const savedUrl = process.env.DATA_GOVERNANCE_SVC_URL;
  const savedEnv = process.env.NODE_ENV;
  process.env.DATA_GOVERNANCE_SVC_URL = "";
  process.env.NODE_ENV = "production";
  try {
    const res = await put(app, fx.learner.id, fx.parent.token, { topic: "mental_health_literacy", granted: true, policyVersion: fx.activeVersionId });
    assert.equal(res.statusCode, 503, res.payload);
    assert.equal(res.json().error.code, "consent.store_unavailable");
  } finally {
    process.env.DATA_GOVERNANCE_SVC_URL = savedUrl;
    if (savedEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = savedEnv;
  }
});

test("materials: approved instruments and materials for the topic without answer keys; drafts and other topics excluded; unknown topic → 400", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const fx = await fixture();
  const { domainItems } = await import("@aivo/db");
  const stamp = uniq("wl-item");
  await db.insert(domainItems).values([
    {
      itemKey: `${stamp}.har-check`,
      version: 1,
      schema: "HAR-CHECK@v1",
      construct: "feelings_checkin",
      payload: { scale: "faces", options: [{ id: "ok", label: "Okay", glyph: "🙂" }, { id: "low", label: "Low" }], allowNote: true },
      answerKey: null,
      scoringMode: "unscored",
      status: "approved",
      approvedAt: new Date(),
    },
    {
      itemKey: `${stamp}.vig-feel-draft`,
      version: 1,
      schema: "VIG-FEEL@v1",
      construct: "feelings_checkin",
      payload: { scale: "words", options: [{ id: "calm", label: "Calm" }] },
      answerKey: null,
      scoringMode: "unscored",
      status: "draft",
    },
    {
      itemKey: `${stamp}.vig-lit-mhl`,
      version: 1,
      schema: "VIG-LIT@v1",
      construct: "health_literacy",
      payload: {
        topic: "Sleep and stress",
        sensitivity: "sensitive",
        policyTopic: "mental_health_literacy",
        info: "Most teens need eight to ten hours of sleep. Stress makes falling asleep harder.",
        options: [{ id: "a", label: "Eight to ten hours" }, { id: "b", label: "Four hours" }],
        acceptedAnswers: ["a"],
      },
      answerKey: { acceptedAnswers: ["a"] },
      scoringMode: "auto",
      status: "approved",
      approvedAt: new Date(),
    },
    {
      itemKey: `${stamp}.vig-lit-substance`,
      version: 1,
      schema: "VIG-LIT@v1",
      construct: "health_literacy",
      payload: { topic: "Vaping", sensitivity: "sensitive", policyTopic: "substance_use", info: "Nicotine is addictive.", options: [{ id: "a", label: "True" }], acceptedAnswers: ["a"] },
      answerKey: { acceptedAnswers: ["a"] },
      scoringMode: "auto",
      status: "approved",
      approvedAt: new Date(),
    },
    {
      itemKey: `${stamp}.vig-lit-general`,
      version: 1,
      schema: "VIG-LIT@v1",
      construct: "health_literacy",
      payload: { topic: "Breakfast", sensitivity: "general", info: "Breakfast helps focus.", options: [{ id: "a", label: "True" }], acceptedAnswers: ["a"] },
      answerKey: { acceptedAnswers: ["a"] },
      scoringMode: "auto",
      status: "approved",
      approvedAt: new Date(),
    },
  ] as any);

  const mhl = await get(app, materialsPath(fx.learner.id, "mental_health_literacy"), fx.parent.token);
  assert.equal(mhl.statusCode, 200, mhl.payload);
  const mhlBody = mhl.json();
  assert.equal(mhlBody.topic, "mental_health_literacy");
  assert.equal(mhlBody.offered, true);
  assert.equal(mhlBody.policyVersion, fx.activeVersionId);
  assert.equal(mhlBody.consentMode, "parent_opt_in_written");
  assert.equal(mhlBody.gradeBand, "g68");
  assert.match(mhlBody.noticeText, /Your district offers/);
  assert.doesNotMatch(mhlBody.noticeText, /compliant/i, "never 'compliant' (design §5)");
  const mhlItems = mhlBody.instruments.filter((i: any) => String(i.itemKey).startsWith(stamp));
  assert.equal(mhlItems.length, 1, "only the approved literacy card that names this policyTopic");
  assert.equal(mhlItems[0].schema, "VIG-LIT@v1");
  assert.equal(mhlItems[0].title, "Sleep and stress");
  assert.equal(mhlItems[0].prompt, "Most teens need eight to ten hours of sleep. Stress makes falling asleep harder.");
  assert.deepEqual(mhlItems[0].options, [{ id: "a", label: "Eight to ten hours" }, { id: "b", label: "Four hours" }]);
  const mhlMaterials = mhlBody.materials.filter((m: any) => String(m.itemKey).startsWith(stamp));
  assert.deepEqual(mhlMaterials, [{ itemKey: `${stamp}.vig-lit-mhl`, title: "Sleep and stress", summary: "Most teens need eight to ten hours of sleep. Stress makes falling asleep harder." }]);
  const serialized = mhl.payload;
  for (const forbidden of ["acceptedAnswers", "answerKey", "answer_key", "acceptedMaps", "acceptedRegionIds", "scoringMode", "rubric"]) {
    assert.ok(!serialized.includes(forbidden), `response never carries ${forbidden}`);
  }
  assert.ok(!serialized.includes("Vaping"), "another topic's card is not disclosed");
  assert.ok(!serialized.includes("Breakfast"), "a general card is not a sensitive-topic material");

  const feelings = await get(app, materialsPath(fx.learner.id, "feelings_checkin"), fx.parent.token);
  assert.equal(feelings.statusCode, 200, feelings.payload);
  const checkins = feelings.json().instruments.filter((i: any) => String(i.itemKey).startsWith(stamp));
  assert.equal(checkins.length, 1, "the approved check-in only — the draft never appears");
  assert.equal(checkins[0].schema, "HAR-CHECK@v1");
  assert.equal(checkins[0].scale, "faces");
  assert.deepEqual(checkins[0].options, [{ id: "ok", label: "Okay" }, { id: "low", label: "Low" }], "options are id+label only");
  assert.equal(feelings.json().materials.filter((m: any) => String(m.itemKey).startsWith(stamp)).length, 0);

  // A topic the district does not offer: nothing to inspect, truthfully.
  const substance = await get(app, materialsPath(fx.learner.id, "substance_use"), fx.parent.token);
  assert.equal(substance.statusCode, 200, substance.payload);
  assert.equal(substance.json().offered, false);
  assert.deepEqual(substance.json().instruments, []);
  assert.deepEqual(substance.json().materials, []);
  assert.equal(substance.json().policyVersion, null);

  const unknown = await get(app, materialsPath(fx.learner.id, "astrology"), fx.parent.token);
  assert.equal(unknown.statusCode, 400, unknown.payload);
  assert.equal(unknown.json().error.code, "consent.invalid_topic");
  const missing = await get(app, `/api/family/learners/${fx.learner.id}/whole-learner/materials`, fx.parent.token);
  assert.equal(missing.statusCode, 400, missing.payload);
  assert.equal(missing.json().error.code, "consent.invalid_topic");
});
