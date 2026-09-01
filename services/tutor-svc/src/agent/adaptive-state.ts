/**
 * TutorAdaptiveStateV2 adapter (14-Tutor Agentic Completeness, Prompt 0A §2).
 *
 * The policy-safe bridge from the approved learner-profile surfaces (the
 * brain context tutor-svc already holds) into the purpose-limited,
 * consent-minimized `TutorAdaptiveStateV2` that binds planning and turns.
 *
 * Redaction strategy is ALLOWLIST-ONLY: this module copies exactly the
 * fields the contract declares, from known source paths, and never spreads
 * an open record into the state. The contract validator then re-checks the
 * result (forbidden clinical/identity keys, consent gating, vocabulary
 * membership) as a second, independent layer — a state that cannot be
 * proven safe is never returned.
 *
 * Every populated field carries provenance (source + capture time +
 * staleness horizon) so planners and audits can distinguish "fresh from
 * brain-svc" from "session-observed" from "unknown".
 */
import { createHash } from "node:crypto";
import {
  validateTutorAdaptiveStateV2,
  type TutorAdaptiveStateV2,
  type TutorAgentFunctioningLevel,
  type TutorResponseMethod,
  type TutorSensoryNeed,
} from "@aivo/aivo-intelligence-contracts";
import type { TutorDefinition, TutorFunctioningLevel } from "@aivo/tutor-sdk";

/** Input policy id stamped on every state this adapter builds. */
export const ADAPTIVE_STATE_POLICY_ID = "adaptive-state-v2@1";

/** Staleness horizon for brain-sourced fields (7 days). */
const BRAIN_FIELD_STALE_MS = 7 * 24 * 60 * 60 * 1000;

/** Thrown when the built state fails the contract validator. */
export class AdaptiveStateError extends Error {
  constructor(
    message: string,
    public readonly issues: Array<{ code: string; detail: string; path?: string }>,
  ) {
    super(message);
    this.name = "AdaptiveStateError";
  }
}

export interface AdaptiveStateInput {
  /** The session's brain context (already consent-scoped upstream). */
  brainContext: Record<string, unknown>;
  /** Negotiated functioning level for the session. */
  functioningLevel: TutorFunctioningLevel;
  /** The tutor being planned for (capabilities widen response methods). */
  def: TutorDefinition;
  /** AI-personalization consent recorded at session open (fail-closed). */
  aiPersonalizationConsent: boolean;
  /**
   * Learner-stated interests, when the interest loader supplied them.
   * Dropped without consent (the validator enforces this).
   */
  interests?: Array<{ label: string; provenance: string }>;
  /** Recent misconception evidence from prior outcome records. */
  recentMisconceptions?: Array<{
    misconceptionId: string;
    skillId: string;
    lastObservedAt: string;
  }>;
  /** Scaffold effectiveness from prior outcome records (consent-gated). */
  scaffoldHistory?: { effective: string[]; ineffective: string[] };
  /** Clock override for tests. */
  now?: () => Date;
}

/* ------------------------------ helpers ------------------------------- */

function str(v: unknown): string | undefined {
  return typeof v === "string" && v.length > 0 ? v : undefined;
}

function num(v: unknown): number | undefined {
  return typeof v === "number" && Number.isFinite(v) ? v : undefined;
}

function record(v: unknown): Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : {};
}

/**
 * Sanitize a free-text accommodation phrase: bounded length, and phrases
 * that read as clinical labels are dropped here (the validator would
 * refuse the whole state otherwise — better to lose one phrase than the
 * learner's adaptations).
 */
const CLINICAL_PHRASE_RE =
  /\b(autis|adhd|asperger|diagnos|disorder|disabilit|impair|deficit|dyslex|dyscalc|apraxia|aphasia|syndrome|therapy)\w*/i;
function sanitizeAccommodation(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const trimmed = v.trim().slice(0, 120);
  if (!trimmed || CLINICAL_PHRASE_RE.test(trimmed)) return null;
  return trimmed;
}

