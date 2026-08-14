/**
 * Visual vocabulary for the mobile canonical IEP screens — ported verbatim
 * (same glyphs, labels, colours — expressed as @aivo/design-tokens `C.*`
 * roles that resolve to the identical hexes) from apps/web/src/components/iep-canonical/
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

import { C } from "@mobile/theme";

export interface StateVisual {
  glyph: string;
  label: string;
  text: string;
  bg: string;
}

/** Answer-segment provenance labels (@aivo/iep-contracts ProvenanceLabel). */
export const PROVENANCE_META: Record<string, StateVisual> = {
  verified: { glyph: "✓", label: "Verified record", text: C.successInkDeep, bg: C.successWash },
  team: { glyph: "◆", label: "Team-entered", text: C.infoInkSky, bg: C.infoWashSky },
  family: { glyph: "◆", label: "Family-entered", text: C.dangerInkPink, bg: C.dangerWashPink },
  learner: { glyph: "◆", label: "Learner-entered", text: C.warnInkOrange, bg: C.warnWashPeach },
  ai_summary: { glyph: "✦", label: "AI summary", text: C.primary, bg: C.primaryWash },
  ai_proposal: { glyph: "✦", label: "AI proposal", text: C.primary, bg: C.primaryWash },
};

/** A material segment (verified/team/family/learner) with zero citations — flagged, never silently trusted. */
export const UNCITED_WARNING: StateVisual = { glyph: "◌", label: "uncited — verify", text: C.warnInk, bg: C.warnWash };

/** Version-banner chrome — CURRENT ACTIVE never renders on a draft, a historical version always names its successor. */
export const VERSION_BANNER_META: Record<string, StateVisual> = {
  active: { glyph: "●", label: "CURRENT ACTIVE", text: C.primary, bg: C.primaryWash },
  draft: { glyph: "◑", label: "DRAFT AMENDMENT", text: C.warnInk, bg: C.warnWash },
  historical: { glyph: "▣", label: "HISTORICAL", text: C.slateInkMid, bg: C.slateBorderSoft },
  superseded: { glyph: "▣", label: "SUPERSEDED", text: C.slateInkMid, bg: C.slateBorderSoft },
  voided: { glyph: "▣", label: "VOIDED", text: C.slateInkMid, bg: C.slateBorderSoft },
};

/** Worded goal-progress statuses (@aivo/iep-contracts GoalProgressStatus) — never a bare number. */
export const GOAL_PROGRESS_META: Record<string, StateVisual> = {
  insufficient_data: { glyph: "◌", label: "Insufficient data", text: C.warnInk, bg: C.warnWash },
  on_track: { glyph: "✓", label: "On track", text: C.successInkDeep, bg: C.successWash },
  accelerating: { glyph: "✓", label: "Accelerating", text: C.successInkDeep, bg: C.successWash },
  monitor: { glyph: "◑", label: "Monitor", text: C.warnInk, bg: C.warnWash },
  below_expected: { glyph: "⚠", label: "Below expected", text: C.dangerInkDeep, bg: C.dangerWashWarm },
  regressing: { glyph: "⚠", label: "Regressing", text: C.dangerInkDeep, bg: C.dangerWashWarm },
  mastered: { glyph: "✓", label: "Mastered", text: C.successInkDeep, bg: C.successWash },
  maintaining: { glyph: "✓", label: "Maintaining", text: C.successInkDeep, bg: C.successWash },
  access_barrier: { glyph: "⚠", label: "Access barrier", text: C.dangerInkDeep, bg: C.dangerWashWarm },
  measurement_plan_invalid: { glyph: "◌", label: "Measurement plan invalid", text: C.warnInk, bg: C.warnWash },
};

/** Agent turn states (03-agent-spec.md "Action & state matrix"). */
export const AGENT_STATE_META: Record<string, StateVisual> = {
  preparing: { glyph: "◔", label: "Preparing", text: C.slateInkMid, bg: C.slateBorderSoft },
  retrieving_evidence: { glyph: "◔", label: "Retrieving evidence", text: C.slateInkMid, bg: C.slateBorderSoft },
  done: { glyph: "✓", label: "Done", text: C.successInkDeep, bg: C.successWash },
  insufficient_evidence: { glyph: "◌", label: "Insufficient evidence", text: C.warnInk, bg: C.warnWash },
  conflicting_evidence: { glyph: "⚡", label: "Conflicting evidence", text: C.dangerInkDeep, bg: C.dangerWashWarm },
  tool_unavailable: { glyph: "◷", label: "Tool unavailable", text: C.warnInk, bg: C.warnWash },
  model_unavailable: { glyph: "▤", label: "Model unavailable — deterministic mode", text: C.slateInkMid, bg: C.slateBorderSoft },
  deterministic_fallback: { glyph: "▤", label: "Deterministic fallback", text: C.slateInkMid, bg: C.slateBorderSoft },
  policy_refusal: { glyph: "⛔", label: "Policy refusal", text: C.dangerInkDeep, bg: C.dangerWashWarm },
  access_denied: { glyph: "🔒", label: "Access denied", text: C.dangerInkDeep, bg: C.dangerWashWarm },
  stale_base_version: { glyph: "◷", label: "Stale base version", text: C.warnInk, bg: C.warnWash },
  recommendation_submitted: { glyph: "✓", label: "Recommendation submitted", text: C.successInkDeep, bg: C.successWash },
  human_review_required: { glyph: "◑", label: "Human review required", text: C.infoInkSky, bg: C.infoWashSky },
};

/** Consent states (@aivo/iep-contracts ConsentState). */
export const CONSENT_STATE_META: Record<string, StateVisual> = {
  pending: { glyph: "◑", label: "Pending", text: C.warnInk, bg: C.warnWash },
  granted: { glyph: "✓", label: "Granted", text: C.successInkDeep, bg: C.successWash },
  declined: { glyph: "✕", label: "Declined", text: C.slateInkMid, bg: C.slateBorderSoft },
  revoked: { glyph: "↺", label: "Revoked", text: C.dangerInkDeep, bg: C.dangerWashWarm },
  expired: { glyph: "◷", label: "Expired", text: C.slateMuted, bg: C.slateBorderSoft },
};

/** Notice delivery states (@aivo/iep-contracts DeliveryState). */
export const DELIVERY_STATE_META: Record<string, StateVisual> = {
  draft: { glyph: "◑", label: "Draft", text: C.slateInkMid, bg: C.slateBorderSoft },
  issued: { glyph: "◑", label: "Issued", text: C.infoInkSky, bg: C.infoWashSky },
  delivered: { glyph: "✓", label: "Delivered", text: C.successInkDeep, bg: C.successWash },
  viewed: { glyph: "✓", label: "Viewed", text: C.successInkDeep, bg: C.successWash },
  acknowledged: { glyph: "✓", label: "Acknowledged", text: C.successInkDeep, bg: C.successWash },
  delivery_failed: { glyph: "⚠", label: "Delivery failed", text: C.dangerInkDeep, bg: C.dangerWashWarm },
};

export const MISSING_META: StateVisual = { glyph: "◌", label: "Missing evidence", text: C.warnInk, bg: C.warnWash };
export const CONFLICTING_META: StateVisual = { glyph: "⚡", label: "Conflicting evidence", text: C.dangerInkDeep, bg: C.dangerWashWarm };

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
