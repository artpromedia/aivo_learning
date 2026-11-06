/**
 * Virtual Brain Control Center — the pure decision layer behind the mobile
 * ParentBrainProfile screen (design AIVO-TR-004; the mobile twin of the web
 * /parent/learners/[learnerId]/brain-profile page).
 *
 * No React, no native imports, no path aliases: every input is a plain value,
 * so the whole layer is unit-tested under plain `node --test`
 * (src/__tests__/brain-profile-control.test.ts) exactly like the assessment
 * submit gate.
 *
 * Truthfulness invariants encoded here:
 *  - the correctable field list is CLOSED. It mirrors the web page's rendered
 *    rows and family-svc's server-side allowlist
 *    (services/family-svc/src/routes/brain-corrections.ts CORRECTABLE_FIELDS)
 *    verbatim — neither list is exported from a shared lib, so this mirror is
 *    pinned by tests against both sources. No field is ever invented here.
 *  - a submitted correction is a REVIEW REQUEST: "recorded" only means the
 *    server appended the review row (status under_review). It NEVER means the
 *    profile value changed.
 *  - a correction whose write never reached the server is OFFLINE — queued in
 *    the durable BrainCorrectionOutbox and shown as device-pending, never as
 *    "under review" (the server has not seen it) and never as the new value.
 *  - receipt/label helpers map only the closed enums of the shared
 *    AdaptationExplanation contract; an unknown value yields null so the UI
 *    renders nothing rather than a fabricated label.
 */

/** The `error` member of the shared Result envelope (lib/contracts/types). */
export interface ApiErrorShape {
  code: string;
  message: string;
  ref?: string;
  details?: Record<string, unknown>;
}

/** Structural mirror of the shared Result<T> envelope. */
export interface ResultShape<T> {
  status: "loading" | "error" | "success";
  data?: T;
  error?: ApiErrorShape;
}

/**
 * Closed list of parent-correctable profile field paths — the exact rows the
 * web brain-profile page renders and the exact set family-svc accepts
 * (a POST naming any other path is rejected with 400 server-side).
 */
export const CORRECTABLE_FIELDS = [
  "sensory.pattern",
  "sensory.sensitivities",
  "attention.focusWindowMin",
  "attention.breakStyle",
  "attention.movementHelps",
  "comfort.reading",
  "comfort.math",
  "modalities",
  "supports",
  "motivators",
  "tutorPersona",
] as const;

export type CorrectableFieldPath = (typeof CORRECTABLE_FIELDS)[number];

/**
 * i18n label key (namespace parent.learnerProfile.brain — the SAME catalog
 * entries the web page passes to each BrainCorrectableField) per field path.
 */
export const CORRECTABLE_FIELD_LABEL_KEYS: Record<CorrectableFieldPath, string> = {
  "sensory.pattern": "pattern",
  "sensory.sensitivities": "sensitivities",
  "attention.focusWindowMin": "focusWindow",
  "attention.breakStyle": "breaks",
  "attention.movementHelps": "movementHelps",
  "comfort.reading": "reading",
  "comfort.math": "math",
  modalities: "modalities",
  supports: "supportDefaults",
  motivators: "motivation",
  tutorPersona: "tutorStyle",
};

export function isCorrectableField(path: string): path is CorrectableFieldPath {
  return (CORRECTABLE_FIELDS as readonly string[]).includes(path);
}

/**
 * The decision-source id (lib/brain-clone profileToDecisions) whose provenance
 * backs each correctable field — the SAME pairing the web page's isInference()
 * lookup uses, so a field is labeled "AIVO inference" under identical rules on
 * both platforms. Fields with no decision on file map to null and are never
 * labeled either way.
 */
export const FIELD_DECISION_IDS: Record<CorrectableFieldPath, string | null> = {
  "sensory.pattern": "sensory_profile",
  "sensory.sensitivities": "sensory_profile",
  "attention.focusWindowMin": "attention_pacing",
  "attention.breakStyle": "attention_pacing",
  "attention.movementHelps": "attention_pacing",
  "comfort.reading": "start_reading",
  "comfort.math": "start_math",
  modalities: null,
  supports: null,
  motivators: "motivation",
  tutorPersona: "tutor_persona",
};

// ---------------------------------------------------------------------------
// Correction submit classification
// ---------------------------------------------------------------------------

/** The shared wire transport maps a thrown fetch (offline / DNS) to this code. */
export const UNREACHABLE_CODE = "SERVICE_UNREACHABLE";

export type CorrectionSubmitOutcome =
  /** The server appended the review row — render it as UNDER REVIEW on its
   *  field. Never as the new value: the governed profile is untouched. */
  | { kind: "recorded" }
  /** The write never reached the server — queue a durable retry and show the
   *  correction as device-pending ("will sync"), never as under review. */
  | { kind: "offline" }
  /** Any other failure (including family-svc unconfigured, where queueing
   *  would promise a delivery nobody can make) — honest error + retry. */
  | { kind: "failed" };

