/**
 * Whole-learner (health & SEL) district policy — the shared vocabulary.
 *
 * Server-only. The web client (`apps/web/src/lib/api/whole-learner-policy.ts`)
 * encodes the same wire names; where the design doc
 * (`docs/redesign/whole-learner-district-policy.md`) and the client differ,
 * the client's names win. The client never computes a legal outcome: every
 * rule here is evaluated by a service, and every evaluation fails closed.
 *
 * Vocabulary copied, not imported: the pack states are the seven IEP
 * compliance-pack states (`packages/iep-contracts/src/vocabulary.ts`), copied
 * so identity-svc gains no iep-contracts dependency; the grade-band helper
 * mirrors `packages/learner-ui/src/presentation/safeUnknown.ts` for the same
 * reason (a server package must not import the learner UI).
 *
 * The release flag `AIVO_FEATURE_WHOLE_LEARNER_HEALTH_SEL` stays OFF; nothing
 * in this module reads or sets it.
 */

/** The six sensitive topics the parent screen and the district screen show (client order). */
export const WHOLE_LEARNER_SENSITIVE_TOPICS = [
  "feelings_checkin",
  "mental_health_literacy",
  "human_growth_puberty",
  "relationships_sexual_health",
  "substance_use",
  "personal_safety_abuse_prevention",
] as const;
export type WholeLearnerSensitiveTopic = (typeof WHOLE_LEARNER_SENSITIVE_TOPICS)[number];

/**
 * Every policy topic a pack rule may name: the six sensitive topics plus
 * `nutrition_general` (VIG-LIT `general`, today's behaviour — never gated
 * beyond the release flag, so it is not on the consent wire).
 */
export const WHOLE_LEARNER_TOPICS = [...WHOLE_LEARNER_SENSITIVE_TOPICS, "nutrition_general"] as const;
export type WholeLearnerTopic = (typeof WHOLE_LEARNER_TOPICS)[number];

/** Loosest → strictest. A district choice may only move right of its floor. */
export const WHOLE_LEARNER_CONSENT_MODES = [
  "notice_opt_out",
  "parent_opt_in_written",
  "parent_opt_in_separate",
  "not_permitted",
] as const;
export type WholeLearnerConsentMode = (typeof WHOLE_LEARNER_CONSENT_MODES)[number];

/** D1 (design §8.1): a present rule that names no consent mode means written opt-in. */
export const WHOLE_LEARNER_DEFAULT_CONSENT_MODE: WholeLearnerConsentMode = "parent_opt_in_written";

export const WHOLE_LEARNER_GRADE_BANDS = ["k2", "g35", "g68", "g912"] as const;
export type WholeLearnerGradeBand = (typeof WHOLE_LEARNER_GRADE_BANDS)[number];

/** District policy version states (client vocabulary: no `approved`, has `rejected`). */
export const WHOLE_LEARNER_POLICY_STATES = ["proposed", "active", "superseded", "revoked", "rejected"] as const;
export type WholeLearnerPolicyState = (typeof WHOLE_LEARNER_POLICY_STATES)[number];

/** Pack lifecycle — a copy of the seven IEP compliance-pack states. */
export const WHOLE_LEARNER_PACK_STATES = [
  "draft",
  "legal_review",
  "approved",
  "scheduled",
  "active",
  "rolled_back",
  "retired",
] as const;
export type WholeLearnerPackState = (typeof WHOLE_LEARNER_PACK_STATES)[number];

/** Pack layers in application order (least → most specific). `federal_baseline` is the national layer everywhere. */
export const WHOLE_LEARNER_PACK_LAYERS = ["federal_baseline", "state_required"] as const;
export type WholeLearnerPackLayer = (typeof WHOLE_LEARNER_PACK_LAYERS)[number];

export const WHOLE_LEARNER_SHARE_RECIPIENTS = ["parent_with_record_rights", "counselor", "case_manager"] as const;
export type WholeLearnerShareRecipient = (typeof WHOLE_LEARNER_SHARE_RECIPIENTS)[number];

/** The pack domain stored on `whole_learner_policy_packs.domain`. */
export const WHOLE_LEARNER_PACK_DOMAIN = "whole_learner";

/** `consents.consent_type` prefix; one ledger row type per topic. */
export const WHOLE_LEARNER_CONSENT_TYPE_PREFIX = "whole_learner.";

/** Consent-ledger `purpose` every whole-learner consent row carries. */
export const WHOLE_LEARNER_CONSENT_PURPOSE = "runtime-personalization";

export function wholeLearnerConsentType(topic: WholeLearnerTopic): string {
  return `${WHOLE_LEARNER_CONSENT_TYPE_PREFIX}${topic}`;
}

/** The topic a `whole_learner.<topic>` consent type names, or null for anything else. */
export function wholeLearnerTopicFromConsentType(consentType: string | null | undefined): WholeLearnerTopic | null {
  if (typeof consentType !== "string" || !consentType.startsWith(WHOLE_LEARNER_CONSENT_TYPE_PREFIX)) return null;
  const topic = consentType.slice(WHOLE_LEARNER_CONSENT_TYPE_PREFIX.length);
  return isWholeLearnerTopic(topic) ? topic : null;
}

