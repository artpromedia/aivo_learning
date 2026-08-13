/**
 * Visual vocabulary for the canonical IEP screens — design_handoff_iep_agent
 * `03-agent-spec.md` "Provenance labels" + `04-components.md` "Token
 * mapping". Every entry is glyph + text + color; color never carries a
 * state alone (06-accessibility-localization.md "No color-only states").
 * Hexes are copied verbatim from the handoff's audited-at-AA token table —
 * this is the EXISTING AIVO palette, nothing new.
 */
import type { ProvenanceLabel } from "@aivo/iep-contracts";

export interface StateVisual {
  glyph: string;
  label: string;
  text: string;
  bg: string;
  dashed?: boolean;
}

export const PROVENANCE_META: Record<ProvenanceLabel, StateVisual> = {
  verified: { glyph: "✓", label: "Verified record", text: "#047857", bg: "#ECFDF5" },
  team: { glyph: "◆", label: "Team-entered", text: "#075985", bg: "#E0F2FE" },
  family: { glyph: "◆", label: "Family-entered", text: "#BE185D", bg: "#FDF2F8" },
  learner: { glyph: "◆", label: "Learner-entered", text: "#C2410C", bg: "#FFF7ED" },
  ai_summary: { glyph: "✦", label: "AI summary", text: "#7C3AED", bg: "#F3EEFE", dashed: true },
  ai_proposal: { glyph: "✦", label: "AI proposal", text: "#7C3AED", bg: "#F3EEFE" },
};

export const UNCITED_WARNING: StateVisual = { glyph: "◌", label: "uncited — verify", text: "#B45309", bg: "#FEF7E6" };
export const MISSING_META: StateVisual = { glyph: "◌", label: "Missing", text: "#B45309", bg: "#FEF7E6" };
export const CONFLICTING_META: StateVisual = { glyph: "⚡", label: "Conflicting", text: "#B91C1C", bg: "#FEECEB" };
export const STALE_META: StateVisual = { glyph: "◷", label: "Stale", text: "#64748B", bg: "#F1F5F9" };

/** Version-banner chrome — CURRENT ACTIVE never renders on a draft, a historical version always names its successor. */
export const VERSION_BANNER_META: Record<string, StateVisual> = {
  active: { glyph: "●", label: "CURRENT ACTIVE", text: "#7C3AED", bg: "#F3EEFE" },
  draft: { glyph: "◑", label: "DRAFT AMENDMENT", text: "#B45309", bg: "#FEF7E6" },
  historical: { glyph: "▣", label: "HISTORICAL", text: "#475569", bg: "#F1F5F9" },
  superseded: { glyph: "▣", label: "SUPERSEDED", text: "#475569", bg: "#F1F5F9" },
  voided: { glyph: "▣", label: "VOIDED", text: "#475569", bg: "#F1F5F9" },
};

/** Worded goal-progress statuses (@aivo/iep-contracts GoalProgressStatus) — never a bare number. */
export const GOAL_PROGRESS_META: Record<string, StateVisual> = {
  insufficient_data: { glyph: "◌", label: "Insufficient data", text: "#B45309", bg: "#FEF7E6" },
  on_track: { glyph: "✓", label: "On track", text: "#047857", bg: "#ECFDF5" },
  accelerating: { glyph: "✓", label: "Accelerating", text: "#047857", bg: "#ECFDF5" },
  monitor: { glyph: "◑", label: "Monitor", text: "#B45309", bg: "#FEF7E6" },
  below_expected: { glyph: "⚠", label: "Below expected", text: "#B91C1C", bg: "#FEECEB" },
  regressing: { glyph: "⚠", label: "Regressing", text: "#B91C1C", bg: "#FEECEB" },
  mastered: { glyph: "✓", label: "Mastered", text: "#047857", bg: "#ECFDF5" },
  maintaining: { glyph: "✓", label: "Maintaining", text: "#047857", bg: "#ECFDF5" },
  access_barrier: { glyph: "⚠", label: "Access barrier", text: "#B91C1C", bg: "#FEECEB" },
  measurement_plan_invalid: { glyph: "◌", label: "Measurement plan invalid", text: "#B45309", bg: "#FEF7E6" },
};

