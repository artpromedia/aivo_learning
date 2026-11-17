/**
 * K6 — kindergarten facilitator observations on the PreK observation table,
 * kept apart by grade band (docs/backend-prek12-adaptive-2026-11-08/
 * contracts-k1-k6.md, K6).
 *
 * Pure (run anywhere):
 *   - the K catalogue holds every gradeBand-"K" skill of the 23 listed
 *     graphs under the universe subject key; the PreK catalogue is unchanged
 *     and neither band resolves the other's skills;
 *   - validation on the K band accepts a K skill and names a PreK skill
 *     `unknown_skill` (and vice versa);
 *   - the per-band derivation: K facts never move a PreK status and PreK
 *     facts never move a K status.
 *
 * DB-backed (skips without AIVO_TEST_DATABASE_URL/DATABASE_URL):
 *   - a K skill is accepted on POST /api/assessment/k/observations (default
 *     source facilitator_observation, grade_band K stored) and rejected on
 *     the PreK route; a PreK skill is rejected on the K route;
 *   - a LEARNER token is 403 adult_observer_required; an unlinked teacher 403;
 *   - Idempotency-Key replay is 200 deduped with nothing inserted; the same
 *     key with a different level is 409;
 *   - statuses and the GET summary are derived over K rows only (PreK rows of
 *     the same learner never surface), with the ladder included;
 *   - the alignment is never written for K rows — for a K learner AND for a
 *     PreK-interim learner.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import type { FastifyInstance } from "fastify";
import {
  K_GRAPH_SUBJECT_KEYS,
  K_OBSERVATION_GRAPH_IDS,
  derivePrekStatuses,
  derivePrekSubjectStatus,
  observationProtocolCatalogue,
  observationSubjects,
  prekProtocolCatalogue,
  prekSubjects,
  resolveObservationProtocol,
  resolvePrekProtocol,
  validatePrekObservations,
  type PrekObservationFact,
} from "../src/services/prek-observation-evidence.js";
import { dbSuiteDatabaseUrl } from "./helpers/db-gate.js";

const URL = dbSuiteDatabaseUrl() ?? "";
const SKIP = !URL;

/** Kindergarten skills (CCSS math K counting & cardinality; CCSS ELA K print concepts). */
const K = {
  countTo100: "ccss-math.K.CC.A.1",
  countForward: "ccss-math.K.CC.A.2",
  writeNumerals: "ccss-math.K.CC.A.3",
  printLeftToRight: "ccss-ela.K.RF.1b",
};
/** A PreK protocol (k12w5-prek-math). */
const PREK_SUBITIZE = "aivo.math.prek.subitize-to-three";

const kFact = (
  skillId: string,
  level: PrekObservationFact["level"],
  observedAt: string,
  sessionRef?: string,
): PrekObservationFact => ({ skillId, subject: "math", level, observedAt, sessionRef: sessionRef ?? null, gradeBand: "K" });

// ── pure: catalogue ─────────────────────────────────────────────────────────

