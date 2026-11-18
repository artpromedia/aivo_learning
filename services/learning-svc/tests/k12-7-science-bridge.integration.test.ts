/**
 * K12-7 case 2 — Grade 7 science with an earlier prerequisite gap, through the
 * real lesson-shell routes on real Postgres (synthetic learners).
 *
 * THE EXACT CASE IS NOT TEACHABLE FROM REVIEWED CONTENT. At the K12-7 base the
 * repository has no reviewed Grade 7 science objective with a Grade 5
 * prerequisite edge and reviewed prerequisite content:
 *   - the reviewed science graphs carry six grade-7 nodes; none has a DIRECT
 *     grade-5 prerequisite (their edges go to grade 4, grade 6, or nowhere);
 *   - the authored lesson-shell catalogue has no Spark lesson above grade 3;
 *   - the one grade-7 science concept (`science.cells.plant-animal`) is a
 *     `draft_pending_review` bundle whose prerequisites sit at grades 6/4/3/1.
 * Nothing here fabricates one. This suite proves instead:
 *
 *   1. the exact case answers with typed, scoped unavailability — never a
 *      silent generic lesson (reviewed objective → `no_lesson_for_grade`;
 *      draft concept under the production draft policy →
 *      `concept_content_pending_review`, on prepare AND on the entry check);
 *   2. the closest slice with REVIEWED content: a grade-7 Spark learner keeps
 *      the grade-7 target, the reviewed edge `ngss.MS-LS1-1.g6 →
 *      ngss.3-LS1-1` is selected, the prerequisite is taught by its reviewed
 *      lesson, independent checks are accepted FOR THE PREREQUISITE (never the
 *      goal's standard), the plan returns to the goal skill once the
 *      prerequisite is mastered — and, because no reviewed lesson teaches the
 *      goal skill, the return is a labelled practice state, not a goal lesson;
 *   3. the closest slice whose content carries in-lesson prerequisite teaching
 *      (the DRAFT cells bundle, allowed outside production): two learners with
 *      the same grade and objective but different entry-check evidence get
 *      different recorded pathways and both reach independent checks on the
 *      goal skill. It also pins two findings of the trace:
 *        - GAP (D-5): the bundle's prerequisite teaching is never served — the
 *          bounded-work policy stops at `item-reteach-bound` before the
 *          prerequisite branch on every step, so the frontier's `teach`
 *          decision is retained and labelled but not enacted;
 *        - FIXED (D-2): the concept lesson's durable evidence is keyed by the
 *          concept's target node id (the id the planner's walk reads).
 *
 * Skipped when DATABASE_URL is unset.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { getTemplatesForTutor } from "@aivo/lesson-shell";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { walkGraphFor } from "../src/services/adaptive-lesson-planner.js";
import { conceptCatalogEntry } from "../src/services/concepts/registry.js";
import { findReviewableItem } from "../src/services/content-review/registry.js";
import {
  ECOSYSTEMS_BUNDLE_ID,
  ECOSYSTEMS_CONCEPT_ID,
  ECOSYSTEMS_PREREQ_SKILL_ID,
  ECOSYSTEMS_TARGET_SKILL_ID,
} from "../src/services/concepts/science-ecosystems-bundle.js";
import {
  bootHarness,
  call,
  complete,
  frontierRows,
  planRow,
  prepare,
  readiness,
  runCorrect,
  seedFamily,
  sessionCount,
  sessionRow,
  storedShell,
  withEnv,
  writeReceipt,
  type Family,
  type Harness,
} from "./helpers/k12-7-harness.js";
import {
  acquireContentReviewLock,
  type ContentReviewLockHandle,
} from "./helpers/content-review-lock.js";

const SKIP = dbSuiteSkip();
const TEST_FILE = "services/learning-svc/tests/k12-7-science-bridge.integration.test.ts";
const CONCEPT = "science.cells.plant-animal";
const CELLS_TARGET = "aivo.sci.cells.parts-functions";

let h: Harness;
let reviewLock: ContentReviewLockHandle | undefined;

before(async () => {
  if (SKIP) return;
  reviewLock = await acquireContentReviewLock();
  h = await bootHarness();
});
after(async () => {
  if (SKIP) return;
  try {
    await h?.close();
  } finally {
    await reviewLock?.release();
  }
});

async function evidenceRows(sessionId: string) {
  const rows = await h.db
    .select()
    .from(h.dbm.adaptiveMasteryEvidence)
    .where(h.orm.eq(h.dbm.adaptiveMasteryEvidence.lessonSessionId, sessionId));
  return (rows as any[]).map((r) => ({ skillId: r.skillId, standardCode: r.standardCode ?? null, outcome: r.outcome, attempted: r.attempted, correct: r.correct }));
}

/** Run the concept entry check with the given answers; returns the per-construct evidence. */
async function entryCheck(fam: Family, answers: Array<[string, string]>) {
  const base = `/api/learning/learners/${fam.learnerId}/entry-check`;
  const open = await call(h, fam.parentToken, "POST", base, { domain: "science", conceptId: CONCEPT });
  assert.equal(open.status, 201, open.raw.slice(0, 300));
  const sid = open.body.session.id as string;
  await call(h, fam.parentToken, "PATCH", `${base}/${sid}/access-check`, { audio: "ok" });
  for (const [taskId, choiceId] of answers) {
    const r = await call(h, fam.parentToken, "POST", `${base}/${sid}/attempts`, { attemptKey: randomUUID(), taskId, choiceId });
    assert.equal(r.status, 201, `${taskId}: ${r.raw.slice(0, 200)}`);
  }
  const done = await call(h, fam.parentToken, "POST", `${base}/${sid}/complete`, {});
  assert.equal(done.status, 200, done.raw.slice(0, 300));
  return (done.body.evidence as any[]).map((e) => ({ constructId: e.constructId, evidenceClass: e.evidenceClass, validCount: e.validCount, correctCount: e.correctCount }));
}