/** Agent turn states (03-agent-spec.md "Action & state matrix"). */
export const AGENT_STATE_META: Record<string, StateVisual> = {
  preparing: { glyph: "◔", label: "Preparing", text: "#475569", bg: "#F1F5F9" },
  retrieving_evidence: { glyph: "◔", label: "Retrieving evidence", text: "#475569", bg: "#F1F5F9" },
  done: { glyph: "✓", label: "Done", text: "#047857", bg: "#ECFDF5" },
  insufficient_evidence: { glyph: "◌", label: "Insufficient evidence", text: "#B45309", bg: "#FEF7E6" },
  conflicting_evidence: { glyph: "⚡", label: "Conflicting evidence", text: "#B91C1C", bg: "#FEECEB" },
  tool_unavailable: { glyph: "◷", label: "Tool unavailable", text: "#B45309", bg: "#FEF7E6" },
  model_unavailable: { glyph: "▤", label: "Model unavailable — deterministic mode", text: "#475569", bg: "#F1F5F9" },
  deterministic_fallback: { glyph: "▤", label: "Deterministic fallback", text: "#475569", bg: "#F1F5F9" },
  policy_refusal: { glyph: "⛔", label: "Policy refusal", text: "#B91C1C", bg: "#FEECEB" },
  access_denied: { glyph: "🔒", label: "Access denied", text: "#B91C1C", bg: "#FEECEB" },
  stale_base_version: { glyph: "◷", label: "Stale base version", text: "#B45309", bg: "#FEF7E6" },
  recommendation_submitted: { glyph: "✓", label: "Recommendation submitted", text: "#047857", bg: "#ECFDF5" },
  human_review_required: { glyph: "◑", label: "Human review required", text: "#075985", bg: "#E0F2FE" },
};

/** Consent states (@aivo/iep-contracts ConsentState). */
export const CONSENT_STATE_META: Record<string, StateVisual> = {
  pending: { glyph: "◑", label: "Pending", text: "#B45309", bg: "#FEF7E6" },
  granted: { glyph: "✓", label: "Granted", text: "#047857", bg: "#ECFDF5" },
  declined: { glyph: "✕", label: "Declined", text: "#475569", bg: "#F1F5F9" },
  revoked: { glyph: "↺", label: "Revoked", text: "#B91C1C", bg: "#FEECEB" },
  expired: { glyph: "◷", label: "Expired", text: "#64748B", bg: "#F1F5F9" },
};

/** Notice delivery states (@aivo/iep-contracts DeliveryState). */
export const DELIVERY_STATE_META: Record<string, StateVisual> = {
  draft: { glyph: "◑", label: "Draft", text: "#475569", bg: "#F1F5F9" },
  issued: { glyph: "◑", label: "Issued", text: "#075985", bg: "#E0F2FE" },
  delivered: { glyph: "✓", label: "Delivered", text: "#047857", bg: "#ECFDF5" },
  viewed: { glyph: "✓", label: "Viewed", text: "#047857", bg: "#ECFDF5" },
  acknowledged: { glyph: "✓", label: "Acknowledged", text: "#047857", bg: "#ECFDF5" },
  delivery_failed: { glyph: "⚠", label: "Delivery failed", text: "#B91C1C", bg: "#FEECEB" },
};

/** Human-readable mode labels for the agent mode selector (staff modes only). */
export const AGENT_MODE_LABELS: Record<string, string> = {
  learner_summary: "Summarize learner",
  progress_review: "Review progress",
  missing_evidence_review: "Find missing evidence",
  iep_section_drafting: "Build IEP",
  goal_drafting: "Draft a goal",
  meeting_preparation: "Prepare meeting",
  parent_explanation: "Explain to family",
  progress_report_drafting: "Draft progress report",
  recommendation_review: "Review recommendation",
  amendment_drafting: "Draft amendment",
  pwn_drafting: "Draft PWN",
  compliance_check: "Review compliance",
  provider_implementation_summary: "Provider implementation summary",
  transition_planning: "Transition planning",
  migration_review: "Migration review",
};

export const REFUSAL_DECIDING_BODY_FALLBACK = "the IEP team at a properly convened meeting";
