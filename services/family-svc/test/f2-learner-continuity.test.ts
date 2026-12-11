/**
 * F2 — learner continuity, real Postgres (feature-contracts.md § F2).
 *
 * Executable acceptance cases (verification-report ids):
 *   F2-B1  success: family learner joins a school programme and later exits —
 *          scoped link + district grants created, no second learner row, no
 *          cross-tenant exposure for an unrelated tenant admin, permitted
 *          history still readable after exit, grants REVOKED with the
 *          realtime event published and the durable outbox mirror enqueued.
 *   F2-B2  refusals: learner / stranger parent / foreign admin / co-parent
 *          cannot open or approve; unauthenticated is 401.
 *   F2-B3  revoked permission mid-flight: a decision by an admin whose
 *          assignment was removed is refused; a commit after the source
 *          guardian lost parent_id is refused (AUTHORITY_REVOKED, cancelled).
 *   F2-B4  partial failure: the payer transport fails ⇒ transition `failed`,
 *          receipts show the failed effect; a re-commit resumes and finishes
 *          exactly once (one external success, receipts resumed in place).
 *   F2-B5  restart / idempotency: the same idempotencyKey replays the draft;
 *          a concurrent second transition is 409 TRANSITION_IN_FLIGHT.
 *   F2-B6  stale: a decision citing an older previewVersion is 409
 *          STALE_PREVIEW; a stale expectedVersion is 409 STALE_VERSION.
 *   F2-B7  ambiguous match + duplicate review ends in a scoped LINK both ways
 *          (never a merge); a payer change leaves parent_id, grants and
 *          history untouched.
 *
 * Skipped without DATABASE_URL; FAILS under AIVO_REQUIRE_DB_CERTIFICATION=1
 * without one (dbSuiteSkip).
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { dbSuiteSkip } from "./helpers/db-gate.js";
import type { ContinuityTransport, TransportResult } from "../src/services/continuity/transport.js";

const SKIP = dbSuiteSkip();

interface StubTransport extends ContinuityTransport {
  calls: Array<{ method: string; input: Record<string, unknown> }>;
  nextPayer: () => Promise<TransportResult>;
}

let _shared: { app: any; db: any; transport: StubTransport } | null = null;
let _teardown: (() => Promise<void>) | null = null;

async function bootstrap() {
  if (_shared) return _shared;
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerContinuityRoutes } = await import("../src/routes/continuity.js");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const transport: StubTransport = {
    calls: [],
    nextPayer: async () => ({ ok: true, detail: { httpStatus: 200, learnerSubscriptionId: "stub-sub" } }),
    async payerTransition(input) {
      transport.calls.push({ method: "payerTransition", input });
      return transport.nextPayer();
    },
    async updateAffiliation(input) {
      transport.calls.push({ method: "updateAffiliation", input });
      return { ok: false, status: "unavailable", reason: "stub: no identity-svc internal affiliation path" };
    },
    async routeReassessment(input) {
      transport.calls.push({ method: "routeReassessment", input });
      return { ok: false, status: "unavailable", reason: "stub: no reassessment routing input" };
    },
  };
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerContinuityRoutes(app, { transport });
  await app.ready();
  _teardown = async () => {
    await app.close();
    await teardown();
  };
  _shared = { app, db, transport };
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
const sha = (s: string) => crypto.createHash("sha256").update(s).digest("hex");

async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "10m");
}

const BASE = "/api/family/continuity";

interface World {
  familyTenantId: string;
  schoolTenantId: string;
  otherTenantId: string;
  platformTenantId: string;
  schoolId: string;
  parent: { id: string; email: string; jwt: string };
  coParent: { id: string; email: string; jwt: string };
  stranger: { id: string; email: string; jwt: string };
  learnerUser: { id: string; email: string; jwt: string };
  schoolAdmin: { id: string; email: string; jwt: string };
  teacher: { id: string; email: string; jwt: string };
  foreignAdmin: { id: string; email: string; jwt: string };
  reviewer: { id: string; email: string; jwt: string };
  learner: { id: string; name: string };
  mkUser: (tenantId: string, role: string, name: string, email?: string) => Promise<{ id: string; email: string; jwt: string }>;
}

/** A fresh family + school + unrelated district + platform reviewer, all seeded with drizzle. */
async function seedWorld(db: any, opts: { coParentSeat?: boolean; learnerFramework?: string | null; schoolFramework?: string | null } = {}): Promise<World> {
  const { tenants, users, learners, learnerParents, schools } = await import("@aivo/db");
  const mkTenant = async (type: string, settings: Record<string, unknown> = {}) => {
    const [t] = await db.insert(tenants).values({ name: uniq(`f2-${type}`), type, settings } as any).returning();
    return t.id as string;
  };
  const familyTenantId = await mkTenant("B2C_FAMILY");
  const schoolTenantId = await mkTenant("B2B_SCHOOL", { curriculumFramework: opts.schoolFramework === undefined ? "IB-PYP" : opts.schoolFramework });
  const otherTenantId = await mkTenant("B2B_DISTRICT", { curriculumFramework: "Common Core" });
  const platformTenantId = await mkTenant("B2B_DISTRICT");
  const mkUser = async (tenantId: string, role: string, name: string, email?: string) => {
    const [u] = await db
      .insert(users)
      .values({ tenantId, name, role, email: email ?? `${uniq(name)}@test.local`, emailVerified: true } as any)
      .returning();
    const jwt = await tokenFor({ sub: u.id, tenantId, role, email: u.email });
    return { id: u.id as string, email: u.email as string, jwt };
  };
  const parent = await mkUser(familyTenantId, "PARENT", "f2-parent");
  const coParent = await mkUser(familyTenantId, "PARENT", "f2-coparent");
  const stranger = await mkUser(familyTenantId, "PARENT", "f2-stranger");
  const learnerUserRow = await mkUser(familyTenantId, "LEARNER", "f2-kid");
  const schoolAdmin = await mkUser(schoolTenantId, "SCHOOL_ADMIN", "f2-school-admin");
  const teacher = await mkUser(schoolTenantId, "TEACHER", "f2-teacher");
  const foreignAdmin = await mkUser(otherTenantId, "DISTRICT_ADMIN", "f2-foreign-admin");
  const reviewer = await mkUser(platformTenantId, "PLATFORM_ADMIN", "f2-reviewer");
  const name = uniq("Continuity Kid");
  const [learner] = await db
    .insert(learners)
    .values({
      tenantId: familyTenantId,
      userId: learnerUserRow.id,
      parentId: parent.id,
      name,
      dateOfBirth: "2015-04-05",
      curriculumFramework: opts.learnerFramework === undefined ? "Common Core" : opts.learnerFramework,
    } as any)
    .returning();
  const learnerUser = { ...learnerUserRow, jwt: await tokenFor({ sub: learnerUserRow.id, tenantId: familyTenantId, role: "LEARNER", learnerId: learner.id }) };
  await db.insert(learnerParents).values({
    tenantId: familyTenantId,
    learnerId: learner.id,
    userId: parent.id,
    isPrimary: true,
    source: "primary_parent",
    status: "ACTIVE",
    acceptedAt: new Date(),
  } as any);
  if (opts.coParentSeat) {
    await db.insert(learnerParents).values({
      tenantId: familyTenantId,
      learnerId: learner.id,
      userId: coParent.id,
      isPrimary: false,
      source: "family_invitation",
      status: "ACCEPTED",
      acceptedAt: new Date(),
      invitedBy: parent.id,
    } as any);
  }
  const [school] = await db.insert(schools).values({ tenantId: schoolTenantId, name: uniq("F2 School") } as any).returning();
  return {
    familyTenantId,
    schoolTenantId,
    otherTenantId,
    platformTenantId,
    schoolId: school.id,
    parent,
    coParent,
    stranger,
    learnerUser,
    schoolAdmin,
    teacher,
    foreignAdmin,
    reviewer,
    learner: { id: learner.id, name },
    mkUser,
  };
}

function call(app: any, method: string, url: string, jwt: string | null, payload?: unknown) {
  return app.inject({
    method,
    url,
    headers: jwt ? { authorization: `Bearer ${jwt}` } : {},
    ...(payload !== undefined ? { payload } : {}),
  });
}

async function draft(app: any, jwt: string, body: Record<string, unknown>, expect = 201) {
  const res = await call(app, "POST", `${BASE}/transitions`, jwt, body);
  assert.equal(res.statusCode, expect, res.body);
  return res.json();
}
async function preview(app: any, jwt: string, id: string, expectedVersion: number, expect = 200) {
  const res = await call(app, "POST", `${BASE}/transitions/${id}/preview`, jwt, { expectedVersion });
  assert.equal(res.statusCode, expect, res.body);
  return res.json();
}
async function decide(
  app: any,
  jwt: string,
  id: string,
  body: Record<string, unknown>,
  expect = 200,
) {
  const res = await call(app, "POST", `${BASE}/transitions/${id}/decisions`, jwt, body);
  assert.equal(res.statusCode, expect, res.body);
  return res.json();
}
async function commit(app: any, jwt: string, id: string, expectedVersion: number, expect = 202) {
  const res = await call(app, "POST", `${BASE}/transitions/${id}/commit`, jwt, { expectedVersion });
  assert.equal(res.statusCode, expect, res.body);
  return res.json();
}

