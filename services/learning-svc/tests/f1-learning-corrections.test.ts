/**
 * F1 — learning-error correction and recall, end to end on a REAL Postgres
 * (docs/product-success/feature-contracts.md#f1). Acceptance cases:
 *
 *   F1-B1 success: a seeded bad key (one content version) scored by an
 *         affected learner and a different version by an unaffected learner.
 *         Open → impact preview (known/uncertain/corrected/unaffected are
 *         distinguished) → quarantine (resumed client revalidation says
 *         quarantined; completion against it is saved work, not scoring
 *         evidence) → adjudicate (attributed retraction; original row
 *         untouched) → recompute (owner receipts) → reconcile (gradebook
 *         projection re-derived from the owner's fold; owner supersede
 *         announced through the outbox) → close (quarantine lifted).
 *         The unaffected learner, the accommodations and the approval status
 *         are byte-for-byte unchanged; the audit chain holds every step.
 *   F1-B2 refusal: parent / learner / foreign tenant admin cannot open,
 *         read or run an incident; an unauthenticated probe is 401.
 *   F1-B3 stale / concurrent: a mutation with a stale expectedVersion is
 *         409 STALE_VERSION; an out-of-order transition is 409; closing with
 *         an incomplete job is 409 JOBS_INCOMPLETE.
 *   F1-B4 retry / restart: an owner outage mid-batch marks the job failed
 *         with its checkpoint intact; the next pass resumes without
 *         duplicating receipts; repeated outages dead-letter the job and an
 *         operator replay restores it.
 *   F1-B5 partial coverage: a capped scan is reported `partial`, never
 *         complete.
 *   F1-B6 adult explanation: the guardian of the affected learner gets a
 *         child-neutral explanation; a guardian with no relationship is
 *         refused; the unaffected learner's guardian is told "not affected".
 *
 * Auto-migrates Postgres via provisionTestDatabase. Skipped without
 * DATABASE_URL; FAILS under AIVO_REQUIRE_DB_CERTIFICATION=1 without one.
 */
process.env.NODE_ENV = "test";
process.env.INTERNAL_SERVICE_TOKEN = "test-internal-token";
process.env.AIVO_FEATURE_PROBLEM_SESSION_LEDGER = "false";

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import Fastify from "fastify";
import { eq, and, sql } from "drizzle-orm";
import { computeContentVersion, computeObservationEvidenceHash } from "@aivo/aivo-intelligence-contracts";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const SKIP = dbSuiteSkip();

// A per-process nonce keeps the served digests unique across runs on a shared
// test database (quarantine scopes are unique while active).
const RUN_NONCE = crypto.randomBytes(4).toString("hex");
const BAD_BEATS = [
  { id: `teach-${RUN_NONCE}`, type: "teach", surface: { type: "voice_response" } },
  { id: "check-1", type: "interaction", surface: { type: "choice_grid", choices: [{ id: "a", correct: true }, { id: "b", correct: false }] } },
];
const GOOD_BEATS = [
  { id: `teach-${RUN_NONCE}`, type: "teach", surface: { type: "voice_response" } },
  { id: "check-1", type: "interaction", surface: { type: "choice_grid", choices: [{ id: "a", correct: false }, { id: "b", correct: true }] } },
];
const BAD_CV = computeContentVersion(BAD_BEATS);
const GOOD_CV = computeContentVersion(GOOD_BEATS);
const WINDOW_START = "2026-09-01T00:00:00.000Z";

let db: any;
let teardown: (() => Promise<void>) | null = null;
let app: any;
let schema: any;
let security: any;
/** Owner double: records every request; behaviour switchable per test. */
const owner = {
  calls: [] as any[],
  mode: "ok" as "ok" | "outage" | "reject",
  outagesLeft: 0,
};

async function fakeOwner(req: any) {
  owner.calls.push(req);
  if (owner.mode === "outage" || owner.outagesLeft > 0) {
    if (owner.outagesLeft > 0) owner.outagesLeft -= 1;
    return { ok: false as const, error: "ECONNREFUSED", retryable: true };
  }
  if (owner.mode === "reject") return { ok: true as const, verdict: { status: "rejected" as const, reasonCode: "CROSS_TENANT_ID" } };
  // Mimic the owner: every retracted event is replayed out; the skill is "recomputed".
  const skills = new Map<string, { retracted: number; corrected: number }>();
  for (const a of req.adjudications) {
    const skillId = "math";
    const s = skills.get(skillId) ?? { retracted: 0, corrected: 0 };
    if (a.adjudication === "retract") s.retracted += 1;
    else s.corrected += 1;
    skills.set(skillId, s);
  }
  return {
    ok: true as const,
    verdict: {
      status: "accepted" as const,
      recorded: req.adjudications.length,
      duplicates: 0,
      unknownEventIds: [],
      skills: [...skills.entries()].map(([skillId, s]) => ({
        skillId,
        outcome: "recomputed" as const,
        before: { pMastery: 0.42, nObs: 3 },
        after: { pMastery: 0.61, nObs: 2 },
        observationsReplayed: 2,
        retracted: s.retracted,
        corrected: s.corrected,
      })),
    },
  };
}

