/**
 * POST /api/lesson-shell/:sessionId/answer — submit a step response, scored
 * server-side with the hint ladder (scoreAnswer + applyAnswer from
 * @aivo/lesson-shell). Idempotent by (stepId, clientEventId): duplicates
 * replay the stored verdict + its canonical receipt (C04: state, attempt row
 * and verdict receipt commit in ONE transaction, a reused key with different
 * input is a 409 idempotency_key_reused, a failed commit is an honest 500
 * answer_not_saved the client retries with the same key); a stale cursor is
 * a 409 step_out_of_order.
 * Mirrors learning-svc's answer route, including the adaptive continuation
 * (challenge practice steps trimmed after 2 solve-togethers → replacementSteps
 * + difficulty_adjusted event) and the Free-plan usage snapshot.
 */
import {
  ANSWER_KEY_REUSED,
  ANSWER_NOT_SAVED,
  ATTEMPT_EVENT_SUFFIXES,
  answerRequestSchema,
  applyAnswer,
  classifyPracticeEvidence,
  getTutorShell,
  narratedWorkedExample,
  planContinuation,
  projectStepsForClient,
  revealFor,
  scoreAnswer,
  verdictClientEventId,
  workedExampleCandidate,
  type Step,
} from "@aivo/lesson-shell";
import { eq } from "drizzle-orm";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { logEvent } from "@/server/core/observability";
import { getDb } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { assertCanReadLearner } from "@/server/core/scope";
import { getShellSession, saveShell, shellOf, usageSnapshotFor } from "@/server/services/lesson-shell/store";
import {
  AnswerReject,
  answerFaultPoint,
  answerInputDigest,
  answerReceiptFor,
  findShellEvent,
  legacyReplay,
  recordShellEventStrict,
  replayCommittedAttempt,
  verdictEventTypeFor,
  type AnswerCommit,
  type VerdictSnapshot,
} from "@/server/services/lesson-shell/answerPersistence";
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
    if (!shellData.lesson.steps.some((st) => st.id === body.stepId)) {
      return fail("unknown_step", `Unknown step: ${body.stepId}`, 404);
    }

    // C04: ONE durable commit per attempt — the same contract as learning-svc.
    // The session row is locked for the attempt, the attempt key is resolved
    // against the durable event log FIRST (a replay never re-scores; a reused
    // key with different input is refused), and a fresh attempt writes state
    // + attempt row + verdict receipt + sibling rows in one transaction, or
    // nothing. The response carries the canonical receipt on the original and
    // on every replay.
    const scope = { sessionId, tenantId: row.tenantId, learnerId: row.learnerId, tutorSlug: row.tutorSlug };
    const attemptKey = body.clientEventId;
    const inputDigest = answerInputDigest(body.stepId, body.response);
    const mode = row.mode === "homework" ? "homework" : "lesson";

    let committed: AnswerCommit;
    try {
      committed = await db.transaction(async (tx) => {
        const [locked] = await tx
          .select()
          .from(s.webLessonShellSessions)
          .where(eq(s.webLessonShellSessions.id, sessionId))
          .for("update");
        const current = locked ? shellOf(locked) : null;
        if (!locked || !current) throw new AnswerReject(409, "not_a_lesson_shell_session", "Not a lesson-shell session");
        const { lesson, state: prior } = current;
        const step = lesson.steps.find((st) => st.id === body.stepId);
        if (!step) throw new AnswerReject(404, "unknown_step", `Unknown step: ${body.stepId}`);

        // 1. Replay by the durable attempt row: this key already committed.
        const priorAttempt = await findShellEvent(tx, sessionId, attemptKey);
        if (priorAttempt) {
          const priorDigest = (priorAttempt.payload as { inputDigest?: unknown } | null)?.inputDigest;
          if ((typeof priorDigest === "string" && priorDigest !== inputDigest) || (priorAttempt.stepId && priorAttempt.stepId !== step.id)) {
            throw new AnswerReject(409, ANSWER_KEY_REUSED, `attempt key ${attemptKey} was already used for a different response`);
          }
          return replayCommittedAttempt(tx, scope, current, step, attemptKey, inputDigest);
        }
        // 2. Legacy rows (pre-C04): the state names this key as applied but the
        //    receipt rows were lost. Replay the stored verdict, repair the rows.
        if (prior.applied[step.id] === attemptKey) {
          return replayCommittedAttempt(tx, scope, current, step, attemptKey, inputDigest);
        }
        if (prior.completedAt) return legacyReplay(tx, scope, current, step);
        if (lesson.steps[prior.stepIndex]?.id !== step.id) {
          // Stale client cursor: replay the stored outcome if this step was
          // already answered under another key, otherwise reject the skip.
          if (prior.applied[step.id]) return legacyReplay(tx, scope, current, step);
          throw new AnswerReject(
            409,
            "step_out_of_order",
            `Expected step ${lesson.steps[prior.stepIndex]?.id ?? "(none)"}, got ${step.id}`,
          );
        }

        // 3. A genuinely new attempt: score + apply (pure), plan the continuation.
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
          workedExampleCandidate(lesson)?.id === step.id && current.explainer
            ? classifyPracticeEvidence({
                step,
                narrated: narratedWorkedExample({ script: current.explainer.script }, lesson),
                playback: current.explainer.ledger,
              })
            : null;

        const applied = applyAnswer({
          state: prior,
          lesson,
          step,
          clientEventId: attemptKey,
          now: new Date(),
          outcome,
          response: body.response,
          hintsUsedThisStep: Math.max(prior.hintLevel, body.hintsUsed),
          skillCode: lesson.skillCode,
          practice,
        });
        if (applied.duplicate) return replayCommittedAttempt(tx, scope, current, step, attemptKey, inputDigest);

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

        // 4. Durable writes — every one required, every one in this transaction.
        await saveShell(tx, sessionId, { ...current, lesson: nextLesson, state: finalState }, { status: "in_progress" });
        await answerFaultPoint("after_state_write");

        await recordShellEventStrict(tx, {
          ...scope,
          eventType: "response_submitted",
          stepId: step.id,
          clientEventId: attemptKey,
          payload: { result: outcome.result, inputMode: body.inputMode, hintsUsed: body.hintsUsed, clientMs: body.clientMs ?? null, inputDigest },
        });
        await answerFaultPoint("after_attempt_event");

        // The verdict receipt: the row the tutor agent's decision record and
        // every replay resolve; its payload snapshots the verdict verbatim.
        const verdictSnapshot: VerdictSnapshot = {
          result: outcome.result,
          feedback: outcome.feedback,
          revealHint: outcome.revealHint,
          revealAnotherWay: outcome.revealAnotherWay,
          masteryDelta: outcome.masteryDelta,
          starsDelta: outcome.starsDelta,
          masteryEst: applied.state.masteryEst,
          stars: applied.state.stars,
          advance: outcome.advance,
          nextStepIndex: applied.nextStepIndex,
          completed: applied.completedLesson,
        };
        const verdictRow = await recordShellEventStrict(tx, {
          ...scope,
          eventType: verdictEventTypeFor(outcome.result),
          stepId: step.id,
          clientEventId: verdictClientEventId(attemptKey),
          payload: { masteryDelta: outcome.masteryDelta, starsDelta: outcome.starsDelta, inputDigest, verdict: verdictSnapshot },
        });
        await answerFaultPoint("after_verdict_event");

        // Miss #1: the ladder auto-reveals hint 1 — that IS a scaffold (design §3
        // support ladder: `scaffold_applied · auto hint`), logged distinctly from
        // the solve-together scaffold above.
        if (outcome.result === "incorrect" && outcome.revealHint) {
          await recordShellEventStrict(tx, {
            ...scope,
            eventType: "scaffold_applied",
            stepId: step.id,
            clientEventId: `${attemptKey}${ATTEMPT_EVENT_SUFFIXES.scaffold}`,
            payload: { kind: "auto_hint" },
          });
        }
        // Stage boundary: emit stage_started when the advance crosses into a new
        // stage (design §4: all surfaces emit identically — so the server owns it).
        if (outcome.advance && !applied.completedLesson) {
          const nextStep = nextLesson.steps[finalState.stepIndex];
          if (nextStep && nextStep.stage !== step.stage) {
            await recordShellEventStrict(tx, {
              ...scope,
              eventType: "stage_started",
              stepId: nextStep.id,
              clientEventId: `${attemptKey}${ATTEMPT_EVENT_SUFFIXES.stage}`,
              payload: { stage: nextStep.stage },
            });
          }
        }
        if (contPlan) {
          await recordShellEventStrict(tx, {
            ...scope,
            eventType: "difficulty_adjusted",
            stepId: step.id,
            clientEventId: `${attemptKey}${ATTEMPT_EVENT_SUFFIXES.adjust}`,
            payload:
              contPlan.kind === "reteach"
                ? { reteach: true, diagnosis: contPlan.diagnosis?.type ?? null, evidence: contPlan.diagnosis?.evidence ?? null }
                : { droppedChallengeSteps: true },
          });
        }
        await answerFaultPoint("before_commit");

        return {
          fresh: true,
          state: applied.state,
          response: {
            ...verdictSnapshot,
            // The only way a renderer learns the right answer: a solve-together
            // verdict the server reached from the stored (keyed) step.
            reveal: outcome.result === "support" ? revealFor(step) : null,
            replacementSteps: replacementSteps ? projectStepsForClient(replacementSteps) : null,
            usage: null,
            receipt: answerReceiptFor(sessionId, step.id, attemptKey, verdictRow),
            replayed: false,
          },
        } satisfies AnswerCommit;
      });
    } catch (err) {
      if (err instanceof AnswerReject) return fail(err.code, err.detail, err.status);
      // The commit failed: nothing was saved (state, attempt, receipt all
      // rolled back). Say so and name the attempt key the client must resend
      // — never a verdict for work that was not recorded.
      logEvent({
        level: "error",
        msg: "lesson_shell.answer_not_saved",
        sessionId,
        stepId: body.stepId,
        attemptKey,
        err: err instanceof Error ? err.message : String(err),
      });
      return NextResponse.json(
        {
          status: "error",
          error: { code: ANSWER_NOT_SAVED, message: "The answer could not be saved; retry with the same attempt key", ref: `AIVO-500-${ANSWER_NOT_SAVED}`, retryable: true, attemptKey, stepId: body.stepId },
        },
        { status: 500 },
      );
    }

    // Weekly-pool snapshot for metered (Free) plans; null on unlimited plans.
    let usageSnapshot: { remainingSeconds: number | null; exhausted: boolean } | null = null;
    if (committed.fresh) {
      try {
        usageSnapshot = await usageSnapshotFor(db, row.tenantId, row.learnerId, new Date());
      } catch {
        /* metering must never block the learner */
      }
    }

    return ok({ ...committed.response, usage: committed.fresh ? usageSnapshot : committed.response.usage });
  });
}