/** drafted → previewed → (parent approves) → (admin approves) → authorized; returns the authorized row. */
async function authorizeLink(app: any, w: World, options: { kind?: "school_change"; destinationSchoolId?: string | null } = {}) {
  const d = await draft(app, w.parent.jwt, {
    idempotencyKey: uniq("link"),
    kind: "family_to_school_link",
    learnerId: w.learner.id,
    destinationTenantId: w.schoolTenantId,
    destinationSchoolId: w.schoolId,
    request: { scope: ["progress_summary", "mastery_estimates"], staffUserIds: [w.teacher.id] },
    ...options,
  });
  const p = await preview(app, w.parent.jwt, d.transition.id, d.transition.version);
  const a1 = await decide(app, w.parent.jwt, d.transition.id, {
    expectedVersion: p.transition.version,
    party: "source_guardian",
    decision: "approve",
    previewVersion: p.previewVersion,
    verification: { method: "jwt" },
  });
  assert.equal(a1.transition.status, "awaiting_decisions");
  const a2 = await decide(app, w.schoolAdmin.jwt, d.transition.id, {
    expectedVersion: a1.transition.version,
    party: "destination_admin",
    decision: "approve",
    previewVersion: p.previewVersion,
    verification: { method: "jwt" },
  });
  assert.equal(a2.transition.status, "authorized");
  return { transition: a2.transition, preview: p.preview };
}

async function tableRows(db: any, table: any, where: any) {
  return db.select().from(table).where(where);
}

// ───────────────────────────────────────────────────────────────────────────

test("F2-B1 family learner joins a school programme and later exits", { skip: SKIP }, async () => {
  const { app, db, transport } = await bootstrap();
  const { eq, and } = await import("drizzle-orm");
  const { learners, learnerRecordLinks, learnerAccessGrants, accessGrantPermissions, adaptiveEventOutbox, auditEvents } = await import("@aivo/db");
  const w = await seedWorld(db);

  const savedEnv = { id: process.env.IDENTITY_SVC_URL, rec: process.env.RECOMMENDATION_SVC_URL };
  delete process.env.IDENTITY_SVC_URL;
  delete process.env.RECOMMENDATION_SVC_URL;
  let authorized: any;
  try {
    const { transition: t2, preview: pv } = await authorizeLink(app, w);
    authorized = t2;
  // The preview is computed from the rows, never guessed.
  assert.deepEqual(pv.willLink, ["progress_summary", "mastery_estimates"]);
  assert.ok(pv.staysPrivate.includes("conversations"), "conversations is always private");
  assert.ok(pv.staysPrivate.includes("iep_documents"), "unrequested scopes stay private");
  assert.deepEqual(pv.willGrant, [{ userId: w.teacher.id, relationship: "district_teacher" }]);
  assert.equal(pv.reassessmentRouted, true, "Common Core → IB-PYP must route a reassessment");
  assert.ok(pv.requiresReview.includes("reassessment"));
  assert.ok(pv.evidence.incompatible.includes("mastery_estimates"));
  assert.ok(pv.unavailable.includes("external_school"), "affiliation has no service path ⇒ unavailable, never faked");
  assert.ok(pv.unavailable.includes("reassessment_routing"), "rebaseline has no service path ⇒ unavailable, never faked");
  } finally {
    if (savedEnv.id !== undefined) process.env.IDENTITY_SVC_URL = savedEnv.id;
    if (savedEnv.rec !== undefined) process.env.RECOMMENDATION_SVC_URL = savedEnv.rec;
  }

  // Commit by the admin who approved.
  const c = await commit(app, w.schoolAdmin.jwt, authorized.id, authorized.version);
  assert.equal(c.transition.status, "committed", JSON.stringify(c));
  const byKind = Object.fromEntries(c.receipts.map((r: any) => [r.effectKind, r]));
  assert.equal(byKind.record_link_created.outcome, "applied");
  assert.equal(byKind.access_grant_created.outcome, "applied");
  assert.equal(byKind.affiliation_updated.outcome, "not_compensable");
  assert.equal(byKind.affiliation_updated.detail.status, "unavailable");
  assert.equal(byKind.reassessment_routed.outcome, "not_compensable");
  assert.equal(byKind.reassessment_routed.detail.status, "unavailable");
  assert.ok(transport.calls.some((x) => x.method === "updateAffiliation" && x.input.learnerId === w.learner.id));
  assert.ok(transport.calls.some((x) => x.method === "routeReassessment" && x.input.learnerId === w.learner.id));

  // Scoped link, scoped grant with default permissions — and still ONE learner row.
  const links = await tableRows(db, learnerRecordLinks, eq(learnerRecordLinks.learnerId, w.learner.id));
  assert.equal(links.length, 1);
  assert.equal(links[0].status, "active");
  assert.equal(links[0].linkedTenantId, w.schoolTenantId);
  assert.equal(links[0].tenantId, w.familyTenantId, "custody stays with the family tenant");
  assert.deepEqual(links[0].scope, ["progress_summary", "mastery_estimates"]);
  assert.equal(links[0].sourceTransitionId, authorized.id);
  const grants = await tableRows(db, learnerAccessGrants, and(eq(learnerAccessGrants.learnerId, w.learner.id), eq(learnerAccessGrants.userId, w.teacher.id)));
  assert.equal(grants.length, 1);
  assert.equal(grants[0].status, "ACCEPTED");
  assert.equal(grants[0].relationship, "district_teacher");
  assert.equal(grants[0].invitationSource, "district");
  assert.equal(grants[0].grantedBy, w.schoolAdmin.id, "the approving admin issues the grant");
  const perms = await tableRows(db, accessGrantPermissions, eq(accessGrantPermissions.grantId, grants[0].id));
  const { defaultPermissionsForRelationship } = await import("@aivo/security");
  assert.deepEqual(
    perms.map((x: any) => x.permissionKey).sort(),
    [...defaultPermissionsForRelationship("district_teacher")].sort(),
    "permission rows mirror the catalogue defaults for the relationship (teacher reads resolve on the grant row itself)",
  );
  const learnerRows = await tableRows(db, learners, eq(learners.name, w.learner.name));
  assert.equal(learnerRows.length, 1, "no second learner row");
  assert.equal(learnerRows[0].parentId, w.parent.id, "authority untouched");
  assert.equal(learnerRows[0].schoolId, null, "family-svc never writes learners.school_id");

  // No cross-tenant exposure: an unrelated tenant admin learns nothing.
  const foreignLinks = await call(app, "GET", `${BASE}/links?learnerId=${w.learner.id}`, w.foreignAdmin.jwt);
  assert.equal(foreignLinks.statusCode, 404, foreignLinks.body);
  const foreignGet = await call(app, "GET", `${BASE}/transitions/${authorized.id}`, w.foreignAdmin.jwt);
  assert.equal(foreignGet.statusCode, 404, foreignGet.body);
  const foreignList = await call(app, "GET", `${BASE}/transitions?learnerId=${w.learner.id}`, w.foreignAdmin.jwt);
  assert.equal(foreignList.statusCode, 404, foreignList.body);
  // The linked tenant's admin sees its own link only; the guardian sees everything.
  const schoolLinks = await call(app, "GET", `${BASE}/links?learnerId=${w.learner.id}`, w.schoolAdmin.jwt);
  assert.equal(schoolLinks.statusCode, 200, schoolLinks.body);
  assert.equal(schoolLinks.json().links.length, 1);
  assert.equal(schoolLinks.json().source.contract, "product-success/v1");
  const parentGet = await call(app, "GET", `${BASE}/transitions/${authorized.id}`, w.parent.jwt);
  assert.equal(parentGet.statusCode, 200);
  assert.equal(parentGet.json().receipts.length, 4);
  assert.equal(parentGet.json().decisions.length, 2);

  // ── exit: either side may end; the admin does here ───────────────────────
  const { getRealtimeBus } = await import("../src/realtime/bus.js");
  const bus = await getRealtimeBus();
  const events: any[] = [];
  const unsub = await bus.subscribe("learner_relationship.revoked", (p) => events.push(p));
  const userEvents: any[] = [];
  const unsubUser = await bus.subscribe(`learner_relationship.user.${w.teacher.id}`, (p) => userEvents.push(p));

  const exitRequest = { idempotencyKey: uniq("exit"), kind: "school_programme_exit", learnerId: w.learner.id };
  const ex = await draft(app, w.schoolAdmin.jwt, exitRequest);
  assert.equal(ex.transition.destinationTenantId, w.schoolTenantId, "the exit infers the single active link");
  const exp = await preview(app, w.schoolAdmin.jwt, ex.transition.id, ex.transition.version);
  assert.deepEqual(exp.preview.willEnd, [links[0].id]);
  assert.deepEqual(exp.preview.willRevoke, [grants[0].id]);
  const exd = await decide(app, w.schoolAdmin.jwt, ex.transition.id, {
    expectedVersion: exp.transition.version,
    party: "destination_admin",
    decision: "approve",
    previewVersion: exp.previewVersion,
    verification: { method: "jwt" },
  });
  assert.equal(exd.transition.status, "authorized", "guardian OR admin suffices for an exit");
  const exc = await commit(app, w.schoolAdmin.jwt, ex.transition.id, exd.transition.version);
  assert.equal(exc.transition.status, "committed", JSON.stringify(exc));
  const retryExit = await call(app, "POST", `${BASE}/transitions`, w.schoolAdmin.jwt, exitRequest);
  assert.equal(retryExit.statusCode, 200);
  assert.equal(retryExit.headers["cache-control"], "private, no-store");
  assert.equal(retryExit.json().transition.id, ex.transition.id);
  assert.equal(retryExit.json().transition.status, "committed");
  assert.equal(retryExit.json().decisions.length, 1);
  assert.deepEqual(retryExit.json().receipts, exc.receipts);
  const exKinds = exc.receipts.map((r: any) => `${r.effectKind}:${r.outcome}`);
  assert.ok(exKinds.includes("record_link_ended:applied"), exKinds.join(","));
  assert.ok(exKinds.includes("access_grant_revoked:applied"), exKinds.join(","));
  assert.ok(exKinds.includes("realtime_reauthorized:applied"), exKinds.join(","));

  for (let i = 0; i < 40 && events.length === 0; i++) await new Promise((r) => setTimeout(r, 25));
  await unsub();
  await unsubUser();
  assert.equal(events.length, 1, "revocation fans out on learner_relationship.revoked");
  assert.equal(events[0].memberId, grants[0].id);
  assert.equal(events[0].userId, w.teacher.id);
  assert.equal(userEvents.length, 1, "per-user subject fan-out");
  const [grantAfter] = await tableRows(db, learnerAccessGrants, eq(learnerAccessGrants.id, grants[0].id));
  assert.equal(grantAfter.status, "REVOKED");
  assert.equal(grantAfter.revokedBy, w.schoolAdmin.id);
  const outbox = await tableRows(db, adaptiveEventOutbox, eq(adaptiveEventOutbox.aggregateId, grants[0].id));
  assert.ok(outbox.some((o: any) => o.eventType === "relationship.revoked" && o.audience === "assessment-svc"), "durable outbox mirror enqueued");
  const [linkAfter] = await tableRows(db, learnerRecordLinks, eq(learnerRecordLinks.id, links[0].id));
  assert.equal(linkAfter.status, "ended");
  assert.equal(linkAfter.endedTransitionId, ex.transition.id);
  assert.ok(linkAfter.endedAt);

  // Permitted history stays readable for both sides after the exit.
  const schoolAfter = await call(app, "GET", `${BASE}/links?learnerId=${w.learner.id}`, w.schoolAdmin.jwt);
  assert.equal(schoolAfter.statusCode, 200);
  assert.equal(schoolAfter.json().links[0].status, "ended");
  assert.deepEqual(schoolAfter.json().links[0].scope, ["progress_summary", "mastery_estimates"]);
  const parentAfter = await call(app, "GET", `${BASE}/transitions?learnerId=${w.learner.id}`, w.parent.jwt);
  assert.equal(parentAfter.statusCode, 200);
  assert.equal(parentAfter.json().transitions.length, 2);
  const stillOne = await tableRows(db, learners, eq(learners.name, w.learner.name));
  assert.equal(stillOne.length, 1);

  // Every mutation audited with the contract's event names.
  const audits = await db.select({ eventType: auditEvents.eventType }).from(auditEvents).where(eq(auditEvents.resourceId, authorized.id));
  const names = new Set(audits.map((a: any) => a.eventType));
  for (const e of ["CONTINUITY_TRANSITION_DRAFTED", "CONTINUITY_TRANSITION_PREVIEWED", "CONTINUITY_TRANSITION_DECIDED", "CONTINUITY_TRANSITION_AUTHORIZED", "CONTINUITY_TRANSITION_COMMITTED"]) {
    assert.ok(names.has(e), `audit ${e} missing: ${[...names].join(",")}`);
  }
  const linkAudits = await db.select({ eventType: auditEvents.eventType }).from(auditEvents).where(eq(auditEvents.resourceId, links[0].id));
  const linkNames = linkAudits.map((a: any) => a.eventType);
  assert.ok(linkNames.includes("RECORD_LINK_CREATED") && linkNames.includes("RECORD_LINK_ENDED"), linkNames.join(","));
});

