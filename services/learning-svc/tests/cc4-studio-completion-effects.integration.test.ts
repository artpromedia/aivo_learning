/**
 * CC4 (audit L1, I1, S5): a Lesson Studio completion leaves the learning
 * effects a Lesson Shell completion leaves (brain fold, mastery signals,
 * mastery observations, lesson-completed event, adult summary), its session
 * records the curriculum objective it was made for, and the completion
 * reconciler back-fills a lost Studio effect.
 *
 * Required: a Studio success posts a mastery_signal batch that
 * recommendation-svc's upward delivery candidate builder accepts. The test
 * feeds the outbox payload, as stored, to the real builder.
 *
 * LABEL: ci-local-synthetic. Kit lessons, synthetic learners and work.
 */
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { emptyStudioWork } from "@aivo/lesson-studio";
import { sessionSummarySchema } from "@aivo/lesson-shell";
import { buildUpwardDeliveryCandidates } from "../../recommendation-svc/src/services/progression-candidates.js";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { reconcileCompletedSessionsOnce } from "../src/services/completion-reconciler.js";
import { coverageCell, syllabusUnitObjectives, type CoverageSessionRow } from "../src/services/objective-coverage.js";
import { studioObjectiveBinding } from "../src/services/lesson-studio-provenance.js";
import { BASE, authorizeAndPrepare, bootLs3, call, growthAssignment, learner, rows, type Family, type Ls3Harness } from "./helpers/ls3-harness.js";

const SKIP = dbSuiteSkip();
let t: Ls3Harness;
const savedModelFlag = process.env.AIVO_MASTERY_MODEL_ENABLED;

// Grade-4 skills of the Math graph the tutor (nova) teaches.
const SKILL = "ccss-math.4.OA.A.3";
const PEER_A = "ccss-math.4.NBT.B.4";
const PEER_B = "ccss-math.4.NF.B.3";

before(async () => {
  if (SKIP) return;
  process.env.AIVO_MASTERY_MODEL_ENABLED = "true";
  t = await bootLs3();
});
after(async () => {
  if (SKIP) return;
  if (savedModelFlag === undefined) delete process.env.AIVO_MASTERY_MODEL_ENABLED;
  else process.env.AIVO_MASTERY_MODEL_ENABLED = savedModelFlag;
  await t.close();
});

const ok = (res: { status: number; raw: string }) => assert.equal(res.status, 200, res.raw.slice(0, 600));
const session = (work: Record<string, unknown>, hintUsed = false) => ({ work: { ...emptyStudioWork(), ...work }, hintUsed, transferOpen: false, transferText: "", transferSaved: false });
const submitted = (work: Record<string, unknown>) => {
  const { sourceMarks: _s, ...rest } = { ...emptyStudioWork(), ...work } as any;
  return rest;
};
const MINT_BASIL = { quantities: { p1: 4, p2: 3 }, recordedCounts: true };
const GAINS = { fields: { p1: "Mint", p2: "Mint gained 4 cm and basil gained 3 cm." } };

interface Opened {
  fam: Family;
  sequence: any;
  deliveries: any[];
}

async function open(fam: Family, body: Record<string, any>): Promise<Opened> {
  const prepared = await authorizeAndPrepare(t, fam, body);
  ok(prepared);
  const deliveries = [];
  for (const step of prepared.body.sequence.steps) {
    const res = await call(t.h, fam.parentToken, "POST", `${BASE}/delivery`, { contract: "aivo.lesson-delivery.v1", request: step });
    ok(res);
    deliveries.push(res.body);
  }
  return { fam, sequence: prepared.body, deliveries };
}

async function saveAndCheck(o: Opened, step: number, work: Record<string, unknown>, attemptKey: string, hintUsed = false) {
  const saved = await call(t.h, o.fam.parentToken, "PUT", `${BASE}/work`, { contract: "aivo.lesson-work.v1", draftKey: o.deliveries[step].stepKey, baseRevision: 0, session: session(work, hintUsed) });
  ok(saved);
  const checked = await call(t.h, o.fam.parentToken, "POST", `${BASE}/check`, { contract: "aivo.lesson-check.v1", draftKey: o.deliveries[step].stepKey, attemptKey, baseRevision: saved.body.revision, work: submitted(work), hintUsed: false });
  ok(checked);
  return checked.body;
}