/** Map modality/sensory hints from the profile onto the closed vocabulary. */
function deriveSensoryNeeds(brain: Record<string, unknown>): TutorSensoryNeed[] {
  const needs = new Set<TutorSensoryNeed>();
  const sensory = record(brain.sensory_profile);
  if (sensory.reduced_motion === true || brain.reduced_motion === true) needs.add("reduced_motion");
  if (sensory.low_audio === true) needs.add("low_audio");
  if (sensory.high_contrast === true) needs.add("high_contrast");
  if (sensory.no_flashing === true) needs.add("no_flashing");
  if (sensory.calm_palette === true) needs.add("calm_palette");
  if (sensory.reduced_density === true) needs.add("reduced_density");
  if (sensory.predictable_layout === true) needs.add("predictable_layout");
  // Autoplay is never acceptable for below-STANDARD presentation.
  needs.add("no_autoplay");
  return [...needs];
}

/**
 * Response methods a learner can actually use: the functioning level sets
 * the floor, the tutor's declared capabilities widen it, and the profile's
 * preferred modality is kept first so planners honor it.
 */
export function deriveResponseMethods(
  level: TutorFunctioningLevel,
  def: TutorDefinition,
  preferredModality?: string,
): TutorResponseMethod[] {
  const methods = new Set<TutorResponseMethod>();
  switch (level) {
    case "STANDARD":
      for (const m of ["selection", "text", "verbal", "manipulation", "drawing"] as const) methods.add(m);
      break;
    case "SUPPORTED":
      for (const m of ["selection", "verbal", "pointing", "manipulation", "drawing"] as const) methods.add(m);
      break;
    case "LOW_VERBAL":
      for (const m of ["selection", "pointing", "single_word", "manipulation"] as const) methods.add(m);
      break;
    case "NON_VERBAL":
      for (const m of ["selection", "pointing", "gesture", "manipulation"] as const) methods.add(m);
      break;
    case "PRE_SYMBOLIC":
      for (const m of ["manipulation", "gesture", "partner_assisted"] as const) methods.add(m);
      break;
  }
  if (def.capabilities.includes("aac_input") && level !== "STANDARD") methods.add("aac_symbol");
  if (def.capabilities.includes("switch_scan")) methods.add("switch_scan");
  if (def.capabilities.includes("eye_gaze")) methods.add("eye_gaze");
  if (def.capabilities.includes("draw")) methods.add("drawing");
  const ordered = [...methods];
  // Preferred modality first when it maps onto an available method.
  const preferred = ((): TutorResponseMethod | null => {
    switch (preferredModality) {
      case "visual":
      case "selection":
        return "selection";
      case "verbal":
      case "audio":
        return level === "STANDARD" || level === "SUPPORTED" ? "verbal" : null;
      case "kinesthetic":
      case "manipulation":
        return "manipulation";
      case "drawing":
        return "drawing";
      default:
        return null;
    }
  })();
  if (preferred && ordered.includes(preferred)) {
    ordered.splice(ordered.indexOf(preferred), 1);
    ordered.unshift(preferred);
  }
  return ordered;
}

/* ------------------------------ builder ------------------------------- */

/**
 * Build a `TutorAdaptiveStateV2` from the approved sources. Throws
 * `AdaptiveStateError` when the result cannot be proven contract-safe —
 * callers treat that as "plan without personalization", never as a crash.
 */