test("F2-B2 refusals: learner, stranger parent, foreign admin, wrong guardian, unauthenticated", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const w = await seedWorld(db, { coParentSeat: true });
  const body = {
    idempotencyKey: uniq("refuse"),
    kind: "family_to_school_link",
    learnerId: w.learner.id,
    destinationTenantId: w.schoolTenantId,
    request: { scope: ["progress_summary"] },
  };
  // 401
  const anon = await call(app, "POST", `${BASE}/transitions`, null, body);
  assert.equal(anon.statusCode, 401);
  // the learner themself
  const asLearner = await call(app, "POST", `${BASE}/transitions`, w.learnerUser.jwt, body);
  assert.equal(asLearner.statusCode, 403, asLearner.body);
  assert.equal(asLearner.json().error.code, "FORBIDDEN");
  // a stranger parent in the same tenant
  const asStranger = await call(app, "POST", `${BASE}/transitions`, w.stranger.jwt, body);
  assert.equal(asStranger.statusCode, 403, asStranger.body);
  // a foreign tenant admin never learns the learner exists
  const asForeign = await call(app, "POST", `${BASE}/transitions`, w.foreignAdmin.jwt, body);
  assert.equal(asForeign.statusCode, 404, asForeign.body);
  assert.equal(asForeign.json().error.code, "NOT_FOUND");
  // an admin may not name a foreign tenant as the destination
  const foreignDest = await call(app, "POST", `${BASE}/transitions`, w.schoolAdmin.jwt, { ...body, idempotencyKey: uniq("x"), destinationTenantId: w.otherTenantId });
  assert.equal(foreignDest.statusCode, 404, foreignDest.body);
  // `conversations` is never linkable
  const conv = await call(app, "POST", `${BASE}/transitions`, w.parent.jwt, { ...body, idempotencyKey: uniq("c"), request: { scope: ["conversations"] } });
  assert.equal(conv.statusCode, 409, conv.body);
  assert.equal(conv.json().error.code, "SCOPE_NOT_ALLOWED");

  // Wrong guardian cannot approve.
  const d = await draft(app, w.parent.jwt, body);
  const p = await preview(app, w.parent.jwt, d.transition.id, d.transition.version);
  const decision = { expectedVersion: p.transition.version, party: "source_guardian", decision: "approve", previewVersion: p.previewVersion, verification: { method: "jwt" } };
  const strangerVote = await call(app, "POST", `${BASE}/transitions/${d.transition.id}/decisions`, w.stranger.jwt, decision);
  assert.equal(strangerVote.statusCode, 403, strangerVote.body);
  const coParentVote = await call(app, "POST", `${BASE}/transitions/${d.transition.id}/decisions`, w.coParent.jwt, decision);
  assert.equal(coParentVote.statusCode, 403, coParentVote.body);
  assert.equal(coParentVote.json().error.code, "FORBIDDEN");
  // A party the kind does not require is a typed conflict, even for a real party.
  const notRequired = await call(app, "POST", `${BASE}/transitions/${d.transition.id}/decisions`, w.coParent.jwt, { ...decision, party: "second_guardian" });
  assert.equal(notRequired.statusCode, 409, notRequired.body);
  assert.equal(notRequired.json().error.code, "PARTY_NOT_REQUIRED");
  // The admin cannot vote as the guardian, and the foreign admin cannot see the row.
  const adminAsGuardian = await call(app, "POST", `${BASE}/transitions/${d.transition.id}/decisions`, w.schoolAdmin.jwt, decision);
  assert.equal(adminAsGuardian.statusCode, 403, adminAsGuardian.body);
  const foreignVote = await call(app, "POST", `${BASE}/transitions/${d.transition.id}/decisions`, w.foreignAdmin.jwt, { ...decision, party: "destination_admin" });
  assert.equal(foreignVote.statusCode, 404, foreignVote.body);
  const learnerGet = await call(app, "GET", `${BASE}/transitions/${d.transition.id}`, w.learnerUser.jwt);
  assert.equal(learnerGet.statusCode, 403, learnerGet.body);
  const anonGet = await call(app, "GET", `${BASE}/transitions/${d.transition.id}`, null);
  assert.equal(anonGet.statusCode, 401);
  // Only a platform reviewer opens a recovery / duplicate review.
  const recovery = await call(app, "POST", `${BASE}/transitions`, w.parent.jwt, { idempotencyKey: uniq("r"), kind: "account_manager_recovery", learnerId: w.learner.id, request: { newManagerUserId: w.coParent.id } });
  assert.equal(recovery.statusCode, 403, recovery.body);
  const discover = await call(app, "POST", `${BASE}/duplicates/discover`, w.stranger.jwt, { learnerId: w.learner.id, signals: { nameHash: sha("x") } });
  assert.equal(discover.statusCode, 403, discover.body);
  // Nothing was authorized by any of this.
  const state = await call(app, "GET", `${BASE}/transitions/${d.transition.id}`, w.parent.jwt);
  assert.equal(state.json().transition.status, "previewed");
  assert.equal(state.json().decisions.length, 0);
});

