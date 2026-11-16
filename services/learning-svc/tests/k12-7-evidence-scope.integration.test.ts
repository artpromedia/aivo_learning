/**
 * K12-7 — evidence scope and label of a served lesson, through the real
 * prepare → answer → complete routes on real Postgres (synthetic learners).
 *
 * What a completion may credit depends on what the served lesson TAUGHT:
 *
 *   target   the lesson teaches the plan's target skill → evidence rows carry
 *            the target's standard code;
 *   bridge   the lesson teaches a prerequisite on the way to the target →
 *            evidence is recorded for the prerequisite skill with NO standard
 *            code (a bridge never credits the target standard);
 *   unbound  no authored lesson teaches the plan's target, so an in-band
 *            lesson is served as labelled practice → evidence is recorded for
 *            the SERVED lesson's own graph skill with NO standard code: the
 *            plan's target standard was not taught.
 *
 * The unbound case reproduces a defect found while tracing (K12-7 trace,
 * defect D-1): `adaptive_mastery_evidence.standard_code` was stamped with the
 * plan target's standard for every non-bridge row, so a learner who had
 * mastered `ngss.3-LS1-1` and was re-served that grade-3 lesson as unbound
 * practice under a grade-6/7 goal got a row crediting `MS-LS1-1`.
 *
 * Skipped when DATABASE_URL is unset.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import {
  bootHarness,
  complete,
  planRow,
  prepare,
  readiness,
  runCorrect,
  seedCompletedEvidence,
  seedFamily,
  sessionRow,
  storedShell,
  writeReceipt,
  type Family,
  type Harness,
} from "./helpers/k12-7-harness.js";

const SKIP = dbSuiteSkip();
const TEST_FILE = "services/learning-svc/tests/k12-7-evidence-scope.integration.test.ts";
const NOVA_SKU = "ADDON_TUTOR_MATH";

let h: Harness;
let SPARK_SKU: string;

before(async () => {
  if (SKIP) return;
  h = await bootHarness();
  const { TUTOR_KEY_TO_SKU } = await import("@aivo/billing-entitlements");
  SPARK_SKU = (TUTOR_KEY_TO_SKU as Record<string, string>).spark;
  assert.equal((TUTOR_KEY_TO_SKU as Record<string, string>).nova, NOVA_SKU);
});
after(async () => {
  if (SKIP) return;
  await h.close();
});

async function evidenceRows(sessionId: string) {
  const rows = await h.db
    .select()
    .from(h.dbm.adaptiveMasteryEvidence)
    .where(h.orm.eq(h.dbm.adaptiveMasteryEvidence.lessonSessionId, sessionId));
  return (rows as any[]).map((r) => ({
    skillId: r.skillId as string,
    standardCode: (r.standardCode ?? null) as string | null,
    targetGrade: (r.targetGrade ?? null) as string | null,
    outcome: r.outcome as string,
    attempted: r.attempted as number,
    correct: r.correct as number,
    supportLevel: r.supportLevel as number,
  }));
}

/** Prepare → answer every step with the server key → complete; return what was served and recorded. */
async function serveAndComplete(fam: Family, body: Record<string, unknown>) {
  const prep = await prepare(h, fam, { startFresh: true, ...body });
  assert.equal(prep.status, 200, prep.raw.slice(0, 300));
  assert.equal(prep.body.status, "ready", prep.raw.slice(0, 400));
  const sessionId = prep.body.sessionId as string;
  const shell = await storedShell(h, sessionId);
  const plan = await planRow(h, sessionId);
  const answered = await runCorrect(h, fam, sessionId);
  const done = await complete(h, fam, sessionId);
  assert.equal(done.status, 200, done.raw.slice(0, 300));
  assert.equal(done.body.status, "COMPLETED");
  const row = await sessionRow(h, sessionId);
  return {
    sessionId,
    prepared: {
      lessonTitle: prep.body.lesson.title as string,
      lessonGoal: prep.body.lessonGoal,
      servingQualification: prep.body.servingQualification,
      contentSource: prep.body.contentSource as string,
    },
    served: {
      templateId: shell.templateId as string,
      lessonVersion: shell.lessonVersion as number,
      graphSkillIds: shell.graphSkillIds as string[],
      servedRole: shell.servedRole as string | null,
      evidenceRole: shell.evidenceRole as string | null,
    },
    plan: {
      targetSkillId: plan.targetStandard.targetSkillId as string,
      targetGrade: plan.targetStandard.targetGrade as string,
      targetStatus: plan.targetStandard.targetStatus as string,
      targetStandardCode: plan.targetStandard.standardCode as string,
      creditsTargetGrade: plan.targetStandard.creditsTargetGrade as boolean,
      masteryEvidencePlan: plan.masteryEvidencePlan,
      bridge: (plan.prerequisiteBridge as Array<{ skillId: string; gradeBand: string | null }>).map((b) => ({ skillId: b.skillId, gradeBand: b.gradeBand })),
    },
    independentChecks: answered.filter((a) => a.isCheck).map((a) => ({ stepId: a.stepId, result: a.result, practice: a.practice })),
    masteryAfter: row.masteryAfter as Record<string, number>,
    evidence: await evidenceRows(sessionId),
  };
}

