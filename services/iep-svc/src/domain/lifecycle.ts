/**
 * IEP plan lifecycle state machine (pure domain core).
 *
 * Ports ADR 0010's canonical 15-state lifecycle and its
 * `LEGAL_TRANSITIONS` whitelist (originally `apps/web/src/server/services/iep/
 * lifecycle.ts`, targeting the legacy `iep_profiles` table) onto the
 * canonical `sped_iep_plans.lifecycleState` column this service owns. The
 * state vocabulary itself is NOT re-derived here — it is imported verbatim
 * from `@aivo/iep-contracts` (the frozen wire contract).
 *
 * A move not listed in `LEGAL_TRANSITIONS` is rejected; there is no bypass.
 * `archived` is terminal; `superseded` may only move to `archived`.
 */
import { IEP_LIFECYCLE_STATES, type IepLifecycleState } from "@aivo/iep-contracts";

export { IEP_LIFECYCLE_STATES };
export type { IepLifecycleState };

export function isLifecycleState(v: string): v is IepLifecycleState {
  return (IEP_LIFECYCLE_STATES as readonly string[]).includes(v);
}

/**
 * Central legal-transition table (ADR 0010 §2), reused verbatim from the
 * legacy reference implementation. Every plan-lifecycle move in this
 * service goes through `canTransition` (route layer) before it is applied.
 */
export const LEGAL_TRANSITIONS: Record<IepLifecycleState, readonly IepLifecycleState[]> = {
  evidence_collecting: ["ready_for_generation", "archived"],
  ready_for_generation: ["generating", "evidence_collecting", "archived"],
  generating: ["draft", "generation_failed", "archived"],
  generation_failed: ["generating", "evidence_collecting", "archived"],
  draft: ["team_review", "evidence_collecting", "archived"],
  team_review: ["changes_requested", "approval_pending", "archived"],
  changes_requested: ["team_review", "evidence_collecting", "archived"],
  approval_pending: ["signature_pending", "changes_requested", "archived"],
  signature_pending: ["approved", "changes_requested", "archived"],
  approved: ["active", "changes_requested", "archived"],
  active: ["amendment_proposed", "superseded", "archived"],
  amendment_proposed: ["amendment_review", "active", "archived"],
  amendment_review: ["active", "amendment_proposed", "archived"],
  superseded: ["archived"],
  archived: [],
};

export function canTransition(from: IepLifecycleState, to: IepLifecycleState): boolean {
  return LEGAL_TRANSITIONS[from]?.includes(to) ?? false;
}

export interface TransitionValidation {
  ok: boolean;
  /** Stable reason code — never a raw string the caller has to parse. */
  reason?: "unknown_from_state" | "unknown_to_state" | "illegal_transition";
}

/** Issue-list-style validator (house convention) for the route layer. */
export function validateTransition(from: string, to: string): TransitionValidation {
  if (!isLifecycleState(from)) return { ok: false, reason: "unknown_from_state" };
  if (!isLifecycleState(to)) return { ok: false, reason: "unknown_to_state" };
  if (!canTransition(from, to)) return { ok: false, reason: "illegal_transition" };
  return { ok: true };
}

/** True once a plan has ever reached `active` at least once (informational). */
export function hasEverActivated(history: readonly IepLifecycleState[]): boolean {
  return history.includes("active");
}
