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
 *
 * BH-10 (fail closed): this runtime has NO domain scorer, so a request that
 * carries `domainResponse`, or that lands on a domain-task step, is refused
 * with a typed 409 `domain_task_requires_learning_svc` BEFORE the lock and
 * before any write — never graded from `body.response`, never persisted.
 */
import {
  ANSWER_KEY_COLLISION,
  ANSWER_KEY_REUSED,
  ANSWER_NOT_SAVED,
  ATTEMPT_EVENT_SUFFIXES,
  answerRequestSchema,
  applyAnswer,
  isSessionExperienceV2,
  classifyPracticeEvidence,
  getTutorShell,
  isItemExposed,
  markItemExposed,
  narratedWorkedExample,
  planContinuation,
  revealFor,
  scoreAnswer,
  gentleAttemptValidity,
  verdictClientEventId,
  mayBeNarratedItem,
  type Step,
} from "@aivo/lesson-shell/server";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { logEvent } from "@/server/core/observability";
import { getDb } from "@/server/db/client";
import { assertCanReadLearner } from "@/server/core/scope";
import { getShellSession, saveShell, shellOf, usageSnapshotFor, withLockedShell } from "@/server/services/lesson-shell/store";
import {
  ATTEMPT_EVENT_TYPE,
  AnswerReject,
  DOMAIN_TASK_REQUIRES_LEARNING_SVC,
  ShellEventCollision,
  answerFaultPoint,
  answerInputDigest,
  answerReceiptFor,
  findShellEvent,
  isDomainTaskAnswer,
  legacyReplay,
  projectAnswerReplacements,
  recordShellEventStrict,
  replayCommittedAttempt,
  verdictEventTypeFor,
  type AnswerCommit,
  type VerdictSnapshot,
} from "@/server/services/lesson-shell/answerPersistence";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DOMAIN_TASK_REFUSAL_DETAIL =
  "This runtime does not score domain tasks; the answer was not recorded. Submit it through learning-svc.";

/**
 * BH-10: the typed, non-graded refusal of a domain-task answer. Same
 * envelope as the route's other typed 409s (`attempt_key_collision`):
 * `retryable: false` on the error itself, so the client never loops the
 * same key into the same refusal; `schema` is the operator diagnostic.
 * Nothing was scored and nothing was written.
 */