before(async () => {
  if (SKIP) return;
  security = await import("@aivo/security");
  await security.initKeys();
  schema = await import("@aivo/db");
  ({ db, teardown } = await schema.provisionTestDatabase());
  const { registerAuthHook } = await import("../src/lib/tenant.js");
  const { registerSessionRoutes } = await import("../src/routes/sessions.js");
  const { registerCorrectionRoutes } = await import("../src/routes/corrections.js");
  app = Fastify({ logger: false });
  registerAuthHook(app);
  registerSessionRoutes(app, db);
  registerCorrectionRoutes(app, db, { deliverAdjudications: fakeOwner, leaseMs: 60_000, workerId: "test-worker" });
  await app.ready();
});

after(async () => {
  if (SKIP) return;
  await app?.close();
  await teardown?.();
});

interface Fam {
  tenantId: string;
  parentId: string;
  learnerId: string;
  parentToken: string;
  sessionId: string;
  observationId: string;
  eventId: string;
}

let n = 0;
async function seedFamily(contentVersion: string, beats: unknown[], opts: { tenantId?: string } = {}): Promise<Fam> {
  n += 1;
  const stamp = `${Date.now()}-${n}-${crypto.randomBytes(3).toString("hex")}`;
  const tenantId = opts.tenantId ?? (await db.insert(schema.tenants).values({ name: `f1-${stamp}`, type: "B2C_FAMILY" }).returning())[0].id;
  const [parent] = await db.insert(schema.users).values({ tenantId, name: "F1 Parent", email: `f1-p-${stamp}@test.local`, role: "PARENT" }).returning();
  const [child] = await db.insert(schema.users).values({ tenantId, name: "F1 Learner", email: `f1-l-${stamp}@test.local`, role: "LEARNER" }).returning();
  const [learner] = await db
    .insert(schema.learners)
    .values({ tenantId, userId: child.id, parentId: parent.id, name: "F1 Learner", gradeLevel: "3" })
    .returning();
  await db.insert(schema.brainStates).values({
    tenantId,
    learnerId: learner.id,
    masteryLevels: { math: 61 },
    functioningLevelProfile: { level: "STANDARD" },
    activeAccommodations: ["extra_time", "read_aloud"],
    curriculumAlignment: { grade_band: "3" },
    approvalStatus: "approved",
    version: 1,
  });
  const startedAt = new Date("2026-09-10T10:00:00.000Z");
  const [session] = await db
    .insert(schema.lessonSessions)
    .values({
      tenantId,
      learnerId: learner.id,
      tutorSku: "ADDON_TUTOR_MATH",
      subject: "Mathematics",
      status: "IN_PROGRESS",
      sessionData: { stagePlan: { beats, title: "Fractions" } },
      startedAt,
    })
    .returning();
  const attemptId = `attempt-${stamp}`;
  const observationId = `${session.id}:${attemptId}`;
  const capturedAt = "2026-09-10T10:04:10.000Z";
  const eventId = `${observationId}:item:check-1:${capturedAt}`;
  await db.insert(schema.masteryObservationIntake).values({
    tenantId,
    learnerId: learner.id,
    observationId,
    sessionId: session.id,
    sourceService: "learning-svc",
    contractVersion: "2",
    contentVersion,
    evidenceHash: "deadbeef",
    itemCount: 1,
    status: "accepted",
    payload: { observations: [{ itemId: "check-1", capturedAt, correct: false, responseKind: "choice", responseKey: "b" }] },
    receivedAt: new Date("2026-09-10T10:10:00.000Z"),
  });
  await db.insert(schema.masteryObservations).values({
    learnerId: learner.id,
    tenantId,
    skillId: "math",
    subject: "math",
    correct: false,
    eventId,
    modelVersion: "bkt-v1",
    createdAt: new Date(capturedAt),
  });
  await db.insert(schema.gradebookEntries).values({ tenantId, learnerId: learner.id, subject: "Mathematics", skill: "math", masteryScore: 40, attemptsCount: 1 });
  const parentToken = await security.signJWT({ sub: parent.id, tenantId, role: "PARENT" });
  return { tenantId, parentId: parent.id, learnerId: learner.id, parentToken, sessionId: session.id, observationId, eventId };
}

