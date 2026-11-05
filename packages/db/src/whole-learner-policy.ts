/**
 * SEC-4 — the server half of the whole-learner (P8 health & SEL) policy:
 * the vocabulary, the district-settings value identity-svc writes on an
 * approved policy version, and the pure rules identity-svc (bindings),
 * family-svc (consent view) and learning-svc (serve gate) share, so the
 * three services can never disagree about what a consent binds to.
 *
 * The apps' copy of the vocabulary and the wire shapes is
 * `@aivo/lesson-shell` (whole-learner/contract.ts); learning-svc's tests
 * assert the two lists are identical. Wire contract:
 * docs/whole-learner/wire-contract.md.
 */

export const WHOLE_LEARNER_SENSITIVE_TOPICS = [
  "feelings_checkin",
  "mental_health_literacy",
  "human_growth_puberty",
  "relationships_sexual_health",
  "substance_use",
  "personal_safety_abuse_prevention",
] as const;
export type WholeLearnerSensitiveTopic = (typeof WHOLE_LEARNER_SENSITIVE_TOPICS)[number];

export const WHOLE_LEARNER_POLICY_CONSENT_MODES = [
  "notice_opt_out",
  "parent_opt_in_written",
  "parent_opt_in_separate",
  "not_permitted",
] as const;
export type WholeLearnerPolicyConsentMode = (typeof WHOLE_LEARNER_POLICY_CONSENT_MODES)[number];

export const WHOLE_LEARNER_POLICY_GRADE_BANDS = ["k2", "g35", "g68", "g912"] as const;
export type WholeLearnerPolicyGradeBand = (typeof WHOLE_LEARNER_POLICY_GRADE_BANDS)[number];

/** `district_settings.feature_overrides` key — written ONLY by the dedicated policy routes. */
export const WHOLE_LEARNER_SETTING_KEY = "wholeLearnerSensitiveContent" as const;

/** Canonical consent ledger (`consents`) type prefix; family-svc is the only writer. */
export const WHOLE_LEARNER_CONSENT_TYPE_PREFIX = "whole_learner." as const;

/** The `consents.method` family-svc stamps on every whole-learner decision. */
export const WHOLE_LEARNER_CONSENT_METHOD = "family_whole_learner_consent" as const;

/** Age at which PPRA/FERPA rights transfer to the student (US default). */
export const WHOLE_LEARNER_RIGHTS_TRANSFER_AGE = 18;

export function isWholeLearnerSensitiveTopic(value: unknown): value is WholeLearnerSensitiveTopic {
  return typeof value === "string" && (WHOLE_LEARNER_SENSITIVE_TOPICS as readonly string[]).includes(value);
}

export function isWholeLearnerConsentMode(value: unknown): value is WholeLearnerPolicyConsentMode {
  return typeof value === "string" && (WHOLE_LEARNER_POLICY_CONSENT_MODES as readonly string[]).includes(value);
}

export function isWholeLearnerGradeBand(value: unknown): value is WholeLearnerPolicyGradeBand {
  return typeof value === "string" && (WHOLE_LEARNER_POLICY_GRADE_BANDS as readonly string[]).includes(value);
}

export function wholeLearnerConsentType(topic: WholeLearnerSensitiveTopic): string {
  return `${WHOLE_LEARNER_CONSENT_TYPE_PREFIX}${topic}`;
}

/** True when `mode` is at least as strict as `floor` (loosest → strictest order). */
export function consentModeAtLeastAsStrict(mode: WholeLearnerPolicyConsentMode, floor: WholeLearnerPolicyConsentMode): boolean {
  return WHOLE_LEARNER_POLICY_CONSENT_MODES.indexOf(mode) >= WHOLE_LEARNER_POLICY_CONSENT_MODES.indexOf(floor);
}

/**
 * The grade band of an enrolled grade ("K", "k", "0"–"12", "Grade 3",
 * "3rd"). Null when the grade cannot be read — a learner whose band is
 * unknown is never offered a band-restricted topic.
 */