test("F2-B8 inbox authority, pending decisions, history, and idempotent admin notifications", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { eq } = await import("drizzle-orm");
  const { notificationTasks, users } = await import("@aivo/db");
  const w = await seedWorld(db);
  const secondAdmin = await w.mkUser(w.schoolTenantId, "DISTRICT_ADMIN", "f2-second-school-admin");
  const d = await draft(app, w.parent.jwt, {
    idempotencyKey: uniq("inbox"),
    kind: "family_to_school_link",
    learnerId: w.learner.id,
    destinationTenantId: w.schoolTenantId,
    request: { scope: ["progress_summary"] },
  });
  const p = await preview(app, w.parent.jwt, d.transition.id, d.transition.version);

  const inbox = await call(app, "GET", `${BASE}/inbox?status=previewed&kind=family_to_school_link&limit=1`, w.schoolAdmin.jwt);
  assert.equal(inbox.statusCode, 200, inbox.body);
  assert.equal(inbox.json().transitions.length, 1);
  assert.equal(inbox.json().transitions[0].transition.id, d.transition.id);
  assert.deepEqual(inbox.json().transitions[0].pendingDecision, { party: "destination_admin", role: "SCHOOL_ADMIN" });
  assert.equal(inbox.json().transitions[0].requestedAt, inbox.json().transitions[0].transition.createdAt);

  const tasks = await db
    .select()
    .from(notificationTasks)
    .where(eq(notificationTasks.learnerId, w.learner.id));
  assert.equal(tasks.length, 2);
  assert.deepEqual(
    new Set(tasks.map((task: any) => task.audienceUserId)),
    new Set([w.schoolAdmin.id, secondAdmin.id]),
  );
  for (const task of tasks) {
    assert.equal(task.kind, "continuity_decision_required");
    assert.equal(task.deepLink, `${BASE.replace("/api/family/continuity", "/admin/continuity")}/${d.transition.id}`);
    assert.equal(task.dedupeKey, `continuity:${d.transition.id}:v${p.previewVersion}:${task.audienceUserId}`);
    assert.doesNotMatch(`${task.title} ${task.body}`, new RegExp(w.learner.name));
    assert.match(task.body, /family has requested a school link/i);
  }

  const guardianDecision = await decide(app, w.parent.jwt, d.transition.id, {
    expectedVersion: p.transition.version,
    party: "source_guardian",
    decision: "approve",
    previewVersion: p.previewVersion,
    verification: { method: "jwt" },
  });
  const afterFirstDecision = await db
    .select()
    .from(notificationTasks)
    .where(eq(notificationTasks.learnerId, w.learner.id));
  assert.equal(afterFirstDecision.length, 2, "the same preview version does not fan out duplicate tasks");
  const pendingAgain = await call(app, "GET", `${BASE}/inbox`, w.schoolAdmin.jwt);
  assert.equal(pendingAgain.statusCode, 200);
  assert.equal(pendingAgain.json().transitions.length, 1);

  const authorized = await decide(app, w.schoolAdmin.jwt, d.transition.id, {
    expectedVersion: guardianDecision.transition.version,
    party: "destination_admin",
    decision: "approve",
    previewVersion: p.previewVersion,
    verification: { method: "jwt" },
  });
  assert.equal(authorized.transition.status, "authorized");
  const history = await call(app, "GET", `${BASE}/inbox?status=authorized`, w.schoolAdmin.jwt);
  assert.equal(history.statusCode, 200);
  assert.equal(history.json().transitions.length, 1);
  assert.equal(history.json().transitions[0].pendingDecision, null);

  const rejectedWorld = await seedWorld(db);
  const rejectedDraft = await draft(app, rejectedWorld.parent.jwt, {
    idempotencyKey: uniq("inbox-rejected"),
    kind: "family_to_school_link",
    learnerId: rejectedWorld.learner.id,
    destinationTenantId: rejectedWorld.schoolTenantId,
    request: { scope: ["progress_summary"] },
  });
  const rejectedPreview = await preview(app, rejectedWorld.parent.jwt, rejectedDraft.transition.id, rejectedDraft.transition.version);
  const rejected = await decide(app, rejectedWorld.schoolAdmin.jwt, rejectedDraft.transition.id, {
    expectedVersion: rejectedPreview.transition.version,
    party: "destination_admin",
    decision: "reject",
    previewVersion: rejectedPreview.previewVersion,
    verification: { method: "jwt" },
  });
  assert.equal(rejected.transition.status, "cancelled");
  const cancelledHistory = await call(app, "GET", `${BASE}/inbox?status=cancelled`, rejectedWorld.schoolAdmin.jwt);
  assert.equal(cancelledHistory.statusCode, 200, cancelledHistory.body);
  const rejectedHistoryRow = cancelledHistory.json().transitions.find(
    (row: any) => row.transition.id === rejectedDraft.transition.id,
  );
  assert.ok(rejectedHistoryRow);
  assert.equal(rejectedHistoryRow.pendingDecision, null);

  const foreign = await call(app, "GET", `${BASE}/inbox`, w.foreignAdmin.jwt);
  assert.equal(foreign.statusCode, 200);
  assert.deepEqual(foreign.json().transitions, [], "another tenant's rows are not exposed");
  const teacher = await call(app, "GET", `${BASE}/inbox`, w.teacher.jwt);
  assert.equal(teacher.statusCode, 403);
  assert.equal(teacher.json().error.code, "FORBIDDEN");

  const emptyWorld = await seedWorld(db);
  const empty = await call(app, "GET", `${BASE}/inbox`, emptyWorld.schoolAdmin.jwt);
  assert.equal(empty.statusCode, 200);
  assert.deepEqual(empty.json().transitions, []);

  const revokedWorld = await seedWorld(db);
  const revokedDraft = await draft(app, revokedWorld.parent.jwt, {
    idempotencyKey: uniq("inbox-revoked"),
    kind: "family_to_school_link",
    learnerId: revokedWorld.learner.id,
    destinationTenantId: revokedWorld.schoolTenantId,
    request: { scope: ["progress_summary"] },
  });
  await preview(app, revokedWorld.parent.jwt, revokedDraft.transition.id, revokedDraft.transition.version);
  await db.update(users).set({ role: "TEACHER" }).where(eq(users.id, revokedWorld.schoolAdmin.id));
  const revoked = await call(app, "GET", `${BASE}/inbox`, revokedWorld.schoolAdmin.jwt);
  assert.equal(revoked.statusCode, 403);
  assert.equal(revoked.json().error.code, "FORBIDDEN");

  const platformWorld = await seedWorld(db);
  const recovery = await draft(app, platformWorld.reviewer.jwt, {
    idempotencyKey: uniq("platform-inbox"),
    kind: "account_manager_recovery",
    learnerId: platformWorld.learner.id,
    request: { newManagerUserId: platformWorld.coParent.id },
  });
  await preview(app, platformWorld.reviewer.jwt, recovery.transition.id, recovery.transition.version);
  const platformInbox = await call(app, "GET", `${BASE}/inbox`, platformWorld.reviewer.jwt);
  assert.equal(platformInbox.statusCode, 200, platformInbox.body);
  const recoveryTransition = platformInbox.json().transitions.find(
    (row: any) => row.transition.id === recovery.transition.id,
  );
  assert.ok(recoveryTransition);
  assert.deepEqual(recoveryTransition.pendingDecision, { party: "platform_reviewer", role: "PLATFORM_ADMIN" });
});

test("F2-B3 revoked permission mid-flight: removed admin assignment and lost parent_id are refused", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { eq } = await import("drizzle-orm");
  const { users, learners, learnerRecordLinks } = await import("@aivo/db");
  // (a) the admin's assignment is removed between preview and decision
  const w1 = await seedWorld(db);
  const d = await draft(app, w1.parent.jwt, {
    idempotencyKey: uniq("b3a"),
    kind: "family_to_school_link",
    learnerId: w1.learner.id,
    destinationTenantId: w1.schoolTenantId,
    request: { scope: ["progress_summary"] },
  });
  const p = await preview(app, w1.parent.jwt, d.transition.id, d.transition.version);
  const a1 = await decide(app, w1.parent.jwt, d.transition.id, { expectedVersion: p.transition.version, party: "source_guardian", decision: "approve", previewVersion: p.previewVersion });
  await db.update(users).set({ role: "TEACHER" }).where(eq(users.id, w1.schoolAdmin.id));
  const removed = await call(app, "POST", `${BASE}/transitions/${d.transition.id}/decisions`, w1.schoolAdmin.jwt, { expectedVersion: a1.transition.version, party: "destination_admin", decision: "approve", previewVersion: p.previewVersion });
  assert.equal(removed.statusCode, 403, removed.body);
  assert.equal(removed.json().error.code, "FORBIDDEN");
  const s1 = await call(app, "GET", `${BASE}/transitions/${d.transition.id}`, w1.parent.jwt);
  assert.equal(s1.json().transition.status, "awaiting_decisions", "the JWT role is a hint; the live assignment decides");

  // (b) the source guardian loses parent_id after authorizing; the commit is refused
  const w2 = await seedWorld(db);
  const { transition } = await authorizeLink(app, w2);
  const newParent = await w2.mkUser(w2.familyTenantId, "PARENT", "f2-new-parent");
  await db.update(learners).set({ parentId: newParent.id }).where(eq(learners.id, w2.learner.id));
  const c = await call(app, "POST", `${BASE}/transitions/${transition.id}/commit`, w2.schoolAdmin.jwt, { expectedVersion: transition.version });
  assert.equal(c.statusCode, 409, c.body);
  assert.equal(c.json().error.code, "AUTHORITY_REVOKED");
  const s2 = await call(app, "GET", `${BASE}/transitions/${transition.id}`, w2.schoolAdmin.jwt);
  assert.equal(s2.json().transition.status, "cancelled");
  assert.match(String(s2.json().transition.cancelReason), /authority_revoked:source_guardian/);
  const links = await tableRows(db, learnerRecordLinks, eq(learnerRecordLinks.learnerId, w2.learner.id));
  assert.equal(links.length, 0, "nothing was linked");
  // the old guardian is no longer a party at all
  const oldParent = await call(app, "GET", `${BASE}/transitions/${transition.id}`, w2.parent.jwt);
  assert.equal(oldParent.statusCode, 403, oldParent.body);
});

