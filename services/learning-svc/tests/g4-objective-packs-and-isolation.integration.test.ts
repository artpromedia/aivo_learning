/**
 * G4 Elementary Benchmarks (`ccss-math.3.NF.A.3a` `fraction_ops`,
 * `ccss-ela.1.RF.4c` `phrase_reader`), Regression Probes (Grade 5 Math,
 * Grades 4–5 Reading & Writing), Digest-Enforced Review Gate, and Subject
 * Placement Isolation — executed against real Postgres.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { findReviewableItem } from "../src/services/content-review/registry.js";
import {
  OBJECTIVE_TEACHING_PACKS,
  findObjectiveTeachingPackBySkill,
} from "../src/services/objective-teaching-packs.js";
import { alignmentWithGovernedPlacements } from "../src/services/adaptive-lesson-planner.js";
import { resolveGradeTargets } from "../src/services/grade-target.js";
import { probeBandFromAccuracy } from "../src/services/placement-probe.js";
import {
  bootHarness,
  call,
  complete,
  prepare,
  runCorrect,
  seedFamily,
  sessionRow,
  storedShell,
  type Harness,
  writeReceipt,
} from "./helpers/k12-7-harness.js";
import {
  acquireContentReviewLock,
  type ContentReviewLockHandle,
} from "./helpers/content-review-lock.js";

const TEST_FILE = "services/learning-svc/tests/g4-objective-packs-and-isolation.integration.test.ts";
const SKIP = dbSuiteSkip();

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

async function approvePackAtDigest(packId: string, digestOverride?: string): Promise<string[]> {
  const item = findReviewableItem("objective_teaching_pack", packId);
  assert.ok(item, `missing reviewable item for ${packId}`);
  const ids: string[] = [];
  for (const [qual, detail] of [
    ["certified_teacher", "Certified K-8 Educator"],
    ["sped_specialist", "Certified Special-Education Specialist"],
  ] as const) {
    const [row] = await h.db
      .insert(h.dbm.learningContentReviews)
      .values({
        contentKind: "objective_teaching_pack",
        contentKey: packId,
        contentVersion: item.version,
        contentDigest: digestOverride ?? item.digest,
        reviewerId: `g4-${qual}-${randomUUID()}@aivo.test`,
        reviewerName: `Educator ${qual}`,
        reviewerQualification: qual,
        qualificationDetail: detail,
        decision: "approved",
        reviewedAt: new Date(),
        recordedByUserId: randomUUID(),
        clientRequestId: randomUUID(),
      })
      .returning({ id: h.dbm.learningContentReviews.id });
    ids.push(row.id);
  }
  return ids;
}

test("elementary benchmarks (3.NF.A.3a fraction_ops & 1.RF.4c phrase_reader) enforce digest review, attach studios, and provide distinct independent, post-help, and delayed forms", { skip: SKIP }, async () => {
  for (const spec of [
    { grade: "3", tutorSlug: "nova" as const, skillId: "ccss-math.3.NF.A.3a", expectedStudio: "fraction_ops" },
    { grade: "1", tutorSlug: "sage" as const, skillId: "ccss-ela.1.RF.4c", expectedStudio: "phrase_reader" },
  ]) {
    const pack = findObjectiveTeachingPackBySkill(spec.skillId)!;
    assert.ok(pack, `pack exists for ${spec.skillId}`);
    assert.equal(pack.freshChecks.length >= 1, true);
    assert.equal(pack.delayedReviewForms.length >= 1, true);

    // Independent, post-help fresh, and delayed forms must have distinct prompts and answer keys.
    const indepCheck = pack.template.lesson.steps.find((s) => s.isCheck)!;
    const postHelpCheck = pack.freshChecks[0]!;
    const delayedCheck = pack.delayedReviewForms[0]!;
    assert.notEqual(indepCheck.prompt, postHelpCheck.prompt);
    assert.notEqual(indepCheck.prompt, delayedCheck.prompt);
    assert.notEqual(postHelpCheck.prompt, delayedCheck.prompt);

    const fam = await seedFamily(h, { grade: spec.grade, label: `g4-bench-${spec.tutorSlug}` });
    const insertedIds: string[] = [];
    try {
      await h.db
        .delete(h.dbm.learningContentReviews)
        .where(
          h.orm.and(
            h.orm.eq(h.dbm.learningContentReviews.contentKind, "objective_teaching_pack"),
            h.orm.eq(h.dbm.learningContentReviews.contentKey, pack.packId),
          ),
        );
      // 1. Unreviewed pack: stays studio-practice (unscored) rather than claiming reviewed target instruction.
      const unreviewed = await prepare(h, fam, {
        tutorSlug: spec.tutorSlug,
        objectiveGraphSkillId: spec.skillId,
        startFresh: true,
      });
      assert.equal(unreviewed.body.status, "ready");
      const unrevShell = await storedShell(h, unreviewed.body.sessionId);
      assert.notEqual(unrevShell.templateId, pack.template.id, "unreviewed pack does not serve as scored target");

      // 2. Stale-digest review: rejected by digest check.
      insertedIds.push(...(await approvePackAtDigest(pack.packId, "f".repeat(64))));
      const stale = await prepare(h, fam, {
        tutorSlug: spec.tutorSlug,
        objectiveGraphSkillId: spec.skillId,
        startFresh: true,
      });
      const staleShell = await storedShell(h, stale.body.sessionId);
      assert.notEqual(staleShell.templateId, pack.template.id, "stale digest never promotes pack");

      // 3. Current-digest human review: promotes pack, attaches studio, scores independent check, and branches to fresh post-help form on struggle.
      insertedIds.push(...(await approvePackAtDigest(pack.packId)));
      const reviewed = await prepare(h, fam, {
        tutorSlug: spec.tutorSlug,
        objectiveGraphSkillId: spec.skillId,
        startFresh: true,
      });
      assert.equal(reviewed.body.status, "ready", reviewed.raw.slice(0, 300));
      const revShell = await storedShell(h, reviewed.body.sessionId);
      assert.equal(revShell.templateId, pack.template.id);
      assert.equal(revShell.servedRole, "target");
      assert.deepEqual(revShell.graphSkillIds, [spec.skillId]);
      assert.equal(revShell.servedContentPin.teaching?.kind, spec.expectedStudio);

      const answered = await runCorrect(h, fam, reviewed.body.sessionId);
      assert.ok(answered.some((a) => a.isCheck && a.result === "correct" && a.practice === null));
      const done = await complete(h, fam, reviewed.body.sessionId);
      assert.equal(done.body.status, "COMPLETED");
      const sRow = await sessionRow(h, reviewed.body.sessionId);
      assert.ok(spec.skillId in sRow.masteryAfter, `scored mastery recorded for ${spec.skillId}`);

      // 4. Verify fresh post-help recheck form activates after repeated misses on the independent check.
      const missTrace: Array<{ stepId: string; kind: string; isCheck: boolean; response: string; result: unknown; advance: unknown }> = [];
      const retrySession = await prepare(h, fam, {
        tutorSlug: spec.tutorSlug,
        objectiveGraphSkillId: spec.skillId,
        startFresh: true,
      });
      const retrySid = retrySession.body.sessionId as string;
      let shellNow = await storedShell(h, retrySid);
      for (let guard = 0; guard < 12 && shellNow.state.stepIndex < shellNow.lesson.steps.length; guard++) {
        const curStep = shellNow.lesson.steps[shellNow.state.stepIndex];
        if (curStep.id === indepCheck.id) {
          const wrongIdx = curStep.choices.findIndex((c: any) => !c.correct);
          // Exhaust tries on independent check so continuation inserts reteach + fresh post-help form.
          for (let attempt = 0; attempt < 3; attempt++) {
            const r = await call(h, fam.parentToken, "POST", `/api/learning/lesson-shell/${retrySid}/answer`, {
              stepId: curStep.id,
              clientEventId: randomUUID(),
              inputMode: "tap",
              response: { choiceIndex: wrongIdx },
              hintsUsed: 1,
            });
            assert.equal(r.status, 200, r.raw.slice(0, 200));
            missTrace.push({ stepId: curStep.id, kind: curStep.kind, isCheck: curStep.isCheck === true, response: "incorrect_choice_with_hint", result: r.body.result ?? null, advance: r.body.advance ?? null });
            if (r.body.advance) break;
          }
          break;
        }
        const hasChoices = Array.isArray(curStep.choices) && curStep.choices.length > 0;
        const rightIdx = hasChoices ? Math.max(0, curStep.choices.findIndex((c: any) => c.correct)) : 0;
        const ans = await call(h, fam.parentToken, "POST", `/api/learning/lesson-shell/${retrySid}/answer`, {
          stepId: curStep.id,
          clientEventId: randomUUID(),
          inputMode: "tap",
          response: hasChoices ? { choiceIndex: rightIdx } : { acknowledged: true },
          hintsUsed: 0,
        });
        assert.equal(ans.status, 200, ans.raw.slice(0, 200));
        missTrace.push({ stepId: curStep.id, kind: curStep.kind, isCheck: curStep.isCheck === true, response: hasChoices ? "correct_choice" : "acknowledged", result: ans.body.result ?? null, advance: ans.body.advance ?? null });
        shellNow = await storedShell(h, retrySid);
      }
      const afterMissShell = await storedShell(h, retrySid);
      const stepIdsAfterMiss = (afterMissShell.lesson.steps as any[]).map((s) => s.id);
      assert.ok(
        stepIdsAfterMiss.some((id) => id.includes(postHelpCheck.id)),
        `fresh post-help check ${postHelpCheck.id} inserted into continuation (${stepIdsAfterMiss.join(", ")})`,
      );

      // An anonymized trace of the flow just driven, for the qualification
      // ledger: teach → independent response → completion with scored
      // mastery, then a second session whose missed check is followed by a
      // reteach and an unseen recheck. Written only under
      // K12_7_WRITE_RECEIPTS=1; step ids, kinds and outcomes only — no
      // prompt text, no learner response text, no identifiers.
      const originalIds = new Set((revShell.lesson.steps as any[]).map((st) => st.id));
      writeReceipt(`g4-grade${spec.grade}-${pack.subjectKey}-teach-respond-reteach-recheck`, "learning-svc", TEST_FILE, {
        scope: { enrolledGrade: spec.grade, subject: pack.subjectKey, tutor: spec.tutorSlug, objective: spec.skillId, standardCode: pack.standardCode },
        source: { kind: "objective_teaching_pack", packId: pack.packId, packVersion: pack.version, packDigest: pack.digest, review: "current-digest approvals by a subject teacher and an access specialist (synthetic reviewer rows)" },
        served: { contentSource: "authored (deterministic, reviewed) — no model generated or selected this lesson", servedRole: revShell.servedRole, graphSkillIds: revShell.graphSkillIds, studio: revShell.servedContentPin.teaching?.kind ?? null },
        gateBeforeReview: {
          unreviewedPackServedAsTarget: unrevShell.templateId === pack.template.id,
          staleDigestApprovalServedAsTarget: staleShell.templateId === pack.template.id,
        },
        sessionA_teachAndIndependentCheck: {
          steps: answered.map((a) => ({ stepId: a.stepId, stage: a.stage, kind: a.kind, isCheck: a.isCheck, objectiveRole: a.objectiveRole, result: a.result, scoredAsPractice: a.practice !== null })),
          completion: done.body.status,
          masteryRecordedFor: Object.keys(sRow.masteryAfter ?? {}),
        },
        sessionB_missReteachRecheck: {
          answers: missTrace,
          continuationAfterMiss: (afterMissShell.lesson.steps as any[])
            .filter((st) => !originalIds.has(st.id))
            .map((st) => ({ stepId: st.id, stage: st.stage, kind: st.kind, isCheck: st.isCheck === true, purpose: st.purpose ?? null })),
          freshRecheckInserted: stepIdsAfterMiss.some((id) => id.includes(postHelpCheck.id)),
          freshRecheckDiffersFromIndependentCheck: indepCheck.prompt !== postHelpCheck.prompt,
        },
        notShown: [
          "The fresh recheck is inserted and asserted, but this test does not go on to answer it.",
          "The delayed review form exists on the pack; no route schedules or serves it.",
          "No device rendered this lesson: these are service responses over synthetic rows.",
        ],
      });
    } finally {
      if (insertedIds.length > 0) {
        await h.db
          .delete(h.dbm.learningContentReviews)
          .where(h.orm.inArray(h.dbm.learningContentReviews.id, insertedIds));
      }
    }
  }
});

test("Grade 5 math and Grades 4–5 reading vs writing regression probes maintain separate skill evidence", { skip: SKIP }, async () => {
  const insertedIds: string[] = [];
  try {
    for (const p of OBJECTIVE_TEACHING_PACKS) {
      if (p.gradeBand === "4" || p.gradeBand === "5") {
        insertedIds.push(...(await approvePackAtDigest(p.packId)));
      }
    }

    const g5MathFam = await seedFamily(h, { grade: "5", label: "g4-probe-m5" });
    const m5Prep = await prepare(h, g5MathFam, {
      tutorSlug: "nova",
      objectiveGraphSkillId: "ccss-math.5.NF.A.1",
      startFresh: true,
    });
    assert.equal(m5Prep.body.status, "ready");
    await runCorrect(h, g5MathFam, m5Prep.body.sessionId);
    await complete(h, g5MathFam, m5Prep.body.sessionId);
    const m5Row = await sessionRow(h, m5Prep.body.sessionId);
    assert.deepEqual(Object.keys(m5Row.masteryAfter), ["ccss-math.5.NF.A.1"]);

    // Same Grade 4 learner runs a Reading target (`ccss-ela.4.RL.1`) and a Writing target (`ccss-writing.4.W.1`) via Sage:
    // each session records separate evidence for its exact Reading vs Writing skill.
    const g4LitFam = await seedFamily(h, { grade: "4", label: "g4-probe-lit4" });
    const readPrep = await prepare(h, g4LitFam, {
      tutorSlug: "sage",
      objectiveGraphSkillId: "ccss-ela.4.RL.1",
      startFresh: true,
    });
    assert.equal(readPrep.body.status, "ready");
    await runCorrect(h, g4LitFam, readPrep.body.sessionId);
    await complete(h, g4LitFam, readPrep.body.sessionId);
    const readRow = await sessionRow(h, readPrep.body.sessionId);
    assert.deepEqual(Object.keys(readRow.masteryAfter), ["ccss-ela.4.RL.1"]);

    const writePrep = await prepare(h, g4LitFam, {
      tutorSlug: "sage",
      objectiveGraphSkillId: "ccss-writing.4.W.1",
      startFresh: true,
    });
    assert.equal(writePrep.body.status, "ready");
    await runCorrect(h, g4LitFam, writePrep.body.sessionId);
    await complete(h, g4LitFam, writePrep.body.sessionId);
    const writeRow = await sessionRow(h, writePrep.body.sessionId);
    assert.deepEqual(Object.keys(writeRow.masteryAfter), ["ccss-writing.4.W.1"]);
  } finally {
    if (insertedIds.length > 0) {
      await h.db
        .delete(h.dbm.learningContentReviews)
        .where(h.orm.inArray(h.dbm.learningContentReviews.id, insertedIds));
    }
  }
});

test("subject measurement isolation and access-barrier placement guard prevent cross-subject bleed or barrier penalties", () => {
  // Math/ELA Discovery score (`delivery_band: "2"`, `source: "baseline"`) with `academicPlacements: null`
  // must NOT place a Grade 7 learner at Grade 2 in Science, Social Studies, Speech, or SEL, while keeping Math at "2".
  const baselineAlignment = {
    grade_band: "7",
    delivery_band: "2",
    source: "baseline",
  };
  const effective = alignmentWithGovernedPlacements(baselineAlignment, null);
  const scienceTarget = resolveGradeTargets({
    alignment: effective,
    learnerGradeLevel: "7",
    subject: "Science",
  });
  assert.equal(scienceTarget.ok, true);
  if (scienceTarget.ok) {
    assert.equal(scienceTarget.deliveryLevel, "7", "Math/ELA baseline cannot lower Science deliveryLevel");
    assert.equal(scienceTarget.source, "alignment_partial");
  }
  const mathTarget = resolveGradeTargets({
    alignment: effective,
    learnerGradeLevel: "7",
    subject: "Mathematics",
  });
  assert.equal(mathTarget.ok, true);
  if (mathTarget.ok) {
    assert.equal(mathTarget.deliveryLevel, "2", "Math keeps its valid Discovery academic placement");
  }

  // Access barriers, declined aids, or < 2 independent trials never lower placement band.
  assert.equal(
    probeBandFromAccuracy({
      independentCorrect: 0,
      independentAttempted: 4,
      hasAccessBarrierOrDeclinedAid: true,
      templateGradeBand: "5",
      enrolledBand: "7",
    }),
    null,
  );
  assert.equal(
    probeBandFromAccuracy({
      independentCorrect: 0,
      independentAttempted: 1,
      templateGradeBand: "5",
      enrolledBand: "7",
    }),
    null,
  );
});