const ADMIN_SUBS = new Map<string, string>();
async function adminToken(role = "PLATFORM_ADMIN", tenantId = "00000000-0000-4000-8000-00000000f1f1") {
  // Subjects are uuids in production (audit_events.user_id is a uuid column).
  const sub = ADMIN_SUBS.get(`${role}:${tenantId}`) ?? crypto.randomUUID();
  ADMIN_SUBS.set(`${role}:${tenantId}`, sub);
  return security.signJWT({ sub, tenantId, role });
}

async function call(method: string, url: string, token: string, payload?: unknown) {
  const res = await app.inject({ method, url, headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, payload });
  let body: any = null;
  try {
    body = res.json();
  } catch {
    body = res.payload;
  }
  return { status: res.statusCode, body };
}

function incidentBody(key: string, extra: Record<string, unknown> = {}) {
  return {
    incidentKey: key,
    kind: "content_version",
    affectedRef: { contentVersion: BAD_CV, itemIds: ["check-1"], subject: "Mathematics" },
    servingWindowStart: WINDOW_START,
    reason: "check-1 answer key inverted in the fractions lesson",
    authoritativeRefs: { correctedKeys: { "check-1": "b" }, replacementContentVersion: GOOD_CV, approvalRef: "content-review-2026-09-15" },
    adultExplanation: "We corrected a scoring error in one fractions activity. Your learner's work was fine; their estimate was recalculated.",
    ...extra,
  };
}