test("F2-B4 partial failure: payer transport fails ⇒ failed; re-commit resumes and finishes exactly once", { skip: SKIP }, async () => {
  const { app, db, transport } = await bootstrap();
  const { eq } = await import("drizzle-orm");
  const { learnerPlanAssignments, learnerContinuityReceipts, learners } = await import("@aivo/db");
  const w = await seedWorld(db);
  await db.insert(learnerPlanAssignments).values({ learnerId: w.learner.id, accountOwnerId: w.parent.id, tenantId: w.familyTenantId, planId: "pro", planVersion: "v1", status: "active", sponsorshipType: "consumer" } as any);

  const d = await draft(app, w.parent.jwt, {
    idempotencyKey: uniq("payer"),
    kind: "payer_change",
    learnerId: w.learner.id,
    destinationTenantId: w.schoolTenantId,
    request: { toProviderOwnership: "sponsor:district" },
  });
  const p = await preview(app, w.parent.jwt, d.transition.id, d.transition.version);
  assert.deepEqual(p.preview.willTransfer, ["payer"]);
  assert.deepEqual(p.preview.willLink, []);
  const a1 = await decide(app, w.parent.jwt, d.transition.id, { expectedVersion: p.transition.version, party: "source_guardian", decision: "approve", previewVersion: p.previewVersion });
  const a2 = await decide(app, w.schoolAdmin.jwt, d.transition.id, { expectedVersion: a1.transition.version, party: "destination_admin", decision: "approve", previewVersion: p.previewVersion });
  assert.equal(a2.transition.status, "authorized", "a sponsor payer change needs the sponsoring admin too");

  const before = transport.calls.filter((c) => c.method === "payerTransition").length;
  transport.nextPayer = async () => ({ ok: false, status: "failed", error: "http_503", retryable: true, detail: { httpStatus: 503 } });
  const c1 = await commit(app, w.parent.jwt, d.transition.id, a2.transition.version);
  assert.equal(c1.transition.status, "failed", JSON.stringify(c1));
  assert.match(String(c1.transition.lastError), /plan_assignment_transitioned/);
  assert.equal(c1.receipts.length, 1);
  assert.equal(c1.receipts[0].effectKind, "plan_assignment_transitioned");
  assert.equal(c1.receipts[0].outcome, "failed");
  const stored1 = await tableRows(db, learnerContinuityReceipts, eq(learnerContinuityReceipts.transitionId, d.transition.id));
  assert.equal(stored1.length, 1);
  assert.equal(stored1[0].outcome, "failed");
  assert.equal(stored1[0].effectKey, `${d.transition.id}:plan_assignment_transitioned:${w.learner.id}`);

  // A stale re-commit is refused; the resumed one finishes exactly once.
  const stale = await call(app, "POST", `${BASE}/transitions/${d.transition.id}/commit`, w.parent.jwt, { expectedVersion: a2.transition.version });
  assert.equal(stale.statusCode, 409, stale.body);
  assert.equal(stale.json().error.code, "STALE_VERSION");
  transport.nextPayer = async () => ({ ok: true, detail: { httpStatus: 200, learnerSubscriptionId: "sub-1" } });
  const c2 = await commit(app, w.parent.jwt, d.transition.id, c1.transition.version);
  assert.equal(c2.transition.status, "committed", JSON.stringify(c2));
  assert.equal(c2.receipts.length, 1);
  assert.equal(c2.receipts[0].outcome, "applied");
  assert.equal(c2.receipts[0].detail.attempts, 2);
  assert.equal(transport.calls.filter((c) => c.method === "payerTransition").length - before, 2, "one failed + one successful external call");
  const stored2 = await tableRows(db, learnerContinuityReceipts, eq(learnerContinuityReceipts.transitionId, d.transition.id));
  assert.equal(stored2.length, 1, "the failed receipt was resumed in place, not duplicated");
  assert.equal(stored2[0].outcome, "applied");
  // A third commit after `committed` is an illegal transition and runs nothing.
  const c3 = await call(app, "POST", `${BASE}/transitions/${d.transition.id}/commit`, w.parent.jwt, { expectedVersion: c2.transition.version });
  assert.equal(c3.statusCode, 409, c3.body);
  assert.equal(c3.json().error.code, "ILLEGAL_TRANSITION");
  assert.equal(transport.calls.filter((c) => c.method === "payerTransition").length - before, 2);
  const [learnerRow] = await tableRows(db, learners, eq(learners.id, w.learner.id));
  assert.equal(learnerRow.parentId, w.parent.id, "a payer change never changes authority");
});

test("F2-B5 restart/idempotency: same idempotencyKey replays; a concurrent second transition is TRANSITION_IN_FLIGHT", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const w = await seedWorld(db);
  const key = uniq("replay");
  const body = { idempotencyKey: key, kind: "family_to_school_link", learnerId: w.learner.id, destinationTenantId: w.schoolTenantId, request: { scope: ["progress_summary"] } };
  const first = await call(app, "POST", `${BASE}/transitions`, w.parent.jwt, body);
  assert.equal(first.statusCode, 201, first.body);
  assert.equal(first.json().replayed, false);
  const replay = await call(app, "POST", `${BASE}/transitions`, w.parent.jwt, body);
  assert.equal(replay.statusCode, 200, replay.body);
  assert.equal(replay.json().replayed, true);
  assert.equal(replay.json().transition.id, first.json().transition.id);
  // A key reused across siblings, edited fields, or transition kinds must
  // never cause the client to open a different saved request.
  const { learners } = await import("@aivo/db");
  const siblingUser = await w.mkUser(w.familyTenantId, "LEARNER", "second learner");
  const [sibling] = await db.insert(learners).values({
    tenantId: w.familyTenantId, userId: siblingUser.id, parentId: w.parent.id,
    name: uniq("Continuity sibling"), dateOfBirth: "2016-08-05",
  }).returning({ id: learners.id });
  for (const changed of [
    { learnerId: sibling.id },
    { kind: "school_programme_exit" },
    { destinationTenantId: w.otherTenantId },
    { destinationSchoolId: w.schoolId },
    { request: { scope: ["profile_basics"] } },
    { request: { scope: ["progress_summary"], staffUserIds: [w.teacher.id] } },
    { request: { scope: ["progress_summary"], programmeRef: "new programme" } },
  ]) {
    const mismatch = await call(app, "POST", `${BASE}/transitions`, w.parent.jwt, { ...body, ...changed });
    assert.equal(mismatch.statusCode, 409);
    assert.equal(mismatch.json().error.code, "IDEMPOTENCY_KEY_REUSED");
    assert.equal(mismatch.json().transition, undefined);
  }
  const sameScope = await call(app, "POST", `${BASE}/transitions`, w.parent.jwt, {
    ...body, request: { scope: ["progress_summary", "progress_summary"], staffUserIds: [] },
  });
  assert.equal(sameScope.statusCode, 200);
  assert.equal(sameScope.json().transition.id, first.json().transition.id);
  // Another requester cannot hijack the key.
  const hijack = await call(app, "POST", `${BASE}/transitions`, w.schoolAdmin.jwt, body);
  assert.equal(hijack.statusCode, 409, hijack.body);
  assert.equal(hijack.json().error.code, "IDEMPOTENCY_KEY_REUSED");
  // One in-flight transition per learner.
  const second = await call(app, "POST", `${BASE}/transitions`, w.parent.jwt, { ...body, idempotencyKey: uniq("second") });
  assert.equal(second.statusCode, 409, second.body);
  assert.equal(second.json().error.code, "TRANSITION_IN_FLIGHT");
  const simultaneous = await seedWorld(db);
  const same = { ...body, learnerId: simultaneous.learner.id, idempotencyKey: uniq("same") };
  const retries = await Promise.all([1, 2, 3].map(() =>
    call(app, "POST", `${BASE}/transitions`, simultaneous.parent.jwt, same)));
  assert.deepEqual(retries.map(r => r.statusCode).sort(), [200, 200, 201]);
  assert.equal(new Set(retries.map(r => r.json().transition.id)).size, 1);

  // Concurrent drafts on a fresh learner: exactly one wins.
  const w2 = await seedWorld(db);
  const race = await Promise.all(
    [1, 2, 3].map((i) =>
      call(app, "POST", `${BASE}/transitions`, w2.parent.jwt, { ...body, learnerId: w2.learner.id, idempotencyKey: uniq(`race-${i}`) }),
    ),
  );
  const codes = race.map((r) => r.statusCode).sort();
  assert.deepEqual(codes, [201, 409, 409], race.map((r) => r.body).join(" | "));
  // A former guardian must get the same refusal on a draft retry as on
  // the detail view, even though they originally opened the request.
  const { eq } = await import("drizzle-orm");
  await db.update(learners).set({ parentId: w.stranger.id }).where(eq(learners.id, w.learner.id));
  const afterTransfer = await call(app, "POST", `${BASE}/transitions`, w.parent.jwt, body);
  assert.equal(afterTransfer.statusCode, 403);
  assert.equal(afterTransfer.json().transition, undefined);
  // Cancelling the in-flight transition frees the learner for a new one.
  const winner = race.find((r) => r.statusCode === 201)!.json().transition;
  const cancelled = await call(app, "POST", `${BASE}/transitions/${winner.id}/cancel`, w2.parent.jwt, { expectedVersion: winner.version, reason: "changed my mind" });
  assert.equal(cancelled.statusCode, 200, cancelled.body);
  assert.equal(cancelled.json().transition.status, "cancelled");
  const again = await call(app, "POST", `${BASE}/transitions`, w2.parent.jwt, { ...body, learnerId: w2.learner.id, idempotencyKey: uniq("after-cancel") });
  assert.equal(again.statusCode, 201, again.body);
});

