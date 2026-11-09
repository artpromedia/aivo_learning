/**
 * Canonical parent-assessment schema + normalization.
 *
 * The audit found 3+ competing parent-assessment representations (web
 * `learner_assessments`, the `web_parent_assessments` draft buffer, and the
 * orphaned `parent_assessments` service table) with two different response-key
 * conventions (web `${section}.${field}` vs. the legacy validator keys). This
 * module is the ONE canonical model owned by `assessment-svc`:
 *
 *   - `CANONICAL_SCHEMA_VERSION` + `CANONICAL_SECTIONS` describe the model.
 *   - `normalizeToCanonical` maps any source platform's raw row (scalar columns
 *     + either key convention, or an already-canonical `sections` object) into
 *     one `CanonicalParentAssessment`. It is IDEMPOTENT: normalizing its own
 *     output yields the same model, so web and mobile submissions converge.
 *   - `validateCanonicalAssessment` checks enums/types so a bad payload is
 *     rejected rather than silently stored.
 *   - `canonicalToSections` produces the versioned JSONB persisted by the
 *     service; `backfillLegacyParentRow` upgrades an existing sparse row.
 *
 * Pure: depends only on the canonical *types* (re-exported from
 * `parent-insight.ts`, which owns the vocabulary). No DB, no IO.
 */
import type {
  CanonicalParentAssessment,
  CommunicationMode,
  ComfortBand,
  DeviceInteraction,
  InformantRelationship,
  InformantSubmission,
  ResponseMethod,
  SupportRating,
} from "./parent-insight.js";

export const CANONICAL_SCHEMA_VERSION = "1.0.0";

/** The canonical section keys (audit §2). Drives validation + UI parity. */
export const CANONICAL_SECTIONS = [
  "diagnoses",
  "services",
  "goals",
  "strengths",
  "interests",
  "reading",
  "writing",
  "math",
  "language",
  "communication",
  "deviceInteraction",
  "responseMethod",
  "attention",
  "workingMemory",
  "taskInitiation",
  "planningOrganization",
  "cognitiveFlexibility",
  "frustration",
  "emotionalRegulation",
  "motivation",
  "sensory",
  "motorAccess",
  "adaptiveSkills",
  "safetyAwareness",
  "routines",
  "pace",
  "accommodations",
  "concerns",
] as const;

// "unknown" is the explicit no-signal value for an adult who answered
// "I'm not sure / not observed / doesn't apply" on an access question (BD-1
// item 1). It is a COMPLETE answer that never blocks a submission; every
// presentation consumer treats it as "no access signal" and falls back to
// defaults.
export const COMMUNICATION_MODES: CommunicationMode[] = [
  "verbal",
  "mixed",
  "sign_language",
  "aac_device",
  "limited_verbal",
  "non_verbal",
  "pre_symbolic",
  "unknown",
];
export const DEVICE_INTERACTIONS: DeviceInteraction[] = [
  "independent",
  "with_prompts",
  "guided",
  "switch_access",
  "eye_gaze",
  "partner_assisted",
  "hand_over_hand",
  "unknown",
];
export const RESPONSE_METHODS: ResponseMethod[] = [
  "typing",
  "voice",
  "touch_select",
  "switch_scan",
  "eye_gaze",
  "partner_response",
  "unknown",
];

// --- raw readers (tolerant of both key conventions) -------------------------

type Bag = Record<string, unknown>;

export interface RawAssessmentInput {
  sourcePlatform?: string;
  submitterRelationship?: InformantRelationship;
  communicationMode?: string | null;
  deviceInteraction?: string | null;
  responseMethod?: string | null;
  attentionSpan?: string | null;
  diagnoses?: unknown;
  responses?: Bag | null;
  /** Already-canonical sections (the idempotent path). */
  sections?: Partial<CanonicalParentAssessment> | null;
}

function readKey(bag: Bag, ...keys: string[]): unknown {
  for (const k of keys) {
    if (bag[k] !== undefined && bag[k] !== null) return bag[k];
  }
  return undefined;
}
function asString(v: unknown): string | undefined {
  return typeof v === "string" && v.trim() ? v : undefined;
}
function asStringArray(v: unknown): string[] | undefined {
  if (Array.isArray(v)) {
    const out = v.filter((x): x is string => typeof x === "string");
    return out.length ? out : undefined;
  }
  return undefined;
}
function asBool(v: unknown): boolean | undefined {
  return typeof v === "boolean" ? v : undefined;
}
function asNumber(v: unknown): number | undefined {
  return typeof v === "number" && Number.isFinite(v) ? v : undefined;
}
function orUndef<T>(v: T | null | undefined): T | undefined {
  return v == null ? undefined : v;
}
/** A multi-select of concern categories → a single narrative-ish string. */
function joinArray(v: unknown): string | undefined {
  const arr = asStringArray(v);
  return arr && arr.length ? arr.join(", ") : undefined;
}

/** attentionSpan enum → endurance bucket. */
function endurance(span?: string | null): "short" | "moderate" | "long" | undefined {
  switch (span) {
    case "short":
    case "very_short":
      return "short";
    case "typical":
      return "moderate";
    default:
      return undefined;
  }
}