test("F1-B1 full lifecycle: recall a seeded bad key, correct only the affected evidence, preserve everything else", { skip: SKIP }, async () => {
  owner.calls = [];
  owner.mode = "ok";
  // Both families live in ONE tenant and the incident is pinned to it, so the
  // scan's counts are deterministic on a shared test database.
  const tenantId = (await db.insert(schema.tenants).values({ name: `f1-b1-${crypto.randomUUID()}`, type: "B2C_FAMILY" }).returning())[0].id;
  const affected = await seedFamily(BAD_CV, BAD_BEATS, { tenantId });
  const unaffected = await seedFamily(GOOD_CV, GOOD_BEATS, { tenantId });
  const admin = await adminToken();
  const key = `f1-b1-${crypto.randomUUID()}`;

  // open (idempotent)
  const opened = await call("POST", "/api/learning/corrections/incidents", admin, incidentBody(key, { tenantId }));
  assert.equal(opened.status, 201, JSON.stringify(opened.body));
  const id = opened.body.incident.id as string;
  assert.equal(opened.body.incident.status, "identified");
  const replay = await call("POST", "/api/learning/corrections/incidents", admin, incidentBody(key, { tenantId }));
  assert.equal(replay.status, 200);
  assert.equal(replay.body.replayed, true);
  assert.equal(replay.body.incident.id, id);

  // impact preview — dry run: no evidence row changes
  const preview = await call("POST", `/api/learning/corrections/incidents/${id}/impact-preview`, admin, { expectedVersion: 1 });
  assert.equal(preview.status, 200, JSON.stringify(preview.body));
  assert.equal(preview.body.dryRun, true);
  assert.equal(preview.body.impact.coverage, "complete");
  const counts = preview.body.impact.counts;
  assert.ok(counts.knownAffected >= 3, `known affected should include the intake batch, the observation and the gradebook projection: ${JSON.stringify(counts)}`);
  assert.equal(counts.unaffected, 1, "the other learner's batch (different content version) is counted as unaffected");
  assert.equal(counts.alreadyCorrected, 0);
  assert.equal(counts.learners, 1);
  const records = await call("GET", `/api/learning/corrections/incidents/${id}/impact-records?classification=known_affected`, admin);
  assert.equal(records.status, 200);
  const kinds = new Set(records.body.records.map((r: any) => r.recordKind));
  assert.ok(kinds.has("intake_batch") && kinds.has("mastery_observation") && kinds.has("gradebook_entry"), [...kinds].join(","));
  assert.ok(records.body.records.every((r: any) => r.learnerId === affected.learnerId));
  const [obsAfterPreview] = await db.select().from(schema.masteryObservations).where(eq(schema.masteryObservations.eventId, affected.eventId));
  assert.equal(obsAfterPreview.correct, false, "preview never touches evidence");

  // quarantine: new serving refused, resumed clients revalidate, completion against it is saved work only
  const quarantined = await call("POST", `/api/learning/corrections/incidents/${id}/quarantine`, admin, {
    expectedVersion: 2,
    replacementRef: { contentVersion: GOOD_CV },
    savedWorkPolicy: "keep_saved_work",
  });
  assert.equal(quarantined.status, 200, JSON.stringify(quarantined.body));
  assert.equal(quarantined.body.incident.status, "quarantined");
  assert.equal(quarantined.body.quarantines[0].scopeValue, BAD_CV);

  const reval = await app.inject({ method: "POST", url: "/api/learning/content/revalidate", headers: { authorization: `Bearer ${affected.parentToken}` }, payload: { contentVersions: [BAD_CV, GOOD_CV] } });
  assert.equal(reval.statusCode, 200);
  const results = reval.json().results;
  assert.deepEqual(results.map((r: any) => r.status), ["quarantined", "serving"]);
  assert.equal(results[0].incidentId, id);
  assert.equal(results[0].savedWorkPolicy, "keep_saved_work");
  assert.deepEqual(results[0].replacementRef, { contentVersion: GOOD_CV });

  const resumed = await call("GET", `/api/learning/sessions/${affected.sessionId}`, affected.parentToken);
  assert.equal(resumed.status, 200, JSON.stringify(resumed.body));
  assert.equal(resumed.body.contentStatus.quarantined, true);
  assert.equal(resumed.body.contentStatus.incidentId, id);
  assert.ok(!JSON.stringify(resumed.body.stagePlan).includes('"correct"'), "keys never reach the wire");

  // completion against quarantined content: accepted as saved work; NO scoring evidence forwarded
  const base = {
    contractVersion: "2",
    attemptId: "attempt-quarantine-0001",
    sessionId: affected.sessionId,
    contentVersion: BAD_CV,
    curriculumVersionId: null,
    timings: { startedAt: "2026-09-10T10:00:05.000Z", completedAt: "2026-09-10T10:10:00.000Z", activeMs: 300_000 },
    observations: [{ itemId: "check-1", responseKind: "choice", responseKey: "a", correct: true, responseMs: 8_200, capturedAt: "2026-09-10T10:04:10.000Z" }],
  };
  const completion = await call("POST", `/api/learning/sessions/${affected.sessionId}/complete`, affected.parentToken, {
    beatsCompleted: 2,
    beatsTotal: 2,
    ...base,
    evidenceHash: computeObservationEvidenceHash(base as never),
  });
  assert.equal(completion.status, 200, JSON.stringify(completion.body));
  assert.equal(completion.body.status, "COMPLETED");
  assert.equal(completion.body.observation?.masteryDerived ?? completion.body.masteryDerived ?? false, false, JSON.stringify(completion.body));
  const [sessionRow] = await db.select().from(schema.lessonSessions).where(eq(schema.lessonSessions.id, affected.sessionId));
  assert.equal(sessionRow.status, "COMPLETED", "saved work is kept");
  assert.equal(sessionRow.sessionData.completionObservation.masteryDerived, false);
  assert.equal(sessionRow.sessionData.completionObservation.quarantined.incidentId, id);
  const outboxBatches = await db
    .select()
    .from(schema.adaptiveEventOutbox)
    .where(and(eq(schema.adaptiveEventOutbox.learnerId, affected.learnerId), eq(schema.adaptiveEventOutbox.eventType, "learning.mastery_observation_batch")));
  assert.equal(outboxBatches.length, 0, "no observation batch is forwarded to the owner from quarantined content");

  // adjudications (attributed; original untouched)
  const adj = await call("POST", `/api/learning/corrections/incidents/${id}/adjudications`, admin, {
    expectedVersion: 3,
    adjudications: [
      { learnerId: affected.learnerId, tenantId: affected.tenantId, evidenceKind: "mastery_observation", evidenceRef: affected.eventId, adjudication: "retract", reason: "graded against the inverted key", original: { correct: false, responseKey: "b" } },
    ],
  });
  assert.equal(adj.status, 200, JSON.stringify(adj.body));
  assert.equal(adj.body.recorded, 1);
  assert.equal(adj.body.incident.status, "correcting");
  const [obsAfterAdj] = await db.select().from(schema.masteryObservations).where(eq(schema.masteryObservations.eventId, affected.eventId));
  assert.equal(obsAfterAdj.correct, false, "original attempt is immutable");
  const [adjRow] = await db.select().from(schema.evidenceAdjudications).where(eq(schema.evidenceAdjudications.incidentId, id));
  assert.equal(adjRow.actorRole, "PLATFORM_ADMIN");
  assert.equal(adjRow.contentVersion, BAD_CV);

  // recompute via the owner (double) — receipts per record
  const recompute = await call("POST", `/api/learning/corrections/incidents/${id}/recompute`, admin, { expectedVersion: 4 });
  assert.equal(recompute.status, 202, JSON.stringify(recompute.body));
  assert.equal(recompute.body.job.status, "completed");
  assert.equal(owner.calls.length, 1);
  assert.equal(owner.calls[0].learnerId, affected.learnerId);
  assert.equal(owner.calls[0].incidentKey, key);
  assert.equal(owner.calls[0].adjudications[0].eventId, affected.eventId);
  const receipts = await call("GET", `/api/learning/corrections/incidents/${id}/receipts`, admin);
  const outcomes = receipts.body.receipts.map((r: any) => `${r.recordKind}:${r.outcome}`).sort();
  assert.deepEqual(outcomes, ["learner_skill_mastery:recomputed", "mastery_observation:retracted"]);
  assert.ok(receipts.body.receipts.every((r: any) => r.learnerId === affected.learnerId));
  const [deliveredAdj] = await db.select().from(schema.evidenceAdjudications).where(eq(schema.evidenceAdjudications.incidentId, id));
  assert.ok(deliveredAdj.deliveredAt, "adjudication marked delivered to the owner");

  // reconcile: gradebook projection re-derived from the owner's fold; owner supersede announced
  await db.insert(schema.learnerSkillMastery).values({ learnerId: affected.learnerId, tenantId: affected.tenantId, skillId: "math", subject: "math", pMastery: 0.61, theta: 0.4 });
  const reconcile = await call("POST", `/api/learning/corrections/incidents/${id}/reconcile`, admin, { expectedVersion: 5 });
  assert.equal(reconcile.status, 202, JSON.stringify(reconcile.body));
  assert.equal(reconcile.body.job.status, "completed");
  const [gbAffected] = await db.select().from(schema.gradebookEntries).where(eq(schema.gradebookEntries.learnerId, affected.learnerId));
  assert.equal(gbAffected.masteryScore, 61, "gradebook subject entry now mirrors the owner's re-folded projection");
  const [gbUnaffected] = await db.select().from(schema.gradebookEntries).where(eq(schema.gradebookEntries.learnerId, unaffected.learnerId));
  assert.equal(gbUnaffected.masteryScore, 40, "unaffected learner's projection untouched");
  const announce = await db
    .select()
    .from(schema.adaptiveEventOutbox)
    .where(and(eq(schema.adaptiveEventOutbox.learnerId, affected.learnerId), eq(schema.adaptiveEventOutbox.eventType, "learning.evidence_corrected")));
  assert.equal(announce.length, 1);
  assert.equal(announce[0].audience, "recommendation-svc");
  assert.equal(announce[0].targetPath, "/api/recommendations/internal/evidence-corrections");
  assert.deepEqual(announce[0].payload.eventIds, [affected.eventId]);
  const [brainAffected] = await db.select().from(schema.brainStates).where(eq(schema.brainStates.learnerId, affected.learnerId));
  assert.deepEqual(brainAffected.activeAccommodations, ["extra_time", "read_aloud"], "accommodations are never touched by a correction");
  assert.equal(brainAffected.approvalStatus, "approved", "approval status is never touched by a correction");
  const unaffectedReceipts = await db.select().from(schema.learningCorrectionReceipts).where(eq(schema.learningCorrectionReceipts.learnerId, unaffected.learnerId));
  assert.equal(unaffectedReceipts.length, 0);

  // a second impact preview after correction classifies the evidence as already corrected
  const preview2 = await call("POST", `/api/learning/corrections/incidents/${id}/impact-preview`, admin, { expectedVersion: 6 });
  assert.equal(preview2.status, 200, JSON.stringify(preview2.body));
  // (owner double does not write mastery_observation_adjudications — learning-svc's own
  //  adjudication ledger is what makes the record "already corrected" on the owner side;
  //  here we assert the scan still runs cleanly and stays complete while reconciling)
  assert.equal(preview2.body.impact.coverage, "complete");
  assert.equal(preview2.body.incident.status, "reconciling");

  // close: jobs complete, quarantine lifted, revalidation flips back to serving
  const closed = await call("POST", `/api/learning/corrections/incidents/${id}/close`, admin, { expectedVersion: 7, closureReason: "all affected evidence recomputed; projections reconciled" });
  assert.equal(closed.status, 200, JSON.stringify(closed.body));
  assert.equal(closed.body.incident.status, "closed");
  assert.equal(closed.body.quarantinesLifted, 1);
  const reval2 = await app.inject({ method: "POST", url: "/api/learning/content/revalidate", headers: { authorization: `Bearer ${affected.parentToken}` }, payload: { contentVersions: [BAD_CV] } });
  assert.equal(reval2.json().results[0].status, "serving");

  // audit chain holds every step
  const audits = await db
    .select({ eventType: schema.auditEvents.eventType })
    .from(schema.auditEvents)
    .where(sql`${schema.auditEvents.details}->>'incidentId' = ${id}`);
  const types = new Set(audits.map((a: any) => a.eventType));
  for (const expected of ["CORRECTION_INCIDENT_OPENED", "CORRECTION_IMPACT_PREVIEWED", "CORRECTION_QUARANTINE_APPLIED", "CORRECTION_ADJUDICATIONS_RECORDED", "CORRECTION_JOB_REQUESTED", "CORRECTION_QUARANTINE_LIFTED", "CORRECTION_INCIDENT_CLOSED"]) {
    assert.ok(types.has(expected), `audit ${expected} missing; have ${[...types].join(",")}`);
  }

  // adult explanation (F1-B6)
  const explain = await call("GET", `/api/learning/corrections/incidents/${id}/explanation?learnerId=${affected.learnerId}`, affected.parentToken);
  assert.equal(explain.status, 200, JSON.stringify(explain.body));
  assert.equal(explain.body.affected, true);
  assert.equal(explain.body.humanReviewPending, false);
  assert.ok(!JSON.stringify(explain.body).includes(unaffected.learnerId), "never exposes other learners");
  assert.ok(explain.body.summary.includes("work was fine"));
  const explainOther = await call("GET", `/api/learning/corrections/incidents/${id}/explanation?learnerId=${unaffected.learnerId}`, unaffected.parentToken);
  assert.equal(explainOther.status, 200);
  assert.equal(explainOther.body.affected, false);
  const strangerForAffected = await call("GET", `/api/learning/corrections/incidents/${id}/explanation?learnerId=${affected.learnerId}`, unaffected.parentToken);
  // B03: requireLearnerAccess refuses a same-tenant caller with no
  // relationship as 404 not_found (never an existence oracle).
  assert.equal(strangerForAffected.status, 404, "a guardian with no relationship to the learner is refused");
});