export function buildAdaptiveStateV2(input: AdaptiveStateInput): TutorAdaptiveStateV2 {
  const now = (input.now ?? (() => new Date()))();
  const nowIso = now.toISOString();
  const staleIso = new Date(now.getTime() + BRAIN_FIELD_STALE_MS).toISOString();
  const brain = input.brainContext ?? {};
  const consented = input.aiPersonalizationConsent === true;

  const brainProvenance = { source: "brain-svc", capturedAt: nowIso, staleAfter: staleIso };
  const sessionProvenance = { source: "session-open", capturedAt: nowIso };
  const fieldProvenance: TutorAdaptiveStateV2["fieldProvenance"] = {};

  // Mastery: numbers in [0,1] only — anything else is dropped, not clamped,
  // so a corrupt source cannot fabricate confidence.
  const skillMastery: Record<string, number> = {};
  for (const [skillId, value] of Object.entries(record(brain.mastery_levels))) {
    const mastery = num(value);
    if (mastery !== undefined && mastery >= 0 && mastery <= 1) skillMastery[skillId] = mastery;
  }
  if (Object.keys(skillMastery).length > 0) fieldProvenance.skillMastery = brainProvenance;

  const levelProfile = record(brain.functioning_level_profile);
  const languageProfile = record(brain.language_profile);
  const instructionLanguage =
    str(languageProfile.preferred_instruction_language) ??
    str(languageProfile.primary_language) ??
    str(languageProfile.dominant_language);

  const enrolledGradeBand = str(brain.grade_band);
  const instructionalGradeBand = str(brain.instructional_grade_band) ?? enrolledGradeBand;
  if (enrolledGradeBand) fieldProvenance.enrolledGradeBand = brainProvenance;
  if (instructionalGradeBand) fieldProvenance.instructionalGradeBand = brainProvenance;

  const accommodations: string[] = [];
  const rawAccommodations = brain.accommodations;
  if (Array.isArray(rawAccommodations)) {
    for (const entry of rawAccommodations) {
      const safe = sanitizeAccommodation(entry);
      if (safe) accommodations.push(safe);
    }
  }
  if (accommodations.length > 0) fieldProvenance.accommodations = brainProvenance;

  const processingMs =
    num(brain.processing_speed_ms) ?? num(levelProfile.processing_speed_ms);
  const extraThinkingTimeMs = num(brain.extra_thinking_time_ms);

  const preferredModality = str(brain.preferred_modality);
  const responseMethods = deriveResponseMethods(
    input.functioningLevel,
    input.def,
    preferredModality,
  );
  fieldProvenance.responseMethods = sessionProvenance;

  const focus = record(brain.curriculum_focus);
  const syllabusContext =
    str(focus.title) || str(focus.assignment_id)
      ? {
          assignmentId: str(focus.assignment_id),
          unitTitle: str(focus.title),
          dueAt: str(focus.due_at),
        }
      : undefined;
  if (syllabusContext) fieldProvenance.syllabusContext = brainProvenance;

  const interests = consented ? (input.interests ?? []) : [];
  if (interests.length > 0) fieldProvenance.interests = sessionProvenance;
  const scaffoldHistory = consented
    ? (input.scaffoldHistory ?? { effective: [], ineffective: [] })
    : { effective: [], ineffective: [] };
  if (scaffoldHistory.effective.length + scaffoldHistory.ineffective.length > 0) {
    fieldProvenance.scaffoldHistory = { source: "outcome-records", capturedAt: nowIso };
  }
  const recentMisconceptions = input.recentMisconceptions ?? [];
  if (recentMisconceptions.length > 0) {
    fieldProvenance.recentMisconceptions = { source: "outcome-records", capturedAt: nowIso };
  }

  const state: TutorAdaptiveStateV2 = {
    stateVersion: 2,
    policyId: ADAPTIVE_STATE_POLICY_ID,
    builtAt: nowIso,
    consent: { aiPersonalization: consented },
    instructionalGradeBand,
    enrolledGradeBand,
    functioningLevel: input.functioningLevel as TutorAgentFunctioningLevel,
    skillMastery,
    prerequisiteGaps: [],
    ...(instructionLanguage ? { languageProfile: { instructionLanguage } } : {}),
    responseMethods,
    accommodations,
    sensoryNeeds: deriveSensoryNeeds(brain),
    ...(processingMs !== undefined || extraThinkingTimeMs !== undefined
      ? {
          processingPattern: {
            ...(extraThinkingTimeMs !== undefined ? { extraThinkingTimeMs } : {}),
            ...(processingMs !== undefined
              ? { typicalResponseSeconds: Math.round(processingMs / 1000) }
              : {}),
          },
        }
      : {}),
    interests,
    recentMisconceptions,
    scaffoldHistory,
    ...(syllabusContext ? { syllabusContext } : {}),
    goalRefs: [],
    fieldProvenance,
  };

  const issues = validateTutorAdaptiveStateV2(state);
  if (issues.length > 0) {
    throw new AdaptiveStateError(
      `adaptive state failed contract validation: ${issues.map((i) => i.code).join(", ")}`,
      issues,
    );
  }
  return state;
}

/**
 * Canonical digest of an adaptive state — pinned into plan provenance so
 * "what the planner saw" is auditable without embedding the state.
 */
export function adaptiveStateDigest(state: TutorAdaptiveStateV2): string {
  const canonical = JSON.stringify(state, Object.keys(state).sort());
  return createHash("sha256").update(canonical).digest("hex");
}
