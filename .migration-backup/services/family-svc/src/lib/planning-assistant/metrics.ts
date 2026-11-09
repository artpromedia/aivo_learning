/**
 * Planning Assistant Prometheus metrics (WS17).
 *
 * Registered against the process-wide @aivo/observability registry, so the
 * series export through the existing GET /metrics endpoint that
 * `registerObservabilityPlugin(app, "family-svc")` installs in src/index.ts.
 * Counters complement (never replace) the durable records — audit events,
 * tool-run receipts, session error columns stay the forensic truth; these
 * exist so dashboards and alerts need no SQL.
 *
 * Label values are CLOSED sets. Anything outside a set buckets as "other"
 * so a producer bug (or a hostile model inventing vocabulary) can never
 * fragment the series into unbounded cardinality.
 *
 *   planning_assistant_sessions_total{workflow,event}
 *     event: started | cancelled | expired
 *   planning_assistant_turns_total{workflow,outcome}
 *     outcome: action | replayed | model_unavailable | session_conflict |
 *              action_not_allowed | tool_roundtrip_cap | model_fallback | other
 *   planning_assistant_tool_runs_total{workflow,status}
 *     status: succeeded | failed | replayed | refused
 *   planning_assistant_proposals_total{workflow,decision}
 *     decision: applied | rejected | stale
 *
 * Alert starters: rate(turns{outcome="model_unavailable"}) sustained > 0
 * (gateway trouble); rate(tool_runs{status="failed"}) / rate(tool_runs)
 * elevated; any sudden rise in outcome="action_not_allowed" (prompt or
 * model drift — a small non-zero baseline is expected and healthy).
 */
import { createCounter } from "@aivo/observability";

export const planningAssistantSessionsTotal = createCounter(
  "planning_assistant_sessions_total",
  ["workflow", "event"],
);
export const planningAssistantTurnsTotal = createCounter("planning_assistant_turns_total", [
  "workflow",
  "outcome",
]);
export const planningAssistantToolRunsTotal = createCounter(
  "planning_assistant_tool_runs_total",
  ["workflow", "status"],
);
export const planningAssistantProposalsTotal = createCounter(
  "planning_assistant_proposals_total",
  ["workflow", "decision"],
);

const WORKFLOWS: ReadonlySet<string> = new Set(["teacher_syllabus", "parent_holiday_learning"]);

function boundedWorkflow(workflow: string | null | undefined): string {
  return workflow && WORKFLOWS.has(workflow) ? workflow : "other";
}

const SESSION_EVENTS: ReadonlySet<string> = new Set(["started", "cancelled", "expired"]);

export function recordAssistantSessionEvent(
  workflow: string | null | undefined,
  event: "started" | "cancelled" | "expired",
): void {
  planningAssistantSessionsTotal.increment(1, {
    workflow: boundedWorkflow(workflow),
    event: SESSION_EVENTS.has(event) ? event : "other",
  });
}

const TURN_OUTCOMES: ReadonlySet<string> = new Set([
  "action",
  "replayed",
  "model_unavailable",
  "session_conflict",
  "action_not_allowed",
  "tool_roundtrip_cap",
  "model_fallback",
]);

/** Map a turn outcome (kind + fallback reason + replay flag) onto the
 *  closed series. A replayed turn counts as "replayed" whichever kind the
 *  recorded turn carried — it did not run the model again. */
export function turnOutcomeLabel(
  kind: "action" | "fallback",
  fallbackReason: string | null,
  replayed = false,
): string {
  if (replayed) return "replayed";
  if (kind === "action") return "action";
  switch (fallbackReason) {
    case "replayed":
      return "replayed";
    case "MODEL_UNAVAILABLE":
      return "model_unavailable";
    case "session_conflict":
      return "session_conflict";
    case "action_not_allowed_in_state":
      return "action_not_allowed";
    case "tool_roundtrip_cap":
      return "tool_roundtrip_cap";
    default:
      return "model_fallback";
  }
}

export function recordAssistantTurn(
  workflow: string | null | undefined,
  kind: "action" | "fallback",
  fallbackReason: string | null,
  replayed = false,
): void {
  const outcome = turnOutcomeLabel(kind, fallbackReason, replayed);
  planningAssistantTurnsTotal.increment(1, {
    workflow: boundedWorkflow(workflow),
    outcome: TURN_OUTCOMES.has(outcome) ? outcome : "other",
  });
}

const TOOL_STATUSES: ReadonlySet<string> = new Set(["succeeded", "failed", "replayed", "refused"]);

export function recordAssistantToolRun(
  workflow: string | null | undefined,
  status: "succeeded" | "failed" | "replayed" | "refused",
): void {
  planningAssistantToolRunsTotal.increment(1, {
    workflow: boundedWorkflow(workflow),
    status: TOOL_STATUSES.has(status) ? status : "other",
  });
}

const PROPOSAL_DECISIONS: ReadonlySet<string> = new Set(["applied", "rejected", "stale"]);

export function recordAssistantProposalDecision(
  workflow: string | null | undefined,
  decision: "applied" | "rejected" | "stale",
): void {
  planningAssistantProposalsTotal.increment(1, {
    workflow: boundedWorkflow(workflow),
    decision: PROPOSAL_DECISIONS.has(decision) ? decision : "other",
  });
}