async function advance(o: Opened, step: number) {
  const d = o.deliveries[step];
  const res = await call(t.h, o.fam.parentToken, "POST", `${BASE}/journey/advance`, {
    contract: "aivo.lesson-journey.v1",
    advance: { sequence: o.sequence.sequence, stepIndex: step, step: o.sequence.sequence.steps[step], studioId: d.delivery.studio.id, studioVersion: d.delivery.studio.version, draftKey: d.stepKey, checkStatus: "matched" },
  });
  ok(res);
  return res.body;
}

/** Step 1 counted (independent, or supported with a hint); step 2 review-pending (scored 1, counted 1). */
async function completeJourney(o: Opened, firstStep: "independent" | "supported" = "independent"): Promise<any> {
  const first = await saveAndCheck(o, 0, MINT_BASIL, `cc4-${o.fam.learnerId.slice(0, 8)}-1`, firstStep === "supported");
  assert.equal(first.workReceipt.status, firstStep);
  assert.equal(first.workReceipt.countsTowardMastery, true);
  await advance(o, 0);
  await saveAndCheck(o, 1, GAINS, `cc4-${o.fam.learnerId.slice(0, 8)}-2`);
  await advance(o, 1);
  const row = await studioSessionOf(o);
  assert.equal(row.status, "COMPLETED");
  return row;
}

/** An assignment of the growth lesson on a Math graph skill (nova's subject). */
function graphAssignment(fam: Family, over: { objectiveId?: string; graphSkillId?: string | null; tag: string }): Record<string, any> {
  const base = growthAssignment(fam, "growth-table", { assignmentId: `asg-cc4-${over.tag}`, occurrenceId: `occ-cc4-${over.tag}` });
  return {
    ...base,
    objective: { ...base.objective, ...(over.objectiveId ? { id: over.objectiveId } : {}), graphSkillId: over.graphSkillId === undefined ? SKILL : over.graphSkillId },
    plan: { ...base.plan, subject: "Math", subjectSlug: "math" },
  };
}

async function seedPastSessions(fam: Family, tutorSku: string, scores: Record<string, number>) {
  const { lessonSessions } = t.h.dbm;
  let minutesAgo = 300;
  for (const [skillId, score] of Object.entries(scores)) {
    await t.h.db.insert(lessonSessions).values({
      tenantId: fam.tenantId,
      learnerId: fam.learnerId,
      tutorSku,
      subject: "Math",
      status: "COMPLETED",
      completedAt: new Date(Date.now() - minutesAgo * 60_000),
      masteryAfter: { [skillId]: score },
    } as any);
    minutesAgo -= 30;
  }
}

async function outboxRow(key: string): Promise<any | undefined> {
  const [row] = await rows(t, "adaptive_event_outbox", { idempotency_key: key });
  return row;
}

async function studioSessionOf(o: Opened): Promise<any> {
  const all = await rows(t, "lesson_sessions", { learner_id: o.fam.learnerId });
  const studio = all.find((r) => r.session_data?.studio);
  assert.ok(studio, "the studio session exists");
  return studio;
}