const ALL_MET: Array<[string, string]> = [["sc1", "a"], ["sc2", "a"], ["sc3", "a"], ["sc4", "a"], ["sc5", "a"], ["sc6", "a"]];
// function + boundary constructs answered "not sure" / wrong on both items.
const TWO_GAPS: Array<[string, string]> = [["sc1", "a"], ["sc2", "unsure"], ["sc3", "b"], ["sc4", "a"], ["sc5", "unsure"], ["sc6", "b"]];

test("the exact case (grade-7 science objective, grade-5 prerequisite, reviewed content) does not exist: typed unavailability, never a generic lesson", { skip: SKIP }, async () => {
  // Repository facts, read from the live registries this test runs against.
  const graph = walkGraphFor("Science");
  const grade7 = [...graph.values()].filter((n) => n.gradeBand === "7");
  const grade7WithGrade5Edge = grade7.filter((n) => n.prerequisites.some((p) => graph.get(p)?.gradeBand === "5"));
  const sparkTemplates = getTemplatesForTutor("spark" as never).map((t) => ({ id: t.id, gradeBand: t.gradeBand, graphSkillIds: (t as any).graphSkillIds ?? [] }));
  const bundle = conceptCatalogEntry(CONCEPT)!.bundle!;
  const inventory = {
    grade7ScienceNodes: grade7.map((n) => ({ id: n.id, prerequisites: n.prerequisites.map((p) => `${p}@${graph.get(p)?.gradeBand ?? "missing"}`) })),
    grade7NodesWithDirectGrade5Prerequisite: grade7WithGrade5Edge.map((n) => n.id),
    authoredSparkLessons: sparkTemplates,
    cellsBundle: {
      bundleId: bundle.bundleId,
      reviewStatus: bundle.reviewStatus,
      reviewedBy: bundle.reviewedBy,
      targetGradeBand: bundle.overlayNodes.find((n) => n.id === bundle.targetSkillId)?.gradeBand,
      prerequisiteGradeBands: bundle.overlayNodes.filter((n) => n.id !== bundle.targetSkillId).map((n) => `${n.id}@${n.gradeBand}`),
    },
  };
  // The gap this suite is written around. If curriculum work closes it, this
  // assertion fails on purpose: the bridge journey below must then be
  // re-pointed at the real grade-7 objective.
  assert.deepEqual(inventory.grade7NodesWithDirectGrade5Prerequisite, [], "no grade-7 science node has a direct grade-5 prerequisite");
  assert.equal(bundle.reviewStatus, "draft_pending_review");
  assert.equal(bundle.reviewedBy, null);

  const fam = await seedFamily(h, { grade: "7", label: "k127-sci" });
  const before = await sessionCount(h, fam.learnerId);

  // (a) a reviewed grade-7 graph objective: no reviewed lesson, no reviewed prerequisite lesson.
  const reviewedObjective = await prepare(h, fam, { tutorSlug: "spark", objectiveGraphSkillId: "ngss.MS-PS2-2.g7" });
  assert.equal(reviewedObjective.body.status, "empty_curriculum", reviewedObjective.raw.slice(0, 300));
  assert.equal(reviewedObjective.body.stateContext.reason, "no_lesson_for_grade");
  assert.equal(reviewedObjective.body.stateContext.subject, "Science", "the refusal is scoped to the tutor's subject");

  // (b) the draft grade-7 concept under the production draft policy.
  const deniedPrepare = await withEnv({ AIVO_DRAFT_CONCEPT_CONTENT: "deny" }, () => prepare(h, fam, { tutorSlug: "spark", conceptId: CONCEPT }));
  assert.equal(deniedPrepare.body.status, "empty_curriculum");
  assert.equal(deniedPrepare.body.stateContext.reason, "concept_content_pending_review");
  assert.equal(deniedPrepare.body.stateContext.conceptId, CONCEPT, "the refusal names the concept it refused");
  const deniedEntryCheck = await withEnv({ AIVO_DRAFT_CONCEPT_CONTENT: "deny" }, () =>
    call(h, fam.parentToken, "POST", `/api/learning/learners/${fam.learnerId}/entry-check`, { domain: "science", conceptId: CONCEPT }),
  );
  assert.equal(deniedEntryCheck.body.status, "unavailable");
  assert.equal(deniedEntryCheck.body.reason, "content_pending_review");

  // (c) a concept with no content at all is refused, never swapped.
  const noContent = await prepare(h, fam, { tutorSlug: "spark", conceptId: "science.photosynthesis" });
  assert.equal(noContent.body.status, "empty_curriculum");
  assert.equal(noContent.body.stateContext.reason, "concept_content_unavailable");

  assert.equal(await sessionCount(h, fam.learnerId), before, "none of the refusals created a session");
  writeReceipt("case2-grade7-science-exact-case-unavailable", "learning-svc", TEST_FILE, {
    inventory,
    reviewedObjective: { objective: "ngss.MS-PS2-2.g7", status: reviewedObjective.body.status, stateContext: reviewedObjective.body.stateContext },
    draftConceptUnderProductionPolicy: {
      prepare: { status: deniedPrepare.body.status, stateContext: deniedPrepare.body.stateContext },
      entryCheck: { status: deniedEntryCheck.body.status, reason: deniedEntryCheck.body.reason },
    },
    conceptWithoutContent: { conceptId: "science.photosynthesis", status: noContent.body.status, stateContext: noContent.body.stateContext },
    sessionsCreated: 0,
  });
});

