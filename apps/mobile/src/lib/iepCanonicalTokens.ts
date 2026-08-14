/**
 * Visual vocabulary for the mobile canonical IEP screens — ported verbatim
 * (same glyphs, labels, hexes) from apps/web/src/components/iep-canonical/
 * tokens.ts, the AA-audited token table in design_handoff_iep_agent
 * `03-agent-spec.md` "Provenance labels" / `04-components.md` "Token
 * mapping". Every entry is glyph + text + color; color never carries a
 * state alone (06-accessibility-localization.md "No color-only states").
 *
 * English-only, matching the web canonical components this ports
 * (VersionBanner.tsx, GoalProgress.tsx, ConsentControl.tsx, tokens.ts,
 * AgentResponseCard.tsx today have no useTranslations()/t() calls at all —
 * this brand-new plane is not localized on EITHER platform yet). Mobile
 * mirrors that real state rather than diverging into a mobile-only partial
 * translation; full localization of the canonical plane is a follow-up
 * that should land on web and mobile together, tracked alongside
 * 06-accessibility-localization.md's "All family/student surfaces translate
 * fully" requirement.
 */

export interface StateVisual {
  glyph: string;
  label: string;
  text: string;
  bg: string;
}

/** Answer-segment provenance labels (@aivo/iep-contracts ProvenanceLabel). */
export const PROVENANCE_META: Record<string, StateVisual> = {
  verified: { glyph: "✓", label: "Verified record", text: "#047857", bg: "#ECFDF5" },
  team: { glyph: "◆", label: "Team-entered", text: "#075985", bg: "#E0F2FE" },
  family: { glyph: "◆", label: "Family-entered", text: "#BE185D", bg: "#FDF2F8" },
  learner: { glyph: "◆", label: "Learner-entered", text: "#C2410C", bg: "#FFF7ED" },
  ai_summary: { glyph: "✦", label: "AI summary", text: "#7C3AED", bg: "#F3EEFE" },
  ai_proposal: { glyph: "✦", label: "AI proposal", text: "#7C3AED", bg: "#F3EEFE" },
};

/** A material segment (verified/team/family/learner) with zero citations — flagged, never silently trusted. */
export const UNCITED_WARNING: StateVisual = { glyph: "◌", label: "uncited — verify", text: "#B45309", bg: "#FEF7E6" };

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

export const MISSING_META: StateVisual = { glyph: "◌", label: "Missing evidence", text: "#B45309", bg: "#FEF7E6" };
export const CONFLICTING_META: StateVisual = { glyph: "⚡", label: "Conflicting evidence", text: "#B91C1C", bg: "#FEECEB" };

export const CONSENT_KIND_LABEL: Record<string, string> = {
  initial_evaluation: "Consent to initial evaluation",
  reevaluation: "Consent to reevaluation",
  initial_services: "Consent to initial services",
  amendment: "Consent to amendment",
  records_release: "Consent to release records",
  excusal: "Consent to member excusal",
  medicaid_billing: "Consent to Medicaid billing",
};

/** `{glyph} {label}` — the single string every Pill in the canonical screens renders, so glyph + text travel together as ONE accessible label (never color-only). */
export function visualText(meta: StateVisual): string {
  return `${meta.glyph} ${meta.label}`;
}

/**
 * 03-agent-spec.md client rule: a MATERIAL segment labeled verified/team/
 * family/learner with ZERO cites renders the "uncited — verify" warning
 * instead of its normal provenance pill. `ai_summary`/`ai_proposal` are
 * exempt (model output cites by construction or is itself the proposal).
 */
export function provenanceVisual(label: string, citeCount: number, material: boolean): StateVisual {
  const requiresCitation = material && (label === "verified" || label === "team" || label === "family" || label === "learner");
  if (requiresCitation && citeCount === 0) return UNCITED_WARNING;
  return PROVENANCE_META[label] ?? PROVENANCE_META.team;
}