test("F2-B6 stale preview decision ⇒ STALE_PREVIEW; stale expectedVersion ⇒ STALE_VERSION", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const w = await seedWorld(db);
  const d = await draft(app, w.parent.jwt, { idempotencyKey: uniq("stale"), kind: "family_to_school_link", learnerId: w.learner.id, destinationTenantId: w.schoolTenantId, request: { scope: ["progress_summary"] } });
  // deciding before any preview is illegal
  const early = await call(app, "POST", `${BASE}/transitions/${d.transition.id}/decisions`, w.parent.jwt, { expectedVersion: d.transition.version, party: "source_guardian", decision: "approve", previewVersion: 0 });
  assert.equal(early.statusCode, 409, early.body);
  assert.equal(early.json().error.code, "ILLEGAL_TRANSITION");
  const p1 = await preview(app, w.parent.jwt, d.transition.id, d.transition.version);
  assert.equal(p1.previewVersion, 1);
  // stale expectedVersion on a preview
  const stalePreview = await call(app, "POST", `${BASE}/transitions/${d.transition.id}/preview`, w.parent.jwt, { expectedVersion: d.transition.version });
  assert.equal(stalePreview.statusCode, 409, stalePreview.body);
  assert.equal(stalePreview.json().error.code, "STALE_VERSION");
  const p2 = await preview(app, w.schoolAdmin.jwt, d.transition.id, p1.transition.version);
  assert.equal(p2.previewVersion, 2, "a newer preview bumps the version");
  // a decision citing the older preview is refused
  const stale = await call(app, "POST", `${BASE}/transitions/${d.transition.id}/decisions`, w.parent.jwt, { expectedVersion: p2.transition.version, party: "source_guardian", decision: "approve", previewVersion: 1 });
  assert.equal(stale.statusCode, 409, stale.body);
  assert.equal(stale.json().error.code, "STALE_PREVIEW");
  // a decision with a stale expectedVersion is refused
  const staleVersion = await call(app, "POST", `${BASE}/transitions/${d.transition.id}/decisions`, w.parent.jwt, { expectedVersion: p1.transition.version, party: "source_guardian", decision: "approve", previewVersion: 2 });
  assert.equal(staleVersion.statusCode, 409, staleVersion.body);
  assert.equal(staleVersion.json().error.code, "STALE_VERSION");
  // the current one is accepted exactly once
  const ok = await decide(app, w.parent.jwt, d.transition.id, { expectedVersion: p2.transition.version, party: "source_guardian", decision: "approve", previewVersion: 2 });
  assert.equal(ok.transition.status, "awaiting_decisions");
  // B16: an IDENTICAL re-send by the same actor is an idempotent replay (200,
  // replayed) — a retried request must not surface as a conflict; a
  // DIFFERENT decision colliding with the recorded one stays a typed conflict.
  const twice = await call(app, "POST", `${BASE}/transitions/${d.transition.id}/decisions`, w.parent.jwt, { expectedVersion: ok.transition.version, party: "source_guardian", decision: "approve", previewVersion: 2 });
  assert.equal(twice.statusCode, 200, twice.body);
  assert.equal(twice.json().replayed, true);
  assert.equal(twice.json().decisions.length, 1);
  const conflicting = await call(app, "POST", `${BASE}/transitions/${d.transition.id}/decisions`, w.parent.jwt, { expectedVersion: ok.transition.version, party: "source_guardian", decision: "reject", previewVersion: 2 });
  assert.equal(conflicting.statusCode, 409, conflicting.body);
  assert.equal(conflicting.json().error.code, "DECISION_ALREADY_RECORDED");
  // a newer preview after a decision invalidates it (the admin must see what the guardian approved)
  const p3 = await preview(app, w.schoolAdmin.jwt, d.transition.id, ok.transition.version);
  assert.equal(p3.previewVersion, 3);
  const s = await call(app, "GET", `${BASE}/transitions/${d.transition.id}`, w.parent.jwt);
  assert.equal(s.json().decisions.length, 0, "earlier decisions are invalidated by a newer preview");
  // stale cancel
  const staleCancel = await call(app, "POST", `${BASE}/transitions/${d.transition.id}/cancel`, w.parent.jwt, { expectedVersion: 1, reason: "x" });
  assert.equal(staleCancel.statusCode, 409, staleCancel.body);
  assert.equal(staleCancel.json().error.code, "STALE_VERSION");
});

test("F2-B7 ambiguous match + duplicate review ends in a link (never a merge); payer change leaves authority and history untouched", { skip: SKIP }, async () => {
  const { app, db, transport } = await bootstrap();
  const { eq, and, inArray } = await import("drizzle-orm");
  const { learners, learnerRecordLinks, learnerDuplicateCandidates, learnerAccessGrants, learnerParents, users } = await import("@aivo/db");
  const wA = await seedWorld(db, { learnerFramework: "Common Core" });
  // A second record of (plausibly) the same child in another family tenant: same name, same DOB.
  const wB = await seedWorld(db, { learnerFramework: "Common Core" });
  await db.update(learners).set({ name: wA.learner.name }).where(eq(learners.id, wB.learner.id));
  const nameHash = sha(wA.learner.name.trim().toLowerCase());
  const dobHash = sha("2015-04-05");

  // One matching signal is ambiguous for the reviewer…
  const amb = await call(app, "POST", `${BASE}/duplicates/discover`, wA.reviewer.jwt, { learnerId: wA.learner.id, signals: { nameHash } });
  assert.equal(amb.statusCode, 200, amb.body);
  assert.equal(amb.json().outcome, "ambiguous");
  assert.equal(amb.json().candidateId, undefined);
  // …and indistinguishable from "none" for the guardian (no other family's record is ever confirmed).
  const guardianAmb = await call(app, "POST", `${BASE}/duplicates/discover`, wA.parent.jwt, { learnerId: wA.learner.id, signals: { nameHash } });
  assert.equal(guardianAmb.statusCode, 200, guardianAmb.body);
  const guardianNone = await call(app, "POST", `${BASE}/duplicates/discover`, wA.parent.jwt, { learnerId: wA.learner.id, signals: { nameHash: sha("nobody-by-this-name") } });
  assert.equal(guardianNone.statusCode, 200);
  assert.deepEqual({ ...guardianAmb.json(), asOf: null }, { ...guardianNone.json(), asOf: null }, "none and ambiguous answer identically to a non-reviewer");
  assert.equal(guardianAmb.json().outcome, "none");
  for (const r of [amb, guardianAmb, guardianNone]) {
    assert.ok(!r.body.includes(wA.learner.name) && !r.body.includes(wB.parent.email), "raw values are never echoed");
  }
  // Raw values are refused as signals.
  const raw = await call(app, "POST", `${BASE}/duplicates/discover`, wA.reviewer.jwt, { learnerId: wA.learner.id, signals: { nameHash: wA.learner.name } });
  assert.equal(raw.statusCode, 400, raw.body);

  // Two matching signals ⇒ a candidate for review.
  const cand = await call(app, "POST", `${BASE}/duplicates/discover`, wA.reviewer.jwt, { learnerId: wA.learner.id, signals: { nameHash, dobHash } });
  assert.equal(cand.statusCode, 200, cand.body);
  assert.equal(cand.json().outcome, "candidate");
  const candidateId = cand.json().candidateId;
  assert.ok(candidateId);
  const [candRow] = await tableRows(db, learnerDuplicateCandidates, eq(learnerDuplicateCandidates.id, candidateId));
  assert.equal(candRow.status, "open");
  assert.equal(candRow.verificationLevel, "unverified");
  assert.ok(Array.isArray(candRow.signals) && candRow.signals.every((s: any) => typeof s.match === "boolean" && !("value" in s)), "signals are match flags, never values");

  // Only the reviewer resolves; the resolution opens a duplicate_review transition.
  const parentResolve = await call(app, "POST", `${BASE}/duplicates/${candidateId}/resolve`, wA.parent.jwt, { resolution: "link", reason: "same child" });
  assert.equal(parentResolve.statusCode, 403, parentResolve.body);
  const resolve = await call(app, "POST", `${BASE}/duplicates/${candidateId}/resolve`, wA.reviewer.jwt, { resolution: "link", reason: "same child, two households", scope: ["profile_basics", "progress_summary"] });
  assert.equal(resolve.statusCode, 200, resolve.body);
  const t = resolve.json().transition;
  assert.equal(t.kind, "duplicate_review");
  assert.equal(t.status, "previewed");
  assert.equal(resolve.json().candidate.resolvedTransitionId, t.id);
  assert.equal(resolve.json().candidate.status, "open", "linked only once every party has agreed and the commit ran");
  assert.deepEqual(t.requiredDecisions.map((r: any) => r.party).sort(), ["destination_guardian", "platform_reviewer", "source_guardian"]);

  // The pair key is id-sorted: the transition's learner is the "source"
  // record and the counterpart's guardian is the destination guardian.
  const sourceGuardian = t.learnerId === wA.learner.id ? wA.parent : wB.parent;
  const destinationGuardian = t.learnerId === wA.learner.id ? wB.parent : wA.parent;
  const r1 = await decide(app, wA.reviewer.jwt, t.id, { expectedVersion: t.version, party: "platform_reviewer", decision: "approve", previewVersion: t.previewVersion, verification: { method: "admin_review", ref: "ticket-1" } });
  const r2 = await decide(app, sourceGuardian.jwt, t.id, { expectedVersion: r1.transition.version, party: "source_guardian", decision: "approve", previewVersion: t.previewVersion });
  // The counterpart's guardian is the destination guardian — and may not vote as the source's.
  const wrong = await call(app, "POST", `${BASE}/transitions/${t.id}/decisions`, destinationGuardian.jwt, { expectedVersion: r2.transition.version, party: "source_guardian", decision: "approve", previewVersion: t.previewVersion });
  assert.equal(wrong.statusCode, 403, wrong.body);
  const r3 = await decide(app, destinationGuardian.jwt, t.id, { expectedVersion: r2.transition.version, party: "destination_guardian", decision: "approve", previewVersion: t.previewVersion });
  assert.equal(r3.transition.status, "authorized");
  const c = await commit(app, wA.reviewer.jwt, t.id, r3.transition.version);
  assert.equal(c.transition.status, "committed", JSON.stringify(c));
  assert.equal(c.receipts[0].effectKind, "duplicate_linked");
  assert.equal(c.receipts[0].outcome, "applied");
  assert.equal(c.receipts[0].detail.merged, false);

  // Both records kept; a scoped link each way; the candidate is `linked`.
  const both = await tableRows(db, learners, inArray(learners.id, [wA.learner.id, wB.learner.id]));
  assert.equal(both.length, 2, "never a merge");
  assert.equal(both.find((l: any) => l.id === wA.learner.id).parentId, wA.parent.id);
  assert.equal(both.find((l: any) => l.id === wB.learner.id).parentId, wB.parent.id);
  const linksA = await tableRows(db, learnerRecordLinks, eq(learnerRecordLinks.learnerId, wA.learner.id));
  const linksB = await tableRows(db, learnerRecordLinks, eq(learnerRecordLinks.learnerId, wB.learner.id));
  assert.equal(linksA.length, 1);
  assert.equal(linksB.length, 1);
  assert.equal(linksA[0].linkedTenantId, wB.familyTenantId);
  assert.equal(linksB[0].linkedTenantId, wA.familyTenantId);
  assert.deepEqual(linksA[0].scope, ["profile_basics", "progress_summary"]);
  assert.deepEqual(linksB[0].scope, ["profile_basics", "progress_summary"]);
  const [candAfter] = await tableRows(db, learnerDuplicateCandidates, eq(learnerDuplicateCandidates.id, candidateId));
  assert.equal(candAfter.status, "linked");
  assert.equal(candAfter.resolvedTransitionId, t.id);
  // The resolve is idempotent once linked.
  const again = await call(app, "POST", `${BASE}/duplicates/${candidateId}/resolve`, wA.reviewer.jwt, { resolution: "link", reason: "again" });
  assert.equal(again.statusCode, 200, again.body);
  assert.equal(again.json().candidate.status, "linked");

  // ── payer change: who pays changes, nothing else ─────────────────────────
  const grantsBefore = await tableRows(db, learnerAccessGrants, eq(learnerAccessGrants.learnerId, wA.learner.id));
  const seatsBefore = await tableRows(db, learnerParents, eq(learnerParents.learnerId, wA.learner.id));
  const linksBefore = await tableRows(db, learnerRecordLinks, eq(learnerRecordLinks.learnerId, wA.learner.id));
  const pd = await draft(app, wA.parent.jwt, { idempotencyKey: uniq("payer-b7"), kind: "payer_change", learnerId: wA.learner.id, request: { toProviderOwnership: "aivo:household" } });
  assert.deepEqual(pd.transition.requiredDecisions.map((r: any) => r.party), ["source_guardian"], "returning to household billing needs no sponsor admin");
  const pp = await preview(app, wA.parent.jwt, pd.transition.id, pd.transition.version);
  const pa = await decide(app, wA.parent.jwt, pd.transition.id, { expectedVersion: pp.transition.version, party: "source_guardian", decision: "approve", previewVersion: pp.previewVersion });
  assert.equal(pa.transition.status, "authorized");
  transport.nextPayer = async () => ({ ok: true, detail: { httpStatus: 200 } });
  const pc = await commit(app, wA.parent.jwt, pd.transition.id, pa.transition.version);
  assert.equal(pc.transition.status, "committed", JSON.stringify(pc));
  const last = transport.calls.filter((x) => x.method === "payerTransition").at(-1)!;
  assert.equal(last.input.toProviderOwnership, "aivo:household");
  assert.equal(last.input.learnerId, wA.learner.id);
  const [after] = await tableRows(db, learners, eq(learners.id, wA.learner.id));
  assert.equal(after.parentId, wA.parent.id, "parent_id untouched");
  assert.deepEqual(await tableRows(db, learnerAccessGrants, eq(learnerAccessGrants.learnerId, wA.learner.id)), grantsBefore, "grants untouched");
  assert.deepEqual(await tableRows(db, learnerParents, eq(learnerParents.learnerId, wA.learner.id)), seatsBefore, "seats untouched");
  assert.deepEqual(await tableRows(db, learnerRecordLinks, eq(learnerRecordLinks.learnerId, wA.learner.id)), linksBefore, "history/links untouched");
  const [parentRow] = await tableRows(db, users, eq(users.id, wA.parent.id));
  assert.equal(parentRow.role, "PARENT");
  // The dismissed path never links anything either.
  const w3 = await seedWorld(db);
  const w4 = await seedWorld(db);
  await db.update(learners).set({ name: w3.learner.name }).where(eq(learners.id, w4.learner.id));
  const c2 = await call(app, "POST", `${BASE}/duplicates/discover`, w3.reviewer.jwt, { learnerId: w3.learner.id, signals: { nameHash: sha(w3.learner.name.trim().toLowerCase()), dobHash } });
  assert.equal(c2.json().outcome, "candidate", c2.body);
  const dismissed = await call(app, "POST", `${BASE}/duplicates/${c2.json().candidateId}/resolve`, w3.reviewer.jwt, { resolution: "dismiss", reason: "distinct people" });
  assert.equal(dismissed.statusCode, 200, dismissed.body);
  assert.equal(dismissed.json().candidate.status, "dismissed");
  assert.equal((await tableRows(db, learnerRecordLinks, and(eq(learnerRecordLinks.learnerId, w3.learner.id), eq(learnerRecordLinks.status, "active")))).length, 0);
});