export function isWholeLearnerTopic(value: unknown): value is WholeLearnerTopic {
  return typeof value === "string" && (WHOLE_LEARNER_TOPICS as readonly string[]).includes(value);
}

export function isWholeLearnerSensitiveTopic(value: unknown): value is WholeLearnerSensitiveTopic {
  return typeof value === "string" && (WHOLE_LEARNER_SENSITIVE_TOPICS as readonly string[]).includes(value);
}

export function isWholeLearnerConsentMode(value: unknown): value is WholeLearnerConsentMode {
  return typeof value === "string" && (WHOLE_LEARNER_CONSENT_MODES as readonly string[]).includes(value);
}

export function isWholeLearnerGradeBand(value: unknown): value is WholeLearnerGradeBand {
  return typeof value === "string" && (WHOLE_LEARNER_GRADE_BANDS as readonly string[]).includes(value);
}

export function isWholeLearnerPackState(value: unknown): value is WholeLearnerPackState {
  return typeof value === "string" && (WHOLE_LEARNER_PACK_STATES as readonly string[]).includes(value);
}

export function isWholeLearnerPackLayer(value: unknown): value is WholeLearnerPackLayer {
  return typeof value === "string" && (WHOLE_LEARNER_PACK_LAYERS as readonly string[]).includes(value);
}

export function isWholeLearnerShareRecipient(value: unknown): value is WholeLearnerShareRecipient {
  return typeof value === "string" && (WHOLE_LEARNER_SHARE_RECIPIENTS as readonly string[]).includes(value);
}

/** True when `mode` is at least as strict as `floor` (same function as the client). */
export function atLeastAsStrict(mode: WholeLearnerConsentMode, floor: WholeLearnerConsentMode): boolean {
  return WHOLE_LEARNER_CONSENT_MODES.indexOf(mode) >= WHOLE_LEARNER_CONSENT_MODES.indexOf(floor);
}

/** The stricter of two modes. */
export function strictestConsentMode(a: WholeLearnerConsentMode, b: WholeLearnerConsentMode): WholeLearnerConsentMode {
  return atLeastAsStrict(a, b) ? a : b;
}

/** Explicit parent (or, after rights transfer, student) consent is required before anything is served. */
export function isOptInConsentMode(mode: WholeLearnerConsentMode): boolean {
  return mode === "parent_opt_in_written" || mode === "parent_opt_in_separate";
}

// ── Rule and wire shapes ────────────────────────────────────────────────────

export interface WholeLearnerCitation {
  authority: string;
  citation: string;
  url?: string | null;
}

/**
 * One pack rule for one topic — design §3 verbatim. `consentMode` is
 * optional only because D1 defaults a silent rule to written opt-in; every
 * shipped pack names it. `analyticsAllowed` is the literal `false`: sensitive
 * answers are never used for analytics or training (COPPA / policy).
 */
export interface WholeLearnerTopicRule {
  ruleId: string;
  layer: WholeLearnerPackLayer;
  topic: WholeLearnerTopic;
  /** Floor: where the topic may be offered at all. */
  allowed: boolean;
  gradeBands: WholeLearnerGradeBand[];
  consentMode?: WholeLearnerConsentMode;
  noticeLeadDays: number;
  annualNoticeRequired: boolean;
  parentInspectionRequired: boolean;
  /** 18 (US), country-specific elsewhere. */
  rightsTransferAge: number;
  /** GDPR Art. 8 etc.; COPPA's under-13 threshold in the US. */
  digitalConsentAge?: number;
  shareRecipients: WholeLearnerShareRecipient[];
  crisisProtocolRequired: boolean;
  dpiaRequired: boolean;
  retentionMaxDays: number;
  analyticsAllowed: false;
  citations: WholeLearnerCitation[];
  severity: "blocking";
}

/** The legal floor for one sensitive topic as the district screen receives it (client wire shape). */
export interface WholeLearnerTopicFloor {
  topic: WholeLearnerSensitiveTopic;
  allowed: boolean;
  gradeBands: WholeLearnerGradeBand[];
  consentMode: WholeLearnerConsentMode;
  noticeLeadDays: number;
  parentInspectionRequired: boolean;
  crisisProtocolRequired: boolean;
  citations: WholeLearnerCitation[];
}

/** The district's choice for one sensitive topic (client wire shape). */
export interface WholeLearnerTopicChoice {
  topic: WholeLearnerSensitiveTopic;
  enabled: boolean;
  gradeBands: WholeLearnerGradeBand[];
  consentMode: WholeLearnerConsentMode;
  noticeLeadDays: number;
}

export interface WholeLearnerCrisisProtocol {
  responderRole: string;
  hours: string;
  afterHoursFallback: string;
}

