/**
 * Escalation for safety-routed replies from the service-side learner chats
 * (tutor-svc homework helper / tutor chat), recorded through the SAME web
 * owner the in-lesson chat uses (guardrail review + SAFETY_CRISIS_DETECTED →
 * the durable safety notifier). Best-effort with one retry: the learner has
 * already been answered with the deterministic safe line; a failure is
 * logged loudly for operators, never surfaced as a learner error.
 */
import type { Actor } from "../../core/rbac";
import { logEvent } from "../../core/observability";
import { recordChatSafetyEscalation } from "../brain/turn";

export async function recordServiceSafetyRoute(args: {
  actor: Actor;
  learnerId: string | null;
  message: string;
  channel: "homework_helper" | "tutor_chat";
}): Promise<"recorded" | "not_recorded"> {
  // A learner acting on themselves is the learner; an adult's own id is not.
  const learnerId = args.learnerId ?? (args.actor.role === "learner" ? args.actor.id : null);
  if (!learnerId) {
    logEvent({ level: "error", msg: "service_safety_route_unresolved_learner", channel: args.channel });
    return "not_recorded";
  }
  const { getDb } = await import("../../db/client");
  const db = await getDb();
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await recordChatSafetyEscalation(db, args.actor, learnerId, args.message);
      return "recorded";
    } catch (err) {
      logEvent({ level: "error", msg: "service_safety_route_escalation_failed", attempt: attempt + 1, channel: args.channel, err: String(err) });
    }
  }
  return "not_recorded";
}
