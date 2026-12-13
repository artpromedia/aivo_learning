/**
 * G7 Authoritative Scratch-Pad Handwriting, Stroke/Eraser Handling, Signed
 * Receipts, Uncertain-Ink Recourse, Construct-Sensitive Fallback, and
 * Answer-Key Protection — executed end-to-end against real PostgreSQL.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { randomUUID } from "node:crypto";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { findReviewableItem } from "../src/services/content-review/registry.js";
import { seedVerifiedApproval } from "./helpers/content-reviewers.js";
import { findObjectiveTeachingPackBySkill } from "../src/services/objective-teaching-packs.js";
import {
  bootHarness,
  call,
  prepare,
  seedFamily,
  storedShell,
  type Harness,
} from "./helpers/k12-7-harness.js";
import {
  acquireContentReviewLock,
  type ContentReviewLockHandle,
} from "./helpers/content-review-lock.js";

const SKIP = dbSuiteSkip();

let h: Harness;
let reviewLock: ContentReviewLockHandle | undefined;
let mockRecognizerServer: Server;
let mockRecognizerPort = 0;

interface MockRecognizerBehavior {
  statusCode: number;
  recognizedExpression?: string;
  confidence?: number;
}
let nextRecognizerBehavior: MockRecognizerBehavior = {
  statusCode: 200,
  recognizedExpression: "2/4",
  confidence: 0.96,
};
let capturedRecognizerRequests: Array<Record<string, unknown>> = [];

before(async () => {
  if (SKIP) return;
  reviewLock = await acquireContentReviewLock();
  process.env.AIVO_ALLOW_TEST_FAULT_INJECTION = "1";
  process.env.SCRATCH_PAD_LOCAL_DIR = `/tmp/aivo-g7-scratch-pad-${process.pid}`;

  mockRecognizerServer = createServer((req, res) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
    });
    req.on("end", () => {
      try {
        capturedRecognizerRequests.push(JSON.parse(raw));
      } catch {
        capturedRecognizerRequests.push({});
      }
      if (nextRecognizerBehavior.statusCode >= 500) {
        res.writeHead(nextRecognizerBehavior.statusCode, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: "provider_unavailable" }));
        return;
      }
      res.writeHead(nextRecognizerBehavior.statusCode, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          status: "proposed",
          reading: { text: nextRecognizerBehavior.recognizedExpression ?? "" },
          confidence: nextRecognizerBehavior.confidence ?? 0.5,
          model: { id: "test-reader", version: "synthetic-1" },
          qualificationId: "synthetic-qualification",
          needsConfirmation: true,
          usableForScoring: false,
        }),
      );
    });
  });

  await new Promise<void>((resolve) => {
    mockRecognizerServer.listen(0, "127.0.0.1", () => {
      const addr = mockRecognizerServer.address();
      if (addr && typeof addr === "object") {
        mockRecognizerPort = addr.port;
      }
      resolve();
    });
  });
  process.env.MATH_RECOGNIZER_URL = `http://127.0.0.1:${mockRecognizerPort}`;
  h = await bootHarness();
});

after(async () => {
  if (SKIP) return;
  // The registry entries this suite's approvals were seeded under.
  if (h) await h.db.delete(h.dbm.contentReviewers).where(h.orm.like(h.dbm.contentReviewers.reviewerId, "g7-%"));
  delete process.env.AIVO_ALLOW_TEST_FAULT_INJECTION;
  delete process.env.MATH_RECOGNIZER_URL;
  try {
    await h?.close();
    await new Promise<void>((resolve) => mockRecognizerServer?.close(() => resolve()));
  } finally {
    await reviewLock?.release();
  }
});

async function approvePack(packId: string): Promise<string[]> {
  const item = findReviewableItem("objective_teaching_pack", packId);
  assert.ok(item, `missing reviewable item for ${packId}`);
  const ids: string[] = [];
  for (const [qual, detail] of [
    ["certified_teacher", "Certified K-8 Educator"],
    ["sped_specialist", "Certified Special-Education Specialist"],
  ] as const) {
    // A registered, account-bound reviewer's own approval (reviewer identity, 0451).
    const row = await seedVerifiedApproval({
      db: h.db, dbm: h.dbm, prefix: "g7-",
      contentKind: "objective_teaching_pack", contentKey: packId, contentVersion: item.version, contentDigest: item.digest,
      qualification: qual, qualificationDetail: detail,
    });
    ids.push(row.reviewId);
  }
  return ids;
}

async function advanceToFirstCheckStep(fam: any, sessionId: string) {
  for (let guard = 0; guard < 10; guard++) {
    const shell = await storedShell(h, sessionId);
    const curStep = shell.lesson.steps[shell.state.stepIndex];
    assert.ok(curStep, "expected active step");
    if (curStep.isCheck) {
      return { shell, checkStep: curStep };
    }
    const resp =
      Array.isArray(curStep.choices) && curStep.choices.length > 0
        ? { choiceIndex: Math.max(0, curStep.choices.findIndex((c: any) => c.correct)) }
        : { acknowledged: true };
    const r = await call(h, fam.learnerToken, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, {
      stepId: curStep.id,
      clientEventId: randomUUID(),
      inputMode: "tap",
      response: resp,
      hintsUsed: 0,
    });
    assert.equal(r.status, 200, r.raw.slice(0, 240));
  }
  throw new Error("failed to reach check step");
}

test(
  "G7 math write->erase->rewrite, interrupted autosave rollback, ambiguous ink & unavailable provider recourse, re-open revision binding, and academic_equivalent lesson scoring",
  { skip: SKIP },
  async () => {
    const pack = findObjectiveTeachingPackBySkill("ccss-math.3.NF.A.3a")!;
    const reviewIds = await approvePack(pack.packId);
    const fam = await seedFamily(h, { grade: "3", label: "g7-math-eq" });
    const otherFam = await seedFamily(h, { grade: "3", label: "g7-stranger" });

    try {
      const prep = await prepare(h, fam, {
        tutorSlug: "nova",
        objectiveGraphSkillId: "ccss-math.3.NF.A.3a",
        startFresh: true,
      });
      assert.equal(prep.body.status, "ready", prep.raw.slice(0, 240));
      const lessonSessionId = prep.body.sessionId as string;
      const { checkStep } = await advanceToFirstCheckStep(fam, lessonSessionId);
      const correctChoice = checkStep.choices.find((c: any) => c.correct);
      assert.ok(correctChoice, "check step has a correct choice");

      // Create scratch-pad session bound to the active lesson session + step.
      const createRes = await call(h, fam.learnerToken, "POST", "/api/learning/scratch-pad/sessions", {
        learnerId: fam.learnerId,
        mode: "math_grid",
        recognitionPolicy: "scored",
        tutorKey: "nova",
        subjectId: "math",
        lessonId: lessonSessionId,
        lessonSessionId,
        beatId: checkStep.id,
        skillId: "ccss-math.3.NF.A.3a",
        prompt: checkStep.prompt,
      });
      assert.equal(createRes.status, 201, createRes.raw);
      const spSessionId = createRes.body.session.id as string;
      const pageId = createRes.body.pageId as string;

      // 1. Interrupted autosave mid-write rolls back PostgreSQL transaction cleanly.
      const faultRes = await h.app.inject({
        method: "POST",
        url: `/api/learning/scratch-pad/sessions/${spSessionId}/autosave`,
        headers: {
          authorization: `Bearer ${fam.learnerToken}`,
          "content-type": "application/json",
          "x-aivo-test-fault": "autosave_mid_write",
        },
        payload: {
          sessionId: spSessionId,
          pageId,
          seq: 1,
          strokes: [
            {
              id: "first-draft-wrong",
              tool: "pen",
              color: "#1f2937",
              width: 4,
              points: [
                [10, 10, 0, 0.6],
                [40, 40, 20, 0.7],
              ],
              createdAt: "2026-01-01T00:00:00.000Z",
            },
          ],
          objects: [],
          removedStrokeIds: [],
          removedObjectIds: [],
          clientClock: "2026-01-01T00:00:01.000Z",
          schemaVersion: 1,
        },
      });
      assert.equal(faultRes.statusCode, 503);

      // Verify page still has 0 strokes after rollback, then retry seq 1 cleanly.
      const afterCrashGet = await call(
        h,
        fam.learnerToken,
        "GET",
        `/api/learning/scratch-pad/sessions/${spSessionId}`,
      );
      assert.equal(afterCrashGet.body.pages[0].strokesJson.length, 0);

      const seq1Ok = await call(
        h,
        fam.learnerToken,
        "POST",
        `/api/learning/scratch-pad/sessions/${spSessionId}/autosave`,
        {
          sessionId: spSessionId,
          pageId,
          seq: 1,
          strokes: [
            {
              id: "first-draft-wrong",
              tool: "pen",
              color: "#1f2937",
              width: 4,
              points: [
                [10, 10, 0, 0.6],
                [40, 40, 20, 0.7],
              ],
              createdAt: "2026-01-01T00:00:00.000Z",
            },
          ],
          objects: [],
          removedStrokeIds: [],
          removedObjectIds: [],
          clientClock: "2026-01-01T00:00:01.000Z",
          schemaVersion: 1,
        },
      );
      assert.equal(seq1Ok.status, 200);
      assert.equal(seq1Ok.body.applied, true);

      // Divergent seq 1 reuse -> 409 autosave_seq_conflict.
      const seq1Conflict = await call(
        h,
        fam.learnerToken,
        "POST",
        `/api/learning/scratch-pad/sessions/${spSessionId}/autosave`,
        {
          sessionId: spSessionId,
          pageId,
          seq: 1,
          strokes: [
            {
              id: "different-stroke",
              tool: "pen",
              color: "#1f2937",
              width: 4,
              points: [
                [5, 5, 0],
                [15, 15, 10],
              ],
              createdAt: "2026-01-01T00:00:00.000Z",
            },
          ],
          objects: [],
          removedStrokeIds: [],
          removedObjectIds: [],
          clientClock: "2026-01-01T00:00:01.000Z",
          schemaVersion: 1,
        },
      );
      assert.equal(seq1Conflict.status, 409);
      assert.equal(seq1Conflict.body.error, "autosave_seq_conflict");

      // 2. Spatial erase -> rewrite: eraser crosses `first-draft-wrong`, then `rewritten-stroke` is drawn.
      const seq2EraseRewrite = await call(
        h,
        fam.learnerToken,
        "POST",
        `/api/learning/scratch-pad/sessions/${spSessionId}/autosave`,
        {
          sessionId: spSessionId,
          pageId,
          seq: 2,
          strokes: [
            {
              id: "eraser-pass",
              tool: "eraser",
              color: "#ffffff",
              width: 14,
              points: [
                [10, 40, 25],
                [40, 10, 40],
              ],
              createdAt: "2026-01-01T00:00:02.000Z",
            },
            {
              id: "rewritten-fraction",
              tool: "pen",
              color: "#111827",
              width: 4,
              points: [
                [120, 80, 50, 0.8],
                [150, 110, 70, 0.8],
              ],
              createdAt: "2026-01-01T00:00:03.000Z",
            },
          ],
          objects: [],
          removedStrokeIds: [],
          removedObjectIds: [],
          clientClock: "2026-01-01T00:00:03.000Z",
          schemaVersion: 1,
        },
      );
      assert.equal(seq2EraseRewrite.status, 200);

      nextRecognizerBehavior = {
        statusCode: 200,
        recognizedExpression: "2/4",
        confidence: 0.96,
      };
      const proposal = await call(
        h,
        fam.learnerToken,
        "POST",
        `/api/learning/scratch-pad/sessions/${spSessionId}/recognize`,
        { operationId: "rec-op-proposal-1" },
      );
      assert.equal(proposal.status, 200);
      assert.equal(proposal.body.decision.usableForScoring, false);
      assert.equal(proposal.body.decision.mayMarkIncorrect, false);
      assert.equal(proposal.body.decision.nextStep, "ask_learner_confirm");
      assert.equal(proposal.body.receipt, undefined);
      assert.equal(proposal.body.result.correctness, null);
      assert.equal(proposal.body.result.needsConfirmation, true);
      assert.equal(proposal.body.result.usableForScoring, false);
      assert.ok(Array.isArray(proposal.body.recourseOptions));

      const proposalReplay = await call(
        h,
        fam.learnerToken,
        "POST",
        `/api/learning/scratch-pad/sessions/${spSessionId}/recognize`,
        { operationId: "rec-op-proposal-1" },
      );
      assert.equal(proposalReplay.status, 200);
      assert.equal(proposalReplay.body.duplicate, true);
      assert.equal(proposalReplay.body.decision.usableForScoring, false);
      assert.equal(proposalReplay.body.decision.mayMarkIncorrect, false);
      assert.equal(proposalReplay.body.decision.nextStep, "ask_learner_confirm");
      assert.equal(proposalReplay.body.receipt, undefined);

      // 3. Unavailable provider (503): retains draft, never marks wrong, offers recourse.
      capturedRecognizerRequests = [];
      nextRecognizerBehavior = { statusCode: 503 };
      const unavailableRec = await call(
        h,
        fam.learnerToken,
        "POST",
        `/api/learning/scratch-pad/sessions/${spSessionId}/recognize`,
        {
          expected: "CLIENT_SPOOFED_EXPECTED_MUST_BE_IGNORED",
          operationId: "rec-op-unavail-1",
        },
      );
      assert.equal(unavailableRec.status, 200);
      assert.equal(unavailableRec.body.providerUnavailable, true);
      assert.equal(unavailableRec.body.decision.mayMarkIncorrect, false);
      assert.equal(unavailableRec.body.draftRetained, true);
      assert.ok(Array.isArray(unavailableRec.body.recourseOptions));
      // Verify math-recognizer only received `rewritten-fraction` (erased stroke excluded!).
      assert.equal(capturedRecognizerRequests.length, 1);
      const sentStrokes = capturedRecognizerRequests[0]!.strokes as Array<{
        tool: string;
        points: Array<{ x: number; y: number; t?: number }>;
        id?: string;
      }>;
      assert.equal(capturedRecognizerRequests[0]!.subject, "math");
      assert.equal("learnerId" in capturedRecognizerRequests[0]!, false);
      assert.equal("prompt" in capturedRecognizerRequests[0]!, false);
      assert.equal("expectedAnswer" in capturedRecognizerRequests[0]!, false);
      assert.deepEqual(
        sentStrokes.map((s) => s.tool),
        ["pen"],
      );
      assert.equal("id" in sentStrokes[0]!, false);
      assert.ok(sentStrokes[0]!.points.length > 0);
      // Verify server-authoritative item policy: client-spoofed expected is NOT echoed.
      assert.equal(unavailableRec.body.result.expected, undefined);
      assert.equal(unavailableRec.body.result.policySource, "lesson_step_server_held");

      // 4. Ambiguous ink (confidence 0.62 -> uncertain band): retains draft, never marks wrong, offers recourse.
      nextRecognizerBehavior = {
        statusCode: 200,
        recognizedExpression: "2/?",
        confidence: 0.62,
      };
      const uncertainRec = await call(
        h,
        fam.learnerToken,
        "POST",
        `/api/learning/scratch-pad/sessions/${spSessionId}/recognize`,
        { operationId: "rec-op-uncertain-1" },
      );
      assert.equal(uncertainRec.status, 200);
      assert.equal(uncertainRec.body.confidenceBand, "uncertain");
      assert.equal(uncertainRec.body.decision.mayMarkIncorrect, false);
      assert.equal(uncertainRec.body.draftRetained, true);
      assert.equal(uncertainRec.body.interpretedValue, "2/?");
      assert.ok(uncertainRec.body.recourseOptions.includes("typed_fallback"));

      // Submit revision 1 and issue a receipt on revision 1.
      const subRev1 = await call(
        h,
        fam.learnerToken,
        "POST",
        `/api/learning/scratch-pad/sessions/${spSessionId}/submit`,
        {},
      );
      assert.equal(subRev1.status, 200);
      assert.equal(subRev1.body.artifactRevision, 1);

      const confirmRev1 = await call(
        h,
        fam.learnerToken,
        "POST",
        `/api/learning/scratch-pad/sessions/${spSessionId}/confirm`,
        {
          recognitionId: uncertainRec.body.recognitionId,
          operationId: "confirm-rev1-op",
          resolutionMode: "correct_text",
          correctedValue: correctChoice.t,
        },
      );
      assert.equal(confirmRev1.status, 200);
      const staleReceipt = confirmRev1.body.receipt;
      assert.equal(staleReceipt.artifactRevision, 1);

      // 5. Re-open session (`submitted -> active`), re-submit (`artifactRevision: 2`), and prove stale receipt is rejected!
      const reopenRes = await call(
        h,
        fam.learnerToken,
        "PATCH",
        `/api/learning/scratch-pad/sessions/${spSessionId}`,
        { status: "active" },
      );
      assert.equal(reopenRes.status, 200);

      nextRecognizerBehavior = {
        statusCode: 200,
        recognizedExpression: "2/?",
        confidence: 0.61,
      };
      const subRev2 = await call(
        h,
        fam.learnerToken,
        "POST",
        `/api/learning/scratch-pad/sessions/${spSessionId}/submit`,
        {},
      );
      assert.equal(subRev2.status, 200);
      assert.equal(subRev2.body.artifactRevision, 2);

      // Attempting to answer lesson-shell with stale revision 1 receipt -> 409 stale_scratch_pad_artifact_revision.
      const staleAnswerRes = await call(
        h,
        fam.learnerToken,
        "POST",
        `/api/learning/lesson-shell/${lessonSessionId}/answer`,
        {
          stepId: checkStep.id,
          clientEventId: randomUUID(),
          inputMode: "draw",
          response: {},
          scratchPad: staleReceipt,
          hintsUsed: 0,
        },
      );
      assert.equal(staleAnswerRes.status, 409);
      assert.equal(staleAnswerRes.body.error, "stale_scratch_pad_artifact_revision");

      // Confirm on revision 2 with typed_fallback (academic_equivalent construct -> full independent credit!).
      const rev2RecId = subRev2.body.recognition.recognitionId as string;
      const confirmRev2 = await call(
        h,
        fam.learnerToken,
        "POST",
        `/api/learning/scratch-pad/sessions/${spSessionId}/confirm`,
        {
          recognitionId: rev2RecId,
          operationId: "confirm-rev2-op",
          resolutionMode: "typed_fallback",
          correctedValue: correctChoice.t,
          inputMode: "typed",
        },
      );
      assert.equal(confirmRev2.status, 200);
      assert.equal(confirmRev2.body.scoringConstruct, "academic_equivalent");
      const freshReceipt = confirmRev2.body.receipt;
      assert.equal(freshReceipt.artifactRevision, 2);

      // Replay identical operationId -> duplicate: true; divergent reuse -> 409 operation_conflict.
      const confirmReplay = await call(
        h,
        fam.learnerToken,
        "POST",
        `/api/learning/scratch-pad/sessions/${spSessionId}/confirm`,
        {
          recognitionId: rev2RecId,
          operationId: "confirm-rev2-op",
          resolutionMode: "typed_fallback",
          correctedValue: correctChoice.t,
          inputMode: "typed",
        },
      );
      assert.equal(confirmReplay.status, 200);
      assert.equal(confirmReplay.body.duplicate, true);

      const confirmConflict = await call(
        h,
        fam.learnerToken,
        "POST",
        `/api/learning/scratch-pad/sessions/${spSessionId}/confirm`,
        {
          recognitionId: rev2RecId,
          operationId: "confirm-rev2-op",
          resolutionMode: "typed_fallback",
          correctedValue: "1/9",
        },
      );
      assert.equal(confirmConflict.status, 409);
      assert.equal(confirmConflict.body.error, "operation_conflict");

      // 6. Submit verified revision-2 receipt to lesson-shell `/answer` -> scored `correct` with mastery credit!
      const scoredAnswer = await call(
        h,
        fam.learnerToken,
        "POST",
        `/api/learning/lesson-shell/${lessonSessionId}/answer`,
        {
          stepId: checkStep.id,
          clientEventId: randomUUID(),
          inputMode: "type",
          response: {},
          scratchPad: freshReceipt,
          hintsUsed: 0,
        },
      );
      assert.equal(scoredAnswer.status, 200, scoredAnswer.raw.slice(0, 300));
      assert.equal(scoredAnswer.body.result, "correct");
      assert.ok(scoredAnswer.body.masteryDelta > 0, "academic_equivalent fallback earns full credit");
      assert.equal(scoredAnswer.body.scratchPadEvidence.countsTowardMastery, true);
      assert.equal(scoredAnswer.body.scratchPadEvidence.artifactRevision, 2);
      assert.equal(scoredAnswer.body.scratchPadEvidence.resolutionMode, "typed_fallback");

      // 7. Authorized adult review sees work, selectedAnswer, and correctionProvenance without answer keys; unauthorized adult gets 403.
      const strangerView = await call(
        h,
        otherFam.parentToken,
        "GET",
        `/api/learning/scratch-pad/sessions/${spSessionId}`,
      );
      assert.equal(strangerView.status, 403);

      const parentReview = await call(
        h,
        fam.parentToken,
        "GET",
        `/api/learning/scratch-pad/sessions/${spSessionId}`,
      );
      assert.equal(parentReview.status, 200);
      const confirmedRecView = parentReview.body.recognition.find(
        (r: any) => r.id === rev2RecId,
      );
      assert.ok(confirmedRecView);
      assert.equal(confirmedRecView.selectedAnswer, correctChoice.t);
      assert.equal(confirmedRecView.resolutionMode, "typed_fallback");
      assert.ok(confirmedRecView.correctionProvenance);
      assert.equal(confirmedRecView.correctionProvenance.inputMode, "typed");
      assert.equal(confirmedRecView.expected, undefined);
      // Ensure no subsequent step answer keys from the lesson appear anywhere in the review response.
      const shellAfter = await storedShell(h, lessonSessionId);
      const laterCheck = shellAfter.lesson.steps.find(
        (s: any) => s.id !== checkStep.id && s.isCheck,
      );
      if (laterCheck && Array.isArray(laterCheck.choices)) {
        const laterCorrect = laterCheck.choices.find((c: any) => c.correct)?.t;
        if (laterCorrect && laterCorrect !== correctChoice.t) {
          assert.equal(parentReview.raw.includes(laterCorrect), false);
        }
      }
    } finally {
      for (const id of reviewIds) {
        await h.db
          .delete(h.dbm.learningContentReviews)
          .where(h.orm.eq(h.dbm.learningContentReviews.id, id));
      }
    }
  },
);

test(
  "G7 handwriting_strokes_required construct permits typed/switch fallback as participation without a mastery claim",
  { skip: SKIP },
  async () => {
    const pack = findObjectiveTeachingPackBySkill("ccss-math.3.NF.A.3a")!;
    const reviewIds = await approvePack(pack.packId);
    const fam = await seedFamily(h, { grade: "3", label: "g7-handwriting-req" });

    try {
      const prep = await prepare(h, fam, {
        tutorSlug: "nova",
        objectiveGraphSkillId: "ccss-math.3.NF.A.3a",
        startFresh: true,
      });
      assert.equal(prep.body.status, "ready");
      const lessonSessionId = prep.body.sessionId as string;
      const { checkStep } = await advanceToFirstCheckStep(fam, lessonSessionId);
      const correctChoice = checkStep.choices.find((c: any) => c.correct);

      // `number_writing` mode has `handwritingPractice: true` -> `handwriting_strokes_required`.
      const createRes = await call(h, fam.learnerToken, "POST", "/api/learning/scratch-pad/sessions", {
        learnerId: fam.learnerId,
        mode: "number_writing",
        recognitionPolicy: "scored",
        tutorKey: "nova",
        subjectId: "math",
        lessonId: lessonSessionId,
        lessonSessionId,
        beatId: checkStep.id,
        prompt: "Write the fraction strokes by hand.",
      });
      assert.equal(createRes.status, 201, createRes.raw);
      const spSessionId = createRes.body.session.id as string;

      nextRecognizerBehavior = {
        statusCode: 200,
        recognizedExpression: "?",
        confidence: 0.4,
      };
      const subRes = await call(
        h,
        fam.learnerToken,
        "POST",
        `/api/learning/scratch-pad/sessions/${spSessionId}/submit`,
        {},
      );
      assert.equal(subRes.status, 200);
      assert.equal(subRes.body.recognition.scoringConstruct, "handwriting_strokes_required");

      const confirmSwitch = await call(
        h,
        fam.learnerToken,
        "POST",
        `/api/learning/scratch-pad/sessions/${spSessionId}/confirm`,
        {
          recognitionId: subRes.body.recognition.recognitionId,
          operationId: "stated-answer-op-1",
          resolutionMode: "stated_answer",
          correctedValue: correctChoice.t,
          inputMode: "typed",
        },
      );
      assert.equal(confirmSwitch.status, 200);
      assert.equal(confirmSwitch.body.scoringConstruct, "handwriting_strokes_required");
      assert.equal(confirmSwitch.body.receipt.resolutionMode, "stated_answer");
      assert.equal(confirmSwitch.body.participationOnly, true);

      const answerRes = await call(
        h,
        fam.learnerToken,
        "POST",
        `/api/learning/lesson-shell/${lessonSessionId}/answer`,
        {
          stepId: checkStep.id,
          clientEventId: randomUUID(),
          inputMode: "type",
          response: {},
          scratchPad: confirmSwitch.body.receipt,
          hintsUsed: 0,
        },
      );
      assert.equal(answerRes.status, 200, answerRes.raw.slice(0, 300));
      assert.equal(answerRes.body.result, "recorded");
      assert.equal(answerRes.body.masteryDelta, 0);
      assert.equal(answerRes.body.validity, "unscored");
      assert.equal(answerRes.body.reasonCode, "non_equivalent_handwriting_fallback");
      assert.equal(answerRes.body.countsTowardMastery, false);
      assert.equal(answerRes.body.scratchPadEvidence.countsTowardMastery, false);
    } finally {
      for (const id of reviewIds) {
        await h.db
          .delete(h.dbm.learningContentReviews)
          .where(h.orm.eq(h.dbm.learningContentReviews.id, id));
      }
    }
  },
);

test(
  "G7 show_work turn-in binds the artifact, confirms typed math, and does not gate answer scoring",
  { skip: SKIP },
  async () => {
    const pack = findObjectiveTeachingPackBySkill("ccss-math.3.NF.A.3a")!;
    const reviewIds = await approvePack(pack.packId);
    const fam = await seedFamily(h, { grade: "3", label: "g7-show-work" });

    const setStep = async (sessionId: string, stepId: string, workMode: "show_work" | "scratch") => {
      const [row] = await h.db
        .select()
        .from(h.dbm.lessonSessions)
        .where(h.orm.eq(h.dbm.lessonSessions.id, sessionId));
      const data = row.sessionData as any;
      const step = data.lessonShell.lesson.steps.find((candidate: any) => candidate.id === stepId);
      assert.ok(step);
      step.workMode = workMode;
      step.subjectCheck = { kind: "math_equivalence", accept: ["3/4"] };
      await h.db
        .update(h.dbm.lessonSessions)
        .set({ sessionData: data })
        .where(h.orm.eq(h.dbm.lessonSessions.id, sessionId));
    };

    const makeShowWorkSession = async () => {
      const prep = await prepare(h, fam, {
        tutorSlug: "nova",
        objectiveGraphSkillId: "ccss-math.3.NF.A.3a",
        startFresh: true,
      });
      assert.equal(prep.body.status, "ready", prep.raw.slice(0, 240));
      const sessionId = prep.body.sessionId as string;
      const { checkStep } = await advanceToFirstCheckStep(fam, sessionId);
      await setStep(sessionId, checkStep.id, "show_work");
      return { sessionId, step: checkStep };
    };

    try {
      const { sessionId, step } = await makeShowWorkSession();
      const created = await call(h, fam.learnerToken, "POST", "/api/learning/scratch-pad/sessions", {
        learnerId: fam.learnerId,
        mode: "math_grid",
        recognitionPolicy: "assistive",
        tutorKey: "nova",
        subjectId: "math",
        lessonId: sessionId,
        lessonSessionId: sessionId,
        beatId: step.id,
        prompt: "Show how you found the answer.",
      });
      assert.equal(created.status, 201, created.raw);
      assert.equal(created.body.session.recognitionPolicy, "scored");
      const scratchPadSessionId = created.body.session.id as string;
      const pageId = created.body.pageId as string;
      const autosave = await call(
        h,
        fam.learnerToken,
        "POST",
        `/api/learning/scratch-pad/sessions/${scratchPadSessionId}/autosave`,
        {
          sessionId: scratchPadSessionId,
          pageId,
          seq: 1,
          strokes: [
            {
              id: "synthetic-show-work-stroke",
              tool: "pen",
              color: "#111827",
              width: 4,
              points: [
                [10, 10, 0],
                [25, 25, 20],
              ],
              createdAt: "2026-01-01T00:00:00.000Z",
            },
          ],
          objects: [],
          removedStrokeIds: [],
          removedObjectIds: [],
          clientClock: "2026-01-01T00:00:01.000Z",
          schemaVersion: 1,
        },
      );
      assert.equal(autosave.status, 200, autosave.raw);

      nextRecognizerBehavior = { statusCode: 503 };
      const submitted = await call(
        h,
        fam.learnerToken,
        "POST",
        `/api/learning/scratch-pad/sessions/${scratchPadSessionId}/submit`,
        {},
      );
      assert.equal(submitted.status, 200, submitted.raw);
      assert.equal(submitted.body.recognition.confidenceBand, "unavailable");
      assert.equal(submitted.body.receipt, undefined);
      const recognitionId = submitted.body.recognition.recognitionId as string;

      const missingInputMode = await call(
        h,
        fam.learnerToken,
        "POST",
        `/api/learning/scratch-pad/sessions/${scratchPadSessionId}/confirm`,
        {
          recognitionId,
          operationId: "show-work-missing-mode",
          resolutionMode: "stated_answer",
          correctedValue: "0.75",
        },
      );
      assert.equal(missingInputMode.status, 400);
      assert.equal(missingInputMode.body.error, "inputMode required for stated_answer");

      const invalidInputMode = await call(
        h,
        fam.learnerToken,
        "POST",
        `/api/learning/scratch-pad/sessions/${scratchPadSessionId}/confirm`,
        {
          recognitionId,
          operationId: "show-work-invalid-mode",
          resolutionMode: "stated_answer",
          correctedValue: "0.75",
          inputMode: "spoofed",
        },
      );
      assert.equal(invalidInputMode.status, 400);
      assert.equal(invalidInputMode.body.error, "inputMode required for stated_answer");

      const confirmed = await call(
        h,
        fam.learnerToken,
        "POST",
        `/api/learning/scratch-pad/sessions/${scratchPadSessionId}/confirm`,
        {
          recognitionId,
          operationId: "show-work-stated-answer",
          resolutionMode: "stated_answer",
          correctedValue: "0.75",
          inputMode: "typed",
        },
      );
      assert.equal(confirmed.status, 200, confirmed.raw);
      assert.equal(confirmed.body.receipt.resolutionMode, "stated_answer");
      const reviewed = await call(
        h,
        fam.parentToken,
        "GET",
        `/api/learning/scratch-pad/sessions/${scratchPadSessionId}`,
      );
      assert.equal(reviewed.status, 200);
      const reviewedRecognition = reviewed.body.recognition.find(
        (entry: any) => entry.id === recognitionId,
      );
      assert.equal(reviewedRecognition.correctionProvenance.inputMode, "typed");
      const [storedRecognition] = await h.db
        .select({ resultJson: h.dbm.scratchPadRecognitionResults.resultJson })
        .from(h.dbm.scratchPadRecognitionResults)
        .where(h.orm.eq(h.dbm.scratchPadRecognitionResults.id, recognitionId));
      assert.equal((storedRecognition.resultJson as any).confirmedInputMode, "typed");

      const workTurnIn = {
        contract: "work-turn-in/1",
        workMode: "show_work",
        strokesRef: {
          kind: "ink",
          artifactId: confirmed.body.receipt.artifactId,
          artifactRevision: confirmed.body.receipt.artifactRevision,
        },
        confirmedAnswer: { text: " 0.75 ", inputMode: "typed" },
        supported: false,
      };
      const mismatchedTurnIn = await call(
        h,
        fam.learnerToken,
        "POST",
        `/api/learning/lesson-shell/${sessionId}/answer`,
        {
          stepId: step.id,
          clientEventId: randomUUID(),
          inputMode: "type",
          response: { text: "0.75" },
          scratchPad: confirmed.body.receipt,
          workTurnIn: {
            ...workTurnIn,
            confirmedAnswer: { text: "1/2", inputMode: "typed" },
          },
          hintsUsed: 0,
        },
      );
      assert.equal(mismatchedTurnIn.status, 409);
      assert.equal(mismatchedTurnIn.body.error, "turn_in_mismatch");

      const mismatchedResponse = await call(
        h,
        fam.learnerToken,
        "POST",
        `/api/learning/lesson-shell/${sessionId}/answer`,
        {
          stepId: step.id,
          clientEventId: randomUUID(),
          inputMode: "type",
          response: { text: "1/2" },
          scratchPad: confirmed.body.receipt,
          workTurnIn,
          hintsUsed: 0,
        },
      );
      assert.equal(mismatchedResponse.status, 409);
      assert.equal(mismatchedResponse.body.error, "turn_in_answer_mismatch");

      const answer = await call(
        h,
        fam.learnerToken,
        "POST",
        `/api/learning/lesson-shell/${sessionId}/answer`,
        {
          stepId: step.id,
          clientEventId: randomUUID(),
          inputMode: "type",
          response: { text: "0.75" },
          scratchPad: confirmed.body.receipt,
          workTurnIn,
          hintsUsed: 0,
        },
      );
      assert.equal(answer.status, 200, answer.raw.slice(0, 300));
      assert.equal(answer.body.result, "correct");
      assert.equal(answer.body.workEvidence.status, "attached");
      assert.equal(answer.body.workEvidence.workMode, "show_work");
      assert.notEqual(answer.body.countsTowardMastery, false);

      const noReceiptSession = await makeShowWorkSession();
      const noReceipt = await call(
        h,
        fam.learnerToken,
        "POST",
        `/api/learning/lesson-shell/${noReceiptSession.sessionId}/answer`,
        {
          stepId: noReceiptSession.step.id,
          clientEventId: randomUUID(),
          inputMode: "type",
          response: { text: "0.75" },
          hintsUsed: 0,
        },
      );
      assert.equal(noReceipt.status, 200, noReceipt.raw.slice(0, 300));
      assert.equal(noReceipt.body.result, "correct");
      assert.equal(noReceipt.body.workEvidence.status, "missing");
      assert.equal(noReceipt.body.workEvidence.workMode, "show_work");

      const scratchSession = await makeShowWorkSession();
      await setStep(scratchSession.sessionId, scratchSession.step.id, "scratch");
      const invalidTurnIn = await call(
        h,
        fam.learnerToken,
        "POST",
        `/api/learning/lesson-shell/${scratchSession.sessionId}/answer`,
        {
          stepId: scratchSession.step.id,
          clientEventId: randomUUID(),
          inputMode: "type",
          response: { text: "0.75" },
          workTurnIn,
          hintsUsed: 0,
        },
      );
      assert.equal(invalidTurnIn.status, 422);
      assert.equal(invalidTurnIn.body.error, "invalid_work_turn_in");
    } finally {
      nextRecognizerBehavior = {
        statusCode: 200,
        recognizedExpression: "2/4",
        confidence: 0.96,
      };
      for (const id of reviewIds) {
        await h.db
          .delete(h.dbm.learningContentReviews)
          .where(h.orm.eq(h.dbm.learningContentReviews.id, id));
      }
    }
  },
);