/** The district admin's proposal body (client wire shape). Activation is immediate at approval: no effective date. */
export interface WholeLearnerPolicyProposalInput {
  topics: WholeLearnerTopicChoice[];
  crisisProtocol: WholeLearnerCrisisProtocol | null;
  boardPolicyRef: string;
  titleIvFunded: boolean;
  dpiaOnFile: boolean;
  attestation: true;
}

/** Parent-facing consent state for one topic (client vocabulary). */
export const WHOLE_LEARNER_CONSENT_STATES = [
  "granted",
  "not_granted",
  "included_unless_opted_out",
  "opted_out",
  "rights_transferred",
] as const;
export type WholeLearnerConsentState = (typeof WHOLE_LEARNER_CONSENT_STATES)[number];

/** The legal-review record a pack carries once counsel signs it (copied shape from the IEP pack approve route). */
export interface WholeLearnerPackLegalReview {
  approverName: string;
  approverRole: string;
  approvedAt: string;
  sourceDocuments: string[];
  limitations?: string | null;
  effectiveStart?: string | null;
  effectiveEnd?: string | null;
}

// ── Lesson-step → topic mapping ────────────────────────────────────────────

/** Feelings check-ins: Harmony and Vigor check-in schemas are possible PPRA instruments. */
export const WHOLE_LEARNER_FEELINGS_CHECKIN_SCHEMAS = ["HAR-CHECK@v1", "VIG-FEEL@v1"] as const;
/** Health-literacy cards carry their policy topic in `payload.policyTopic` (sensitive) or are `nutrition_general`. */
export const WHOLE_LEARNER_LITERACY_SCHEMA = "VIG-LIT@v1";

/** The lesson-shell schemas that can carry each topic (the parent "materials" view and the resolver share it). */
export const WHOLE_LEARNER_TOPIC_SCHEMAS: Readonly<Record<WholeLearnerTopic, readonly string[]>> = {
  feelings_checkin: WHOLE_LEARNER_FEELINGS_CHECKIN_SCHEMAS,
  mental_health_literacy: [WHOLE_LEARNER_LITERACY_SCHEMA],
  human_growth_puberty: [WHOLE_LEARNER_LITERACY_SCHEMA],
  relationships_sexual_health: [WHOLE_LEARNER_LITERACY_SCHEMA],
  substance_use: [WHOLE_LEARNER_LITERACY_SCHEMA],
  personal_safety_abuse_prevention: [WHOLE_LEARNER_LITERACY_SCHEMA],
  nutrition_general: [WHOLE_LEARNER_LITERACY_SCHEMA],
};

/** A sensitive literacy card with no known `policyTopic`: withheld, never guessed. */
export const WHOLE_LEARNER_TOPIC_UNKNOWN = "topic_unknown";
export type WholeLearnerTopicUnknown = typeof WHOLE_LEARNER_TOPIC_UNKNOWN;

/**
 * The policy topic a lesson step belongs to:
 *   - `HAR-CHECK@v1` / `VIG-FEEL@v1` → `feelings_checkin`;
 *   - `VIG-LIT@v1` with `sensitivity: "general"` → `nutrition_general`;
 *   - any other `VIG-LIT@v1` (sensitive, or a missing sensitivity — never the
 *     other way) → its `payload.policyTopic` when that is a sensitive topic,
 *     else `topic_unknown` (fail closed);
 *   - every other schema → null (not policy-gated; the release flag alone).
 */
export function wholeLearnerTopicForStep(
  schema: string | null | undefined,
  payload: Record<string, unknown> | null | undefined,
): WholeLearnerTopic | WholeLearnerTopicUnknown | null {
  if (!schema) return null;
  if ((WHOLE_LEARNER_FEELINGS_CHECKIN_SCHEMAS as readonly string[]).includes(schema)) return "feelings_checkin";
  if (schema !== WHOLE_LEARNER_LITERACY_SCHEMA) return null;
  if (payload?.sensitivity === "general") return "nutrition_general";
  const policyTopic = payload?.policyTopic;
  return isWholeLearnerSensitiveTopic(policyTopic) ? policyTopic : WHOLE_LEARNER_TOPIC_UNKNOWN;
}

/**
 * The policy grade band for a learner's `gradeLevel` (learners.grade_level):
 * the same buckets as learner-ui's `ageBandFromGrade`, with its `prek2`
 * named `k2` as the client vocabulary has it. Unknown or missing → null, and
 * a null band is withheld by the resolver (never defaulted).
 */
export function gradeBandForGradeLevel(gradeLevel: string | number | null | undefined): WholeLearnerGradeBand | null {
  const normalized = typeof gradeLevel === "number" ? String(gradeLevel) : (gradeLevel ?? "").trim().toUpperCase();
  switch (normalized) {
    case "PRE_K":
    case "K":
    case "1":
    case "2":
      return "k2";
    case "3":
    case "4":
    case "5":
      return "g35";
    case "6":
    case "7":
    case "8":
      return "g68";
    case "9":
    case "10":
    case "11":
    case "12":
    case "ADULT":
      return "g912";
    default:
      return null;
  }
}
