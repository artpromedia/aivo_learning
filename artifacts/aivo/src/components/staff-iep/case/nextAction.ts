/**
 * W4 §5.3 next-action bar + §5.5 lifecycle card — the AUTHORED mapping from
 * the canonical 15-state lifecycle (`@aivo/iep-contracts`
 * `IEP_LIFECYCLE_STATES`, ADR 0010) to a next-action label and CTA, and to
 * the six workspace phases the lifecycle card renders.
 *
 * The STATE is always the wire's (`plan.lifecycleState`) — this file never
 * decides what state a case is in, only what a staff user is invited to do
 * about a state the service reported. An unmapped (future) state falls
 * through to an honest "no next action mapped" rendering, never a coerced
 * known action.
 */
import { IEP_LIFECYCLE_STATES } from "@aivo/iep-contracts";

export type CaseTabId = "overview" | "plan" | "progress" | "team" | "history";

export interface NextActionSpec {
  /** i18n key suffix under `staffIep.case.nextAction.states.<key>`. */
  key: string;
  /** Where the CTA takes the user: an in-workspace tab, or the evidence map route. */
  cta: { kind: "tab"; tab: CaseTabId } | { kind: "evidence" };
}

/** state → authored next action. Keys are the canonical vocabulary verbatim. */
export const NEXT_ACTION_BY_STATE: Record<string, NextActionSpec> = {
  evidence_collecting: { key: "evidence_collecting", cta: { kind: "evidence" } },
  ready_for_generation: { key: "ready_for_generation", cta: { kind: "tab", tab: "plan" } },
  generating: { key: "generating", cta: { kind: "tab", tab: "plan" } },
  generation_failed: { key: "generation_failed", cta: { kind: "tab", tab: "plan" } },
  draft: { key: "draft", cta: { kind: "tab", tab: "plan" } },
  team_review: { key: "team_review", cta: { kind: "tab", tab: "team" } },
  changes_requested: { key: "changes_requested", cta: { kind: "tab", tab: "plan" } },
  approval_pending: { key: "approval_pending", cta: { kind: "tab", tab: "team" } },
  signature_pending: { key: "signature_pending", cta: { kind: "tab", tab: "team" } },
  approved: { key: "approved", cta: { kind: "tab", tab: "team" } },
  active: { key: "active", cta: { kind: "tab", tab: "progress" } },
  amendment_proposed: { key: "amendment_proposed", cta: { kind: "tab", tab: "team" } },
  amendment_review: { key: "amendment_review", cta: { kind: "tab", tab: "team" } },
  superseded: { key: "superseded", cta: { kind: "tab", tab: "history" } },
  archived: { key: "archived", cta: { kind: "tab", tab: "history" } },
};

export interface LifecyclePhase {
  /** i18n key suffix under `staffIep.case.overview.phases.<key>`. */
  key: string;
  states: readonly string[];
}

/** §5.5 lifecycle card: six authored phases spanning the 15 canonical states. */
export const LIFECYCLE_PHASES: readonly LifecyclePhase[] = [
  { key: "evidence", states: ["evidence_collecting", "ready_for_generation"] },
  { key: "drafting", states: ["generating", "generation_failed", "draft", "changes_requested"] },
  { key: "teamReview", states: ["team_review", "approval_pending"] },
  { key: "consentSignatures", states: ["signature_pending", "approved"] },
  { key: "activeMonitoring", states: ["active", "amendment_proposed", "amendment_review"] },
  { key: "history", states: ["superseded", "archived"] },
];

/** Index of the phase containing `state`, or -1 for an unknown state (rendered honestly, not coerced). */
export function phaseIndexFor(state: string): number {
  return LIFECYCLE_PHASES.findIndex((p) => (p.states as readonly string[]).indexOf(state) !== -1);
}

/** Every canonical state is covered by exactly one phase and one next action — asserted by tests. */
export const ALL_LIFECYCLE_STATES = IEP_LIFECYCLE_STATES;
