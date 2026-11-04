/**
 * Whole-learner (P8 health & SEL) wire contract shared by the services and
 * the apps: the topic, consent-mode and grade-band vocabularies, the
 * district policy and parent-consent wire shapes, the typed error codes, and
 * the `placeholderCode` a withheld step carries.
 *
 * The full contract (routes, bodies, status codes, what is not live yet) is
 * docs/whole-learner/wire-contract.md. This module is data only: no I/O, no
 * dependencies, safe for React Native.
 */

/** Sensitive topics a district may offer and a parent consents to, one by one. */
export const WHOLE_LEARNER_TOPICS = [
  "feelings_checkin",
  "mental_health_literacy",
  "human_growth_puberty",
  "relationships_sexual_health",
  "substance_use",
  "personal_safety_abuse_prevention",
] as const;
export type WholeLearnerTopic = (typeof WHOLE_LEARNER_TOPICS)[number];

/** The topics a sensitive health-literacy card (VIG-LIT) may declare. */
export const WHOLE_LEARNER_LITERACY_TOPICS = [
  "mental_health_literacy",
  "human_growth_puberty",
  "relationships_sexual_health",
  "substance_use",
  "personal_safety_abuse_prevention",
] as const satisfies readonly WholeLearnerTopic[];
export type WholeLearnerLiteracyTopic = (typeof WHOLE_LEARNER_LITERACY_TOPICS)[number];

export function isWholeLearnerTopic(value: unknown): value is WholeLearnerTopic {
  return typeof value === "string" && (WHOLE_LEARNER_TOPICS as readonly string[]).includes(value);
}

/** Loosest → strictest. A district choice may only move right of its floor. */
export const WHOLE_LEARNER_CONSENT_MODES = [
  "notice_opt_out",
  "parent_opt_in_written",
  "parent_opt_in_separate",
  "not_permitted",
] as const;
export type WholeLearnerConsentMode = (typeof WHOLE_LEARNER_CONSENT_MODES)[number];

/** True when `mode` is at least as strict as `floor`. */
export function wholeLearnerModeAtLeastAsStrict(mode: WholeLearnerConsentMode, floor: WholeLearnerConsentMode): boolean {
  return WHOLE_LEARNER_CONSENT_MODES.indexOf(mode) >= WHOLE_LEARNER_CONSENT_MODES.indexOf(floor);
}

export const WHOLE_LEARNER_GRADE_BANDS = ["k2", "g35", "g68", "g912"] as const;
export type WholeLearnerGradeBand = (typeof WHOLE_LEARNER_GRADE_BANDS)[number];

export const WHOLE_LEARNER_POLICY_STATES = ["proposed", "active", "superseded", "revoked", "rejected"] as const;
export type WholeLearnerPolicyState = (typeof WHOLE_LEARNER_POLICY_STATES)[number];

export const WHOLE_LEARNER_CONSENT_STATES = [
  "granted",
  "not_granted",
  "included_unless_opted_out",
  "opted_out",
  "rights_transferred",
] as const;
export type WholeLearnerConsentState = (typeof WHOLE_LEARNER_CONSENT_STATES)[number];

/** The step-up scope every district policy write requires. */
export const WHOLE_LEARNER_POLICY_STEP_UP_SCOPE = "config:update" as const;

// ── District policy wire shapes (identity-svc /api/district/whole-learner/policy) ──

export interface WholeLearnerCitationWire {
  authority: string;
  citation: string;
  url?: string | null;
}

export interface WholeLearnerTopicFloorWire {
  topic: WholeLearnerTopic;
  allowed: boolean;
  gradeBands: WholeLearnerGradeBand[];
  consentMode: WholeLearnerConsentMode;
  noticeLeadDays: number;
  parentInspectionRequired: boolean;
  crisisProtocolRequired: boolean;
  citations: WholeLearnerCitationWire[];
}

export interface WholeLearnerTopicChoiceWire {
  topic: WholeLearnerTopic;
  enabled: boolean;
  gradeBands: WholeLearnerGradeBand[];
  consentMode: WholeLearnerConsentMode;
  noticeLeadDays: number;
}

export interface WholeLearnerCrisisProtocolWire {
  responderRole: string;
  hours: string;
  afterHoursFallback: string;
}

export interface WholeLearnerActorWire {
  id: string;
  name: string;
}