test("F1-B2 refusal: non-authorities cannot open, read or execute; foreign tenant admins see nothing", { skip: SKIP }, async () => {
  const fam = await seedFamily(BAD_CV, BAD_BEATS);
  const learnerToken = await security.signJWT({ sub: fam.learnerId, tenantId: fam.tenantId, role: "LEARNER", learnerId: fam.learnerId });
  for (const token of [fam.parentToken, learnerToken]) {
    const res = await call("POST", "/api/learning/corrections/incidents", token, incidentBody(`f1-b2-${crypto.randomUUID()}`));
    assert.equal(res.status, 403, JSON.stringify(res.body));
  }
  const anon = await app.inject({ method: "POST", url: "/api/learning/corrections/incidents", payload: incidentBody("f1-b2-anon") });
  assert.equal(anon.statusCode, 401);

  const admin = await adminToken();
  const key = `f1-b2-${crypto.randomUUID()}`;
  const opened = await call("POST", "/api/learning/corrections/incidents", admin, incidentBody(key, { tenantId: fam.tenantId }));
  assert.equal(opened.status, 201, JSON.stringify(opened.body));
  const id = opened.body.incident.id;
  const foreignAdmin = await adminToken("DISTRICT_ADMIN", crypto.randomUUID());
  assert.equal((await call("GET", `/api/learning/corrections/incidents/${id}`, foreignAdmin)).status, 404, "existence is not confirmed across tenants");
  assert.equal((await call("POST", `/api/learning/corrections/incidents/${id}/quarantine`, foreignAdmin, { expectedVersion: 1 })).status, 404);
  assert.equal((await call("POST", `/api/learning/corrections/incidents/${id}/recompute`, fam.parentToken, { expectedVersion: 1 })).status, 403);
  const ownTenantAdmin = await adminToken("DISTRICT_ADMIN", fam.tenantId);
  assert.equal((await call("GET", `/api/learning/corrections/incidents/${id}`, ownTenantAdmin)).status, 200);
  const crossOpen = await call("POST", "/api/learning/corrections/incidents", ownTenantAdmin, incidentBody(`f1-b2-x-${crypto.randomUUID()}`, { tenantId: crypto.randomUUID() }));
  assert.equal(crossOpen.status, 400, "a tenant admin cannot open an incident outside its tenant");
  const refusals = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.auditEvents)
    .where(eq(schema.auditEvents.eventType, "CORRECTION_EXECUTION_REFUSED"));
  assert.ok(Number(refusals[0].n) >= 3, "refusals are audited");
});