test("CC4 required: a Studio success posts a mastery_signal batch the upward delivery candidate builder accepts", { skip: SKIP }, async () => {
  // Enrolled grade 5, delivered at grade 4: an upward step is reachable.
  const fam = await learner(t.h, { grade: "5", deliveryLevel: "4" });
  const o = await open(fam, graphAssignment(fam, { tag: "upward" }));
  const studioRow = await studioSessionOf(o);
  // Earlier completed lessons with the same tutor: the lesson's own skill at
  // 80 and two peers of the subject at 80 (the current per-skill evidence).
  await seedPastSessions(fam, studioRow.tutor_sku, { [SKILL]: 80, [PEER_A]: 80, [PEER_B]: 80 });

  const row = await completeJourney(o);
  const completion = row.session_data.studio.completion;
  assert.equal(completion.graphSkillId, SKILL);
  assert.equal(completion.skillGradeBand, "4");
  assert.equal(completion.scored, 1);
  assert.equal(completion.counted, 1);
  assert.deepEqual(completion.movement, { beforePct: 80, afterPct: 85 });

  const signals = await outboxRow(`mastery-signals:${row.id}`);
  assert.ok(signals, "the Studio completion enqueued a mastery-signals batch");
  const payload = signals.payload;
  const movement = payload.signals.find((s: any) => s.metadata?.kind !== "snapshot");
  assert.equal(movement.metadata.skillId, SKILL);
  assert.equal(movement.value, 0.85);
  assert.equal(movement.metadata.skillGradeBand, "4");
  assert.equal(movement.metadata.levelAfter, "on_grade_level");
  assert.deepEqual(
    payload.signals.filter((s: any) => s.metadata?.kind === "snapshot").map((s: any) => s.metadata.skillId).sort(),
    [PEER_A, PEER_B].sort(),
  );
  assert.equal(payload.currentProfile.gradeBand, "5");
  assert.equal(payload.currentProfile.deliveryLevel, "4");

  // The payload, as stored, through recommendation-svc's real builder.
  const candidates = buildUpwardDeliveryCandidates({ learnerId: fam.learnerId, ...payload });
  assert.equal(candidates.length, 1, JSON.stringify(payload).slice(0, 800));
  assert.equal(candidates[0]!.type, "delivery_level_change");
  assert.equal((candidates[0]!.proposedValue as any).from, "4");
  assert.equal((candidates[0]!.proposedValue as any).to, "5");
  assert.ok(
    candidates[0]!.evidence.some((e: any) => e.metadata?.skillId === SKILL && e.metadata?.kind !== "snapshot"),
    "the Studio movement itself is part of the evidence",
  );
});

test("CC4: a Studio completion writes the fold, observations, lesson-completed event, engagement milestone and a schema-valid adult summary, once", { skip: SKIP }, async () => {
  const fam = await learner(t.h, { grade: "4" });
  const o = await open(fam, graphAssignment(fam, { tag: "effects" }));
  const row = await completeJourney(o);

  const fold = await outboxRow(`brain-cmd:mastery-fold:${row.id}:math`);
  assert.ok(fold, "brain fold proposed");
  const observations = await outboxRow(`mastery-observations:${row.id}:${fam.learnerId}`);
  assert.ok(observations, "mastery observations enqueued");
  const observed = observations.payload.observations as any[];
  assert.equal(observed.length, 1, "one observation per scored step");
  assert.equal(observed[0].skill_id, SKILL);
  assert.equal(observed[0].correct, true);
  assert.equal(observed[0].supported, false);

  const completed = await outboxRow(`lesson-completed:${row.id}`);
  assert.ok(completed, "lesson-completed event enqueued");
  assert.equal(completed.payload.evidenceOutcome, "progress");
  assert.equal(completed.payload.masteryStatus, "practice-completed");
  assert.equal(completed.payload.independentCorrect, 1);
  assert.equal(completed.payload.supportedSteps, 0);
  assert.deepEqual(completed.payload.graphSkillIds, [SKILL]);
  assert.equal(completed.payload.firstTimeSkill, true);
  assert.equal(completed.payload.objectiveId, null, "no curriculum binding, no class objective");
  assert.match(completed.payload.completionId, /^[0-9a-f-]{36}$/);

  const summaries = await rows(t, "lesson_session_summaries", { lesson_session_id: row.id });
  assert.equal(summaries.length, 1);
  const summary = summaries[0].summary;
  assert.ok(sessionSummarySchema.safeParse(summary).success, JSON.stringify(summary));
  assert.equal(summary.lessonSurface, "lesson_studio");
  assert.equal(summary.scored, true);
  assert.deepEqual(summary.independent, { solo: 1, supported: 0 });
  assert.equal(summary.attempted, 2);
  assert.equal(summary.stars, 1);
  assert.equal(summary.masteryFrom, 50, "neutral start without earlier evidence");
  assert.equal(summary.masteryTo, foldExpected(50, 1));
  assert.equal(summary.tutorSlug, "nova");
  assert.equal(summary.skillCode, SKILL);

  // Engagement, as the Shell completion records it: one milestone for the session.
  const milestones = (await rows(t, "learner_milestones", { learner_id: fam.learnerId })).filter((m) => m.metadata?.sessionId === row.id);
  assert.equal(milestones.length, 1);

  // A replayed advance changes nothing.
  await advance(o, 1);
  assert.equal((await rows(t, "lesson_session_summaries", { lesson_session_id: row.id })).length, 1);
  assert.equal((await rows(t, "learner_milestones", { learner_id: fam.learnerId })).filter((m) => m.metadata?.sessionId === row.id).length, 1);
  assert.equal((await rows(t, "adaptive_event_outbox", { idempotency_key: `mastery-signals:${row.id}` })).length, 1);
});

