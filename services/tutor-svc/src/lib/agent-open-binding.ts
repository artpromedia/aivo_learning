/**
 * SG12 — what an agent session open actually achieved.
 *
 * Plan-at-open is best effort: a session whose lesson-run objective cannot
 * be mapped, or whose tutor has no reviewed content for it, still opens so
 * the learner is not blocked. Before this, the open response said
 * `rung: "full"` either way, which read as "fully bound teaching session"
 * when only conversation was available. This module turns the composition
 * outcome into the truthful wire claim.
 *
 *   lesson_objective   a plan is bound to the objective of the lesson run
 *                      the session was opened for (read server-side from
 *                      learning-svc's persisted plan — never the client's).
 *   tutor_plan         a plan is bound, but the session was not opened for
 *                      a lesson run: tutor-led practice / casual tutoring.
 *                      Legitimate, and NOT a curriculum-lesson claim.
 *   conversation_only  no plan is bound. The tutor still answers, with no
 *                      objective bound to the session.
 *
 * `rung` here is the OPEN claim: `"full"` only with a bound plan. It is
 * deliberately not the per-turn agent ladder rung (full / checkpoint /
 * deterministic — how often the model is consulted), which a conversation-
 * only session still starts at `full`; reusing a ladder word for "no plan"
 * would be a second false statement.
 *
 * Contract (O1, owner accepted the recommended default on 2026-11-15): the
 * open `rung` is exactly `"full" | "conversation"` and says only whether a
 * plan is bound. It never carries readiness: whether the session can teach
 * a target, can complete as taught, or what recovers it is said only by the
 * open response's `planReadiness` (canonical-context.ts planReadinessOf).
 * An `objective_unmapped` composition opens as `"conversation"`, the value
 * main returned when the decision was taken; agent-session-route.test.ts
 * pins it for every unmapped reason. No web or native client reads `rung`
 * today; one that wants readiness reads `planReadiness`.
 *
 * Whether the LESSON itself teaches a class objective, a bridge or
 * practice is the lesson's instruction contract (learning-svc) — tutor-svc
 * makes no class-objective claim of its own here.
 *
 * Pure: no I/O. Unknown outcomes fail closed to `conversation_only`.
 */

export type AgentOpenBindingState = "lesson_objective" | "tutor_plan" | "conversation_only";

export type AgentOpenRung = "full" | "conversation";

/** Closed, client-safe vocabulary. Free-text details never leave the server. */
export const AGENT_OPEN_DEGRADED_REASONS = [
  "lesson_run_not_found",
  "lesson_plan_not_ready",
  "lesson_objective_missing",
  "lesson_objective_outside_tutor",
  "tutor_not_plannable",
  "content_unavailable",
  "plan_unavailable",
] as const;
export type AgentOpenDegradedReason = (typeof AGENT_OPEN_DEGRADED_REASONS)[number];

export interface AgentOpenBinding {
  state: AgentOpenBindingState;
  /** A learning plan row is bound to this session. */
  planBound: boolean;
  /** The lesson run the plan's objective was read from; null otherwise. */
  lessonRunId: string | null;
  /**
   * True when asking again (POST /plan — idempotent) may bind a plan: the
   * lesson's plan row was not written yet, or composition failed
   * transiently. False for structural gaps (no content, objective outside
   * this tutor).
   */
  recoverable: boolean;
}

export interface AgentOpenClaim {
  rung: AgentOpenRung;
  degradedReason: AgentOpenDegradedReason | null;
  binding: AgentOpenBinding;
}

/** The composition result as the open handler records it on the audit row. */
export interface PlanBindingOutcome {
  outcome: string;
  reason?: string;
}

const UNMAPPED_REASONS: Record<string, AgentOpenDegradedReason> = {
  lesson_run_not_found: "lesson_run_not_found",
  no_lesson_plan: "lesson_plan_not_ready",
  no_target_skill: "lesson_objective_missing",
  skill_not_in_tutor_graphs: "lesson_objective_outside_tutor",
};

const RECOVERABLE: ReadonlySet<AgentOpenDegradedReason> = new Set(["lesson_plan_not_ready", "plan_unavailable"]);

function degradedReasonOf(planBinding: PlanBindingOutcome): AgentOpenDegradedReason {
  switch (planBinding.outcome) {
    case "objective_unmapped":
      // An unmapped lesson objective with a reason this build does not know
      // is still an unmapped objective — never upgraded, never guessed.
      return UNMAPPED_REASONS[String(planBinding.reason ?? "")] ?? "lesson_objective_missing";
    case "not_plannable":
      return "tutor_not_plannable";
    case "content_unavailable":
    case "no_usable_content":
      return "content_unavailable";
    default:
      // "error", "not_attempted", a planner / adaptive-state error code, or
      // anything newer than this build.
      return "plan_unavailable";
  }
}

export function agentOpenClaim(
  planBinding: PlanBindingOutcome,
  session: { lessonRunId: string | null | undefined },
): AgentOpenClaim {
  const lessonRunId = typeof session.lessonRunId === "string" && session.lessonRunId ? session.lessonRunId : null;
  if (planBinding.outcome === "created" || planBinding.outcome === "existing") {
    // composeAndPersistPlanForSession binds a lesson-run session ONLY to
    // that run's objective (it returns objective_unmapped otherwise), so a
    // bound plan on a lesson-run session is that lesson's objective.
    return {
      rung: "full",
      degradedReason: null,
      binding: {
        state: lessonRunId ? "lesson_objective" : "tutor_plan",
        planBound: true,
        lessonRunId,
        recoverable: false,
      },
    };
  }
  const degradedReason = degradedReasonOf(planBinding);
  return {
    rung: "conversation",
    degradedReason,
    binding: {
      state: "conversation_only",
      planBound: false,
      lessonRunId: null,
      recoverable: RECOVERABLE.has(degradedReason),
    },
  };
}