export interface WholeLearnerPolicyVersionWire {
  id: string;
  version: number;
  state: WholeLearnerPolicyState;
  topics: WholeLearnerTopicChoiceWire[];
  crisisProtocol: WholeLearnerCrisisProtocolWire | null;
  boardPolicyRef: string | null;
  proposedBy: WholeLearnerActorWire;
  proposedAt: string;
  decidedBy?: WholeLearnerActorWire | null;
  decidedAt?: string | null;
  effectiveFrom?: string | null;
}

export interface WholeLearnerPolicyPackWire {
  id: string;
  version: string;
  /** draft | legal_review | approved | scheduled | active | rolled_back | retired */
  state: string;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
}

export interface WholeLearnerPolicyViewWire {
  jurisdiction: { country: string; subdivision: string | null; label: string } | null;
  pack: WholeLearnerPolicyPackWire | null;
  floors: WholeLearnerTopicFloorWire[];
  active: WholeLearnerPolicyVersionWire | null;
  pending: WholeLearnerPolicyVersionWire | null;
  viewerId: string;
}

export interface WholeLearnerPolicyProposalInputWire {
  topics: WholeLearnerTopicChoiceWire[];
  crisisProtocol: WholeLearnerCrisisProtocolWire | null;
  boardPolicyRef: string;
  titleIvFunded: boolean;
  dpiaOnFile: boolean;
  attestation: true;
}

// ── Parent consent wire shapes (family-svc /api/family/learners/:id/whole-learner/consents) ──

export interface WholeLearnerTopicConsentWire {
  topic: WholeLearnerTopic;
  offered: boolean;
  consentMode: WholeLearnerConsentMode | null;
  state: WholeLearnerConsentState | null;
  /** District policy binding the decision is recorded against (sent back on write). */
  policyVersion: string | null;
  materialsHref: string | null;
}

export interface WholeLearnerConsentWriteWire {
  topic: WholeLearnerTopic;
  granted: boolean;
  policyVersion: string;
}

// ── Typed error codes ──────────────────────────────────────────────────────

export const WHOLE_LEARNER_POLICY_ERROR_CODES = [
  "STEP_UP_REQUIRED",
  "policy.district_admin_required",
  "policy.impersonation_refused",
  "policy.invalid_proposal",
  "policy.attestation_required",
  "policy.board_policy_required",
  "policy.approver_name_required",
  "policy.jurisdiction_unknown",
  "policy.pack_not_active",
  "policy.looser_than_floor",
  "policy.crisis_protocol_required",
  "policy.dpia_required",
  "policy.same_approver",
  "policy.version_conflict",
  "policy.proposal_not_found",
  "policy.no_active_version",
] as const;
export type WholeLearnerPolicyErrorCode = (typeof WHOLE_LEARNER_POLICY_ERROR_CODES)[number];

export const WHOLE_LEARNER_CONSENT_ERROR_CODES = [
  "consent.guardian_required",
  "consent.unknown_topic",
  "consent.invalid_body",
  "consent.not_required",
  "consent.rights_transferred",
  "consent.policy_version_stale",
  "consent.store_unavailable",
] as const;
export type WholeLearnerConsentErrorCode = (typeof WHOLE_LEARNER_CONSENT_ERROR_CODES)[number];

// ── Withheld-step placeholder ──────────────────────────────────────────────

/**
 * The typed code a withheld HAR-* / VIG-* step carries as `placeholderCode`
 * (the neutral "not available right now" card). The apps translate it.
 *
 * One neutral code on purpose: why a step is withheld (release flag,
 * district policy, parent consent) stays server-side — in the audit row and
 * the answer's reasonCode — so the learner-facing card never tells a child
 * what their district or their parent decided. New codes may be added; a
 * client that does not know one renders the neutral card.
 *
 * The English `title` / `prompt` on the same step are DEPRECATED: kept for
 * one release for clients older than `placeholderCode`, then removed.
 */
export const WHOLE_LEARNER_PLACEHOLDER_CODES = ["whole_learner.unavailable"] as const;
export type WholeLearnerPlaceholderCode = (typeof WHOLE_LEARNER_PLACEHOLDER_CODES)[number];

export function isWholeLearnerPlaceholderCode(value: unknown): value is WholeLearnerPlaceholderCode {
  return typeof value === "string" && (WHOLE_LEARNER_PLACEHOLDER_CODES as readonly string[]).includes(value);
}