test("CC4: a Studio lesson finished with help credits no mastery: score 0, supported observation, supported_practice, XP kept", { skip: SKIP }, async () => {
  const fam = await learner(t.h, { grade: "4" });
  const o = await open(fam, graphAssignment(fam, { tag: "supported" }));
  const row = await completeJourney(o, "supported");

  // The session score later lessons read is independent work only.
  assert.deepEqual(row.mastery_after, { [SKILL]: 0 });
  assert.equal(row.xp_earned, 10, "XP still counts the counted step");
  const [evidence] = await rows(t, "adaptive_mastery_evidence", { learner_id: fam.learnerId });
  assert.equal(evidence.attempted, 1);
  assert.equal(evidence.correct, 0, "a supported step is an attempt, not a correct answer");
  assert.equal(evidence.outcome, "emerging");

  const completion = row.session_data.studio.completion;
  assert.equal(completion.supported, 1);
  assert.deepEqual(completion.movement, { beforePct: 50, afterPct: 37.5 });
  const observations = await outboxRow(`mastery-observations:${row.id}:${fam.learnerId}`);
  assert.deepEqual(
    observations.payload.observations.map((x: any) => [x.correct, x.supported]),
    [[false, true]],
  );
  const signals = await outboxRow(`mastery-signals:${row.id}`);
  assert.equal(signals.payload.signals.find((x: any) => x.metadata?.kind !== "snapshot").value, 0.375);
  const completed = await outboxRow(`lesson-completed:${row.id}`);
  assert.equal(completed.payload.evidenceOutcome, "supported_practice");
  assert.equal(completed.payload.independentCorrect, 0);
  assert.equal(completed.payload.supportedSteps, 1);
  const [summaryRow] = await rows(t, "lesson_session_summaries", { lesson_session_id: row.id });
  assert.deepEqual(summaryRow.summary.independent, { solo: 0, supported: 1 });
  assert.equal(summaryRow.summary.masteryTo, 38);
});

test("CC4: a Studio objective with no graph skill writes the summary and the completed event, and moves no skill", { skip: SKIP }, async () => {
  const fam = await learner(t.h, { grade: "4" });
  const o = await open(fam, graphAssignment(fam, { tag: "nograph", graphSkillId: null }));
  const row = await completeJourney(o);
  assert.equal(row.session_data.studio.completion.graphSkillId, null);
  assert.equal(await outboxRow(`mastery-signals:${row.id}`), undefined);
  assert.equal(await outboxRow(`mastery-observations:${row.id}:${fam.learnerId}`), undefined);
  assert.equal(await outboxRow(`brain-cmd:mastery-fold:${row.id}:math`), undefined);
  const completed = await outboxRow(`lesson-completed:${row.id}`);
  assert.deepEqual(completed.payload.graphSkillIds, []);
  assert.equal(completed.payload.firstTimeSkill, false);
  const [summaryRow] = await rows(t, "lesson_session_summaries", { lesson_session_id: row.id });
  assert.ok(sessionSummarySchema.safeParse(summaryRow.summary).success);
});