test("closest REVIEWED slice: grade-7 target kept → reviewed edge selected → prerequisite taught and independently checked → plan returns to the goal skill (labelled practice: no reviewed goal lesson)", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "7", deliveryLevel: "5", label: "k127-sci" });
  const sessions: Record<string, unknown>[] = [];
  let returned: Record<string, unknown> | null = null;

  for (let n = 1; n <= 6 && !returned; n++) {
    const prep = await prepare(h, fam, { tutorSlug: "spark", startFresh: true });
    assert.equal(prep.body.status, "ready", prep.raw.slice(0, 300));
    const sessionId = prep.body.sessionId as string;
    const shell = await storedShell(h, sessionId);
    const plan = await planRow(h, sessionId);
    const [frontier] = await frontierRows(h, fam.learnerId);
    if (shell.servedRole === "bridge") {
      const bridgeHub = await readiness(h, fam, "spark");
      assert.equal(bridgeHub.readinessV2.state, "ready", `session ${n}: D-12 hub says ready during bridge session before prerequisite is mastered`);
    }

    // Invariants of EVERY session on this journey.
    assert.equal(plan.targetStandard.targetGrade, "7", `session ${n}: the grade-7 target is never lowered`);
    assert.equal(plan.targetStandard.targetSkillId, "ngss.MS-LS1-1.g6", `session ${n}: the goal skill is stable`);
    assert.equal(plan.targetStandard.targetStatus, "bridge_only", `session ${n}: honestly labelled — a grade-6 skill under a grade-7 target, no on-grade objective pinned`);
    assert.equal(plan.targetStandard.creditsTargetGrade, false);
    assert.equal(prep.body.contentSource, "authored");
    assert.deepEqual(shell.graphSkillIds, ["ngss.3-LS1-1"], `session ${n}: the reviewed prerequisite lesson`);

    const answered = await runCorrect(h, fam, sessionId);
    const done = await complete(h, fam, sessionId);
    assert.equal(done.body.status, "COMPLETED");
    const row = await sessionRow(h, sessionId);
    const evidence = await evidenceRows(sessionId);
    for (const e of evidence) assert.equal(e.standardCode, null, `session ${n}: ${e.skillId} evidence never credits the goal standard`);
    assert.deepEqual(Object.keys(row.masteryAfter), ["ngss.3-LS1-1"], `session ${n}: durable evidence is the prerequisite's`);
    const checks = answered.filter((a) => a.isCheck);
    assert.ok(checks.some((c) => c.result === "correct" && c.practice === null), `session ${n}: an independent check was accepted`);

    const observed = {
      session: n,
      servedRole: shell.servedRole,
      lessonGoal: prep.body.lessonGoal,
      frontier: { status: frontier.status, version: frontier.version, items: (frontier.frontier as any[]).map((f) => ({ skillId: f.skillId, action: f.action, returnPath: f.returnPath })) },
      bridge: (plan.prerequisiteBridge as any[]).map((b) => ({ skillId: b.skillId, gradeBand: b.gradeBand })),
      templateId: shell.templateId,
      lessonVersion: shell.lessonVersion,
      independentChecks: checks.map((c) => ({ stepId: c.stepId, result: c.result, practice: c.practice })),
      masteryAfter: row.masteryAfter,
      evidence,
    };
    if (frontier.status === "clear") {
      // The prerequisite is mastered: the plan is back on the goal skill.
      assert.equal(shell.servedRole, "unbound", "no reviewed lesson teaches the goal skill: the serve is labelled practice");
      assert.equal(prep.body.lessonGoal.kind, "practice");
      assert.equal(prep.body.lessonGoal.role, "unbound");
      assert.deepEqual((plan.prerequisiteBridge as any[]).map((b) => b.skillId), ["ngss.MS-LS1-1.g6"], "the prerequisite is off the bridge");
      const hub = await readiness(h, fam, "spark");
      assert.equal(hub.readinessV2.state, "practice_only");
      assert.ok(hub.readinessV2.reasons.includes("objective_unaligned"));
      assert.equal(hub.readinessV2.objective.id, "ngss.MS-LS1-1.g6", "the hub names the same goal skill");
      returned = { ...observed, hub: { state: hub.readinessV2.state, reasons: hub.readinessV2.reasons, objective: hub.readinessV2.objective } };
    } else {
      assert.equal(shell.servedRole, "bridge", `session ${n}: the prerequisite is taught as a bridge`);
      assert.equal(prep.body.lessonGoal.role, "bridge");
      assert.ok(typeof prep.body.lessonGoal.warmUp === "string" && prep.body.lessonGoal.warmUp.length > 0, "a bridge card names its warm-up");
      assert.ok(
        (frontier.frontier as any[]).some((f) => f.skillId === "ngss.3-LS1-1" && f.returnPath.join(">") === "ngss.3-LS1-1>ngss.MS-LS1-1.g6"),
        `session ${n}: the reviewed edge is on the persisted frontier with its return path`,
      );
      sessions.push(observed);
    }
  }
  assert.ok(sessions.length >= 1, "at least one bridge session ran");
  assert.ok(returned, "the plan returned to the goal skill within six sessions");
  writeReceipt("case2-grade7-science-reviewed-bridge-and-return", "learning-svc", TEST_FILE, {
    learner: { enrolledGrade: "7", deliveryLevel: "5", tutor: "spark" },
    reviewedEdge: "ngss.MS-LS1-1.g6 -> ngss.3-LS1-1 (graph ngss-science-3-8)",
    bridgeSessions: sessions,
    returnToGoal: returned,
    gap: "no reviewed authored lesson teaches ngss.MS-LS1-1.g6 (or any grade-6..8 science skill), so the return is labelled practice on the prerequisite lesson — not instruction on the goal",
  });
});

