/**
 * POST /api/lesson-shell/:sessionId/answer — submit a step response, scored
 * server-side with the hint ladder (scoreAnswer + applyAnswer from
 * @aivo/lesson-shell). Idempotent by (stepId, clientEventId): duplicates
 * replay the stored verdict; a stale cursor is a 409 step_out_of_order.
 * Mirrors learning-svc's answer route, including the adaptive continuation
 * (challenge practice steps trimmed after 2 solve-togethers → replacementSteps
 * + difficulty_adjusted event) and the Free-plan usage snapshot.
 */
import {
  answerRequestSchema,
  applyAnswer,
  classifyPracticeEvidence,
  getTutorShell,
  narratedWorkedExample,
  planContinuation,
  projectStepsForClient,
  revealFor,
  scoreAnswer,
  workedExampleCandidate,
  type Step,
} from "@aivo/lesson-shell";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { assertCanReadLearner } from "@/server/core/scope";
import {
  duplicateAnswerResponse,
  getShellSession,
  logShellEvent,
  saveShell,
  shellOf,
  usageSnapshotFor,
} from "@/server/services/lesson-shell/store";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: Promise<{ sessionId: string }> }) {
  return guard(async () => {
    const auth = await authorize("learn:participate");
    if (auth instanceof NextResponse) return auth;

    let raw: unknown;
    try {
      raw = await req.json();
    } catch {
      return fail("BAD_JSON", "Request body must be valid JSON", 400);
    }
    const parsed = answerRequestSchema.safeParse(raw);
    if (!parsed.success) {
      const msg = parsed.error.issues.map((i) => `${i.path.join(".") || "(body)"}: ${i.message}`).join("; ");
      return fail("invalid_answer", msg, 400);
    }
    const body = parsed.data;

    const db = await getDb();
    const { sessionId } = await params;
    const row = await getShellSession(db, sessionId);
    if (!row) return fail("NOT_FOUND", "Session not found", 404);
    if (!(await assertCanReadLearner(db, auth.actor, row.learnerId))) {
      return fail("FORBIDDEN", "No access to this learner", 403);
    }
    const shellData = shellOf(row);
    if (!shellData) return fail("not_a_lesson_shell_session", "Not a lesson-shell session", 409);
    if (shellData.state.completedAt) {
      return ok(duplicateAnswerResponse(shellData, body.stepId));
    }

    const { lesson, state: prior } = shellData;
    const step = lesson.steps.find((st) => st.id === body.stepId);
    if (!step) return fail("unknown_step", `Unknown step: ${body.stepId}`, 404);
    if (lesson.steps[prior.stepIndex]?.id !== step.id) {
      // Stale client cursor: replay the stored outcome if this step was
      // already answered (offline retry), otherwise reject the skip.
      if (prior.applied[step.id]) return ok(duplicateAnswerResponse(shellData, step.id));
      return fail(
        "step_out_of_order",
        `Expected step ${lesson.steps[prior.stepIndex]?.id ?? "(none)"}, got ${step.id}`,
        409,
      );
    }

    const mode = row.mode === "homework" ? "homework" : "lesson";
    const shellDef = getTutorShell(mode === "homework" ? "homework" : row.tutorSlug)!;
    const outcome = scoreAnswer({
      step,
      shell: shellDef,
      answer: body.response as never,
      priorAttempts: prior.attempts,
      hintsUsed: Math.max(prior.hintLevel, body.hintsUsed),
    });

    // C03: an answer on the step the explainer narrated ("The answer: …")
    // is guided practice when the learner reached that narration — tagged
    // on the outcome from the durable web-local ledger, never re-scored.
    const practice =
      workedExampleCandidate(lesson)?.id === step.id && shellData.explainer
        ? classifyPracticeEvidence({
            step,
            narrated: narratedWorkedExample({ script: shellData.explainer.script }, lesson),
            playback: shellData.explainer.ledger,
          })
        : null;

    const applied = applyAnswer({
      state: prior,
      lesson,
      step,
      clientEventId: body.clientEventId,
      now: new Date(),
      outcome,
      response: body.response,
      hintsUsedThisStep: Math.max(prior.hintLevel, body.hintsUsed),
      skillCode: lesson.skillCode,
      practice,
    });
    if (applied.duplicate) return ok(duplicateAnswerResponse(shellData, step.id));

    // Adaptive continuation after the answer lands: a failed check branches
    // to the deterministic ADAPT/RETEACH sequence (reteach through another
    // modality, then reassess the same objective); repeated struggle trims
    // challenge steps. One decision, shared with learning-svc.
    let replacementSteps: Step[] | null = null;
    let nextLesson = lesson;
    let finalState = applied.state;
    let contPlan: ReturnType<typeof planContinuation> = null;
    if (!applied.completedLesson && outcome.advance) {
      contPlan = planContinuation({ lesson, state: applied.state, step, result: outcome.result, now: new Date() });
      if (contPlan) {
        replacementSteps = contPlan.steps;
        finalState = contPlan.state;
        nextLesson = { ...lesson, steps: [...lesson.steps.slice(0, applied.state.stepIndex), ...contPlan.steps] };
        // stepIndex points at the first replacement step.
      }
    }

    await saveShell(db, sessionId, { ...shellData, lesson: nextLesson, state: finalState }, { status: "in_progress" });

    await logShellEvent(db, {
      sessionId,
      tenantId: row.tenantId,
      learnerId: row.learnerId,
      tutorSlug: row.tutorSlug,
      eventType: "response_submitted",
      stepId: step.id,
      clientEventId: body.clientEventId,
      payload: { result: outcome.result, inputMode: body.inputMode, hintsUsed: body.hintsUsed, clientMs: body.clientMs ?? null },
    });
    await logShellEvent(db, {
      sessionId,
      tenantId: row.tenantId,
      learnerId: row.learnerId,
      tutorSlug: row.tutorSlug,
      eventType:
        outcome.result === "correct"
          ? "answer_correct"
          : outcome.result === "support"
            ? "scaffold_applied"
            : outcome.result === "incorrect"
              ? "answer_incorrect"
              : "response_submitted",
      stepId: step.id,
      clientEventId: `${body.clientEventId}:verdict`,
      payload: { masteryDelta: outcome.masteryDelta, starsDelta: outcome.starsDelta },
    });
    // Miss #1: the ladder auto-reveals hint 1 — that IS a scaffold (design §3
    // support ladder: `scaffold_applied · auto hint`), logged distinctly from
    // the solve-together scaffold above.
    if (outcome.result === "incorrect" && outcome.revealHint) {
      await logShellEvent(db, {
        sessionId,
        tenantId: row.tenantId,
        learnerId: row.learnerId,
        tutorSlug: row.tutorSlug,
        eventType: "scaffold_applied",
        stepId: step.id,
        clientEventId: `${body.clientEventId}:scaffold`,
        payload: { kind: "auto_hint" },
      });
    }
    // Stage boundary: emit stage_started when the advance crosses into a new
    // stage (design §4: all surfaces emit identically — so the server owns it).
    if (outcome.advance && !applied.completedLesson) {
      const nextStep = nextLesson.steps[finalState.stepIndex];
      if (nextStep && nextStep.stage !== step.stage) {
        await logShellEvent(db, {
          sessionId,
          tenantId: row.tenantId,
          learnerId: row.learnerId,
          tutorSlug: row.tutorSlug,
          eventType: "stage_started",
          stepId: nextStep.id,
          clientEventId: `${body.clientEventId}:stage`,
          payload: { stage: nextStep.stage },
        });
      }
    }
    if (contPlan) {
      await logShellEvent(db, {
        sessionId,
        tenantId: row.tenantId,
        learnerId: row.learnerId,
        tutorSlug: row.tutorSlug,
        eventType: "difficulty_adjusted",
        stepId: step.id,
        clientEventId: `${body.clientEventId}:adjust`,
        payload:
          contPlan.kind === "reteach"
            ? { reteach: true, diagnosis: contPlan.diagnosis?.type ?? null, evidence: contPlan.diagnosis?.evidence ?? null }
            : { droppedChallengeSteps: true },
      });
    }

    // Weekly-pool snapshot for metered (Free) plans; null on unlimited plans.
    let usageSnapshot: { remainingSeconds: number | null; exhausted: boolean } | null = null;
    try {
      usageSnapshot = await usageSnapshotFor(db, row.tenantId, row.learnerId, new Date());
    } catch {
      /* metering must never block the learner */
    }

    return ok({
      result: outcome.result,
      feedback: outcome.feedback,
      revealHint: outcome.revealHint,
      revealAnotherWay: outcome.revealAnotherWay,
      // The only way a renderer learns the right answer: a solve-together
      // verdict the server reached from the stored (keyed) step.
      reveal: outcome.result === "support" ? revealFor(step) : null,
      masteryDelta: outcome.masteryDelta,
      starsDelta: outcome.starsDelta,
      masteryEst: applied.state.masteryEst,
      stars: applied.state.stars,
      advance: outcome.advance,
      nextStepIndex: applied.nextStepIndex,
      replacementSteps: replacementSteps ? projectStepsForClient(replacementSteps) : null,
      completed: applied.completedLesson,
      usage: usageSnapshot,
    });
  });
}