function domainTaskRefusal(args: { sessionId: string; stepId: string; attemptKey: string; schema: string | null }) {
  logEvent({
    level: "warn",
    msg: "lesson_shell.domain_task_refused_locally",
    sessionId: args.sessionId,
    stepId: args.stepId,
    attemptKey: args.attemptKey,
    schema: args.schema,
  });
  return NextResponse.json(
    {
      status: "error",
      error: {
        code: DOMAIN_TASK_REQUIRES_LEARNING_SVC,
        message: DOMAIN_TASK_REFUSAL_DETAIL,
        ref: `AIVO-409-${DOMAIN_TASK_REQUIRES_LEARNING_SVC}`,
        retryable: false,
        attemptKey: args.attemptKey,
        stepId: args.stepId,
        schema: args.schema,
      },
    },
    { status: 409 },
  );
}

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
    const requestedStep = shellData.lesson.steps.find((st) => st.id === body.stepId);
    if (!requestedStep) {
      return fail("unknown_step", `Unknown step: ${body.stepId}`, 404);
    }
    // BH-10 (fail closed): no domain scorer lives here. A domain response,
    // or any answer on a domain-task step, is refused before the lock and
    // before any write — never graded from `body.response` (a domain
    // surface sends `{}`), never recorded, never replayed as a verdict.
    if (isDomainTaskAnswer(requestedStep, body)) {
      return domainTaskRefusal({
        sessionId,
        stepId: requestedStep.id,
        attemptKey: body.clientEventId,
        schema: body.domainResponse?.schema ?? requestedStep.domainTask?.schema ?? null,
      });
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
      committed = await withLockedShell(db, sessionId, async (tx, locked) => {
        const current = locked ? shellOf(locked) : null;
        if (!locked || !current) throw new AnswerReject(409, "not_a_lesson_shell_session", "Not a lesson-shell session");
        const { lesson, state: prior } = current;
        const step = lesson.steps.find((st) => st.id === body.stepId);
        if (!step) throw new AnswerReject(404, "unknown_step", `Unknown step: ${body.stepId}`);
        // BH-10: the LOCKED lesson is the one that would be scored — a step a
        // continuation replaced under us is checked again here, so no domain
        // task is ever scored, replayed or recorded by this runtime.
        if (isDomainTaskAnswer(step, body)) {
          throw new AnswerReject(409, DOMAIN_TASK_REQUIRES_LEARNING_SVC, DOMAIN_TASK_REFUSAL_DETAIL);
        }

        // 1. Replay by the durable attempt row: this key already committed.
        const priorAttempt = await findShellEvent(tx, sessionId, attemptKey);
        if (priorAttempt) {
          // The key names a row that is NOT an attempt (an engagement event
          // posted under it): no committed verdict to replay, no retry of
          // this key can ever land — a client defect (409
          // attempt_key_collision), never a retryable 500.
          if (priorAttempt.eventType !== ATTEMPT_EVENT_TYPE) {
            throw new ShellEventCollision({ eventType: ATTEMPT_EVENT_TYPE, stepId: step.id, clientEventId: attemptKey }, priorAttempt);
          }
          const priorDigest = (priorAttempt.payload as { inputDigest?: unknown } | null)?.inputDigest;
          // C04 fix 4: only the answer transaction writes attempt rows, and
          // every one carries the server's inputDigest. A `response_submitted`
          // row WITHOUT one that the state does not name as applied was not
          // written by a commit (a client-posted event that reached the log,
          // or a direct write): there is no verdict to replay and nothing to
          // "repair" a verdict from — a namespace collision (409
          // attempt_key_collision, retryable: false), never a verdict for a
          // step this server never scored and never a retryable 500.
          if (typeof priorDigest !== "string" && prior.applied[step.id] !== attemptKey) {
            throw new ShellEventCollision({ eventType: ATTEMPT_EVENT_TYPE, stepId: step.id, clientEventId: attemptKey }, priorAttempt);
          }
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
          // BX07: read from the server's durable ledger, never the client.
          answerExposed: isItemExposed(prior, step.id),
        });

        // C03: an answer on the ITEM the served explainer narrated ("The
        // answer: …") — the narrated step or its reteach `~recheck` /
        // `~reteach-guided` — is guided practice: the script was in the
        // prepare payload, so the key was on the device whatever the client
        // posted; the durable web-local ledger only upgrades the reason. Only
        // keyed choice steps are ever read against the script. Never re-scored.
        // BX07: an item whose answer show-me (or another support) already
        // modelled is guided practice too (`answer_exposed_by_support`), read
        // from the durable ledger exactly as learning-svc does — so the verdict
        // says "guided" and the client never shows it as solo work.
        const practice =
          (mayBeNarratedItem(step) && current.explainer
            ? classifyPracticeEvidence({
                step,
                narrated: narratedWorkedExample({ script: current.explainer.script }, lesson),
                playback: current.explainer.ledger,
              })
            : null) ??
          (isItemExposed(prior, step.id) ? { mode: "guided" as const, reason: "answer_exposed_by_support" as const } : null);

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

        // D-6: solve-together reveal exposes the item's answer in the durable
        // adaptive ledger so any verbatim re-check or retry is guided practice.
        const stateWithExposure =
          outcome.result === "support" && revealFor(step) !== null
            ? markItemExposed(applied.state, step.id)
            : applied.state;

        // Adaptive continuation after the answer lands: a failed check branches
        // to the deterministic ADAPT/RETEACH sequence (reteach through another
        // modality, then reassess the same objective); repeated struggle trims
        // challenge steps. One decision, shared with learning-svc.
        let replacementSteps: Step[] | null = null;
        let nextLesson = lesson;
        let finalState = stateWithExposure;
        let contPlan: ReturnType<typeof planContinuation> = null;
        if (!applied.completedLesson && outcome.advance) {
          contPlan = planContinuation({ lesson, state: stateWithExposure, step, result: outcome.result, now: new Date() });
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
          scoringVersion: outcome.scoringVersion,
          responseInterpretation: outcome.responseInterpretation,
          ...gentleAttemptValidity(outcome.responseInterpretation),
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
          // D01 §1 / C03: the server's own practice classification travels
          // with the verdict (and its receipt snapshot, so a replay is
          // verbatim) — a client never derives mastery credit from
          // `result`/`masteryDelta` alone; a guided pass is never credited.
          practice: practice?.mode ?? null,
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
            replacementSteps: replacementSteps
              ? projectAnswerReplacements(replacementSteps, current.renderProfile, isSessionExperienceV2(current))
              : null,
            usage: null,
            receipt: answerReceiptFor(sessionId, step.id, attemptKey, verdictRow),
            replayed: false,
          },
        } satisfies AnswerCommit;
      });
    } catch (err) {
      if (err instanceof AnswerReject && err.code === DOMAIN_TASK_REQUIRES_LEARNING_SVC) {
        // The transaction aborted before any write: the same typed envelope
        // as the pre-lock refusal, so the client sees ONE shape.
        return domainTaskRefusal({ sessionId, stepId: body.stepId, attemptKey, schema: body.domainResponse?.schema ?? null });
      }
      if (err instanceof AnswerReject) return fail(err.code, err.detail, err.status);
      if (err instanceof ShellEventCollision) {
        // The attempt-key namespace was pre-empted (a `<key>:verdict|…` slot
        // already holds a different event): nothing was saved, and no retry
        // of THIS key can ever land — a client defect, never a retryable 500.
        logEvent({ level: "warn", msg: "lesson_shell.attempt_key_collision", sessionId, stepId: body.stepId, attemptKey, slot: err.requested.clientEventId });
        return NextResponse.json(
          {
            status: "error",
            error: {
              code: ANSWER_KEY_COLLISION,
              message: `attempt key ${attemptKey} collides with an existing event row (${err.requested.clientEventId}); use a fresh key`,
              ref: `AIVO-409-${ANSWER_KEY_COLLISION}`,
              retryable: false,
              attemptKey,
              stepId: body.stepId,
            },
          },
          { status: 409 },
        );
      }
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