test("F2-B8 account-manager recovery moves parent_id with verification and co-parent consent; compensation restores it", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { eq, and } = await import("drizzle-orm");
  const { learners, learnerParents, auditEvents } = await import("@aivo/db");
  const w = await seedWorld(db, { coParentSeat: true });
  const newManager = await w.mkUser(w.familyTenantId, "PARENT", "f2-verified-adult");
  const d = await draft(app, w.reviewer.jwt, { idempotencyKey: uniq("recover"), kind: "account_manager_recovery", learnerId: w.learner.id, request: { newManagerUserId: newManager.id } });
  assert.deepEqual(d.transition.requiredDecisions.map((r: any) => r.party).sort(), ["platform_reviewer", "second_guardian"]);
  const p = await preview(app, w.reviewer.jwt, d.transition.id, d.transition.version);
  assert.deepEqual(p.preview.willTransfer, ["account_management"]);
  assert.ok(p.preview.requiresReview.includes("second_guardian"));
  // Verification is mandatory for a recovery decision.
  const noVerify = await call(app, "POST", `${BASE}/transitions/${d.transition.id}/decisions`, w.reviewer.jwt, { expectedVersion: p.transition.version, party: "platform_reviewer", decision: "approve", previewVersion: p.previewVersion, verification: { method: "jwt" } });
  assert.equal(noVerify.statusCode, 409, noVerify.body);
  assert.equal(noVerify.json().error.code, "VERIFICATION_REQUIRED");
  const r1 = await decide(app, w.reviewer.jwt, d.transition.id, { expectedVersion: p.transition.version, party: "platform_reviewer", decision: "approve", previewVersion: p.previewVersion, verification: { method: "admin_review", ref: "case-77" } });
  const r2 = await decide(app, w.coParent.jwt, d.transition.id, { expectedVersion: r1.transition.version, party: "second_guardian", decision: "approve", previewVersion: p.previewVersion, verification: { method: "guardian_verification", ref: "call-2026-10-01" } });
  assert.equal(r2.transition.status, "authorized");
  const c = await commit(app, w.reviewer.jwt, d.transition.id, r2.transition.version);
  assert.equal(c.transition.status, "committed", JSON.stringify(c));
  const [moved] = await tableRows(db, learners, eq(learners.id, w.learner.id));
  assert.equal(moved.parentId, newManager.id);
  const seats = await tableRows(db, learnerParents, eq(learnerParents.learnerId, w.learner.id));
  const oldSeat = seats.find((s: any) => s.userId === w.parent.id);
  const newSeat = seats.find((s: any) => s.userId === newManager.id);
  const coSeat = seats.find((s: any) => s.userId === w.coParent.id);
  assert.equal(oldSeat.status, "REMOVED");
  assert.equal(newSeat.isPrimary, true);
  assert.equal(coSeat.status, "ACCEPTED", "everything else untouched");
  const audits = await db.select({ eventType: auditEvents.eventType }).from(auditEvents).where(and(eq(auditEvents.eventType, "ACCOUNT_MANAGER_RECOVERED"), eq(auditEvents.resourceId, w.learner.id)));
  assert.equal(audits.length, 1);
  // Compensate (platform reviewer) restores the previous manager.
  const comp = await call(app, "POST", `${BASE}/transitions/${d.transition.id}/compensate`, w.reviewer.jwt, { expectedVersion: c.transition.version, reason: "verification withdrawn" });
  assert.equal(comp.statusCode, 200, comp.body);
  assert.equal(comp.json().transition.status, "compensated");
  assert.equal(comp.json().receipts[0].outcome, "compensated");
  const [restored] = await tableRows(db, learners, eq(learners.id, w.learner.id));
  assert.equal(restored.parentId, w.parent.id);
  const seatsAfter = await tableRows(db, learnerParents, eq(learnerParents.learnerId, w.learner.id));
  assert.equal(seatsAfter.find((s: any) => s.userId === w.parent.id).status, "ACTIVE");
  assert.equal(seatsAfter.find((s: any) => s.userId === w.parent.id).isPrimary, true);
  assert.equal(seatsAfter.find((s: any) => s.userId === newManager.id).status, "REMOVED");
  const twice = await call(app, "POST", `${BASE}/transitions/${d.transition.id}/compensate`, w.reviewer.jwt, { expectedVersion: comp.json().transition.version, reason: "again" });
  assert.equal(twice.statusCode, 409, twice.body);
  assert.equal(twice.json().error.code, "NOT_COMPENSABLE");
});