/** Strip undefined leaves so equal inputs produce deep-equal canonical models. */
function prune<T>(obj: T): T {
  if (Array.isArray(obj)) return obj as T;
  if (obj && typeof obj === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      if (v === undefined) continue;
      if (v && typeof v === "object" && !Array.isArray(v)) {
        const cleaned = prune(v);
        if (Object.keys(cleaned as object).length > 0) out[k] = cleaned;
      } else {
        out[k] = v;
      }
    }
    return out as T;
  }
  return obj;
}

/**
 * Normalize any source row into one canonical assessment. Idempotent: passing
 * a previously-canonical `sections` object returns the same model.
 */
export function normalizeToCanonical(raw: RawAssessmentInput): CanonicalParentAssessment {
  // Idempotent path: already-canonical sections just get re-pruned + scalar overlay.
  const base: Partial<CanonicalParentAssessment> = raw.sections ? { ...raw.sections } : {};
  const bag: Bag = (raw.responses ?? {}) as Bag;

  const a: CanonicalParentAssessment = {
    submitterRelationship: raw.submitterRelationship ?? base.submitterRelationship ?? "parent",
    diagnoses:
      asStringArray(raw.diagnoses) ??
      base.diagnoses ??
      asStringArray(readKey(bag, "diagnoses.list", "diagnoses.primary", "diagnoses")) ??
      [],
    services: base.services ?? asStringArray(readKey(bag, "services.current", "background.services", "services")),
    goals: base.goals ?? asStringArray(readKey(bag, "goals.goals", "goals")),
    interests: base.interests ?? asStringArray(readKey(bag, "interests.interests", "interests")),
    strengths: base.strengths ?? {
      loves: asString(readKey(bag, "strengths.loves")),
      goodAt: asStringArray(readKey(bag, "strengths.goodAt")),
      motivates: asString(readKey(bag, "strengths.motivates")),
    },
    reading: base.reading ?? {
      comfort: asString(readKey(bag, "comfort.reading_comfort", "reading.comfort", "reading_comfort")) as ComfortBand | undefined,
      notes: asString(readKey(bag, "reading.notes")),
    },
    writing: base.writing ?? {
      comfort: asString(readKey(bag, "writing.comfort", "comfort.writing_comfort")) as ComfortBand | undefined,
    },
    math: base.math ?? {
      comfort: asString(readKey(bag, "comfort.math_comfort", "math.comfort", "math_comfort")) as ComfortBand | undefined,
      notes: asString(readKey(bag, "math.notes")),
    },
    language: base.language ?? {
      receptive: asString(readKey(bag, "language.receptive")) as ComfortBand | undefined,
      expressive: asString(readKey(bag, "language.expressive")) as ComfortBand | undefined,
      pragmatic: asString(readKey(bag, "language.pragmatic")) as ComfortBand | undefined,
      notes: asString(readKey(bag, "language.notes")),
    },
    communication: base.communication ?? {
      // Scalar column first, then the web/mobile instrument key.
      mode: (orUndef(raw.communicationMode) ??
        asString(readKey(bag, "communicationMode.mode", "communication.mode"))) as CommunicationMode | undefined,
      aacUsed:
        raw.communicationMode === "aac_device" ||
        readKey(bag, "communicationMode.mode") === "aac_device" ||
        readKey(bag, "communication.mode") === "aac_device"
          ? true
          : asBool(readKey(bag, "communication.aacUsed")),
      receptive: asString(readKey(bag, "communication.receptive")),
      expressive: asString(readKey(bag, "communication.expressive")),
      pragmatic: asString(readKey(bag, "communication.pragmatic")),
      notes: asString(readKey(bag, "communication.notes")),
    },
    deviceInteraction:
      (orUndef(raw.deviceInteraction) as DeviceInteraction | undefined) ??
      base.deviceInteraction ??
      (asString(readKey(bag, "deviceInteraction.mode", "deviceInteraction.interaction")) as
        | DeviceInteraction
        | undefined),
    responseMethod:
      (orUndef(raw.responseMethod) as ResponseMethod | undefined) ??
      base.responseMethod ??
      (asString(readKey(bag, "responseMethod.method", "responseMethod.mode")) as ResponseMethod | undefined),
    motorAccess:
      base.motorAccess ?? (asString(readKey(bag, "motorAccess.rating")) as SupportRating | undefined),
    attention: base.attention ?? {
      sustained: endurance(raw.attentionSpan),
      focusWindowMinutes: asNumber(readKey(bag, "attention.focusWindowMinutes")),
      breakStyle: asString(readKey(bag, "attention.breakStyle")),
      movementHelps: asBool(readKey(bag, "attention.movementHelps")),
    },
    frustration: base.frustration ?? {
      triggers: asStringArray(readKey(bag, "frustration.triggers")),
      calmingStrategies: asStringArray(readKey(bag, "frustration.calmingStrategies")),
    },
    motivation: base.motivation ?? {
      rewardsThatHelp: asStringArray(readKey(bag, "motivation.rewardsThatHelp")),
      avoidanceFactors: asStringArray(readKey(bag, "motivation.avoidanceFactors")),
    },
    sensory: base.sensory ?? {
      sensitivities: asStringArray(readKey(bag, "sensory.sensory", "sensory.sensitivities")),
      seekingOrAvoiding: asString(readKey(bag, "sensory.seekingOrAvoiding")),
    },
    accommodations: base.accommodations ?? {
      known: asStringArray(readKey(bag, "accommodations.known")),
      extendedTime: asBool(readKey(bag, "accommodations.extendedTime")),
      readAloud: asBool(readKey(bag, "accommodations.readAloud")),
      speechToText: asBool(readKey(bag, "accommodations.speechToText")),
    },
    pace: base.pace ?? (asString(readKey(bag, "pace.preferred", "pace")) as CanonicalParentAssessment["pace"]),
    routines: base.routines ?? {
      needsCoaching: asBool(readKey(bag, "homework.needsCoaching", "routines.needsCoaching")),
      notes: asString(readKey(bag, "homework.notes", "routines.notes")),
    },
    concerns:
      base.concerns ??
      asString(readKey(bag, "concerns.concerns", "concerns")) ??
      joinArray(readKey(bag, "concerns.areas", "parentConcerns.areas")),
  };

  return prune(a);
}