export function wholeLearnerGradeBandFor(gradeLevel: unknown): WholeLearnerPolicyGradeBand | null {
  if (typeof gradeLevel !== "string" && typeof gradeLevel !== "number") return null;
  const raw = String(gradeLevel).trim().toLowerCase();
  if (!raw) return null;
  if (raw === "k" || raw === "kindergarten" || raw === "kg") return "k2";
  const m = /(\d{1,2})/.exec(raw);
  if (!m) return null;
  const n = Number(m[1]);
  if (!Number.isInteger(n) || n < 0 || n > 12) return null;
  if (n <= 2) return "k2";
  if (n <= 5) return "g35";
  if (n <= 8) return "g68";
  return "g912";
}

/** True once the learner has reached the rights-transfer age. An unknown birth date is not a transfer. */
export function wholeLearnerRightsTransferred(dateOfBirth: unknown, now: Date = new Date()): boolean {
  if (dateOfBirth == null) return false;
  const dob = dateOfBirth instanceof Date ? dateOfBirth : new Date(String(dateOfBirth));
  if (Number.isNaN(dob.getTime())) return false;
  const threshold = new Date(dob.getTime());
  threshold.setUTCFullYear(threshold.getUTCFullYear() + WHOLE_LEARNER_RIGHTS_TRANSFER_AGE);
  return now.getTime() >= threshold.getTime();
}

export interface WholeLearnerTopicChoice {
  topic: WholeLearnerSensitiveTopic;
  enabled: boolean;
  gradeBands: WholeLearnerPolicyGradeBand[];
  consentMode: WholeLearnerPolicyConsentMode;
  noticeLeadDays: number;
}

/** One topic in the district-settings value: the approved terms plus the consent binding. */
export interface WholeLearnerSettingTopic extends Omit<WholeLearnerTopicChoice, "topic"> {
  /** Policy version id whose terms a parent consent for this topic must name. */
  binding: string;
}

/**
 * `feature_overrides.wholeLearnerSensitiveContent` as identity-svc writes it
 * on approval / revocation. Only this exact shape approves anything; the
 * retired `{ approved: true }` boolean (no policyId, no topics) reads as NOT
 * approved.
 */
export interface WholeLearnerSetting {
  approved: boolean;
  version: number;
  policyId: string;
  topics: Partial<Record<WholeLearnerSensitiveTopic, WholeLearnerSettingTopic>>;
  crisisProtocolOnFile: boolean;
  decidedAt: string;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function parseTopic(raw: unknown): WholeLearnerSettingTopic | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  if (o.enabled !== true && o.enabled !== false) return null;
  if (!isWholeLearnerConsentMode(o.consentMode)) return null;
  if (!Array.isArray(o.gradeBands) || !o.gradeBands.every(isWholeLearnerGradeBand)) return null;
  if (typeof o.binding !== "string" || !UUID_RE.test(o.binding)) return null;
  const lead = typeof o.noticeLeadDays === "number" && Number.isInteger(o.noticeLeadDays) && o.noticeLeadDays >= 0 ? o.noticeLeadDays : 0;
  return {
    enabled: o.enabled,
    gradeBands: [...(o.gradeBands as WholeLearnerPolicyGradeBand[])],
    consentMode: o.consentMode,
    noticeLeadDays: lead,
    binding: o.binding,
  };
}

/**
 * Parse the setting out of a `feature_overrides` object. Anything that is
 * not the exact written shape (absent, malformed, the retired boolean, a
 * string "true") is null — never a thrown error, never a silent approval.
 */
export function parseWholeLearnerSetting(featureOverrides: unknown): WholeLearnerSetting | null {
  if (!featureOverrides || typeof featureOverrides !== "object" || Array.isArray(featureOverrides)) return null;
  const raw = (featureOverrides as Record<string, unknown>)[WHOLE_LEARNER_SETTING_KEY];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  if (o.approved !== true && o.approved !== false) return null;
  if (typeof o.version !== "number" || !Number.isInteger(o.version) || o.version < 1) return null;
  if (typeof o.policyId !== "string" || !UUID_RE.test(o.policyId)) return null;
  if (!o.topics || typeof o.topics !== "object" || Array.isArray(o.topics)) return null;
  const topics: Partial<Record<WholeLearnerSensitiveTopic, WholeLearnerSettingTopic>> = {};
  for (const [key, value] of Object.entries(o.topics as Record<string, unknown>)) {
    if (!isWholeLearnerSensitiveTopic(key)) continue;
    const parsed = parseTopic(value);
    if (parsed) topics[key] = parsed;
  }
  return {
    approved: o.approved,
    version: o.version,
    policyId: o.policyId,
    topics,
    crisisProtocolOnFile: o.crisisProtocolOnFile === true,
    decidedAt: typeof o.decidedAt === "string" ? o.decidedAt : "",
  };
}