test("F2-B9 compensating a committed link ends what it created, revokes what it granted, and marks external disclosures not_compensable", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { eq } = await import("drizzle-orm");
  const { learnerRecordLinks, learnerAccessGrants, accessInvitations } = await import("@aivo/db");
  const w = await seedWorld(db);
  // An invitation the school already e-mailed: irreversible outside the platform.
  const [inv] = await db.insert(accessInvitations).values({
    tenantId: w.schoolTenantId,
    learnerId: w.learner.id,
    relationship: "district_teacher",
    invitationSource: "district",
    invitedBy: w.schoolAdmin.id,
    recipientEmail: `${uniq("mailed")}@test.local`,
    permissions: [],
    status: "PENDING",
    tokenHash: sha(uniq("tok")),
    publicRef: uniq("ref").slice(0, 16),
    expiresAt: new Date(Date.now() + 3600_000),
  } as any).returning();
  const { transition, preview: pv } = await authorizeLink(app, w);
  assert.deepEqual(pv.irreversibleExternal, [`invitation:${inv.id}`]);
  const c = await commit(app, w.parent.jwt, transition.id, transition.version);
  assert.equal(c.transition.status, "committed");
  // The destination admin cannot compensate; the source guardian can.
  const adminComp = await call(app, "POST", `${BASE}/transitions/${transition.id}/compensate`, w.schoolAdmin.jwt, { expectedVersion: c.transition.version, reason: "no" });
  assert.equal(adminComp.statusCode, 403, adminComp.body);
  const comp = await call(app, "POST", `${BASE}/transitions/${transition.id}/compensate`, w.parent.jwt, { expectedVersion: c.transition.version, reason: "consent withdrawn" });
  assert.equal(comp.statusCode, 200, comp.body);
  const outcomes = Object.fromEntries(comp.json().receipts.map((r: any) => [`${r.effectKind}:${r.targetId}`, r.outcome]));
  const links = await tableRows(db, learnerRecordLinks, eq(learnerRecordLinks.learnerId, w.learner.id));
  assert.equal(links[0].status, "ended");
  assert.equal(outcomes[`record_link_ended:${links[0].id}`], "compensated");
  const [grant] = await tableRows(db, learnerAccessGrants, eq(learnerAccessGrants.learnerId, w.learner.id));
  assert.equal(grant.status, "REVOKED");
  assert.equal(outcomes[`access_grant_revoked:${grant.id}`], "compensated");
  assert.equal(outcomes[`external_disclosure:invitation:${inv.id}`], "not_compensable");
  assert.equal(outcomes[`affiliation_updated:${w.learner.id}`], "not_compensable");
  assert.equal(comp.json().transition.status, "compensated");
});

test("F2-EXECUTOR family_to_school_link with framework difference commits every effect applied+receipted (stub transport ok)", { skip: SKIP }, async () => {
  const { app, db, transport } = await bootstrap();
  const { eq } = await import("drizzle-orm");
  const { learnerContinuityReceipts } = await import("@aivo/db");
  const w = await seedWorld(db, { learnerFramework: "Common Core", schoolFramework: "IB-PYP" });

  // Both external effects succeed this time — the executor must receipt
  // every effect applied in one commit.
  transport.updateAffiliation = async (input) => {
    transport.calls.push({ method: "updateAffiliation", input });
    return { ok: true, detail: { httpStatus: 200, replayed: false } };
  };
  transport.routeReassessment = async (input) => {
    transport.calls.push({ method: "routeReassessment", input });
    return { ok: true, detail: { httpStatus: 201, recommendationId: "r-1", replayed: false } };
  };

  const { transition: authorized } = await authorizeLink(app, w);
  const c = await commit(app, w.schoolAdmin.jwt, authorized.id, authorized.version);
  assert.equal(c.transition.status, "committed", JSON.stringify(c));
  const byKind = Object.fromEntries(c.receipts.map((r) => [r.effectKind, r]));
  assert.equal(byKind.record_link_created.outcome, "applied");
  assert.equal(byKind.access_grant_created.outcome, "applied");
  assert.equal(byKind.affiliation_updated.outcome, "applied", "real transport path succeeds ⇒ applied, not unavailable");
  assert.equal(byKind.reassessment_routed.outcome, "applied");
  assert.ok(transport.calls.some((x) => x.method === "updateAffiliation" && x.input.learnerId === w.learner.id));
  assert.ok(transport.calls.some((x) => x.method === "routeReassessment" && x.input.learnerId === w.learner.id));
  const affiliation = transport.calls.find(x => x.method === "updateAffiliation" && x.input.learnerId === w.learner.id)!;
  assert.equal(affiliation.input.tenantId, w.familyTenantId);
  assert.equal(Object.hasOwn(affiliation.input, "schoolId"), false, "a programme cannot replace a home school binding");
  assert.equal(typeof (affiliation.input.externalSchool as {name: string}).name, "string");
  assert.match((affiliation.input.externalSchool as {name: string}).name, /^F2 School/);
  const stored = await tableRows(db, learnerContinuityReceipts, eq(learnerContinuityReceipts.transitionId, authorized.id));
  assert.ok(stored.length >= 3, "every effect receipted durably");
  const programme = await seedWorld(db);
  const linkOnly = await authorizeLink(app, programme, { destinationSchoolId: null });
  assert.ok(!linkOnly.preview.unavailable.includes("external_school"), "a programme-only link does not need an affiliation write");
  const programmeCommit = await commit(app, programme.parent.jwt, linkOnly.transition.id, linkOnly.transition.version);
  assert.equal(programmeCommit.transition.status, "committed");
  assert.ok(!transport.calls.some(x => x.method === "updateAffiliation" && x.input.learnerId === programme.learner.id));
  assert.ok(!programmeCommit.receipts.some((r: any) => r.effectKind === "affiliation_updated"));

  // A school change records the named external school and clears the old
  // local campus. A programme link above leaves that local binding alone.
  const move = await seedWorld(db);
  const change = await authorizeLink(app, move, { kind: "school_change" });
  const moved = await commit(app, move.parent.jwt, change.transition.id, change.transition.version);
  assert.equal(moved.transition.status, "committed");
  const moveCall = transport.calls.find(x => x.method === "updateAffiliation" && x.input.learnerId === move.learner.id)!;
  assert.equal(moveCall.input.schoolId, null);
  assert.match((moveCall.input.externalSchool as {name: string}).name, /^F2 School/);

  const districtMove = await seedWorld(db);
  const noCampus = await authorizeLink(app, districtMove, { kind: "school_change", destinationSchoolId: null });
  const transferred = await commit(app, districtMove.parent.jwt, noCampus.transition.id, noCampus.transition.version);
  assert.equal(transferred.transition.status, "committed");
  const clear = transport.calls.find(x => x.method === "updateAffiliation" && x.input.learnerId === districtMove.learner.id)!;
  assert.equal(clear.input.schoolId, null);
  assert.equal(clear.input.externalSchool, null);

  const withdrawn = await seedWorld(db);
  const formerlyApproved = await authorizeLink(app, withdrawn);
  const { schools, learnerRecordLinks, learnerAccessGrants } = await import("@aivo/db");
  await db.update(schools).set({tenantId: withdrawn.otherTenantId}).where(eq(schools.id, withdrawn.schoolId));
  const commitWithdrawn = () => call(app, "POST", `${BASE}/transitions/${formerlyApproved.transition.id}/commit`, withdrawn.parent.jwt,
    { expectedVersion: formerlyApproved.transition.version });
  const stale = await commitWithdrawn();
  assert.equal(stale.statusCode, 409, stale.body);
  assert.equal(stale.json().error.code, "STALE_PREVIEW");
  await db.delete(schools).where(eq(schools.id, withdrawn.schoolId));
  const removed = await commitWithdrawn();
  assert.equal(removed.statusCode, 409, removed.body);
  assert.equal(removed.json().error.code, "STALE_PREVIEW");
  assert.equal((await tableRows(db, learnerRecordLinks, eq(learnerRecordLinks.learnerId, withdrawn.learner.id))).length, 0);
  assert.equal((await tableRows(db, learnerAccessGrants, eq(learnerAccessGrants.learnerId, withdrawn.learner.id))).length, 0);

});

test("F2-PREVIEW-ENV affiliation and rebaseline availability follow the transport env", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const w = await seedWorld(db, { learnerFramework: "Common Core", schoolFramework: "IB-PYP" });

  const savedId = process.env.IDENTITY_SVC_URL, savedRec = process.env.RECOMMENDATION_SVC_URL;
  try {
    // Unset ⇒ unavailable with the reason strings the transport returns.
    delete process.env.IDENTITY_SVC_URL;
    delete process.env.RECOMMENDATION_SVC_URL;
    const d1 = await draft(app, w.parent.jwt, {
      idempotencyKey: uniq("env-unset"),
      kind: "family_to_school_link",
      learnerId: w.learner.id,
      destinationTenantId: w.schoolTenantId,
      destinationSchoolId: w.schoolId,
      request: { scope: ["progress_summary", "mastery_estimates"] },
    });
    const p1 = await preview(app, w.parent.jwt, d1.transition.id, d1.transition.version);
    assert.ok(p1.preview.unavailable.includes("external_school"));
    assert.ok(p1.preview.unavailable.includes("reassessment_routing"));
    assert.match(p1.preview.reasons.external_school, /IDENTITY_SVC_URL is not configured/);
    assert.match(p1.preview.reasons.reassessment_routing, /RECOMMENDATION_SVC_URL is not configured/);
    // Cancel so the in-flight transition does not block the configured draft.
    await call(app, "POST", `${BASE}/transitions/${d1.transition.id}/cancel`, w.parent.jwt, { expectedVersion: p1.transition.version, reason: "env test" });

    // Configured ⇒ the same effects are available, never faked.
    process.env.IDENTITY_SVC_URL = "http://identity-svc.test";
    process.env.RECOMMENDATION_SVC_URL = "http://rec-svc.test";
    const d2 = await draft(app, w.parent.jwt, {
      idempotencyKey: uniq("env-set"),
      kind: "family_to_school_link",
      learnerId: w.learner.id,
      destinationTenantId: w.schoolTenantId,
      destinationSchoolId: w.schoolId,
      request: { scope: ["progress_summary", "mastery_estimates"] },
    });
    const p2 = await preview(app, w.parent.jwt, d2.transition.id, d2.transition.version);
    assert.ok(!p2.preview.unavailable.includes("external_school"), "IDENTITY_SVC_URL set ⇒ affiliation is available");
    assert.ok(!p2.preview.unavailable.includes("reassessment_routing"), "RECOMMENDATION_SVC_URL set ⇒ rebaseline is available");
    assert.equal(p2.preview.reasons.external_school, undefined);
  } finally {
    if (savedId === undefined) delete process.env.IDENTITY_SVC_URL; else process.env.IDENTITY_SVC_URL = savedId;
    if (savedRec === undefined) delete process.env.RECOMMENDATION_SVC_URL; else process.env.RECOMMENDATION_SVC_URL = savedRec;
  }
});
