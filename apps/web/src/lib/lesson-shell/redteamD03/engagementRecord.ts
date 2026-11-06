import type { SessionSummary } from "@aivo/lesson-shell/client";
import {
  pauseLessonShellSession,
  sendLessonShellEventDurable,
  type LessonRewards,
} from "@/lib/api/lesson-shell";

export type BreakSync = "confirmed" | "queued" | "failed";

/**
 * The caller must reuse the same clientEventId when retrying this transition;
 * the durable outbox and server deduplicate events by session and event key.
 */
export async function sendBreakTransition(input: {
  sessionId: string;
  kind: "break_started" | "break_ended";
  stepId?: string;
  clientEventId: string;
  accountId?: string;
}): Promise<BreakSync> {
  try {
    const result = await sendLessonShellEventDurable(
      input.sessionId,
      {
        eventType: input.kind,
        ...(input.stepId ? { stepId: input.stepId } : {}),
        clientEventId: input.clientEventId,
      },
      input.accountId,
    );
    if (result.status !== "success" || !result.data) return "failed";
    if (result.data.queued) return "queued";
    return result.data.accepted === true ? "confirmed" : "failed";
  } catch {
    return "failed";
  }
}

export async function pauseForReturn(
  sessionId: string,
): Promise<
  | { state: "confirmed"; resumableUntil: string | null }
  | { state: "uncertain" }
  | { state: "refused"; code: string }
> {
  try {
    const result = await pauseLessonShellSession(sessionId);
    if (result.status === "success") {
      if (result.data?.accepted === false) return { state: "refused", code: "NOT_ACCEPTED" };
      if (result.data?.accepted !== true) return { state: "uncertain" };
      return { state: "confirmed", resumableUntil: result.data.resumableUntil ?? null };
    }
    const code = result.error?.code ?? "UNKNOWN";
    if (code === "NETWORK" || code === "REQUEST_TIMEOUT" || code === "SERVICE_UNREACHABLE" || code === "UNKNOWN" || /^SVC_5\d\d$/.test(code)) {
      return { state: "uncertain" };
    }
    return { state: "refused", code: result.error?.code ?? "UNKNOWN" };
  } catch {
    return { state: "uncertain" };
  }
}

export function rewardsState(rewards: LessonRewards | null | undefined): "confirmed" | "not_confirmed" {
  return rewards ? "confirmed" : "not_confirmed";
}

export function independentEvidence(
  summary: Pick<SessionSummary, "scored" | "independent">,
):
  | { kind: "independent"; solo: number; total: number }
  | { kind: "supported_only"; supported: number }
  | { kind: "unscored" }
  | { kind: "not_reported" } {
  if (summary.scored === false) return { kind: "unscored" };
  const evidence = summary.scored === true ? summary.independent : undefined;
  const total = evidence ? evidence.solo + evidence.supported : 0;
  if (evidence && total > 0) {
    return evidence.solo > 0
      ? { kind: "independent", solo: evidence.solo, total }
      : { kind: "supported_only", supported: evidence.supported };
  }
  return { kind: "not_reported" };
}