test("target serve: the reviewed authored lesson teaches the plan target, and its evidence carries the target's standard code", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "6", label: "k127-scope" });
  const r = await serveAndComplete(fam, { tutorSlug: "nova" });
  assert.equal(r.served.servedRole, "target");
  assert.equal(r.prepared.lessonGoal.kind, "objective");
  assert.equal(r.plan.targetStatus, "validated");
  assert.deepEqual(r.served.graphSkillIds, [r.plan.targetSkillId], "the served template declares the plan's target graph skill");
  assert.ok(r.plan.targetSkillId in r.masteryAfter, "durable masteryAfter is keyed by the target graph skill");
  const row = r.evidence.find((e) => e.skillId === r.plan.targetSkillId);
  assert.ok(row, `an evidence row for ${r.plan.targetSkillId}`);
  assert.equal(row!.standardCode, r.plan.targetStandardCode, "target evidence credits the target standard");
  assert.ok(r.independentChecks.length >= 1 && r.independentChecks.every((c) => c.result === "correct" && c.practice === null), "the check was passed as independent work");
  writeReceipt("case7-evidence-scope-target", "learning-svc", TEST_FILE, { scope: "target", ...r });
});

test("bridge serve: a grade-7 science learner is taught the grade-3 prerequisite; its evidence never carries the target standard", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "7", deliveryLevel: "5", label: "k127-scope" });
  const r = await serveAndComplete(fam, { tutorSlug: "spark" });
  assert.equal(r.served.servedRole, "bridge");
  assert.equal(r.plan.targetGrade, "7", "the enrolled-grade target is preserved");
  assert.equal(r.plan.targetStatus, "bridge_only", "the walked skill is labelled a bridge: no on-grade objective is pinned");
  assert.equal(r.plan.creditsTargetGrade, false);
  assert.deepEqual(r.served.graphSkillIds, ["ngss.3-LS1-1"]);
  assert.ok(r.plan.bridge.some((b) => b.skillId === "ngss.3-LS1-1"), "the reviewed prerequisite edge is on the plan's bridge");
  for (const row of r.evidence) assert.equal(row.standardCode, null, `bridge evidence for ${row.skillId} carries no standard`);
  writeReceipt("case7-evidence-scope-bridge", "learning-svc", TEST_FILE, { scope: "bridge", ...r });
});

test("unbound serve under a bridge_only target (D-1): a mastered grade-3 lesson re-served as practice credits NO grade-6 standard", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "7", deliveryLevel: "5", label: "k127-scope" });
  // The prerequisite is already mastered (two fresh mastery-level observations).
  await seedCompletedEvidence(h, fam, { tutorSku: SPARK_SKU, subject: "Science", masteryAfter: { "ngss.3-LS1-1": 82 }, daysAgo: 4 });
  await seedCompletedEvidence(h, fam, { tutorSku: SPARK_SKU, subject: "Science", masteryAfter: { "ngss.3-LS1-1": 90 }, daysAgo: 2 });
  const hub = await readiness(h, fam, "spark");
  const r = await serveAndComplete(fam, { tutorSlug: "spark" });
  // The decision returned to the goal skill; no reviewed lesson teaches it.
  assert.equal(r.plan.targetSkillId, "ngss.MS-LS1-1.g6");
  assert.equal(r.plan.targetStatus, "bridge_only");
  assert.equal(r.served.servedRole, "unbound", "no authored lesson teaches the goal skill: the in-band lesson is practice");
  assert.equal(r.prepared.lessonGoal.kind, "practice");
  assert.equal(r.prepared.lessonGoal.role, "unbound");
  assert.equal(hub.readinessV2.state, "practice_only");
  assert.ok(hub.readinessV2.reasons.includes("objective_unaligned"));
  assert.deepEqual(r.served.graphSkillIds, ["ngss.3-LS1-1"]);
  const row = r.evidence.find((e) => e.skillId === "ngss.3-LS1-1");
  assert.ok(row, "the practice lesson's own graph skill has an evidence row");
  assert.equal(row!.standardCode, null, "a grade-3 practice lesson must not be recorded against MS-LS1-1");
  assert.ok(!r.evidence.some((e) => e.standardCode === "MS-LS1-1"), "no row credits the untaught goal standard");
  writeReceipt("case7-evidence-scope-unbound-bridge-only", "learning-svc", TEST_FILE, { scope: "unbound under a bridge_only target", hub: hub.readinessV2, ...r });
});

test("unbound serve under a validated target (D-1): practice on a mastered skill never credits the NEXT objective's standard", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "6", label: "k127-scope" });
  await seedCompletedEvidence(h, fam, { tutorSku: NOVA_SKU, subject: "Math", masteryAfter: { "ccss-math.6.EE.B.5": 85 }, daysAgo: 3 });
  await seedCompletedEvidence(h, fam, { tutorSku: NOVA_SKU, subject: "Math", masteryAfter: { "ccss-math.6.EE.B.5": 88 }, daysAgo: 1 });
  const r = await serveAndComplete(fam, { tutorSlug: "nova" });
  assert.notEqual(r.plan.targetSkillId, "ccss-math.6.EE.B.5", "strong prior evidence moved the plan to the next objective");
  assert.equal(r.plan.targetStatus, "validated");
  assert.equal(r.served.servedRole, "unbound", "no authored lesson teaches the next objective under authored_only");
  assert.equal(r.prepared.lessonGoal.kind, "practice");
  assert.deepEqual(r.served.graphSkillIds, ["ccss-math.6.EE.B.5"]);
  const row = r.evidence.find((e) => e.skillId === "ccss-math.6.EE.B.5");
  assert.ok(row, "the practice lesson's own graph skill has an evidence row");
  assert.equal(row!.standardCode, null, `practice on 6.EE.B.5 must not be recorded against ${r.plan.targetStandardCode}`);
  assert.ok(!r.evidence.some((e) => e.standardCode === r.plan.targetStandardCode), "no row credits the untaught next-objective standard");
  writeReceipt("case7-evidence-scope-unbound-validated", "learning-svc", TEST_FILE, { scope: "unbound under a validated target", ...r });
});