test("K catalogue: every gradeBand-K skill of the listed graphs is a protocol under the universe subject key; PreK is unchanged", () => {
  const k = observationProtocolCatalogue("K");
  assert.ok(k.size >= 300, `K protocols: ${k.size}`);
  const graphs = new Set([...k.values()].map((p) => p.graphId));
  for (const g of graphs) assert.ok((K_OBSERVATION_GRAPH_IDS as readonly string[]).includes(g), g);
  for (const p of k.values()) {
    assert.equal(p.gradeBand, "K");
    assert.equal(p.subject, K_GRAPH_SUBJECT_KEYS[p.graphSubject as keyof typeof K_GRAPH_SUBJECT_KEYS], p.skillId);
    assert.ok(!p.graphId.startsWith("k12w5-prek-"));
  }
  // The 16 universe subject keys, spelled like the PreK graph suffixes.
  assert.deepEqual(observationSubjects("K"), prekSubjects(), "the same 16 subject tokens on both bands");
  assert.equal(observationSubjects("K").length, 16);

  const count = resolveObservationProtocol(K.countTo100, "K");
  assert.ok(count);
  assert.equal(count.graphId, "ccss-math-k");
  assert.equal(count.subject, "math");
  assert.equal(count.entryPoint, true);
  const print = resolveObservationProtocol(K.printLeftToRight, "K");
  assert.ok(print);
  assert.equal(print.subject, "reading", "ela → reading");
  assert.equal(print.graphId, "k12w1-reading-k-8");

  // Neither band resolves the other's skills.
  assert.equal(resolvePrekProtocol(K.countTo100), null, "a K skill is not a PreK protocol");
  assert.equal(resolveObservationProtocol(PREK_SUBITIZE, "K"), null, "a PreK skill is not a K protocol");
  assert.ok(resolvePrekProtocol(PREK_SUBITIZE));
  // PreK untouched: only k12w5-prek-* protocols, all PRE_K.
  for (const p of prekProtocolCatalogue().values()) {
    assert.ok(p.graphId.startsWith("k12w5-prek-"));
    assert.equal(p.gradeBand, "PRE_K");
  }
});

test("validation on the K band accepts K skills and names PreK skills unknown (and vice versa)", () => {
  const now = new Date("2026-11-08T12:00:00Z");
  const onK = validatePrekObservations(
    [
      { skillId: K.countTo100, level: "independent" },
      { skillId: PREK_SUBITIZE, level: "independent" },
    ],
    { batchKey: "k", now, gradeBand: "K" },
  );
  assert.equal(onK.ok, false);
  if (!onK.ok) assert.deepEqual(onK.errors, [{ index: 1, code: "unknown_skill", skillId: PREK_SUBITIZE }]);
  const onPrek = validatePrekObservations([{ skillId: K.countTo100, level: "independent" }], { batchKey: "p", now });
  assert.equal(onPrek.ok, false);
  if (!onPrek.ok) assert.equal(onPrek.errors[0]!.code, "unknown_skill");
  const good = validatePrekObservations([{ skillId: K.countTo100, level: "prompted", cue: "started the count" }], {
    batchKey: "k2",
    now,
    gradeBand: "K",
  });
  assert.equal(good.ok, true);
  if (good.ok) assert.equal(good.resolved[0]!.protocol.gradeBand, "K");
});

test("derivation is per grade band: K facts never move a PreK status and PreK facts never move a K status", () => {
  const facts: PrekObservationFact[] = [
    kFact(K.countTo100, "independent", "2026-11-01T10:00:00Z"),
    kFact(K.countForward, "independent", "2026-11-01T10:05:00Z"),
    kFact(K.writeNumerals, "independent", "2026-11-02T10:00:00Z"),
    // A PreK fact in the same subject (no gradeBand = PRE_K).
    { skillId: PREK_SUBITIZE, subject: "math", level: "independent", observedAt: "2026-11-03T10:00:00Z" },
  ];
  const k = derivePrekSubjectStatus("math", facts, "K");
  assert.equal(k.gradeBand, "K");
  assert.equal(k.status, "observed_independent", "three K skills independent across two days");
  assert.equal(k.observationCount, 3, "the PreK fact is not counted");
  assert.deepEqual(k.independentSkillIds, [K.countTo100, K.countForward, K.writeNumerals]);
  assert.ok(k.protocolCount >= 17, "K math protocols from ccss-math-k + k12w1-math-k-8");

  const prek = derivePrekSubjectStatus("math", facts);
  assert.equal(prek.gradeBand, "PRE_K");
  assert.equal(prek.status, "emerging", "one PreK skill independent on one occasion");
  assert.equal(prek.observationCount, 1);

  const all = derivePrekStatuses(facts, null, "K");
  assert.equal(Object.keys(all).length, 16);
  assert.equal(all.math!.status, "observed_independent");
  assert.equal(all.reading!.status, "not_measured");
});