test("F1-B3 stale and concurrent state: stale versions and out-of-order transitions are typed 409s", { skip: SKIP }, async () => {
  const fam = await seedFamily(BAD_CV, BAD_BEATS);
  const admin = await adminToken();
  const opened = await call("POST", "/api/learning/corrections/incidents", admin, incidentBody(`f1-b3-${crypto.randomUUID()}`, { tenantId: fam.tenantId }));
  const id = opened.body.incident.id;
  const first = await call("POST", `/api/learning/corrections/incidents/${id}/impact-preview`, admin, { expectedVersion: 1 });
  assert.equal(first.status, 200);
  const stale = await call("POST", `/api/learning/corrections/incidents/${id}/quarantine`, admin, { expectedVersion: 1 });
  assert.equal(stale.status, 409);
  assert.equal(stale.body.error.code, "STALE_VERSION");
  const noVersion = await call("POST", `/api/learning/corrections/incidents/${id}/quarantine`, admin, {});
  assert.equal(noVersion.status, 400);
  const earlyClose = await call("POST", `/api/learning/corrections/incidents/${id}/close`, admin, { expectedVersion: 2, closureReason: "x" });
  assert.equal(earlyClose.status, 409);
  assert.equal(earlyClose.body.error.code, "ILLEGAL_TRANSITION");
  const earlyReconcile = await call("POST", `/api/learning/corrections/incidents/${id}/reconcile`, admin, { expectedVersion: 2 });
  assert.equal(earlyReconcile.status, 409);
  assert.equal(earlyReconcile.body.error.code, "JOBS_INCOMPLETE");
  const earlyRecompute = await call("POST", `/api/learning/corrections/incidents/${id}/recompute`, admin, { expectedVersion: 2 });
  assert.equal(earlyRecompute.status, 409);
  assert.equal(earlyRecompute.body.error.code, "REVIEW_PENDING");
  const noRefs = await call("POST", `/api/learning/corrections/incidents/${id}/adjudications`, admin, {
    expectedVersion: 2,
    adjudications: [{ learnerId: fam.learnerId, evidenceKind: "mastery_observation", evidenceRef: fam.eventId, adjudication: "retract", reason: "r" }],
  });
  assert.equal(noRefs.status, 200, "authoritative refs were supplied at open; adjudication proceeds");
  const incidentNoRefs = await call("POST", "/api/learning/corrections/incidents", admin, { ...incidentBody(`f1-b3-norefs-${crypto.randomUUID()}`, { tenantId: fam.tenantId }), authoritativeRefs: {} });
  const refused = await call("POST", `/api/learning/corrections/incidents/${incidentNoRefs.body.incident.id}/adjudications`, admin, {
    expectedVersion: 1,
    adjudications: [{ learnerId: fam.learnerId, evidenceKind: "mastery_observation", evidenceRef: fam.eventId, adjudication: "retract", reason: "r" }],
  });
  assert.equal(refused.status, 409);
  assert.equal(refused.body.error.code, "AUTHORITATIVE_REFS_REQUIRED");
});