test("CC4 (I1): a Studio session records its curriculum objective; a mapped one is bound and counts as taught, an unmapped one stays practice", { skip: SKIP }, async () => {
  const fam = await learner(t.h, { grade: "4" });
  const { curriculumSources, curriculumVersions, curriculumVersionUnits, curriculumUnitObjectives } = t.h.dbm as any;
  const [source] = await t.h.db.insert(curriculumSources).values({ tenantId: fam.tenantId, authorityType: "classroom_teacher", authorityRef: fam.parentId, authorityName: "Synthetic Teacher", sourceType: "teacher_supplied" }).returning();
  const [version] = await t.h.db.insert(curriculumVersions).values({ sourceId: source.id, tenantId: fam.tenantId, subject: "math", gradeLevel: "4", title: `CC4 4 Math ${fam.learnerId.slice(0, 8)}`, status: "PUBLISHED", createdBy: fam.parentId }).returning();
  const [unit] = await t.h.db.insert(curriculumVersionUnits).values({ versionId: version.id, termNumber: 1, orderIndex: 0, title: "Operations", pacingStart: "2026-11-30", pacingEnd: "2026-12-18" }).returning();
  const [mapped] = await t.h.db.insert(curriculumUnitObjectives).values({ unitId: unit.id, orderIndex: 0, objectiveText: "Solve multistep word problems", skillRefs: [{ graph: "ccss-math-1-8", skillId: SKILL }], mappingStatus: "confirmed", mappingSource: "standard" }).returning();
  const [unmapped] = await t.h.db.insert(curriculumUnitObjectives).values({ unitId: unit.id, orderIndex: 1, objectiveText: "Number talks", mappingStatus: "unmapped" }).returning();

  const o = await open(fam, graphAssignment(fam, { tag: "bound", objectiveId: mapped.id }));
  const row = await completeJourney(o);
  assert.equal(row.curriculum_source, "lesson_studio_assignment");
  assert.equal(row.curriculum_version_id, version.id);
  assert.equal(row.curriculum_unit_id, unit.id);
  assert.deepEqual(row.curriculum_objective_ids, [mapped.id]);
  const binding = row.curriculum_provenance.objectiveBinding;
  assert.equal(binding.state, "bound");
  assert.equal(binding.basis, "skill_ref");
  assert.equal(binding.objectiveId, mapped.id);
  assert.equal(binding.classClaimAllowed, true);
  const completed = await outboxRow(`lesson-completed:${row.id}`);
  assert.equal(completed.payload.objectiveId, mapped.id);

  // The teacher coverage cell rules read these columns as they are.
  const objectives = syllabusUnitObjectives([{ id: mapped.id, objectiveText: mapped.objectiveText, mappingStatus: "confirmed" }], false);
  const coverageRow: CoverageSessionRow = {
    learnerId: fam.learnerId,
    subject: row.subject,
    status: row.status,
    deliveryLevel: row.delivery_level,
    weeklyPlanId: null,
    weeklyPlanObjectiveIndex: null,
    bindingState: binding.state,
    bindingObjectiveId: binding.objectiveId,
    curriculumObjectiveIds: row.curriculum_objective_ids,
    at: row.completed_at,
  };
  assert.equal(coverageCell([coverageRow], objectives[0]!, { source: "syllabus_unit", planId: null }).state, "taught");

  // Unmapped: recorded, unbound, never a class claim.
  const bindingUnmapped = studioObjectiveBinding({ objectiveId: unmapped.id, objectiveText: "Number talks", unitTitle: "Operations", skillRefs: [], mappingStatus: "unmapped", proposedMappingsSteer: false, graphSkillId: SKILL });
  assert.equal(bindingUnmapped.state, "unbound");
  assert.equal(bindingUnmapped.reason, "teacher_objective_unbound");
  assert.equal(bindingUnmapped.classClaimAllowed, false);
});