export function classifyCorrectionSubmit(res: ResultShape<unknown>): CorrectionSubmitOutcome {
  if (res.status === "success" && res.data) return { kind: "recorded" };
  const code = res.status === "error" ? res.error?.code : undefined;
  if (code === UNREACHABLE_CODE) return { kind: "offline" };
  return { kind: "failed" };
}

// ---------------------------------------------------------------------------
// Adaptation receipt (shared AdaptationExplanation contract) label helpers
// ---------------------------------------------------------------------------

/** Closed confidence labels → parent.adaptationExplainability catalog keys. */
const CONFIDENCE_KEYS: Record<string, string> = {
  high_confidence: "receiptConfidence_high_confidence",
  early_signal: "receiptConfidence_early_signal",
  needs_more_evidence: "receiptConfidence_needs_more_evidence",
};

/** Closed freshness labels → parent.adaptationExplainability catalog keys. */
const FRESHNESS_KEYS: Record<string, string> = {
  fresh: "receiptFreshness_fresh",
  aging: "receiptFreshness_aging",
  insufficient: "receiptFreshness_insufficient",
};

/** Catalog key for a confidence value, or null for anything off-contract. */
export function confidenceLabelKey(confidence: string): string | null {
  return CONFIDENCE_KEYS[confidence] ?? null;
}

/** Catalog key for a freshness value, or null for anything off-contract. */
export function freshnessLabelKey(freshness: string): string | null {
  return FRESHNESS_KEYS[freshness] ?? null;
}

/** Minimal structural view of an adaptation-explainability event. */
export interface ExplainabilityEventLike {
  lessonSessionId: string | null;
}

/**
 * The most recent session that recorded an adaptation decision (events arrive
 * newest first from the wire). Null when none did — the receipt then renders
 * nothing, never a guess.
 */
export function latestExplainabilitySessionId(events: ExplainabilityEventLike[]): string | null {
  return events.find((e) => e.lessonSessionId)?.lessonSessionId ?? null;
}

// ---------------------------------------------------------------------------
// Progress-to-grade-level subject labels (independent vs supported mastery)
// ---------------------------------------------------------------------------

/**
 * Canonical subject key → parent.adaptationExplainability catalog key — the
 * same closed map the web AdaptationExplainabilityCard renders labels from.
 * Unknown subjects return null; the caller renders the raw key (data, not
 * fabricated copy), exactly as the web card does.
 */
const SUBJECT_LABEL_KEYS: Record<string, string> = {
  math: "subjectMath",
  reading: "subjectReading",
  writing: "subjectWriting",
  science: "subjectScience",
  social: "subjectSocial",
  speech: "subjectSpeech",
  "executive-function": "subjectExecutiveFunction",
  life: "subjectLifeSkills",
  "life-skills": "subjectLifeSkills",
  "social-studies": "subjectSocialStudies",
  coding: "subjectCoding",
  geography: "subjectGeography",
  music: "subjectMusic",
  art: "subjectArt",
  engineering: "subjectEngineering",
  "physical-education": "subjectPhysicalEducation",
  "world-languages": "subjectWorldLanguages",
};

export function subjectLabelKey(subjectKey: string): string | null {
  return SUBJECT_LABEL_KEYS[subjectKey] ?? null;
}

// ---------------------------------------------------------------------------
// Revision timeline (BD-05 summaries) — compact row helpers
// ---------------------------------------------------------------------------

/**
 * Semantic display token for a revision's review status. Only the states with
 * real localized copy map ("approved" → the parent-lens Approved segment,
 * "pending_review" → Waiting for your review, "superseded" → Replaced);
 * anything else returns null and the row renders the raw status value (data,
 * never invented copy — the same fallback as the web timeline).
 */
export type RevisionStatusToken = "approved" | "awaitingReview" | "superseded";

export function revisionStatusToken(reviewStatus: string): RevisionStatusToken | null {
  if (reviewStatus === "approved") return "approved";
  if (reviewStatus === "pending_review") return "awaitingReview";
  if (reviewStatus === "superseded") return "superseded";
  return null;
}

// ---------------------------------------------------------------------------
// Per-field provenance date (from the recorded profile-change feed)
// ---------------------------------------------------------------------------

/** Minimal structural view of a recorded brain-profile change. */
export interface ProfileChangeLike {
  fields: string[];
  createdAt: string;
}

/**
 * The newest RECORDED change that touched a field — the honest "as of" date
 * for that row. Null when no served change names the field: the row then
 * shows no date rather than a fabricated one.
 */
export function latestChangeDateForField(
  changes: ProfileChangeLike[],
  fieldPath: string,
): string | null {
  let newest: string | null = null;
  for (const c of changes) {
    if (!c.fields.includes(fieldPath) || !c.createdAt) continue;
    if (newest === null || c.createdAt > newest) newest = c.createdAt;
  }
  return newest;
}