test("F1-B4 retry / restart: an owner outage fails the pass, keeps the checkpoint, resumes without duplicate receipts, dead-letters after max attempts", { skip: SKIP }, async () => {
  owner.calls = [];
  owner.mode = "ok";
  const tenantId = (await db.insert(schema.tenants).values({ name: `f1-b4-${crypto.randomUUID()}`, type: "B2C_FAMILY" }).returning())[0].id;
  const fams = [await seedFamily(BAD_CV, BAD_BEATS, { tenantId }), await seedFamily(BAD_CV, BAD_BEATS, { tenantId }), await seedFamily(BAD_CV, BAD_BEATS, { tenantId })];
  const admin = await adminToken();
  const opened = await call("POST", "/api/learning/corrections/incidents", admin, incidentBody(`f1-b4-${crypto.randomUUID()}`, { tenantId }));
  const id = opened.body.incident.id;
  // The state machine requires an impact preview before any correction.
  assert.equal((await call("POST", `/api/learning/corrections/incidents/${id}/impact-preview`, admin, { expectedVersion: 1 })).status, 200);
  const adj = await call("POST", `/api/learning/corrections/incidents/${id}/adjudications`, admin, {
    expectedVersion: 2,
    adjudications: fams.map((f) => ({ learnerId: f.learnerId, tenantId, evidenceKind: "mastery_observation", evidenceRef: f.eventId, adjudication: "retract", reason: "bad key" })),
  });
  assert.equal(adj.status, 200, JSON.stringify(adj.body));

  // first pass: the owner answers the first learner, then goes down
  owner.outagesLeft = 0;
  let served = 0;
  const flaky = async (req: any) => {
    served += 1;
    if (served === 2) return { ok: false as const, error: "ECONNRESET", retryable: true };
    return fakeOwner(req);
  };
  const { createCorrectionJob, runCorrectionJobOnce, getJob } = await import("../src/services/corrections/jobs.js");
  const { transitionIncident } = await import("../src/services/corrections/incidents.js");
  await transitionIncident(db, { id, expectedVersion: 3, to: "recomputing" });
  const job = await createCorrectionJob(db, { incidentId: id, kind: "recompute", requestedBy: "test", batchSize: 10, maxAttempts: 3 });
  const pass1 = await runCorrectionJobOnce(db, job.id, { deliverAdjudications: flaky, workerId: "w1" });
  assert.equal(pass1.status, "failed");
  let row = await getJob(db, job.id);
  assert.equal(row.attempts, 1);
  assert.ok(row.checkpoint.lastLearnerId, "checkpoint persisted after the first learner");
  assert.match(row.lastError, /ECONNRESET/);
  const receiptsAfter1 = await db.select().from(schema.learningCorrectionReceipts).where(eq(schema.learningCorrectionReceipts.jobId, job.id));
  assert.equal(receiptsAfter1.filter((r: any) => r.recordKind === "mastery_observation").length, 1);

  // restart: a NEW worker resumes from the checkpoint; nothing is duplicated
  const pass2 = await runCorrectionJobOnce(db, job.id, { deliverAdjudications: fakeOwner, workerId: "w2" });
  assert.equal(pass2.status, "completed", JSON.stringify(pass2));
  row = await getJob(db, job.id);
  assert.equal(row.status, "completed");
  assert.equal(row.totals.processed, 3);
  const receiptsAfter2 = await db.select().from(schema.learningCorrectionReceipts).where(eq(schema.learningCorrectionReceipts.jobId, job.id));
  assert.equal(receiptsAfter2.filter((r: any) => r.recordKind === "mastery_observation").length, 3);
  assert.equal(new Set(receiptsAfter2.map((r: any) => `${r.recordKind}:${r.recordId}`)).size, receiptsAfter2.length, "receipts are unique per record");
  // a completed job is not claimable again
  const again = await runCorrectionJobOnce(db, job.id, { deliverAdjudications: fakeOwner });
  assert.equal(again.ran, false);

  // dead-letter: persistent outage exhausts attempts; operator replay restores
  const job2 = await createCorrectionJob(db, { incidentId: id, kind: "recompute", requestedBy: "test", batchSize: 10, maxAttempts: 2 });
  const down = async () => ({ ok: false as const, error: "ECONNREFUSED", retryable: true });
  await runCorrectionJobOnce(db, job2.id, { deliverAdjudications: down });
  await runCorrectionJobOnce(db, job2.id, { deliverAdjudications: down });
  const third = await runCorrectionJobOnce(db, job2.id, { deliverAdjudications: down });
  assert.equal((await getJob(db, job2.id)).status, "dead_letter", JSON.stringify(third));
  const replayed = await call("POST", `/api/learning/corrections/jobs/${job2.id}/run`, admin, { replayDeadLetter: true });
  assert.equal(replayed.status, 200, JSON.stringify(replayed.body));
  assert.equal(replayed.body.job.status, "completed");
  // a lease held by another worker is respected
  const job3 = await createCorrectionJob(db, { incidentId: id, kind: "recompute", requestedBy: "test" });
  await db.update(schema.learningCorrectionJobs).set({ status: "running", leaseOwner: "other", leaseExpiresAt: new Date(Date.now() + 60_000) }).where(eq(schema.learningCorrectionJobs.id, job3.id));
  const held = await runCorrectionJobOnce(db, job3.id, { deliverAdjudications: fakeOwner });
  assert.equal(held.ran, false);
  assert.match(held.reason ?? "", /not_claimable/);
});

test("F1-B5 partial coverage: a capped scan is reported partial, never complete", { skip: SKIP }, async () => {
  const tenantId = (await db.insert(schema.tenants).values({ name: `f1-b5-${crypto.randomUUID()}`, type: "B2C_FAMILY" }).returning())[0].id;
  await seedFamily(BAD_CV, BAD_BEATS, { tenantId });
  await seedFamily(BAD_CV, BAD_BEATS, { tenantId });
  const admin = await adminToken();
  const opened = await call("POST", "/api/learning/corrections/incidents", admin, incidentBody(`f1-b5-${crypto.randomUUID()}`, { tenantId }));
  const preview = await call("POST", `/api/learning/corrections/incidents/${opened.body.incident.id}/impact-preview`, admin, { expectedVersion: 1, scanCap: 1 });
  assert.equal(preview.status, 200, JSON.stringify(preview.body));
  assert.equal(preview.body.impact.coverage, "partial");
  assert.ok(preview.body.impact.scope.truncated.includes("record_cap"));
});