test("CC4: binding rules match the Shell's (proposed steers only under the tenant key; a mapped objective on another skill is walk_outside_objective)", () => {
  const base = { objectiveId: "o", objectiveText: "t", unitTitle: "u", graphSkillId: SKILL };
  const proposed = { ...base, skillRefs: [{ graph: "g", skillId: SKILL }], mappingStatus: "proposed" };
  assert.equal(studioObjectiveBinding({ ...proposed, proposedMappingsSteer: false }).state, "unbound");
  assert.equal(studioObjectiveBinding({ ...proposed, proposedMappingsSteer: false }).reason, "teacher_objective_unbound");
  assert.equal(studioObjectiveBinding({ ...proposed, proposedMappingsSteer: true }).state, "bound");
  const elsewhere = studioObjectiveBinding({ ...base, skillRefs: [{ graph: "g", skillId: PEER_A }], mappingStatus: "confirmed", proposedMappingsSteer: false });
  assert.equal(elsewhere.state, "unbound");
  assert.equal(elsewhere.reason, "walk_outside_objective");
  assert.equal(elsewhere.classClaimAllowed, false);
  assert.equal(studioObjectiveBinding({ ...base, graphSkillId: null, skillRefs: [{ graph: "g", skillId: SKILL }], mappingStatus: "confirmed", proposedMappingsSteer: false }).state, "unbound");
});

test("CC4: the completion reconciler back-fills a lost Studio signal, observation and summary, and a second pass adds nothing", { skip: SKIP }, async () => {
  const fam = await learner(t.h, { grade: "4" });
  const o = await open(fam, graphAssignment(fam, { tag: "reconcile" }));
  const row = await completeJourney(o);
  const signalKey = `mastery-signals:${row.id}`;
  const observationKey = `mastery-observations:${row.id}:${fam.learnerId}`;
  const before = { signals: await outboxRow(signalKey), observations: await outboxRow(observationKey) };
  assert.ok(before.signals && before.observations);
  const [summaryBefore] = await rows(t, "lesson_session_summaries", { lesson_session_id: row.id });

  // Lose them (the shape a swallowed failure or a flag change leaves behind).
  await t.h.db.execute(t.h.orm.sql.raw(`delete from adaptive_event_outbox where idempotency_key in ('${signalKey}', '${observationKey}')`));
  await t.h.db.execute(t.h.orm.sql.raw(`delete from lesson_session_summaries where lesson_session_id = '${row.id}'`));

  const log = { info: () => undefined, warn: () => undefined, error: () => undefined };
  const stats = await reconcileCompletedSessionsOnce(t.h.db, log, { windowHours: 1, limit: 50 });
  assert.equal(stats.failed, 0);
  const signals = await outboxRow(signalKey);
  const observations = await outboxRow(observationKey);
  assert.ok(signals, "signals back-filled");
  assert.ok(observations, "observations back-filled");
  const movement = (p: any) => p.signals.find((s: any) => s.metadata?.kind !== "snapshot");
  assert.deepEqual(movement(signals.payload), movement(before.signals.payload), "the same movement as the live completion");
  assert.deepEqual(observations.payload.observations, before.observations.payload.observations);
  const [summaryAfter] = await rows(t, "lesson_session_summaries", { lesson_session_id: row.id });
  assert.ok(summaryAfter, "summary back-filled");
  assert.deepEqual(summaryAfter.summary, summaryBefore.summary);

  await reconcileCompletedSessionsOnce(t.h.db, log, { windowHours: 1, limit: 50 });
  assert.equal((await rows(t, "adaptive_event_outbox", { idempotency_key: signalKey })).length, 1);
  assert.equal((await rows(t, "lesson_session_summaries", { lesson_session_id: row.id })).length, 1);
});

/** The shared EWMA fold (25% of the way toward the observation), rounded as the summary rounds it. */
function foldExpected(beforePct: number, ratio: number): number {
  return Math.round(beforePct + 0.25 * (ratio * 100 - beforePct));
}