test("closest slice with in-lesson prerequisite content (DRAFT cells bundle): same grade and objective, different evidence → different recorded pathway; both reach independent checks on the goal skill", { skip: SKIP }, async () => {
  const observed: Record<string, any> = {};
  for (const [label, answers] of [["met", ALL_MET], ["gaps", TWO_GAPS]] as const) {
    const fam = await seedFamily(h, { grade: "7", deliveryLevel: "5", label: "k127-sci" });
    const entryEvidence = await entryCheck(fam, answers);
    const prep = await prepare(h, fam, { tutorSlug: "spark", conceptId: CONCEPT });
    assert.equal(prep.body.status, "ready", prep.raw.slice(0, 300));
    assert.equal(prep.body.concept.reviewStatus, "draft_pending_review", "the response says the content is a draft");
    assert.equal(prep.body.servingQualification.status, "unqualified_practice", "a draft serve never claims qualification");
    const sessionId = prep.body.sessionId as string;
    const shell = await storedShell(h, sessionId);
    const plan = await planRow(h, sessionId);
    const [frontier] = await frontierRows(h, fam.learnerId);
    assert.equal(plan.targetStandard.targetGrade, "7");
    assert.equal(plan.targetStandard.targetSkillId, CELLS_TARGET);
    assert.equal(plan.targetStandard.targetStatus, "validated");
    observed[label] = {
      fam,
      sessionId,
      entryEvidence,
      prerequisiteState: prep.body.prerequisiteState ?? null,
      lessonGoal: prep.body.lessonGoal,
      frontier: { status: frontier.status, version: frontier.version, items: (frontier.frontier as any[]).map((f) => ({ skillId: f.skillId, action: f.action, returnPath: f.returnPath })) },
      bridge: (plan.prerequisiteBridge as any[]).map((b) => ({ skillId: b.skillId, gradeBand: b.gradeBand })),
      stepIds: (shell.lesson.steps as any[]).map((s) => s.id),
      concept: { bundleId: shell.concept.bundleId, bundleVersion: shell.concept.bundleVersion },
      pinnedSources: (plan.instructionContract.sources.pinned as any[]).map((s) => ({ sourceId: s.sourceId, digest: s.digest ?? s.contentHash ?? null })),
    };
  }
  const met = observed.met;
  const gaps = observed.gaps;

  // Different evidence → different recorded pathway.
  assert.equal(met.frontier.status, "clear");
  assert.deepEqual(met.bridge, []);
  assert.equal(met.lessonGoal.warmUp, null);
  assert.equal(met.prerequisiteState, null);
  assert.equal(gaps.frontier.status, "teach_prerequisite");
  assert.deepEqual(gaps.frontier.items.map((f: any) => [f.skillId, f.action]), [["aivo.sci.structure-function", "teach"], ["aivo.sci.boundary-idea", "teach"]]);
  for (const f of gaps.frontier.items) assert.equal(f.returnPath.at(-1), CELLS_TARGET, "every frontier item returns to the goal skill");
  assert.ok(typeof gaps.lessonGoal.warmUp === "string" && gaps.lessonGoal.warmUp.length > 0);
  // …and the SAME goal, on the same pinned bundle.
  assert.equal(gaps.lessonGoal.goal, met.lessonGoal.goal);
  assert.deepEqual(gaps.concept, met.concept);

  // D-5 fixed: the served step list differs — prepare injected reviewed
  // `~prereq-teach` + `~prereq-check` steps before the learn stage and set prerequisiteState.
  assert.equal(gaps.prerequisiteState?.status, "served_bridge");
  assert.deepEqual(gaps.prerequisiteState?.servedSkillIds, ["aivo.sci.structure-function", "aivo.sci.boundary-idea"]);
  assert.notDeepEqual(gaps.stepIds, met.stepIds, "D-5: gaps learner receives injected prerequisite teach/check steps");
  const injectedTeach = (gaps.stepIds as string[]).filter((id) => id.endsWith("~prereq-teach"));
  const injectedChecks = (gaps.stepIds as string[]).filter((id) => id.endsWith("~prereq-check"));
  assert.equal(injectedTeach.length, 2, "two prerequisite teach steps injected");
  assert.equal(injectedChecks.length, 2, "two prerequisite check steps injected");

  // Both learners reach independent checks on the goal skill.
  const famGaps: Family = gaps.fam;
  const results: Record<string, any> = {};
  for (const label of ["met", "gaps"] as const) {
    const o = observed[label];
    const answered = await runCorrect(h, o.fam, o.sessionId);
    const checks = answered.filter((a) => a.isCheck && a.objectiveRole === "target");
    assert.ok(checks.length >= 2 && checks.every((c) => c.result === "correct" && c.practice === null), `${label}: independent checks on the goal skill`);
    const done = await complete(h, o.fam, o.sessionId);
    assert.equal(done.body.status, "COMPLETED");
    const row = await sessionRow(h, o.sessionId);
    const evidence = await evidenceRows(o.sessionId);
    // FIXED (trace D-2): the durable evidence is keyed by the concept's target
    // node id — the id the planner's prerequisite walk and mastered set read.
    assert.ok(CELLS_TARGET in row.masteryAfter, `${label}: masteryAfter is keyed by ${CELLS_TARGET}, got ${Object.keys(row.masteryAfter).join(" | ")}`);
    assert.ok(evidence.some((e) => e.skillId === CELLS_TARGET), `${label}: an evidence row for the goal skill`);
    results[label] = { independentChecks: checks.map((c) => ({ stepId: c.stepId, result: c.result, practice: c.practice })), masteryAfter: row.masteryAfter, evidence };
  }
  // D-5: the injected prerequisite checks credit both bridge skills in masteryAfter.
  assert.ok("aivo.sci.structure-function" in results.gaps.masteryAfter, "D-5: bridge skill structure-function credited in masteryAfter");
  assert.ok("aivo.sci.boundary-idea" in results.gaps.masteryAfter, "D-5: bridge skill boundary-idea credited in masteryAfter");

  // The gaps learner's NEXT session: the frontier is continued (version 2) and
  // moves off `teach_prerequisite` because the prerequisite checks passed.
  const next = await prepare(h, famGaps, { tutorSlug: "spark", conceptId: CONCEPT, startFresh: true });
  assert.equal(next.body.status, "ready");
  const [nextFrontier] = await frontierRows(h, famGaps.learnerId);
  assert.equal(nextFrontier.version, 2, "the persisted frontier is continued, not restarted");
  assert.notEqual(nextFrontier.status, "teach_prerequisite", "D-5: passing injected prerequisite checks advances the frontier off teach_prerequisite");

  const strip = (o: any) => ({ entryEvidence: o.entryEvidence, prerequisiteState: o.prerequisiteState, lessonGoal: o.lessonGoal, frontier: o.frontier, bridge: o.bridge, concept: o.concept, pinnedSources: o.pinnedSources, stepIds: o.stepIds });
  writeReceipt("case1-case2-cells-concept-draft-pathways", "learning-svc", TEST_FILE, {
    contentClass: "draft_pending_review (served because AIVO_DRAFT_CONCEPT_CONTENT is unset outside NODE_ENV=production; denied in production)",
    sameGradeSameObjective: { enrolledGrade: "7", deliveryLevel: "5", conceptId: CONCEPT, goalSkill: CELLS_TARGET },
    learnerAllMet: { ...strip(met), ...results.met },
    learnerTwoGaps: { ...strip(gaps), ...results.gaps, nextSessionFrontier: { version: nextFrontier.version, status: nextFrontier.status } },
    findings: {
      "D-5 (fixed in this change)": "prepare injects bundle prerequisite teach/check steps before the learn stage, credits bridge skills on completion, and advances Session 2 off teach_prerequisite",
      "D-2 (fixed in this change)": `durable evidence is keyed by ${CELLS_TARGET}`,
    },
  });
});