/** The approved, enabled terms for `topic`, or null when the district does not offer it. */
export function enabledSettingTopic(
  setting: WholeLearnerSetting | null,
  topic: WholeLearnerSensitiveTopic,
): WholeLearnerSettingTopic | null {
  if (!setting || setting.approved !== true) return null;
  const t = setting.topics[topic];
  if (!t || t.enabled !== true || t.consentMode === "not_permitted") return null;
  return t;
}

/** Whether the district's approved policy offers `topic` to a learner in `band`. */
export function topicOfferedFor(
  setting: WholeLearnerSetting | null,
  topic: WholeLearnerSensitiveTopic,
  band: WholeLearnerPolicyGradeBand | null,
): WholeLearnerSettingTopic | null {
  const t = enabledSettingTopic(setting, topic);
  if (!t || !band || !t.gradeBands.includes(band)) return null;
  return t;
}

function sameTerms(a: WholeLearnerTopicChoice | undefined, b: WholeLearnerTopicChoice | undefined): boolean {
  if (!a || !b) return false;
  if (a.enabled !== b.enabled || a.consentMode !== b.consentMode || a.noticeLeadDays !== b.noticeLeadDays) return false;
  const ga = [...a.gradeBands].sort();
  const gb = [...b.gradeBands].sort();
  return ga.length === gb.length && ga.every((g, i) => g === gb[i]);
}

/**
 * Consent bindings for a version being activated. A topic whose terms are
 * unchanged from the previously active version keeps that version's
 * binding, so parents are not asked again; any change (enabled, consent
 * mode, grade bands, notice) — or a topic with no previous binding — binds
 * to the new version, which invalidates every older consent for it.
 */
export function computeTopicBindings(
  previous: { topics: WholeLearnerTopicChoice[]; topicBindings: Record<string, string> } | null,
  next: { id: string; topics: WholeLearnerTopicChoice[] },
): Record<WholeLearnerSensitiveTopic, string> {
  const out = {} as Record<WholeLearnerSensitiveTopic, string>;
  for (const choice of next.topics) {
    const before = previous?.topics.find((t) => t.topic === choice.topic);
    const kept = previous?.topicBindings?.[choice.topic];
    out[choice.topic] = before && kept && UUID_RE.test(kept) && sameTerms(before, choice) ? kept : next.id;
  }
  return out;
}

/** The district-settings value for an approved version. */
export function buildWholeLearnerSetting(input: {
  policyId: string;
  version: number;
  topics: WholeLearnerTopicChoice[];
  bindings: Record<string, string>;
  crisisProtocolOnFile: boolean;
  decidedAt: Date;
}): WholeLearnerSetting {
  const topics: Partial<Record<WholeLearnerSensitiveTopic, WholeLearnerSettingTopic>> = {};
  for (const c of input.topics) {
    topics[c.topic] = {
      enabled: c.enabled,
      gradeBands: [...c.gradeBands],
      consentMode: c.consentMode,
      noticeLeadDays: c.noticeLeadDays,
      binding: input.bindings[c.topic] ?? input.policyId,
    };
  }
  return {
    approved: input.topics.some((c) => c.enabled && c.consentMode !== "not_permitted"),
    version: input.version,
    policyId: input.policyId,
    topics,
    crisisProtocolOnFile: input.crisisProtocolOnFile,
    decidedAt: input.decidedAt.toISOString(),
  };
}

/** The district-settings value after a revocation: nothing approved, nothing bound. */
export function revokedWholeLearnerSetting(input: { policyId: string; version: number; decidedAt: Date }): WholeLearnerSetting {
  return {
    approved: false,
    version: input.version,
    policyId: input.policyId,
    topics: {},
    crisisProtocolOnFile: false,
    decidedAt: input.decidedAt.toISOString(),
  };
}
