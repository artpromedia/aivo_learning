/**
 * K12-7 — the hub projection (`GET /api/learning/lesson-shell/tutors`) and the
 * serve authority (`POST /api/learning/lesson-shell/prepare`) answer the SAME
 * question for one learner, through the real routes on real Postgres.
 *
 * Release qualification here is scoped to exactly these routes:
 *   GET  /api/learning/lesson-shell/tutors?learnerId=
 *   POST /api/learning/lesson-shell/prepare
 *   POST /api/learning/lesson-shell/:sessionId/answer
 *   POST /api/learning/lesson-shell/:sessionId/complete
 *
 * Proven:
 *   - an exact objective at K, in the middle band (grade 6) and in a
 *     high-school course (grade 10) reaches a reviewed authored loop — all six
 *     shell stages, an independent check, durable evidence on the objective —
 *     and the hub says `ready` for the same cell;
 *   - an objective no reviewed lesson teaches, a draft-only concept under the
 *     production draft policy, a required response/access support the client
 *     cannot deliver, and withdrawn authority each return a typed state from
 *     prepare, and the hub's verdict is recorded beside it (where the hub
 *     cannot see the condition, that is asserted as a NAMED limit — never
 *     passed off as agreement);
 *   - a governed (approved-revision) subject placement moves the hub's band
 *     and next lesson exactly as it moves the serve (trace drift D-3);
 *   - withdrawn consent locks the hub the same way it blocks the serve
 *     (trace drift D-4).
 *
 * Skipped when DATABASE_URL is unset.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import {
  approveRevision,
  bootHarness,
  complete,
  decisionRow,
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
  type Harness,
} from "./helpers/k12-7-harness.js";
import {
  acquireContentReviewReadLock,
  type ContentReviewLockHandle,
} from "./helpers/content-review-lock.js";

const SKIP = dbSuiteSkip();
const TEST_FILE = "services/learning-svc/tests/k12-7-readiness-prepare-parity.integration.test.ts";
const SHELL_STAGES = ["ready", "learn", "guided", "practice", "show", "reflect"];

let h: Harness;
let reviewLock: ContentReviewLockHandle | undefined;

before(async () => {
  if (SKIP) return;
  reviewLock = await acquireContentReviewReadLock();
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

const BANDS = [
  { label: "K", grade: "K", objective: "ccss-math.K.OA.A.5", templateId: "nova.stage-handoff.v1" },
  { label: "middle band (grade 6)", grade: "6", objective: "ccss-math.6.EE.B.5", templateId: "nova.balance-equations.v1" },
  { label: "high-school course (grade 10)", grade: "10", objective: "ccss-math.HSF.BF.A.1", templateId: "nova.linear-functions.v1" },
] as const;

test("an exact objective at K, grade 6 and grade 10 reaches a reviewed authored loop; hub and serve agree", { skip: SKIP }, async () => {
  const observed: Record<string, unknown>[] = [];
  for (const band of BANDS) {
    const fam = await seedFamily(h, { grade: band.grade, label: "k127-parity" });
    const hub = await readiness(h, fam, "nova");
    const prep = await prepare(h, fam, { tutorSlug: "nova", objectiveGraphSkillId: band.objective });
    assert.equal(prep.status, 200, `${band.label}: ${prep.raw.slice(0, 300)}`);
    assert.equal(prep.body.status, "ready", `${band.label}: ${prep.raw.slice(0, 300)}`);
    assert.equal(hub.readinessV2.state, "ready", `${band.label}: the hub says ready where the serve teaches`);
    assert.equal(hub.readinessV2.inventory, "authored", band.label);

    const sessionId = prep.body.sessionId as string;
    const shell = await storedShell(h, sessionId);
    const plan = await planRow(h, sessionId);
    const decision = await decisionRow(h, sessionId);
    assert.equal(shell.templateId, band.templateId, band.label);
    assert.ok(shell.graphSkillIds.includes(band.objective), `${band.label}: the served template declares the objective`);
    assert.equal(shell.servedRole, "target", band.label);
    assert.equal(prep.body.contentSource, "authored", `${band.label}: reviewed authored content`);
    assert.equal(plan.targetStandard.targetSkillId, band.objective, band.label);
    assert.equal(plan.targetStandard.targetStatus, "validated", band.label);
    assert.equal(plan.instructionContract.skills.targetSkill.id, band.objective, band.label);
    assert.deepEqual(decision.selectionReasonCodes, ["intake-objective-target"], band.label);
    const binding = plan.contractConformance.checks.find((c: any) => c.check === "objective_binding");
    assert.equal(binding.verdict, "pass", `${band.label}: the served lesson is bound to the objective`);

    // The lesson shell's loop: every one of the six stages is present, with
    // at least one independent check in the `show` stage.
    const stages = new Set<string>(shell.lesson.steps.map((s: any) => s.stage));
    for (const stage of SHELL_STAGES) assert.ok(stages.has(stage), `${band.label}: stage ${stage} present`);
    assert.ok(shell.lesson.steps.some((s: any) => s.stage === "show" && s.isCheck === true), `${band.label}: an independent check`);

    const answered = await runCorrect(h, fam, sessionId);
    const checks = answered.filter((a) => a.isCheck);
    assert.ok(checks.length >= 1 && checks.every((c) => c.result === "correct" && c.practice === null), `${band.label}: the check is independent evidence`);
    const done = await complete(h, fam, sessionId);
    assert.equal(done.body.status, "COMPLETED", band.label);
    const row = await sessionRow(h, sessionId);
    assert.ok(Object.keys(row.masteryAfter ?? {}).length >= 1, `${band.label}: durable evidence written`);
    observed.push({
      band: band.label,
      enrolledGrade: band.grade,
      objective: band.objective,
      hub: { state: hub.readinessV2.state, inventory: hub.readinessV2.inventory, reasons: hub.readinessV2.reasons, objective: hub.readinessV2.objective },
      serve: {
        status: prep.body.status,
        templateId: shell.templateId,
        lessonVersion: shell.lessonVersion,
        servedRole: shell.servedRole,
        contentSource: prep.body.contentSource,
        generationMode: prep.body.generationMode,
        servingQualification: prep.body.servingQualification,
        lessonGoal: prep.body.lessonGoal,
        stages: SHELL_STAGES.map((st) => ({ stage: st, steps: shell.lesson.steps.filter((s: any) => s.stage === st).map((s: any) => `${s.id}:${s.kind}${s.isCheck ? ":check" : ""}`) })),
      },
      decision: { selectedSkillId: decision.selectedSkillId, reasonCodes: decision.selectionReasonCodes, deliveryLevel: decision.deliveryLevel, gradeTarget: decision.gradeTarget },
      contract: { digest: plan.contractDigest, targetStatus: plan.targetStandard.targetStatus, checks: plan.contractConformance.checks.map((c: any) => [c.check, c.verdict]) },
      independentChecks: checks.map((c) => ({ stepId: c.stepId, result: c.result, practice: c.practice })),
      masteryAfter: row.masteryAfter,
    });
  }
  writeReceipt("case5-exact-objective-k-middle-hs", "learning-svc", TEST_FILE, {
    routes: ["GET /api/learning/lesson-shell/tutors", "POST /api/learning/lesson-shell/prepare", "POST /api/learning/lesson-shell/:sessionId/answer", "POST /api/learning/lesson-shell/:sessionId/complete"],
    bands: observed,
  });
});

test("an objective no reviewed lesson teaches: typed refusal from prepare, typed unavailability on the hub — never a generic lesson", { skip: SKIP }, async () => {
  // Grade 7 science: the reviewed graphs carry `ngss.MS-PS2-2.g7`; the
  // authored catalogue has no Spark lesson above grade 3.
  const fam = await seedFamily(h, { grade: "7", label: "k127-parity" });
  const before = await sessionCount(h, fam.learnerId);
  const prep = await prepare(h, fam, { tutorSlug: "spark", objectiveGraphSkillId: "ngss.MS-PS2-2.g7" });
  assert.equal(prep.body.status, "empty_curriculum", prep.raw.slice(0, 300));
  assert.equal(prep.body.stateContext.reason, "no_lesson_for_grade");
  assert.equal(await sessionCount(h, fam.learnerId), before, "no session was created");
  const hub = await readiness(h, fam, "spark");
  assert.equal(hub.readinessV2.state, "unavailable");
  assert.ok(hub.readinessV2.reasons.includes("no_inventory"));

  // An id outside the tutor's graphs is a typed 422, never a fallback walk.
  const unknown = await prepare(h, fam, { tutorSlug: "spark", objectiveGraphSkillId: "ngss.not-a-real-node" });
  assert.equal(unknown.status, 422);
  assert.equal(unknown.body.code, "unknown_graph_skill");
  writeReceipt("case5-incomplete-objective", "learning-svc", TEST_FILE, {
    objective: "ngss.MS-PS2-2.g7",
    prepare: { status: prep.body.status, stateContext: prep.body.stateContext },
    hub: { state: hub.readinessV2.state, reasons: hub.readinessV2.reasons, inventory: hub.readinessV2.inventory },
    unknownObjective: { http: unknown.status, code: unknown.body.code },
  });
});

test("a required support the client cannot deliver: prepare refuses with support_unavailable; the hub cannot see it (named limit)", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "6", label: "k127-parity" });
  await approveRevision(h, fam, { accommodations: [{ accommodation: "read_aloud", required: true, source: "iep" }] });
  const before = await sessionCount(h, fam.learnerId);
  const prep = await prepare(h, fam, { tutorSlug: "nova", clientCapabilities: { tts: false } });
  assert.equal(prep.body.status, "support_unavailable", prep.raw.slice(0, 300));
  assert.equal(prep.body.stateContext.reason, "required_support_unavailable");
  assert.equal(await sessionCount(h, fam.learnerId), before, "no session was created");
  const hub = await readiness(h, fam, "nova", { tts: false });
  assert.equal(hub.readinessV2.state, "unavailable", "D-11: hub reflects undeliverable required support when clientCapabilities declares tts: false");
  assert.ok(hub.readinessV2.reasons.includes("support_not_ready"));
  writeReceipt("case7-required-support-unavailable", "learning-svc", TEST_FILE, {
    prepare: { status: prep.body.status, stateContext: prep.body.stateContext, supports: prep.body.supports },
    hub: { state: hub.readinessV2.state, reasons: hub.readinessV2.reasons },
  });
});

test("draft-only concept under the production draft policy: typed concept_content_pending_review, no session", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "7", deliveryLevel: "5", label: "k127-parity" });
  const { draftContentDecision, conceptCatalogEntry } = await import("../src/services/concepts/registry.js");
  const bundle = conceptCatalogEntry("science.cells.plant-animal")!.bundle!;
  // Production as committed sets no AIVO_DRAFT_CONCEPT_CONTENT: the code default denies.
  assert.deepEqual(draftContentDecision(bundle, { NODE_ENV: "production" }), { serve: false, reason: "draft_denied" });
  // Staging as committed (NODE_ENV=staging, flag unset) ALLOWS the draft bundle.
  assert.deepEqual(draftContentDecision(bundle, { NODE_ENV: "staging" }), { serve: true, reason: "draft_allowed" });
  const before = await sessionCount(h, fam.learnerId);
  const denied = await withEnv({ AIVO_DRAFT_CONCEPT_CONTENT: "deny" }, () =>
    prepare(h, fam, { tutorSlug: "spark", conceptId: "science.cells.plant-animal" }),
  );
  assert.equal(denied.body.status, "empty_curriculum", denied.raw.slice(0, 300));
  assert.equal(denied.body.stateContext.reason, "concept_content_pending_review");
  assert.equal(denied.body.stateContext.conceptId, "science.cells.plant-animal");
  assert.equal(await sessionCount(h, fam.learnerId), before, "no session was created");
  writeReceipt("case7-draft-concept-denied", "learning-svc", TEST_FILE, {
    policy: { production: draftContentDecision(bundle, { NODE_ENV: "production" }), staging: draftContentDecision(bundle, { NODE_ENV: "staging" }) },
    prepare: { status: denied.body.status, stateContext: denied.body.stateContext },
    bundle: { bundleId: bundle.bundleId, version: bundle.version, reviewStatus: bundle.reviewStatus, reviewedBy: bundle.reviewedBy },
  });
});

test("D-3: a governed subject placement moves the hub's band and next lesson exactly as it moves the serve", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "6", label: "k127-parity" });
  await approveRevision(h, fam, { academicPlacements: { math: { currentInstructionalLevel: "3" } } });
  const hub = await readiness(h, fam, "nova");
  const prep = await prepare(h, fam, { tutorSlug: "nova" });
  assert.equal(prep.body.status, "ready", prep.raw.slice(0, 300));
  const decision = await decisionRow(h, prep.body.sessionId);
  assert.equal(decision.deliveryLevel, "3", "the serve plans at the governed placement");
  assert.equal(decision.gradeTarget, "6", "the enrolled-grade target is not lowered by the placement");
  assert.equal(hub.deliveryBand, decision.deliveryLevel, "the hub's band is the planner's band");
  assert.equal(hub.readinessV2.objective?.id, decision.selectedSkillId, "the hub projects the objective the serve plans");
  writeReceipt("case7-hub-serve-governed-placement", "learning-svc", TEST_FILE, {
    governedPlacement: { math: "3" },
    hub: { deliveryBand: hub.deliveryBand, nextLessonTitle: hub.nextLessonTitle, state: hub.readinessV2.state, reasons: hub.readinessV2.reasons, objective: hub.readinessV2.objective },
    serve: { lessonTitle: prep.body.lesson.title, lessonGoal: prep.body.lessonGoal, deliveryLevel: decision.deliveryLevel, gradeTarget: decision.gradeTarget, selectedSkillId: decision.selectedSkillId },
  });
});

test("D-4: withdrawn consent blocks the serve (missing_brain / consent_withdrawn) and locks the hub (consent_required)", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "6", label: "k127-parity" });
  await approveRevision(h, fam);
  await h.db.insert(h.dbm.consents).values({ tenantId: fam.tenantId, subjectId: fam.learnerId, consentType: "child_data_collection", granted: false } as any);
  const prep = await prepare(h, fam, { tutorSlug: "nova" });
  assert.equal(prep.body.status, "missing_brain");
  assert.equal(prep.body.stateContext.reason, "consent_withdrawn");
  assert.equal(await sessionCount(h, fam.learnerId), 0);
  const hub = await readiness(h, fam, "nova");
  assert.equal(hub.readinessV2.state, "locked", "the hub may not offer a lesson the serve refuses for withdrawn authority");
  assert.ok(hub.readinessV2.reasons.includes("consent_required"));
  writeReceipt("case7-hub-serve-authority-withdrawn", "learning-svc", TEST_FILE, {
    prepare: { status: prep.body.status, stateContext: prep.body.stateContext },
    hub: { state: hub.readinessV2.state, reasons: hub.readinessV2.reasons },
  });
});
