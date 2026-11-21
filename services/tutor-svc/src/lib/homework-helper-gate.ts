/**
 * The Homework Helper gate for tutor-svc.
 *
 * The gate itself (decisions, refusal payloads, fail-closed behavior) is the
 * shared one in @aivo/entitlement-runtime, so tutor-svc and homework-svc
 * cannot drift. This module binds it to tutor-svc's logger and its local-dev
 * ungated flag, and exposes the four calls the homework routes make:
 *
 *   upload              `checkHomeworkHelper` (read-only) before recognition
 *   session start       `checkHomeworkHelper`, then `openHomeworkHelperMeter`
 *   resume              `openHomeworkHelperMeter`: an open session is not a
 *                       way around the gate
 *   tutoring turn       `chargeHomeworkHelperTurn`
 *   completion          `closeHomeworkHelperMeter`
 *
 * If the meter cannot be reached, the first three refuse with a retryable
 * 503: a Pro learner is never tutored unmetered. Before this, a failed
 * reservation was logged as non-blocking and the session carried on.
 */

import {
  createHomeworkHelperGate,
  type HomeworkHelperGateArgs,
  type HomeworkHelperGateResult,
  type HomeworkHelperSessionArgs,
  type HomeworkHelperUsageView,
} from "@aivo/entitlement-runtime";
import { createLogger } from "@aivo/observability";

export type { HomeworkHelperGateResult, HomeworkHelperUsageView } from "@aivo/entitlement-runtime";

const log = createLogger("tutor-svc.homework-helper");

/** Local-dev convenience shared with the tutor gate (never set in production/staging). */
const UNGATED = String(process.env.AIVO_ALLOW_UNGATED_TUTORS ?? "").toLowerCase() === "true";

const gate = createHomeworkHelperGate({
  ungated: UNGATED,
  onError: (message, fields) => log.error(message, fields),
});

export function checkHomeworkHelper(args: HomeworkHelperGateArgs): Promise<HomeworkHelperGateResult> {
  return gate.check(args);
}

export function openHomeworkHelperMeter(
  args: HomeworkHelperSessionArgs,
): Promise<HomeworkHelperGateResult> {
  return gate.open(args);
}

export function chargeHomeworkHelperTurn(
  args: HomeworkHelperSessionArgs & { idempotencyKey?: string | null },
): Promise<HomeworkHelperGateResult> {
  return gate.chargeTurn(args);
}

export function closeHomeworkHelperMeter(
  args: HomeworkHelperGateArgs & { homeworkSessionId: string },
): Promise<HomeworkHelperUsageView | null> {
  return gate.close(args);
}