/** The versioned JSONB shape persisted by the service. */
export interface CanonicalSectionsEnvelope {
  schemaVersion: string;
  sourcePlatform: string;
  sections: CanonicalParentAssessment;
}

export function canonicalToSections(
  a: CanonicalParentAssessment,
  sourcePlatform = "service",
): CanonicalSectionsEnvelope {
  return { schemaVersion: CANONICAL_SCHEMA_VERSION, sourcePlatform, sections: prune(a) };
}

/** Backfill: a sparse legacy `parent_assessments` row → canonical model. */
export function backfillLegacyParentRow(row: {
  communicationMode?: string | null;
  deviceInteraction?: string | null;
  responseMethod?: string | null;
  attentionSpan?: string | null;
  diagnoses?: unknown;
  responses?: Bag | null;
}): CanonicalParentAssessment {
  // An envelope already-migrated by this module short-circuits to idempotent.
  const bag = (row.responses ?? {}) as Bag;
  const maybeEnvelope = bag as unknown as Partial<CanonicalSectionsEnvelope>;
  if (bag && typeof bag === "object" && maybeEnvelope.schemaVersion && maybeEnvelope.sections) {
    return normalizeToCanonical({ sections: maybeEnvelope.sections });
  }
  return normalizeToCanonical({
    sourcePlatform: "legacy",
    communicationMode: row.communicationMode,
    deviceInteraction: row.deviceInteraction,
    responseMethod: row.responseMethod,
    attentionSpan: row.attentionSpan,
    diagnoses: row.diagnoses,
    responses: bag,
  });
}

export function normalizeInformants(
  teacherRows: Array<Record<string, any>>,
  therapistRows: Array<Record<string, any>>,
): InformantSubmission[] {
  const out: InformantSubmission[] = [];
  for (const t of teacherRows ?? []) {
    out.push({
      relationship: "teacher",
      submittedByUserId: orUndef(t?.submittedBy),
      strengths: asStringArray(t?.strengths),
      challenges: asStringArray(t?.challenges),
      observations: asString(t?.observations),
    });
  }
  for (const t of therapistRows ?? []) {
    out.push({
      relationship: "therapist",
      submittedByUserId: orUndef(t?.submittedBy),
      discipline: orUndef(t?.therapyDiscipline),
      strengths: asStringArray(t?.strengths),
      challenges: asStringArray(t?.challenges),
      observations: asString(t?.observations ?? t?.communicationNotes),
    });
  }
  return out;
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

/** Validate enums + shapes. Empty/partial is allowed (intake is incremental). */
export function validateCanonicalAssessment(a: CanonicalParentAssessment): ValidationResult {
  const errors: string[] = [];
  const inEnum = <T>(val: unknown, allowed: T[], field: string) => {
    if (val !== undefined && !allowed.includes(val as T)) {
      errors.push(`${field}: "${String(val)}" is not a valid value`);
    }
  };
  inEnum(a.communication?.mode, COMMUNICATION_MODES, "communication.mode");
  inEnum(a.deviceInteraction, DEVICE_INTERACTIONS, "deviceInteraction");
  inEnum(a.responseMethod, RESPONSE_METHODS, "responseMethod");
  if (a.pace !== undefined && !["slow", "steady", "fast"].includes(a.pace)) {
    errors.push(`pace: "${a.pace}" is not a valid value`);
  }
  if (a.attention?.focusWindowMinutes !== undefined) {
    const m = a.attention.focusWindowMinutes;
    if (typeof m !== "number" || m < 0 || m > 600) errors.push("attention.focusWindowMinutes out of range (0..600)");
  }
  if (a.diagnoses !== undefined && !Array.isArray(a.diagnoses)) errors.push("diagnoses must be an array");
  return { valid: errors.length === 0, errors };
}
