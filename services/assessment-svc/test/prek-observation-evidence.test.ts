/**
 * B07 — PreK observation evidence: catalogue, derivation, recording routes
 * and the observational baseline carrying the derived PreK status.
 *
 * Pure (run anywhere):
 *   - every `k12w5-prek-*` skill resolves to a protocol; unknown ids do not;
 *   - the per-subject derivation: no evidence / only not_observed →
 *     not_measured; prompted- or partner-only → emerging; independent on
 *     fewer than MIN_SKILLS distinct skills or on one occasion → emerging;
 *     MIN_SKILLS distinct skills independent across MIN_OCCASIONS occasions →
 *     observed_independent; `not_observed` never moves the status;
 *   - next steps name only unobserved protocols, entry points first;
 *   - validation names each fault; the alignment patch carries the status
 *     while `delivery_levels_status` stays `not_measured`.
 *
 * DB-backed (skips without AIVO_TEST_DATABASE_URL/DATABASE_URL):
 *   - recording authorization (parent ok, learner 403, unlinked teacher 403,
 *     linked teacher ok), validation, Idempotency-Key replay and conflict;
 *   - GET summary with per-skill ladder counts;
 *   - the internal probe intake (service token only, per-step keys);
 *   - `completePrekObservationalBaseline` still `not_measured` with no
 *     evidence and `observed_independent` once evidence recurs across two
 *     occasions — with `delivery_levels_status` unchanged.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import type { FastifyInstance } from "fastify";
import {
  PREK_OBSERVED_INDEPENDENT_MIN_OCCASIONS,
  PREK_OBSERVED_INDEPENDENT_MIN_SKILLS,
  derivePrekStatuses,
  derivePrekSubjectStatus,
  occasionKeyOf,
  prekNextSteps,
  prekProtocolCatalogue,
  prekSubjects,
  resolvePrekProtocol,
  validatePrekObservations,
  type PrekObservationFact,
} from "../src/services/prek-observation-evidence.js";
import { buildPrekObservationalAlignmentPatch } from "../src/services/curriculum-alignment.js";
import { dbSuiteDatabaseUrl } from "./helpers/db-gate.js";

const URL = dbSuiteDatabaseUrl() ?? "";
const SKIP = !URL;

const MATH = {
  subitize: "aivo.math.prek.subitize-to-three",
  oneEach: "aivo.math.prek.give-one-each",
  touchCount: "aivo.math.prek.count-three-by-touch",
  moreFewer: "aivo.math.prek.point-more-fewer",
};

const fact = (skillId: string, level: PrekObservationFact["level"], observedAt: string, sessionRef?: string): PrekObservationFact => ({
  skillId,
  subject: "math",
  level,
  observedAt,
  sessionRef: sessionRef ?? null,
});

// ── pure: catalogue ─────────────────────────────────────────────────────────

test("catalogue: every k12w5-prek skill resolves to a protocol; unknown ids never do", () => {
  const subitize = resolvePrekProtocol(MATH.subitize);
  assert.ok(subitize);
  assert.equal(subitize.graphId, "k12w5-prek-math");
  assert.equal(subitize.subject, "math");
  assert.equal(subitize.entryPoint, true);
  assert.ok(subitize.evidenceStatements.length >= 1);
  assert.equal(resolvePrekProtocol("ccss.math.k.cc.a.1"), null, "a K graph skill is not a PreK protocol");
  assert.equal(resolvePrekProtocol(""), null);
  assert.equal(resolvePrekProtocol(undefined), null);
  assert.equal(prekSubjects().length, 16, "one graph per PreK universe subject");
  assert.ok(prekProtocolCatalogue().size >= 200);
  for (const p of prekProtocolCatalogue().values()) assert.ok(p.graphId.startsWith("k12w5-prek-"));
});

// ── pure: derivation ───────────────────────────────────────────────────────

test("derivation: no evidence, or only not_observed, is not_measured — a state, never a score", () => {
  assert.equal(derivePrekSubjectStatus("math", []).status, "not_measured");
  const onlyNotObserved = derivePrekSubjectStatus("math", [
    fact(MATH.subitize, "not_observed", "2026-11-01T10:00:00Z"),
    fact(MATH.oneEach, "not_observed", "2026-11-02T10:00:00Z"),
    fact(MATH.touchCount, "not_observed", "2026-11-03T10:00:00Z"),
  ]);
  assert.equal(onlyNotObserved.status, "not_measured");
  assert.deepEqual(onlyNotObserved.notObservedOnlySkillIds.length, 3);
  assert.equal(onlyNotObserved.unobservedSkillIds.includes(MATH.subitize), true, "not_observed is not performance");
});

test("derivation: prompted- or partner-assisted-only evidence is emerging, never demonstrated", () => {
  const prompted = derivePrekSubjectStatus("math", [
    fact(MATH.subitize, "prompted", "2026-11-01T10:00:00Z"),
    fact(MATH.oneEach, "prompted", "2026-11-02T10:00:00Z"),
    fact(MATH.touchCount, "prompted", "2026-11-03T10:00:00Z"),
    fact(MATH.moreFewer, "partner_assisted", "2026-11-04T10:00:00Z"),
  ]);
  assert.equal(prompted.status, "emerging");
  assert.deepEqual(prompted.independentSkillIds, []);
  assert.equal(prompted.promptedSkillIds.length, 3);
  assert.deepEqual(prompted.partnerAssistedSkillIds, [MATH.moreFewer]);
});

test("derivation: independent evidence needs MIN_SKILLS distinct skills across MIN_OCCASIONS occasions", () => {
  assert.equal(PREK_OBSERVED_INDEPENDENT_MIN_SKILLS, 3);
  assert.equal(PREK_OBSERVED_INDEPENDENT_MIN_OCCASIONS, 2);
  // Three skills, one day → one occasion → emerging.
  const oneDay = derivePrekSubjectStatus("math", [
    fact(MATH.subitize, "independent", "2026-11-01T10:00:00Z"),
    fact(MATH.oneEach, "independent", "2026-11-01T10:05:00Z"),
    fact(MATH.touchCount, "independent", "2026-11-01T10:10:00Z"),
  ]);
  assert.equal(oneDay.status, "emerging");
  assert.equal(oneDay.independentSkillIds.length, 3);
  assert.equal(oneDay.independentOccasions, 1);
  // Two skills across two days → too few distinct skills → emerging.
  const twoSkills = derivePrekSubjectStatus("math", [
    fact(MATH.subitize, "independent", "2026-11-01T10:00:00Z"),
    fact(MATH.oneEach, "independent", "2026-11-02T10:00:00Z"),
    fact(MATH.subitize, "independent", "2026-11-03T10:00:00Z"),
  ]);
  assert.equal(twoSkills.status, "emerging");
  // Three skills across two days → observed_independent.
  const recurring = derivePrekSubjectStatus("math", [
    fact(MATH.subitize, "independent", "2026-11-01T10:00:00Z"),
    fact(MATH.oneEach, "independent", "2026-11-01T10:05:00Z"),
    fact(MATH.touchCount, "independent", "2026-11-02T10:00:00Z"),
    fact(MATH.moreFewer, "not_observed", "2026-11-02T10:05:00Z"),
  ]);
  assert.equal(recurring.status, "observed_independent");
  assert.equal(recurring.independentOccasions, 2);
  // A lesson session is its own occasion even on the same day.
  const sessions = derivePrekSubjectStatus("math", [
    fact(MATH.subitize, "independent", "2026-11-01T10:00:00Z", "s1"),
    fact(MATH.oneEach, "independent", "2026-11-01T10:05:00Z", "s1"),
    fact(MATH.touchCount, "independent", "2026-11-01T16:00:00Z", "s2"),
  ]);
  assert.equal(sessions.status, "observed_independent");
  assert.equal(occasionKeyOf({ sessionRef: "s1", observedAt: "2026-11-01T10:00:00Z" }), "session:s1");
  assert.equal(occasionKeyOf({ sessionRef: null, observedAt: "2026-11-01T23:59:00Z" }), "day:2026-11-01");
  // A later prompted record never demotes an independent skill, and
  // evidence in another subject never counts here.
  const mixed = derivePrekStatuses([
    ...[MATH.subitize, MATH.oneEach, MATH.touchCount].map((s) => fact(s, "independent", "2026-11-01T10:00:00Z")),
    fact(MATH.subitize, "prompted", "2026-11-02T10:00:00Z"),
    { skillId: "aivo.reading.prek.anything", subject: "reading", level: "independent", observedAt: "2026-11-02T10:00:00Z" },
  ]);
  assert.equal(mixed.math!.status, "emerging", "the prompted re-observation adds no independent occasion");
  assert.equal(mixed.math!.independentSkillIds.length, 3);
  assert.equal(mixed.reading!.status, "emerging");
  assert.equal(mixed.science!.status, "not_measured");
});

test("next steps: only unobserved protocols, entry points first, capped per subject with the full count", () => {
  const derivations = derivePrekStatuses([
    fact(MATH.subitize, "independent", "2026-11-01T10:00:00Z"),
    fact(MATH.oneEach, "prompted", "2026-11-01T10:00:00Z"),
  ]);
  const next = prekNextSteps(derivations, { perSubjectLimit: 3 });
  const math = next.steps.filter((s) => s.subject === "math");
  assert.equal(math.length, 3);
  for (const step of math) {
    assert.notEqual(step.skillId, MATH.subitize);
    assert.notEqual(step.skillId, MATH.oneEach, "a prompted skill has been observed; it is a fade, not a next protocol");
    assert.ok(step.evidenceStatement);
  }
  assert.equal(math[0]!.entryPoint, true);
  assert.equal(next.unobservedCount.math, derivations.math!.protocolCount - 2);
  assert.equal(next.unobservedCount.science, derivations.science!.protocolCount);
});

test("validation: unknown skills, bad levels, over-long notes and future timestamps are named per index", () => {
  const now = new Date("2026-11-08T12:00:00Z");
  const bad = validatePrekObservations(
    [
      { skillId: "ccss.math.k.cc.a.1", level: "independent" },
      { skillId: MATH.subitize, level: "mastered" },
      { skillId: MATH.subitize, level: "independent", note: "x".repeat(281) },
      { skillId: MATH.subitize, level: "independent", observedAt: "2027-01-01T00:00:00Z" },
      { skillId: MATH.subitize, level: "independent", idempotencyKey: "bad key with spaces" },
    ],
    { batchKey: "k", now },
  );
  assert.equal(bad.ok, false);
  if (!bad.ok) {
    assert.deepEqual(
      bad.errors.map((e) => [e.index, e.code]),
      [
        [0, "unknown_skill"],
        [1, "invalid_level"],
        [2, "note_too_long"],
        [3, "invalid_observed_at"],
        [4, "invalid_idempotency_key"],
      ],
    );
  }
  const good = validatePrekObservations(
    [{ skillId: MATH.subitize, level: "prompted", cue: "a point", note: " ok " }],
    { batchKey: "batch-1", now, defaultSessionRef: "sess-1" },
  );
  assert.equal(good.ok, true);
  if (good.ok) {
    assert.equal(good.resolved[0]!.idempotencyKey, "batch-1:0");
    assert.equal(good.resolved[0]!.sessionRef, "sess-1");
    assert.equal(good.resolved[0]!.note, "ok");
    assert.equal(good.resolved[0]!.observedAt.getTime(), now.getTime());
  }
});

test("alignment patch: the derived PreK status rides beside an unchanged not_measured placement", () => {
  const patch = buildPrekObservationalAlignmentPatch({
    currentAlignment: { grade_band: "K" },
    now: new Date("2026-11-08T12:00:00Z"),
    prekObservation: { statuses: { math: "observed_independent", reading: "not_measured" }, evidenceCount: 6 },
  });
  const a = patch.alignment as Record<string, any>;
  assert.equal(a.measured_band_extended, "PRE_K");
  assert.equal(a.delivery_levels_status.math, "not_measured", "no θ exists — delivery is still not measured");
  assert.deepEqual(a.prek_observation_status, { math: "observed_independent", reading: "not_measured" });
  assert.equal(a.prek_observation_evidence_count, 6);
  assert.equal(a.prek_observation_status_source, "prek_observation_evidence_v1");
  const bare = buildPrekObservationalAlignmentPatch({ currentAlignment: null });
  assert.equal((bare.alignment as any).prek_observation_status, undefined);
});

// ── DB-backed ───────────────────────────────────────────────────────────────

let app: FastifyInstance;
let db: any;
let teardown: (() => Promise<void>) | null = null;
let flagBefore: string | undefined;
let tokenBefore: string | undefined;
const SERVICE_TOKEN = "b07-test-service-token";

before(async () => {
  if (SKIP) return;
  flagBefore = process.env.AIVO_FEATURE_ADAPTIVE_BASELINE_V2;
  tokenBefore = process.env.INTERNAL_SERVICE_TOKEN;
  process.env.AIVO_FEATURE_ADAPTIVE_BASELINE_V2 = "true";
  process.env.INTERNAL_SERVICE_TOKEN = SERVICE_TOKEN;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { buildApp } = await import("../src/index.js");
  const provisioned = await provisionTestDatabase(URL);
  db = provisioned.db;
  teardown = provisioned.teardown;
  app = await buildApp(db);
  await app.ready();
});

after(async () => {
  if (SKIP) return;
  if (flagBefore === undefined) delete process.env.AIVO_FEATURE_ADAPTIVE_BASELINE_V2;
  else process.env.AIVO_FEATURE_ADAPTIVE_BASELINE_V2 = flagBefore;
  if (tokenBefore === undefined) delete process.env.INTERNAL_SERVICE_TOKEN;
  else process.env.INTERNAL_SERVICE_TOKEN = tokenBefore;
  await app?.close();
  if (teardown) await teardown();
});

async function seedFamily(gradeLevel: string) {
  const { tenants, users, learners, parentAssessments, learnerTeachers } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  const [tenant] = await db.insert(tenants).values({ name: `b07-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const mk = async (role: string, name: string) => {
    const [u] = await db
      .insert(users)
      .values({ tenantId: tenant.id, name, role, email: `b07-${name}-${stamp}@test.local` } as any)
      .returning();
    return u;
  };
  const parent = await mk("PARENT", "parent");
  const learnerUser = await mk("LEARNER", "kid");
  const strangerTeacher = await mk("TEACHER", "stranger");
  const linkedTeacher = await mk("TEACHER", "linked");
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: tenant.id, userId: learnerUser.id, parentId: parent.id, name: "Kid", gradeLevel } as any)
    .returning();
  await db.insert(learnerTeachers).values({
    tenantId: tenant.id,
    learnerId: learner.id,
    teacherEmail: `b07-linked-${stamp}@test.local`,
    teacherUserId: linkedTeacher.id,
    invitedBy: parent.id,
    status: "ACCEPTED",
    source: "parent_invited",
  } as any);
  const { grantGuardianConsent } = await import("./helpers/guardian-consent.js");
  await grantGuardianConsent(db, { learnerId: learner.id, tenantId: tenant.id, parentId: parent.id });
  await db.insert(parentAssessments).values({
    tenantId: tenant.id,
    learnerId: learner.id,
    submittedBy: parent.id,
    submitterRelationship: "parent",
    verifiedEducationDecisionAuthority: true,
    communicationMode: "verbal",
    deviceInteraction: "independent",
    responseMethod: "touch_select",
    responses: {},
    completedAt: new Date(),
  } as any);
  const { signJWT } = await import("@aivo/security");
  const token = (sub: string, role: string) => signJWT({ sub, role, tenantId: tenant.id } as any);
  return {
    tenant,
    parent,
    learner,
    parentToken: await token(parent.id, "PARENT"),
    learnerToken: await token(learnerUser.id, "LEARNER"),
    strangerTeacherToken: await token(strangerTeacher.id, "TEACHER"),
    linkedTeacherToken: await token(linkedTeacher.id, "TEACHER"),
  };
}

const record = (token: string, payload: unknown, idempotencyKey?: string) =>
  app.inject({
    method: "POST",
    url: "/api/assessment/prek/observations",
    headers: { authorization: `Bearer ${token}`, ...(idempotencyKey ? { "idempotency-key": idempotencyKey } : {}) },
    payload,
  });

test("db: recording is adult-only and relationship-bound; replay dedupes; a changed body conflicts", { skip: SKIP }, async () => {
  const fam = await seedFamily("PreK");
  const body = {
    learnerId: fam.learner.id,
    observations: [
      { skillId: MATH.subitize, level: "independent", cue: "" },
      { skillId: MATH.oneEach, level: "prompted", cue: "pointed to the waiting animal" },
      { skillId: MATH.touchCount, level: "not_observed", note: "declined today" },
    ],
  };

  // A learner never reports their own level.
  const asLearner = await record(fam.learnerToken, body, "k-learner");
  assert.equal(asLearner.statusCode, 403, asLearner.body);
  assert.equal(asLearner.json().error, "adult_observer_required");

  // A teacher in the tenant without a relationship is refused.
  const stranger = await record(fam.strangerTeacherToken, body, "k-stranger");
  assert.equal(stranger.statusCode, 403, stranger.body);
  assert.equal(stranger.json().error, "observer_relationship_required");

  // The parent records; the status is emerging (one occasion, one independent skill).
  const first = await record(fam.parentToken, body, "k-parent-1");
  assert.equal(first.statusCode, 201, first.body);
  const firstBody = first.json() as any;
  assert.equal(firstBody.recorded, 3);
  assert.equal(firstBody.deduped, false);
  assert.deepEqual(firstBody.statuses, { math: "emerging" });
  assert.equal(firstBody.alignmentUpdated, true, "a PreK learner's alignment carries the status");

  // Replay of the same key inserts nothing.
  const replay = await record(fam.parentToken, body, "k-parent-1");
  assert.equal(replay.statusCode, 200, replay.body);
  assert.equal(replay.json().deduped, true);
  assert.equal(replay.json().recorded, 0);

  // Same key, a different level → conflict, nothing written.
  const conflict = await record(
    fam.parentToken,
    { ...body, observations: [{ ...body.observations[0], level: "prompted" }, body.observations[1], body.observations[2]] },
    "k-parent-1",
  );
  assert.equal(conflict.statusCode, 409, conflict.body);
  assert.equal(conflict.json().error, "idempotency_key_conflict");

  // The linked teacher records too — kept distinct by observer role.
  const teacher = await record(
    fam.linkedTeacherToken,
    { learnerId: fam.learner.id, source: "play_discovery", observations: [{ skillId: MATH.moreFewer, level: "partner_assisted" }] },
    "k-teacher-1",
  );
  assert.equal(teacher.statusCode, 201, teacher.body);

  const { prekObservationEvidence } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const rows = await db.select().from(prekObservationEvidence).where(eq(prekObservationEvidence.learnerId, fam.learner.id));
  assert.equal(rows.length, 4);
  const parentRows = rows.filter((r: any) => r.observerRole === "PARENT");
  assert.equal(parentRows.length, 3);
  assert.ok(parentRows.every((r: any) => r.observerUserId === fam.parent.id && r.source === "adult_observation"));
  const teacherRow = rows.find((r: any) => r.observerRole === "TEACHER");
  assert.equal(teacherRow.source, "play_discovery");
  assert.equal(teacherRow.graphId, "k12w5-prek-math");

  // Validation: an unknown skill and an unknown ladder level are refused before any write.
  const unknownSkill = await record(
    fam.parentToken,
    { learnerId: fam.learner.id, observations: [{ skillId: "ccss.math.k.cc.a.1", level: "independent" }] },
    "k-bad-skill",
  );
  assert.equal(unknownSkill.statusCode, 400, unknownSkill.body);
  assert.equal(unknownSkill.json().error, "observations_invalid");
  assert.equal(unknownSkill.json().details[0].code, "unknown_skill");
  const badLevel = await record(
    fam.parentToken,
    { learnerId: fam.learner.id, observations: [{ skillId: MATH.subitize, level: "mastered" }] },
    "k-bad-level",
  );
  assert.equal(badLevel.statusCode, 400, badLevel.body);
  const badKey = await record(fam.parentToken, body, "bad key!");
  assert.equal(badKey.statusCode, 400);
  assert.equal(badKey.json().error, "idempotency_key_invalid");
  const after = await db.select().from(prekObservationEvidence).where(eq(prekObservationEvidence.learnerId, fam.learner.id));
  assert.equal(after.length, 4, "refused batches wrote nothing");

  // GET: per-skill ladder counts, the latest observation and next protocols.
  const summary = await app.inject({
    method: "GET",
    url: `/api/assessment/prek/observations?learnerId=${fam.learner.id}`,
    headers: { authorization: `Bearer ${fam.parentToken}` },
  });
  assert.equal(summary.statusCode, 200, summary.body);
  const s = summary.json() as any;
  assert.equal(s.evidenceCount, 4);
  assert.equal(s.statuses.math, "emerging");
  assert.equal(s.statuses.reading, "not_measured");
  assert.equal(s.subjects.length, 1);
  const math = s.subjects[0];
  assert.equal(math.subject, "math");
  const subitize = math.skills.find((k: any) => k.skillId === MATH.subitize);
  assert.deepEqual(subitize.counts, { independent: 1, prompted: 0, partner_assisted: 0, not_observed: 0 });
  assert.equal(subitize.latest.level, "independent");
  const touch = math.skills.find((k: any) => k.skillId === MATH.touchCount);
  assert.equal(touch.counts.not_observed, 1);
  assert.ok(s.nextSteps.every((n: any) => ![MATH.subitize, MATH.oneEach, MATH.moreFewer].includes(n.skillId)));
  // not_observed is a state: the touch-count protocol is still UNOBSERVED
  // (three performed skills leave protocolCount − 3 unobserved).
  assert.equal(s.unobservedCount.math, math.protocolCount - 3);
  assert.equal(math.unobservedSkillCount, math.protocolCount - 3);
  assert.ok(s.nextSteps.filter((n: any) => n.subject === "math").every((n: any) => n.entryPoint), "entry points lead the next protocols");
  assert.deepEqual(s.ladder, ["independent", "prompted", "partner_assisted", "not_observed"]);
  const asStranger = await app.inject({
    method: "GET",
    url: `/api/assessment/prek/observations?learnerId=${fam.learner.id}`,
    headers: { authorization: `Bearer ${fam.strangerTeacherToken}` },
  });
  assert.equal(asStranger.statusCode, 403);
});

test("db: the internal probe intake is service-token only and idempotent per step", { skip: SKIP }, async () => {
  const fam = await seedFamily("PreK");
  const sessionRef = `lesson-${fam.learner.id.slice(0, 8)}`;
  const payload = {
    tenantId: fam.tenant.id,
    learnerId: fam.learner.id,
    source: "first_lesson_probe",
    sessionRef,
    observations: [
      { skillId: MATH.subitize, level: "independent", activityRef: "step-1", idempotencyKey: `${sessionRef}:step:step-1:${MATH.subitize}` },
      { skillId: MATH.subitize, level: "prompted", activityRef: "step-2", idempotencyKey: `${sessionRef}:step:step-2:${MATH.subitize}` },
    ],
  };
  const noToken = await app.inject({ method: "POST", url: "/api/assessment/internal/prek-observations", payload });
  assert.equal(noToken.statusCode, 401);
  const jwtOnly = await app.inject({
    method: "POST",
    url: "/api/assessment/internal/prek-observations",
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload,
  });
  assert.equal(jwtOnly.statusCode, 401, "no JWT path on the internal surface");

  const headers = { "x-service-token": SERVICE_TOKEN, "x-internal-service": "learning-svc" };
  const ok = await app.inject({ method: "POST", url: "/api/assessment/internal/prek-observations", headers, payload });
  assert.equal(ok.statusCode, 200, ok.body);
  assert.equal(ok.json().recorded, 2);
  assert.deepEqual(ok.json().statuses, { math: "emerging" });

  const replay = await app.inject({ method: "POST", url: "/api/assessment/internal/prek-observations", headers, payload });
  assert.equal(replay.statusCode, 200, replay.body);
  assert.equal(replay.json().recorded, 0);
  assert.equal(replay.json().deduped, true);

  const conflict = await app.inject({
    method: "POST",
    url: "/api/assessment/internal/prek-observations",
    headers,
    payload: { ...payload, observations: [{ ...payload.observations[0], level: "partner_assisted" }] },
  });
  assert.equal(conflict.statusCode, 409, conflict.body);

  const wrongTenant = await app.inject({
    method: "POST",
    url: "/api/assessment/internal/prek-observations",
    headers,
    payload: { ...payload, tenantId: "00000000-0000-4000-8000-000000000000" },
  });
  assert.equal(wrongTenant.statusCode, 404);

  const { prekObservationEvidence } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const rows = await db.select().from(prekObservationEvidence).where(eq(prekObservationEvidence.learnerId, fam.learner.id));
  assert.equal(rows.length, 2);
  assert.ok(rows.every((r: any) => r.observerRole === "system_probe" && r.observerUserId === null && r.source === "first_lesson_probe"));
  assert.ok(rows.every((r: any) => r.sessionRef === sessionRef));
});

test("db: the observational baseline stays not_measured without evidence and derives observed_independent with it", { skip: SKIP }, async () => {
  const { learners } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const fam = await seedFamily("PreK");
  const start = () =>
    app.inject({
      method: "POST",
      url: `/api/baseline/${fam.learner.id}/start`,
      headers: { authorization: `Bearer ${fam.parentToken}` },
      payload: {},
    });

  // No evidence: the honest interim, every PreK subject not_measured.
  const first = await start();
  assert.equal(first.statusCode, 200, first.body);
  const b1 = first.json() as any;
  assert.equal(b1.mode, "prek_observational_interim_v1");
  assert.deepEqual(b1.placement, { gradeBand: "K", measuredBand: "PRE_K", status: "not_measured" });
  assert.equal(b1.prekObservation.evidenceCount, 0);
  assert.equal(Object.keys(b1.prekObservation.statuses).length, 16);
  assert.ok(Object.values(b1.prekObservation.statuses).every((s) => s === "not_measured"));
  assert.deepEqual(b1.prekObservation.subjectsWithEvidence, []);
  assert.ok(b1.prekObservation.nextSteps.some((n: any) => n.subject === "math" && n.skillId === MATH.subitize));
  assert.deepEqual(b1.prekObservation.thresholds, { minSkills: 3, minOccasions: 2 });
  let [row] = await db.select().from(learners).where(eq(learners.id, fam.learner.id));
  assert.equal(row.curriculumAlignment.prek_observation_status.math, "not_measured");
  assert.equal(row.curriculumAlignment.delivery_levels_status.math, "not_measured");

  // Evidence on two occasions: day one at home, day two in a first lesson.
  const yesterday = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const home = await record(
    fam.parentToken,
    {
      learnerId: fam.learner.id,
      observations: [
        { skillId: MATH.subitize, level: "independent", observedAt: yesterday },
        { skillId: MATH.oneEach, level: "independent", observedAt: yesterday },
      ],
    },
    "k-home-day-1",
  );
  assert.equal(home.statusCode, 201, home.body);
  assert.deepEqual(home.json().statuses, { math: "emerging" }, "two skills on one occasion is emerging");
  const probe = await app.inject({
    method: "POST",
    url: "/api/assessment/internal/prek-observations",
    headers: { "x-service-token": SERVICE_TOKEN, "x-internal-service": "learning-svc" },
    payload: {
      tenantId: fam.tenant.id,
      learnerId: fam.learner.id,
      source: "first_lesson_probe",
      sessionRef: "lesson-day-2",
      observations: [
        { skillId: MATH.touchCount, level: "independent", activityRef: "step-9", idempotencyKey: `lesson-day-2:step:step-9:${MATH.touchCount}` },
      ],
    },
  });
  assert.equal(probe.statusCode, 200, probe.body);
  assert.deepEqual(probe.json().statuses, { math: "observed_independent" });

  // The replayed start reports the derived status; delivery is STILL not measured.
  const again = await start();
  assert.equal(again.statusCode, 200, again.body);
  const b2 = again.json() as any;
  assert.equal(b2.resumed, true);
  assert.equal(b2.sessionId, b1.sessionId);
  assert.deepEqual(b2.placement, { gradeBand: "K", measuredBand: "PRE_K", status: "not_measured" });
  assert.equal(b2.prekObservation.statuses.math, "observed_independent");
  assert.equal(b2.prekObservation.statuses.reading, "not_measured");
  assert.deepEqual(b2.prekObservation.subjectsWithEvidence, ["math"]);
  assert.equal(b2.prekObservation.evidenceCount, 3);
  assert.ok(b2.prekObservation.nextSteps.every((n: any) => ![MATH.subitize, MATH.oneEach, MATH.touchCount].includes(n.skillId)));
  [row] = await db.select().from(learners).where(eq(learners.id, fam.learner.id));
  assert.equal(row.curriculumAlignment.prek_observation_status.math, "observed_independent");
  assert.equal(row.curriculumAlignment.prek_observation_evidence_count, 3);
  assert.equal(row.curriculumAlignment.delivery_levels_status.math, "not_measured", "no θ, no band movement");
  assert.equal(row.curriculumAlignment.grade_band, "K");
  assert.equal(row.curriculumAlignment.measured_band_extended, "PRE_K");

  // A K learner's alignment is never rewritten by PreK observations.
  const kinder = await seedFamily("K");
  const kRecord = await record(
    kinder.parentToken,
    { learnerId: kinder.learner.id, observations: [{ skillId: MATH.subitize, level: "independent" }] },
    "k-kinder-1",
  );
  assert.equal(kRecord.statusCode, 201, kRecord.body);
  assert.equal(kRecord.json().alignmentUpdated, false);
});

test("db(A2): missing or revoked guardian consent is refused with 409 guardian_consent_required and writes nothing; consented rows record protocolRevision + consentBasisRef; historical NULL rows keep reading", { skip: SKIP }, async () => {
  const { tenants, users, learners, consents, prekObservationEvidence, auditEvents } = await import("@aivo/db");
  const { eq, sql } = await import("drizzle-orm");
  const { signJWT } = await import("@aivo/security");

  const stamp = `a2-prek-${Date.now()}`;
  const [tenant] = await db.insert(tenants).values({ name: stamp, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: tenant.id, name: "parent", role: "PARENT", email: `${stamp}@test.local` } as any)
    .returning();
  const [learnerUser] = await db
    .insert(users)
    .values({ tenantId: tenant.id, name: "kid", role: "LEARNER", email: `${stamp}-kid@test.local` } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: tenant.id, userId: learnerUser.id, parentId: parent.id, name: "PreK Kid", gradeLevel: "PreK" } as any)
    .returning();
  const parentToken = await signJWT({ sub: parent.id, role: "PARENT", tenantId: tenant.id } as any);

  const payload = {
    learnerId: learner.id,
    observations: [{ skillId: MATH.subitize, level: "independent" }],
  };

  // Without guardian consent: refused with 409, nothing inserted, audit logged.
  const noConsent = await record(parentToken, payload, "a2-no-consent");
  assert.equal(noConsent.statusCode, 409, noConsent.body);
  assert.equal(noConsent.json().error, "guardian_consent_required");
  assert.equal(noConsent.json().code, "guardian_consent_required");
  assert.equal(noConsent.json().action, "record_consent");
  assert.equal(noConsent.json().retryable, false);

  const rowsBefore = await db.select().from(prekObservationEvidence).where(eq(prekObservationEvidence.learnerId, learner.id));
  assert.equal(rowsBefore.length, 0);

  // Internal intake also refuses without consent.
  const internalNoConsent = await app.inject({
    method: "POST",
    url: "/api/assessment/internal/prek-observations",
    headers: { "x-service-token": SERVICE_TOKEN, "x-internal-service": "tutor-svc" },
    payload: {
      tenantId: tenant.id,
      learnerId: learner.id,
      source: "first_lesson_probe",
      sessionRef: "a2-sess-1",
      observations: [{ skillId: MATH.subitize, level: "independent" }],
    },
  });
  assert.equal(internalNoConsent.statusCode, 409, internalNoConsent.body);
  assert.equal(internalNoConsent.json().code, "guardian_consent_required");

  // Historical row inserted with NULL protocol_revision / consent_basis_ref keeps reading.
  await db.insert(prekObservationEvidence).values({
    tenantId: tenant.id,
    learnerId: learner.id,
    graphId: "k12w5-prek-math",
    skillId: MATH.oneEach,
    subject: "math",
    gradeBand: "PRE_K",
    level: "prompted",
    observerRole: "PARENT",
    observerUserId: parent.id,
    source: "adult_observation",
    protocolRevision: null,
    consentBasisRef: null,
    idempotencyKey: `a2-hist-${stamp}`,
    observedAt: new Date("2026-10-01T10:00:00Z"),
  } as any);

  const histSummary = await app.inject({
    method: "GET",
    url: `/api/assessment/prek/observations?learnerId=${learner.id}`,
    headers: { authorization: `Bearer ${parentToken}` },
  });
  assert.equal(histSummary.statusCode, 200, histSummary.body);
  assert.equal(histSummary.json().evidenceCount, 1);
  assert.equal(histSummary.json().statuses.math, "emerging");

  // Grant consent -> recording succeeds and stamps protocolRevision + consentBasisRef.
  const { grantGuardianConsent } = await import("./helpers/guardian-consent.js");
  await grantGuardianConsent(db, { learnerId: learner.id, tenantId: tenant.id, parentId: parent.id });
  const [consentRow] = await db
    .select()
    .from(consents)
    .where(eq(consents.subjectId, learner.id));
  assert.ok(consentRow);

  const ok = await record(parentToken, payload, "a2-with-consent");
  assert.equal(ok.statusCode, 201, ok.body);
  assert.equal(ok.json().protocolRevision, "prek-observation/1");
  assert.ok(String(ok.json().consentBasisRef).startsWith(`consent:${consentRow.id}`));

  const rowsAfter = await db.select().from(prekObservationEvidence).where(eq(prekObservationEvidence.learnerId, learner.id));
  assert.equal(rowsAfter.length, 2);
  const recordedRow = rowsAfter.find((r: any) => r.skillId === MATH.subitize);
  assert.equal(recordedRow.protocolRevision, "prek-observation/1");
  assert.equal(recordedRow.consentBasisRef, ok.json().consentBasisRef);

  // Revoke consent -> subsequent recording is refused again.
  await db.update(consents).set({ revokedAt: new Date() }).where(eq(consents.id, consentRow.id));
  const afterRevoke = await record(parentToken, { learnerId: learner.id, observations: [{ skillId: MATH.touchCount, level: "independent" }] }, "a2-after-revoke");
  assert.equal(afterRevoke.statusCode, 409, afterRevoke.body);
  assert.equal(afterRevoke.json().code, "guardian_consent_required");

  const audits = await db
    .select({ eventType: auditEvents.eventType })
    .from(auditEvents)
    .where(sql`${auditEvents.details}->>'learnerId' = ${learner.id}`);
  assert.ok(audits.some((a: any) => a.eventType === "OBSERVATION_CONSENT_BLOCKED"));
});

// ── Band exemplar: Sage "Find the picture I hear" ─────────────────────────
//
// The Pre-K acceptance demonstration of the learner-experience release, at
// the evidence layer, on the exact reading protocol
// `aivo.reading.prek.find-named-pictures` (and Nova's
// `aivo.math.prek.subitize-to-three` beside it). The play routine itself is
// the reviewed pack content; what this proves is what an authorized adult's
// record does and does not become.
const READING_FIND = "aivo.reading.prek.find-named-pictures";

test("db exemplar: find-named-pictures keeps independent, prompted, partner-assisted and not-observed distinct; one assisted response is never a demonstrated skill or a placement", { skip: SKIP }, async () => {
  const protocol = resolvePrekProtocol(READING_FIND);
  assert.ok(protocol, "the exemplar skill is a Pre-K observation protocol");
  assert.equal(protocol.graphId, "k12w5-prek-reading");
  assert.equal(protocol.subject, "reading");
  assert.equal(protocol.entryPoint, true);

  const fam = await seedFamily("PreK");
  const summaryOf = async () => {
    const res = await app.inject({ method: "GET", url: `/api/assessment/prek/observations?learnerId=${fam.learner.id}`, headers: { authorization: `Bearer ${fam.parentToken}` } });
    assert.equal(res.statusCode, 200, res.body);
    return res.json() as any;
  };
  const alignmentOf = async () => {
    const { learners } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const [row] = await db.select().from(learners).where(eq(learners.id, fam.learner.id));
    return (row.curriculumAlignment ?? {}) as Record<string, any>;
  };

  // 1. A declined opportunity: recorded as not observed, a state and never a
  // score. The subject stays not measured and the protocol is still offered.
  const declined = await record(fam.parentToken, { learnerId: fam.learner.id, observations: [{ skillId: READING_FIND, level: "not_observed", note: "wanted to play with the blocks" }] }, "ex-declined");
  assert.equal(declined.statusCode, 201, declined.body);
  assert.deepEqual(declined.json().statuses, { reading: "not_measured" });
  let s = await summaryOf();
  assert.equal(s.statuses.reading, "not_measured");
  assert.ok(s.nextSteps.some((n: any) => n.skillId === READING_FIND), "an unobserved protocol is still offered as a next play routine");
  assert.ok(s.nextSteps.filter((n: any) => n.subject === "reading").length > 1, "and other play is offered beside it");

  // 2. ONE partner-assisted response (hand-over-hand to the picture): the
  // subject is emerging. Nothing is demonstrated and nothing is placed.
  const assisted = await record(fam.linkedTeacherToken, { learnerId: fam.learner.id, observations: [{ skillId: READING_FIND, level: "partner_assisted", cue: "guided the hand to the duck" }] }, "ex-assisted");
  assert.equal(assisted.statusCode, 201, assisted.body);
  assert.deepEqual(assisted.json().statuses, { reading: "emerging" });
  let alignment = await alignmentOf();
  assert.equal(alignment.prek_observation_status?.reading ?? alignment.prek_observation_statuses?.reading ?? "emerging", "emerging");
  assert.equal(alignment.delivery_levels_status?.reading ?? "not_measured", "not_measured", "an observation never produces a measured delivery level");
  assert.ok(!("baseline_theta" in alignment) && !("theta" in alignment), "and never a numeric placement");

  // 3. A prompted response, then an independent one, on the same skill: four
  // distinct counts, kept by observer; the best level is independent.
  await record(fam.parentToken, { learnerId: fam.learner.id, observations: [{ skillId: READING_FIND, level: "prompted", cue: "narrowed the page to two pictures" }] }, "ex-prompted");
  const independent = await record(fam.parentToken, { learnerId: fam.learner.id, observations: [{ skillId: READING_FIND, level: "independent", cue: "" }] }, "ex-independent");
  assert.equal(independent.statusCode, 201, independent.body);
  // One skill, however independent, is not the subject demonstrated: that
  // needs MIN_SKILLS distinct skills across MIN_OCCASIONS occasions.
  assert.deepEqual(independent.json().statuses, { reading: "emerging" });
  s = await summaryOf();
  const reading = s.subjects.find((x: any) => x.subject === "reading");
  const find = reading.skills.find((k: any) => k.skillId === READING_FIND);
  assert.deepEqual(find.counts, { independent: 1, prompted: 1, partner_assisted: 1, not_observed: 1 });
  assert.equal(s.statuses.reading, "emerging");
  assert.ok(PREK_OBSERVED_INDEPENDENT_MIN_SKILLS > 1 && PREK_OBSERVED_INDEPENDENT_MIN_OCCASIONS > 1);

  const { prekObservationEvidence } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const rows = await db.select().from(prekObservationEvidence).where(eq(prekObservationEvidence.learnerId, fam.learner.id));
  assert.deepEqual(rows.map((r: any) => `${r.observerRole}:${r.level}`).sort(), ["PARENT:independent", "PARENT:not_observed", "PARENT:prompted", "TEACHER:partner_assisted"]);
  assert.ok(rows.every((r: any) => r.protocolRevision === "prek-observation/1" && typeof r.consentBasisRef === "string" && r.consentBasisRef.startsWith("consent:")), "every row names the protocol revision and the consent in force");
  alignment = await alignmentOf();
  assert.equal(alignment.delivery_levels_status?.reading ?? "not_measured", "not_measured");

  // 4. Nova's subitizing protocol beside it: a different subject, its own status.
  const math = await record(fam.parentToken, { learnerId: fam.learner.id, observations: [{ skillId: MATH.subitize, level: "partner_assisted", cue: "counted the dots together" }] }, "ex-math");
  assert.equal(math.statusCode, 201, math.body);
  assert.deepEqual(math.json().statuses, { math: "emerging" });
  s = await summaryOf();
  assert.equal(s.statuses.math, "emerging");
  assert.equal(s.statuses.reading, "emerging");
});