test("G4 curriculum-reviewed Grade 7 science target -> genuine Grade 5 prerequisite bridge -> separate evidence -> scored return to Grade 7 target", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "7", deliveryLevel: "5", label: "g4-sci-bridge" });
  const reviewable = findReviewableItem("concept_bundle", ECOSYSTEMS_BUNDLE_ID);
  assert.ok(reviewable, "ecosystems concept bundle is registered in content-review registry");

  const insertedReviewIds: string[] = [];
  try {
    // 1. Scoped refusal when human review is absent under production draft policy (`deny`).
    const unreviewedPrep = await withEnv({ AIVO_DRAFT_CONCEPT_CONTENT: "deny" }, () =>
      prepare(h, fam, { tutorSlug: "spark", conceptId: ECOSYSTEMS_CONCEPT_ID }),
    );
    assert.equal(unreviewedPrep.body.status, "empty_curriculum");
    assert.equal(unreviewedPrep.body.stateContext.reason, "concept_content_pending_review");

    // 2. Stale/mismatched digest review never promotes the bundle.
    const staleDigest = "0".repeat(64);
    for (const [qual, detail] of [
      ["certified_teacher", "Middle-school Science licence, grades 5-8"],
      ["sped_specialist", "Special-education & UDL specialist"],
    ] as const) {
      const [row] = await h.db
        .insert(h.dbm.learningContentReviews)
        .values({
          contentKind: "concept_bundle",
          contentKey: ECOSYSTEMS_BUNDLE_ID,
          contentVersion: reviewable.version,
          contentDigest: staleDigest,
          reviewerId: `stale-${qual}@aivo.test`,
          reviewerName: `Stale ${qual}`,
          reviewerQualification: qual,
          qualificationDetail: detail,
          decision: "approved",
          reviewedAt: new Date(),
          recordedByUserId: randomUUID(),
          clientRequestId: randomUUID(),
        })
        .returning({ id: h.dbm.learningContentReviews.id });
      insertedReviewIds.push(row.id);
    }

    const stalePrep = await withEnv({ AIVO_DRAFT_CONCEPT_CONTENT: "deny" }, () =>
      prepare(h, fam, { tutorSlug: "spark", conceptId: ECOSYSTEMS_CONCEPT_ID }),
    );
    assert.equal(stalePrep.body.status, "empty_curriculum");
    assert.equal(stalePrep.body.stateContext.reason, "concept_content_pending_review");

    // 3. Record current-digest human approvals from both required specialist groups.
    for (const [qual, detail] of [
      ["certified_teacher", "Certified Science Educator, NGSS grades 5-8"],
      ["sped_specialist", "Certified Special-Education & AAC Specialist"],
    ] as const) {
      const [row] = await h.db
        .insert(h.dbm.learningContentReviews)
        .values({
          contentKind: "concept_bundle",
          contentKey: ECOSYSTEMS_BUNDLE_ID,
          contentVersion: reviewable.version,
          contentDigest: reviewable.digest,
          reviewerId: `approved-${qual}@aivo.test`,
          reviewerName: `Reviewer ${qual}`,
          reviewerQualification: qual,
          qualificationDetail: detail,
          decision: "approved",
          reviewedAt: new Date(),
          recordedByUserId: randomUUID(),
          clientRequestId: randomUUID(),
        })
        .returning({ id: h.dbm.learningContentReviews.id });
      insertedReviewIds.push(row.id);
    }

    // 4. Entry check is now available under `AIVO_DRAFT_CONCEPT_CONTENT=deny` and diagnoses a Grade 5 gap.
    await withEnv({ AIVO_DRAFT_CONCEPT_CONTENT: "deny" }, async () => {
      const ecBase = `/api/learning/learners/${fam.learnerId}/entry-check`;
      const openEc = await call(h, fam.parentToken, "POST", ecBase, {
        domain: "science",
        conceptId: ECOSYSTEMS_CONCEPT_ID,
      });
      assert.equal(openEc.status, 201, openEc.raw.slice(0, 300));
      const ecId = openEc.body.session.id as string;
      await call(h, fam.parentToken, "PATCH", `${ecBase}/${ecId}/access-check`, { audio: "ok" });
      for (const [taskId, choiceId] of [
        ["se1", "b"],
        ["se2", "unsure"],
      ] as const) {
        const att = await call(h, fam.parentToken, "POST", `${ecBase}/${ecId}/attempts`, {
          attemptKey: randomUUID(),
          taskId,
          choiceId,
        });
        assert.equal(att.status, 201);
      }
      const ecDone = await call(h, fam.parentToken, "POST", `${ecBase}/${ecId}/complete`, {});
      assert.equal(ecDone.status, 200);

      // 5. Run sessions: Grade 5 prerequisite bridge (`ngss.5-PS1-1`) serves first with
      //    age-respectful middle-school delivery and separate skill evidence, then returns
      //    to the scored Grade 7 target (`aivo.sci.g7.ecosystems-matter-energy`).
      let bridgeSessions = 0;
      let targetReturned = false;
      for (let n = 1; n <= 4 && !targetReturned; n++) {
        const prep = await prepare(h, fam, {
          tutorSlug: "spark",
          conceptId: ECOSYSTEMS_CONCEPT_ID,
          startFresh: true,
        });
        assert.equal(prep.body.status, "ready", prep.raw.slice(0, 300));
        assert.equal(prep.body.concept.reviewStatus, "reviewed");

        // Age-respectful delivery: child-facing goal card never exposes grade labels or deficit language.
        assert.doesNotMatch(String(prep.body.lessonGoal?.goal ?? ""), /grade\s*5|below\s*level/i);
        assert.doesNotMatch(String(prep.body.lessonGoal?.warmUp ?? ""), /grade\s*5|below\s*level/i);

        const sessionId = prep.body.sessionId as string;
        const shell = await storedShell(h, sessionId);
        const plan = await planRow(h, sessionId);
        assert.equal(plan.targetStandard.targetGrade, "7", "Grade 7 goal is preserved throughout bridge");
        assert.equal(plan.targetStandard.targetSkillId, ECOSYSTEMS_TARGET_SKILL_ID);

        const answered = await runCorrect(h, fam, sessionId);
        const done = await complete(h, fam, sessionId);
        assert.equal(done.body.status, "COMPLETED");
        const sRow = await sessionRow(h, sessionId);
        const ev = await evidenceRows(sessionId);

        if (shell.templateId === "spark.particle-matter-bridge.g5.v1") {
          bridgeSessions += 1;
          assert.equal(shell.servedRole, "bridge");
          assert.deepEqual(shell.graphSkillIds, [ECOSYSTEMS_PREREQ_SKILL_ID]);
          assert.ok(ECOSYSTEMS_PREREQ_SKILL_ID in sRow.masteryAfter, "bridge credits Grade 5 prerequisite");
          assert.ok(!(ECOSYSTEMS_TARGET_SKILL_ID in sRow.masteryAfter), "bridge never credits Grade 7 target");
          assert.ok(ev.every((e) => e.skillId === ECOSYSTEMS_PREREQ_SKILL_ID), "separate evidence row for Grade 5 prerequisite");
        } else {
          assert.equal(shell.templateId, "spark.ecosystems-matter-energy.g7.v1");
          assert.equal(shell.servedRole, "target");
          assert.deepEqual(shell.graphSkillIds, [ECOSYSTEMS_TARGET_SKILL_ID]);
          const checks = answered.filter((a) => a.isCheck && a.objectiveRole === "target");
          assert.ok(checks.length >= 2 && checks.every((c) => c.result === "correct" && c.practice === null));
          assert.ok(ECOSYSTEMS_TARGET_SKILL_ID in sRow.masteryAfter, "scored return credits Grade 7 target");
          assert.ok(!(ECOSYSTEMS_PREREQ_SKILL_ID in sRow.masteryAfter), "target session keeps evidence separate from prerequisite");
          assert.ok(ev.some((e) => e.skillId === ECOSYSTEMS_TARGET_SKILL_ID), "separate evidence row for Grade 7 target");
          targetReturned = true;
        }
      }

      assert.ok(bridgeSessions >= 1, "Grade 5 prerequisite bridge served before Grade 7 target");
      assert.equal(targetReturned, true, "returned to scored Grade 7 target once Grade 5 prerequisite met criterion");
    });
  } finally {
    if (insertedReviewIds.length > 0) {
      await h.db
        .delete(h.dbm.learningContentReviews)
        .where(h.orm.inArray(h.dbm.learningContentReviews.id, insertedReviewIds));
    }
  }
});