// ── DB-backed ───────────────────────────────────────────────────────────────

let app: FastifyInstance;
let db: any;
let teardown: (() => Promise<void>) | null = null;
let flagBefore: string | undefined;

before(async () => {
  if (SKIP) return;
  flagBefore = process.env.AIVO_FEATURE_ADAPTIVE_BASELINE_V2;
  process.env.AIVO_FEATURE_ADAPTIVE_BASELINE_V2 = "true";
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
  await app?.close();
  if (teardown) await teardown();
});

async function seedFamily(gradeLevel: string, curriculumAlignment: Record<string, unknown> | null = null) {
  const { tenants, users, learners, parentAssessments, learnerTeachers } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  const [tenant] = await db.insert(tenants).values({ name: `k6-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const mk = async (role: string, name: string) => {
    const [u] = await db
      .insert(users)
      .values({ tenantId: tenant.id, name, role, email: `k6-${name}-${stamp}@test.local` } as any)
      .returning();
    return u;
  };
  const parent = await mk("PARENT", "parent");
  const learnerUser = await mk("LEARNER", "kid");
  const strangerTeacher = await mk("TEACHER", "stranger");
  const linkedTeacher = await mk("TEACHER", "linked");
  const [learner] = await db
    .insert(learners)
    .values({
      tenantId: tenant.id,
      userId: learnerUser.id,
      parentId: parent.id,
      name: "Kid",
      gradeLevel,
      ...(curriculumAlignment ? { curriculumAlignment } : {}),
    } as any)
    .returning();
  await db.insert(learnerTeachers).values({
    tenantId: tenant.id,
    learnerId: learner.id,
    teacherEmail: `k6-linked-${stamp}@test.local`,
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

const post = (path: string, token: string, payload: unknown, idempotencyKey?: string) =>
  app.inject({
    method: "POST",
    url: path,
    headers: { authorization: `Bearer ${token}`, ...(idempotencyKey ? { "idempotency-key": idempotencyKey } : {}) },
    payload,
  });
const K_PATH = "/api/assessment/k/observations";
const PREK_PATH = "/api/assessment/prek/observations";

test("db: a K skill is accepted on the K route (grade_band K, default source facilitator_observation) and rejected on the PreK route", { skip: SKIP }, async () => {
  const fam = await seedFamily("K");
  const body = {
    learnerId: fam.learner.id,
    sessionRef: "k-session-1",
    observations: [
      { skillId: K.countTo100, level: "independent", activityRef: "seg-1:act-1" },
      { skillId: K.countForward, level: "prompted", cue: "started at one", activityRef: "seg-1:act-2" },
    ],
  };

  // LEARNER 403; an unlinked teacher 403 — the PreK rules apply unchanged.
  const asLearner = await post(K_PATH, fam.learnerToken, body, "k6-learner");
  assert.equal(asLearner.statusCode, 403, asLearner.body);
  assert.equal(asLearner.json().error, "adult_observer_required");
  const stranger = await post(K_PATH, fam.strangerTeacherToken, body, "k6-stranger");
  assert.equal(stranger.statusCode, 403, stranger.body);
  assert.equal(stranger.json().error, "observer_relationship_required");

  // The PreK route refuses the K skills before any write.
  const onPrek = await post(PREK_PATH, fam.parentToken, body, "k6-on-prek");
  assert.equal(onPrek.statusCode, 400, onPrek.body);
  assert.equal(onPrek.json().error, "observations_invalid");
  assert.deepEqual(
    onPrek.json().details.map((d: any) => d.code),
    ["unknown_skill", "unknown_skill"],
  );
  // The K route refuses a PreK skill the same way.
  const prekOnK = await post(
    K_PATH,
    fam.parentToken,
    { learnerId: fam.learner.id, observations: [{ skillId: PREK_SUBITIZE, level: "independent" }] },
    "k6-prek-on-k",
  );
  assert.equal(prekOnK.statusCode, 400, prekOnK.body);
  assert.equal(prekOnK.json().details[0].code, "unknown_skill");
  // A PreK-only source is still refused on the K route by the schema.
  const probeSource = await post(K_PATH, fam.parentToken, { ...body, source: "first_lesson_probe" }, "k6-bad-source");
  assert.equal(probeSource.statusCode, 400, probeSource.body);

  // The linked teacher records on the K route.
  const first = await post(K_PATH, fam.linkedTeacherToken, body, "k6-teacher-1");
  assert.equal(first.statusCode, 201, first.body);
  const b = first.json() as any;
  assert.equal(b.gradeBand, "K");
  assert.equal(b.source, "facilitator_observation", "the K default source");
  assert.equal(b.recorded, 2);
  assert.equal(b.deduped, false);
  assert.deepEqual(b.statuses, { math: "emerging" });
  assert.equal(b.alignmentUpdated, false, "K rows never write the alignment");

  // Replay: nothing inserted; a changed level under the same key conflicts.
  const replay = await post(K_PATH, fam.linkedTeacherToken, body, "k6-teacher-1");
  assert.equal(replay.statusCode, 200, replay.body);
  assert.equal(replay.json().deduped, true);
  assert.equal(replay.json().recorded, 0);
  assert.equal(replay.json().dedupedCount, 2);
  const conflict = await post(
    K_PATH,
    fam.linkedTeacherToken,
    { ...body, observations: [{ ...body.observations[0], level: "partner_assisted" }, body.observations[1]] },
    "k6-teacher-1",
  );
  assert.equal(conflict.statusCode, 409, conflict.body);
  assert.equal(conflict.json().error, "idempotency_key_conflict");

  const { prekObservationEvidence, learners } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const rows = await db.select().from(prekObservationEvidence).where(eq(prekObservationEvidence.learnerId, fam.learner.id));
  assert.equal(rows.length, 2, "two rows; refused and replayed batches wrote nothing");
  for (const r of rows) {
    assert.equal(r.gradeBand, "K");
    assert.equal(r.graphId, "ccss-math-k");
    assert.equal(r.subject, "math");
    assert.equal(r.source, "facilitator_observation");
    assert.equal(r.observerRole, "TEACHER");
    assert.equal(r.sessionRef, "k-session-1");
  }
  assert.ok(rows.some((r: any) => r.activityRef === "seg-1:act-1"));
  const [learnerRow] = await db.select().from(learners).where(eq(learners.id, fam.learner.id));
  assert.deepEqual(learnerRow.curriculumAlignment ?? {}, {}, "a K learner's alignment is untouched (the column default)");

  // The audit row names the K event.
  const { auditEvents } = await import("@aivo/db");
  const { sql } = await import("drizzle-orm");
  const audits = await db
    .select({ eventType: auditEvents.eventType, details: auditEvents.details })
    .from(auditEvents)
    .where(sql`${auditEvents.details}->>'learnerId' = ${fam.learner.id}`);
  const kAudit = audits.find((a: any) => a.eventType === "K_OBSERVATIONS_RECORDED");
  assert.ok(kAudit, "K_OBSERVATIONS_RECORDED audited");
  assert.equal(kAudit.details.gradeBand, "K");
  assert.equal(kAudit.details.source, "facilitator_observation");
});

test("db: statuses and the GET summary are derived over K rows only; PreK rows of the same learner never surface", { skip: SKIP }, async () => {
  // A learner who came up from PreK: a PreK row exists beside the K rows.
  const fam = await seedFamily("K", { grade_band: "K", measured_band_extended: "PRE_K", delivery_level_source: "prek_observational_interim" });
  const yesterday = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const prek = await post(
    PREK_PATH,
    fam.parentToken,
    { learnerId: fam.learner.id, observations: [{ skillId: PREK_SUBITIZE, level: "independent", observedAt: yesterday }] },
    "k6-prek-row",
  );
  assert.equal(prek.statusCode, 201, prek.body);
  assert.equal(prek.json().gradeBand, "PRE_K");
  assert.equal(prek.json().alignmentUpdated, true, "the PreK route still writes a PreK-interim learner's alignment");

  // Three K math skills independent across two occasions → observed_independent on the K band.
  const day1 = await post(
    K_PATH,
    fam.parentToken,
    {
      learnerId: fam.learner.id,
      sessionRef: "k-lesson-1",
      observations: [
        { skillId: K.countTo100, level: "independent" },
        { skillId: K.countForward, level: "independent" },
      ],
    },
    "k6-day-1",
  );
  assert.equal(day1.statusCode, 201, day1.body);
  assert.deepEqual(day1.json().statuses, { math: "emerging" }, "two skills on one occasion");
  assert.equal(day1.json().alignmentUpdated, false, "K rows never write the alignment, even for a PreK-interim learner");
  const day2 = await post(
    K_PATH,
    fam.parentToken,
    {
      learnerId: fam.learner.id,
      source: "adult_observation",
      sessionRef: "k-lesson-2",
      observations: [
        { skillId: K.writeNumerals, level: "independent" },
        { skillId: K.printLeftToRight, level: "partner_assisted", cue: "hand over hand" },
      ],
    },
    "k6-day-2",
  );
  assert.equal(day2.statusCode, 201, day2.body);
  assert.deepEqual(day2.json().statuses, { math: "observed_independent", reading: "emerging" });
  assert.equal(day2.json().source, "adult_observation", "an explicit adult source is kept");

  // The alignment carries the PreK status only (the PreK row); nothing K.
  const { learners } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(learners).where(eq(learners.id, fam.learner.id));
  const alignment = row.curriculumAlignment as Record<string, any>;
  assert.equal(alignment.prek_observation_evidence_count, 1, "only the PreK row counts toward the PreK status");
  assert.equal(alignment.prek_observation_status.math, "emerging");
  assert.equal(alignment.measured_band_extended, "PRE_K");
  assert.equal(alignment.delivery_level_source, "prek_observational_interim", "no placement key moved");
  assert.equal(alignment.delivery_levels, undefined, "no band was written by any observation");

  // GET K summary: K rows only, the same shape as the PreK summary, ladder included.
  const kGet = await app.inject({
    method: "GET",
    url: `${K_PATH}?learnerId=${fam.learner.id}`,
    headers: { authorization: `Bearer ${fam.parentToken}` },
  });
  assert.equal(kGet.statusCode, 200, kGet.body);
  const k = kGet.json() as any;
  assert.deepEqual(
    Object.keys(k).sort(),
    ["evidenceCount", "gradeBand", "ladder", "learnerId", "nextSteps", "statuses", "subjects", "thresholds", "unobservedCount"],
  );
  assert.equal(k.gradeBand, "K");
  assert.equal(k.evidenceCount, 4, "four K rows; the PreK row is not counted");
  assert.equal(Object.keys(k.statuses).length, 16);
  assert.equal(k.statuses.math, "observed_independent");
  assert.equal(k.statuses.reading, "emerging");
  assert.equal(k.statuses.science, "not_measured");
  assert.deepEqual(k.ladder, ["independent", "prompted", "partner_assisted", "not_observed"]);
  assert.deepEqual(k.thresholds, { minSkills: 3, minOccasions: 2 });
  assert.deepEqual(k.subjects.map((s: any) => s.subject), ["math", "reading"]);
  const math = k.subjects[0];
  assert.equal(math.status, "observed_independent");
  assert.equal(math.independentSkillCount, 3);
  assert.equal(math.independentOccasions, 2);
  assert.equal(math.skills.length, 3);
  assert.ok(math.skills.every((s: any) => !s.skillId.includes(".prek.")), "no PreK skill in the K summary");
  const count = math.skills.find((s: any) => s.skillId === K.countTo100);
  assert.deepEqual(count.counts, { independent: 1, prompted: 0, partner_assisted: 0, not_observed: 0 });
  assert.equal(count.title.length > 0, true);
  assert.equal(count.latest.source, "facilitator_observation");
  assert.equal(k.unobservedCount.math, math.protocolCount - 3);
  assert.ok(k.nextSteps.every((n: any) => resolveObservationProtocol(n.skillId, "K") !== null), "next steps are K protocols");
  assert.ok(k.nextSteps.every((n: any) => ![K.countTo100, K.countForward, K.writeNumerals, K.printLeftToRight].includes(n.skillId)));

  // GET PreK summary: the PreK row only — the K rows never mix in.
  const prekGet = await app.inject({
    method: "GET",
    url: `${PREK_PATH}?learnerId=${fam.learner.id}`,
    headers: { authorization: `Bearer ${fam.parentToken}` },
  });
  assert.equal(prekGet.statusCode, 200, prekGet.body);
  const p = prekGet.json() as any;
  assert.equal(p.gradeBand, "PRE_K");
  assert.equal(p.evidenceCount, 1);
  assert.equal(p.statuses.math, "emerging");
  assert.equal(p.statuses.reading, "not_measured", "the K reading row does not reach the PreK picture");
  assert.deepEqual(p.subjects.map((s: any) => s.subject), ["math"]);
  assert.deepEqual(p.subjects[0].skills.map((s: any) => s.skillId), [PREK_SUBITIZE]);

  // Reading the K summary is authorization-bound like recording.
  const asLearner = await app.inject({
    method: "GET",
    url: `${K_PATH}?learnerId=${fam.learner.id}`,
    headers: { authorization: `Bearer ${fam.learnerToken}` },
  });
  assert.equal(asLearner.statusCode, 403);
  const asStranger = await app.inject({
    method: "GET",
    url: `${K_PATH}?learnerId=${fam.learner.id}`,
    headers: { authorization: `Bearer ${fam.strangerTeacherToken}` },
  });
  assert.equal(asStranger.statusCode, 403);
});

test("db(A2): K facilitator observations require effective guardian consent and stamp k-observation/1 + consentBasisRef", { skip: SKIP }, async () => {
  const { tenants, users, learners, consents, prekObservationEvidence } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const { signJWT } = await import("@aivo/security");

  const stamp = `a2-k-${Date.now()}`;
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
    .values({ tenantId: tenant.id, userId: learnerUser.id, parentId: parent.id, name: "K Kid", gradeLevel: "K" } as any)
    .returning();
  const parentToken = await signJWT({ sub: parent.id, role: "PARENT", tenantId: tenant.id } as any);

  const blocked = await post(
    K_PATH,
    parentToken,
    { learnerId: learner.id, observations: [{ skillId: K.countTo100, level: "independent" }] },
    "a2-k-blocked",
  );
  assert.equal(blocked.statusCode, 409, blocked.body);
  assert.equal(blocked.json().code, "guardian_consent_required");
  assert.equal(blocked.json().action, "record_consent");
  assert.equal(blocked.json().retryable, false);

  const none = await db.select().from(prekObservationEvidence).where(eq(prekObservationEvidence.learnerId, learner.id));
  assert.equal(none.length, 0);

  const { grantGuardianConsent } = await import("./helpers/guardian-consent.js");
  await grantGuardianConsent(db, { learnerId: learner.id, tenantId: tenant.id, parentId: parent.id });
  const [consentRow] = await db.select().from(consents).where(eq(consents.subjectId, learner.id));

  const ok = await post(
    K_PATH,
    parentToken,
    { learnerId: learner.id, observations: [{ skillId: K.countTo100, level: "independent" }] },
    "a2-k-ok",
  );
  assert.equal(ok.statusCode, 201, ok.body);
  assert.equal(ok.json().protocolRevision, "k-observation/1");
  assert.ok(String(ok.json().consentBasisRef).startsWith(`consent:${consentRow.id}`));
});
