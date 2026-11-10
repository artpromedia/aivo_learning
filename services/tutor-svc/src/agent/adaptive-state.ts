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
  TUTOR_RESPONSE_METHODS,
  validateTutorAdaptiveStateV2,
  type TutorAccessProfile,
  type TutorAccommodationCode,
  type TutorAdaptiveFieldProvenance,
  type TutorAdaptiveStateV2,
  type TutorAgentFunctioningLevel,
  type TutorResponseMethod,
  type TutorSensoryNeed,
} from "@aivo/aivo-intelligence-contracts";
import type { TutorDefinition, TutorFunctioningLevel } from "@aivo/tutor-sdk";
import { normalizeSupportToken, supportKeyForToken, type SupportKey } from "@aivo/pedagogy";

/**
 * Input policy id stamped on every state this adapter builds. `@2`: canonical
 * accommodation codes, individual response methods, and source-honest
 * provenance (PF02).
 */
export const ADAPTIVE_STATE_POLICY_ID = "adaptive-state-v2@2";

/**
 * PF01: the digest scheme. `/2` canonicalizes a schema-defined semantic
 * snapshot recursively (every nested field, key order irrelevant, declared
 * sets sorted, fetch/build timestamps excluded). Plans that carry no scheme
 * were digested by the legacy top-level replacer and keep that meaning.
 */
export const ADAPTIVE_STATE_DIGEST_SCHEME = "adaptive-state-digest/2";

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

/* ------------------------- accommodations (PF02) ----------------------- */

const CLINICAL_PHRASE_RE =
  /\b(autis|adhd|asperger|diagnos|disorder|disabilit|impair|deficit|dyslex|dyscalc|dysgraph|apraxia|aphasia|syndrome|therapy|therapeutic|clinical|iep\b|504\b)\w*/i;

/** Learner-safe label for every canonical accommodation code. */
const ACCOMMODATION_LABELS: Readonly<Record<TutorAccommodationCode, string>> = {
  read_aloud: "Read aloud",
  extended_time: "Extra time",
  chunked_instructions: "One step at a time",
  visual_supports: "Picture supports",
  movement_breaks: "Movement breaks",
  reduced_items: "Fewer items at once",
  reduced_choices: "Fewer choices",
  alternative_response: "Other ways to answer",
  quiet_environment: "Quiet space",
  repeat_directions: "Directions repeated",
  large_print: "Large print",
  captions: "Captions",
  simplified_language: "Simpler wording",
  graphic_organizer: "Graphic organizer",
  word_bank: "Word bank",
  calculator: "Calculator",
  scribe: "Someone writes for me",
  speech_to_text: "Speak to type",
  keyboard_access: "Keyboard access",
  aac_access: "Communication device",
  switch_access: "Switch access",
  partner_assistance: "A partner helps me respond",
};

/** Longest catalogue phrase (in words) a free-text label is scanned for. */
const MAX_SUPPORT_PHRASE_WORDS = 5;

/**
 * Matches a phrase that NAMES one of the given supports through the shared
 * @aivo/pedagogy support catalogue — its normalization (normalizeSupportToken)
 * and token + synonym table (supportKeyForToken / SUPPORT_TOKEN_SYNONYMS) —
 * so the tutor and the lesson planner read the same labels the same way.
 * The catalogue matches exact normalized phrases; a free-text accommodation
 * often wraps one in other words ("Augmentative communication for autism"),
 * so every contiguous word run is looked up. Only whole catalogue phrases
 * match, never a fragment of a word.
 */
function catalogueSupportMatcher(...keys: SupportKey[]): { test(text: string): boolean } {
  return {
    test(text: string): boolean {
      const words = normalizeSupportToken(text).split("_").filter(Boolean);
      for (let start = 0; start < words.length; start += 1) {
        const end = Math.min(words.length, start + MAX_SUPPORT_PHRASE_WORDS);
        for (let stop = start + 1; stop <= end; stop += 1) {
          const key = supportKeyForToken(words.slice(start, stop).join("_"));
          if (key !== null && keys.includes(key)) return true;
        }
      }
      return false;
    },
  };
}

/**
 * Instructional meaning recognized inside a phrase. Ordered: the first
 * match wins, so "text to speech" (read aloud) is tested before "speech".
 * Matching extracts the SUPPORT; any diagnostic words around it are never
 * carried forward.
 */
const ACCOMMODATION_PATTERNS: ReadonlyArray<[{ test(text: string): boolean }, TutorAccommodationCode]> = [
  [/\b(read[\s_-]*aloud|text[\s_-]*to[\s_-]*speech|tts|audio support|oral reading|read to (me|the (learner|student|child)))\b/i, "read_aloud"],
  [/\b(speech[\s_-]*to[\s_-]*text|dictation)\b/i, "speech_to_text"],
  [/\b(extend(ed)?|extra|additional)[\s_-]*(thinking[\s_-]*)?time\b|\btime and a half\b/i, "extended_time"],
  [/\b(chunk(ed|ing)?|one step at a time|step[\s_-]*by[\s_-]*step)\b/i, "chunked_instructions"],
  [/\b(visual (supports?|schedule|cues?)|picture (supports?|cues?|schedule))\b/i, "visual_supports"],
  [/\b(movement|sensory|frequent)?[\s_-]*breaks?\b/i, "movement_breaks"],
  [/\b(reduced|fewer) (items|problems|questions)\b/i, "reduced_items"],
  [/\b(reduced|fewer) (choices|options|answer choices|distractors)\b/i, "reduced_choices"],
  [/\b(alternative|alternate) (response|answer)\b/i, "alternative_response"],
  // The access-barrier recommendation's token (recommendation-svc).
  [/\b(response[\s_-]*mode[\s_-]*flexib(le|ility)|flexible[\s_-]*(response|answer)s?)\b/i, "alternative_response"],
  [/\b(quiet|low[\s_-]*distraction|separate (room|setting))\b/i, "quiet_environment"],
  [/\b(repeat(ed)?|re-?read|clarif(y|ied)) (the )?directions\b/i, "repeat_directions"],
  [/\b(large|enlarged) (print|font|text)\b/i, "large_print"],
  [/\b(captions?|subtitles?)\b/i, "captions"],
  [/\b(simplif(y|ied)|plain) (language|wording)\b/i, "simplified_language"],
  [/\bgraphic organi[sz]er\b/i, "graphic_organizer"],
  [/\bword bank\b/i, "word_bank"],
  [/\bcalculator\b/i, "calculator"],
  [/\bscribe\b/i, "scribe"],
  [/\b(keyboard|typing)( (access|input))?\b/i, "keyboard_access"],
  // AAC through the shared support catalogue ("AAC device", "Augmentative
  // communication", "speech generating device", "communication board"…),
  // not a private pattern.
  [catalogueSupportMatcher("aac"), "aac_access"],
  [/\bswitch (access|scanning|scan)\b/i, "switch_access"],
  [/\bpartner[\s_-]*(assist(ed|ance)?|support)\b/i, "partner_assistance"],
];

const ACCOMMODATION_CODE_SET: ReadonlySet<string> = new Set(Object.keys(ACCOMMODATION_LABELS));

export interface ResolvedAccommodations {
  entries: TutorAccessProfile["accommodations"];
  unresolved: TutorAccessProfile["unresolvedFields"];
  /** Learner-safe free-text phrases kept as-is (no code, no clinical text). */
  freeText: string[];
}

/**
 * PF02: map approved accommodations onto the canonical vocabulary. A
 * structured entry (`{ code|accommodation, required }`) or a known code
 * maps directly; a free-text phrase keeps its INSTRUCTIONAL meaning
 * ("Read aloud for dyslexia" → read_aloud, the diagnostic words dropped).
 * A phrase with clinical text and no recognizable support is reported as
 * unresolved for adult review — never silently discarded.
 */
export function resolveAccommodations(raw: unknown): ResolvedAccommodations {
  const out: ResolvedAccommodations = { entries: [], unresolved: [], freeText: [] };
  if (!Array.isArray(raw)) return out;
  const seen = new Map<TutorAccommodationCode, number>();
  const add = (code: TutorAccommodationCode, required: boolean) => {
    const at = seen.get(code);
    if (at !== undefined) {
      if (required) out.entries[at] = { ...out.entries[at]!, required: true };
      return;
    }
    seen.set(code, out.entries.length);
    out.entries.push({ code, label: ACCOMMODATION_LABELS[code], required });
  };
  raw.slice(0, 40).forEach((entry, index) => {
    let text: string | null = null;
    // Approved active accommodations are required unless marked otherwise.
    let required = true;
    if (typeof entry === "string") {
      text = entry;
    } else if (entry !== null && typeof entry === "object") {
      const o = entry as Record<string, unknown>;
      const named = [o.code, o.accommodation, o.type, o.label, o.name].find(
        (v): v is string => typeof v === "string" && v.trim().length > 0,
      );
      text = named ?? null;
      if (o.required === false || o.optional === true) required = false;
    }
    if (!text) {
      out.unresolved.push({ field: "accommodations", reason: "unmapped_accommodation", index });
      return;
    }
    const normalized = text.trim().toLowerCase().replace(/[\s-]+/g, "_");
    if (ACCOMMODATION_CODE_SET.has(normalized)) {
      add(normalized as TutorAccommodationCode, required);
      return;
    }
    const spaced = text.replace(/_/g, " ");
    const match = ACCOMMODATION_PATTERNS.find(([re]) => re.test(spaced));
    if (match) {
      add(match[1], required);
      return;
    }
    if (CLINICAL_PHRASE_RE.test(spaced)) {
      out.unresolved.push({ field: "accommodations", reason: "clinical_text_needs_review", index });
      return;
    }
    const trimmed = spaced.trim().slice(0, 120);
    if (trimmed) out.freeText.push(trimmed);
  });
  return out;
}

/* ------------------------- response methods (PF02) --------------------- */

/** Platform response-mode vocabulary (brain/profile/bank) → contract method. */
const RESPONSE_MODE_ALIASES: Readonly<Record<string, TutorResponseMethod>> = {
  typing: "text",
  keyboard: "text",
  text: "text",
  speech: "verbal",
  voice: "verbal",
  verbal: "verbal",
  speaking: "verbal",
  single_word: "single_word",
  touch: "selection",
  tap: "selection",
  selection: "selection",
  select: "selection",
  point: "pointing",
  pointing: "pointing",
  switch: "switch_scan",
  switch_scan: "switch_scan",
  scanning: "switch_scan",
  eye_gaze: "eye_gaze",
  gaze: "eye_gaze",
  aac: "aac_symbol",
  aac_symbol: "aac_symbol",
  aac_device: "aac_symbol",
  gesture: "gesture",
  drawing: "drawing",
  draw: "drawing",
  stylus: "drawing",
  manipulation: "manipulation",
  drag: "manipulation",
  drag_drop: "manipulation",
  partner: "partner_assisted",
  partner_assisted: "partner_assisted",
};
const RESPONSE_METHOD_SET: ReadonlySet<string> = new Set(TUTOR_RESPONSE_METHODS);

/** The individual profile's documented response modes, mapped. */
export function resolveIndividualResponseMethods(raw: unknown): {
  methods: TutorResponseMethod[];
  unresolved: TutorAccessProfile["unresolvedFields"];
} {
  const methods: TutorResponseMethod[] = [];
  const unresolved: TutorAccessProfile["unresolvedFields"] = [];
  if (!Array.isArray(raw)) return { methods, unresolved };
  raw.slice(0, 16).forEach((entry, index) => {
    const key = typeof entry === "string" ? entry.trim().toLowerCase().replace(/[\s-]+/g, "_") : "";
    const mapped = RESPONSE_MODE_ALIASES[key] ?? (RESPONSE_METHOD_SET.has(key) ? (key as TutorResponseMethod) : null);
    if (!mapped) {
      unresolved.push({ field: "responseMethods", reason: "unknown_response_mode", index });
      return;
    }
    if (!methods.includes(mapped)) methods.push(mapped);
  });
  return { methods, unresolved };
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
 *
 * PF02 provenance: `capturedAt`/`fetchedAt` record when THIS session read a
 * field; `assessedAt` records when the source measured it and stays `null`
 * when the source did not say — a new session never makes old evidence
 * newly assessed, and no staleness horizon is derived from the session
 * clock (`validity: "unknown_age"` until the owning domain supplies one).
 */
export function buildAdaptiveStateV2(input: AdaptiveStateInput): TutorAdaptiveStateV2 {
  const now = (input.now ?? (() => new Date()))();
  const nowIso = now.toISOString();
  const brain = input.brainContext ?? {};
  const brainAvailable = Object.keys(brain).length > 0;
  const consented = input.aiPersonalizationConsent === true;

  const brainSourceVersion =
    str(brain.learning_profile_revision_id) ??
    (str(brain.id) && num(brain.version) !== undefined ? `brain:${str(brain.id)}:v${num(brain.version)}` : null);
  const brainProvenance: TutorAdaptiveFieldProvenance = {
    source: "brain-svc",
    capturedAt: nowIso,
    fetchedAt: nowIso,
    assessedAt: null,
    sourceVersion: brainSourceVersion,
    validity: "unknown_age",
  };
  const sessionProvenance: TutorAdaptiveFieldProvenance = {
    source: "session-open",
    capturedAt: nowIso,
    fetchedAt: nowIso,
    sourceVersion: null,
  };
  const fieldProvenance: TutorAdaptiveStateV2["fieldProvenance"] = {};

  // Mastery: numbers in [0,1] only — anything else is dropped, not clamped,
  // so a corrupt source cannot fabricate confidence. The brain row carries
  // no per-skill assessment time, so the age stays unknown.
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
  if (instructionLanguage) fieldProvenance.languageProfile = brainProvenance;

  const enrolledGradeBand = str(brain.grade_band);
  const instructionalGradeBand = str(brain.instructional_grade_band) ?? enrolledGradeBand;
  if (enrolledGradeBand) fieldProvenance.enrolledGradeBand = brainProvenance;
  if (instructionalGradeBand) fieldProvenance.instructionalGradeBand = brainProvenance;

  // PF02: the brain row's approved list is `active_accommodations`; the
  // legacy `accommodations` key is read too. Canonical codes keep the
  // instructional meaning; clinical text never crosses this boundary.
  const accommodationSource = Array.isArray(brain.active_accommodations)
    ? brain.active_accommodations
    : brain.accommodations;
  const resolvedAccommodations = resolveAccommodations(accommodationSource);
  const accommodations = [
    ...resolvedAccommodations.entries.map((e) => e.label),
    ...resolvedAccommodations.freeText,
  ];
  if (accommodations.length > 0 || resolvedAccommodations.unresolved.length > 0) {
    fieldProvenance.accommodations = brainProvenance;
  }

  const processingMs =
    num(brain.processing_speed_ms) ?? num(levelProfile.processing_speed_ms);
  const extraThinkingTimeMs = num(brain.extra_thinking_time_ms);

  // PF02: documented individual response modes WIN over the level default;
  // the level default only initializes an unknown field. A device or tutor
  // capability never adds a method the individual profile does not list.
  const preferredModality =
    str(brain.preferred_modality) ??
    (Array.isArray(levelProfile.preferred_modalities) ? str(levelProfile.preferred_modalities[0]) : undefined);
  const rawAccessProfile = record(brain.access_profile);
  const rawResponseModes = Array.isArray(levelProfile.response_modes)
    ? levelProfile.response_modes
    : Array.isArray(rawAccessProfile.supportedResponseModes)
      ? rawAccessProfile.supportedResponseModes
      : typeof rawAccessProfile.responseMode === "string"
        ? [rawAccessProfile.responseMode]
        : undefined;
  const individual = resolveIndividualResponseMethods(rawResponseModes);
  const levelDefault = deriveResponseMethods(input.functioningLevel, input.def, preferredModality);
  const requiredResponseMethods = requiredMethodsFor(resolvedAccommodations.entries);
  let responseMethods: TutorResponseMethod[];
  const conflicts: TutorAccessProfile["conflicts"] = [];
  if (individual.methods.length > 0) {
    responseMethods = orderByPreference(
      [...new Set([...individual.methods, ...requiredResponseMethods])],
      preferredModality,
    );
    for (const method of individual.methods) {
      if (!levelDefault.includes(method)) {
        conflicts.push({ kind: "individual_method_outside_level_default", method });
      }
    }
    for (const method of levelDefault) {
      if (!responseMethods.includes(method)) {
        conflicts.push({ kind: "level_default_method_not_individual", method });
      }
    }
    fieldProvenance.responseMethods = brainProvenance;
  } else {
    responseMethods = [...new Set([...levelDefault, ...requiredResponseMethods])];
    fieldProvenance.responseMethods = sessionProvenance;
  }

  const focus = record(brain.curriculum_focus);
  // BX08: a skill-graph break preview (`classClaim: false`) is no syllabus
  // unit — its title is the preview skill, so it never becomes a unitTitle.
  const syllabusContext =
    focus.classClaim !== false && (str(focus.title) || str(focus.assignment_id))
      ? {
          assignmentId: str(focus.assignment_id),
          unitTitle: str(focus.title),
          dueAt: str(focus.due_at),
        }
      : undefined;
  if (syllabusContext) fieldProvenance.syllabusContext = brainProvenance;

  // PF02: prerequisite gaps and goals come from their real owners. The
  // brain row has no goal owner on this path ("unmapped", not "none").
  const rawGaps = brain.prerequisite_gaps;
  const prerequisiteGaps = Array.isArray(rawGaps)
    ? rawGaps.filter((g): g is string => typeof g === "string" && g.length > 0).slice(0, 20)
    : [];
  if (prerequisiteGaps.length > 0) fieldProvenance.prerequisiteGaps = brainProvenance;

  const interests = consented ? (input.interests ?? []) : [];
  if (interests.length > 0) fieldProvenance.interests = sessionProvenance;
  const scaffoldHistory = consented
    ? (input.scaffoldHistory ?? { effective: [], ineffective: [] })
    : { effective: [], ineffective: [] };
  if (scaffoldHistory.effective.length + scaffoldHistory.ineffective.length > 0) {
    fieldProvenance.scaffoldHistory = { source: "outcome-records", capturedAt: nowIso, fetchedAt: nowIso };
  }
  const recentMisconceptions = input.recentMisconceptions ?? [];
  if (recentMisconceptions.length > 0) {
    fieldProvenance.recentMisconceptions = { source: "outcome-records", capturedAt: nowIso, fetchedAt: nowIso };
  }

  const statusOf = (present: boolean, sourceKeyPresent: boolean) =>
    !brainAvailable ? ("unavailable" as const) : present ? ("present" as const) : sourceKeyPresent ? ("none" as const) : ("unmapped" as const);
  const accessProfile: TutorAccessProfile = {
    contractVersion: "tutor-access-profile/1",
    accommodations: resolvedAccommodations.entries,
    responseMethodsSource: individual.methods.length > 0 ? "individual" : "level_default",
    requiredResponseMethods,
    unresolvedFields: [...resolvedAccommodations.unresolved, ...individual.unresolved],
    conflicts,
    fieldStatus: {
      prerequisiteGaps: statusOf(prerequisiteGaps.length > 0, Array.isArray(rawGaps)),
      goalRefs: brainAvailable ? "unmapped" : "unavailable",
      accommodations: statusOf(accommodations.length > 0, Array.isArray(accommodationSource)),
      skillMastery: statusOf(Object.keys(skillMastery).length > 0, "mastery_levels" in brain),
    },
  };

  const state: TutorAdaptiveStateV2 = {
    stateVersion: 2,
    policyId: ADAPTIVE_STATE_POLICY_ID,
    builtAt: nowIso,
    consent: { aiPersonalization: consented },
    instructionalGradeBand,
    enrolledGradeBand,
    functioningLevel: input.functioningLevel as TutorAgentFunctioningLevel,
    skillMastery,
    prerequisiteGaps,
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
    accessProfile,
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

/** Response methods an approved accommodation REQUIRES the plan to offer. */
function requiredMethodsFor(entries: TutorAccessProfile["accommodations"]): TutorResponseMethod[] {
  const out: TutorResponseMethod[] = [];
  for (const entry of entries) {
    if (!entry.required) continue;
    const method: TutorResponseMethod | null =
      entry.code === "aac_access"
        ? "aac_symbol"
        : entry.code === "switch_access"
          ? "switch_scan"
          : entry.code === "keyboard_access"
            ? "text"
            : entry.code === "partner_assistance"
              ? "partner_assisted"
              : null;
    if (method && !out.includes(method)) out.push(method);
  }
  return out;
}

/** Keep the learner's preferred eligible method first. */
function orderByPreference(methods: TutorResponseMethod[], preferredModality?: string): TutorResponseMethod[] {
  const key = preferredModality?.trim().toLowerCase().replace(/[\s-]+/g, "_") ?? "";
  const preferred = RESPONSE_MODE_ALIASES[key] ?? (key === "visual" ? "selection" : key === "kinesthetic" ? "manipulation" : null);
  if (!preferred || !methods.includes(preferred)) return methods;
  return [preferred, ...methods.filter((m) => m !== preferred)];
}

/* ------------------------------ digest (PF01) --------------------------- */

/** Thrown when a snapshot carries a value the canonical form cannot represent. */
export class AdaptiveStateDigestError extends Error {
  constructor(public readonly path: string, message: string) {
    super(message);
    this.name = "AdaptiveStateDigestError";
  }
}

/**
 * Paths (dotted, `[]` = every array element) whose arrays are SETS — order
 * carries no meaning, so they are sorted by canonical form. Every other
 * array is an ordered sequence: `responseMethods` (preference first) and
 * `interests` (the first anchors the context) keep their order.
 */
const DIGEST_SET_PATHS: ReadonlySet<string> = new Set([
  "prerequisiteGaps",
  "languageProfile.otherLanguages",
  "accommodations",
  "sensoryNeeds",
  "recentMisconceptions",
  "scaffoldHistory.effective",
  "scaffoldHistory.ineffective",
  "goalRefs",
  "accessProfile.accommodations",
  "accessProfile.requiredResponseMethods",
  "accessProfile.unresolvedFields",
  "accessProfile.conflicts",
]);

/** Fetch/build timestamps — when the session looked, not what it saw. */
const DIGEST_EXCLUDED_PROVENANCE_KEYS: ReadonlySet<string> = new Set(["capturedAt", "fetchedAt", "staleAfter"]);

function canonicalize(value: unknown, path: string): string {
  if (value === null) return "null";
  switch (typeof value) {
    case "string":
      return JSON.stringify(value);
    case "boolean":
      return value ? "true" : "false";
    case "number":
      if (!Number.isFinite(value)) {
        throw new AdaptiveStateDigestError(path, `non-finite number at "${path}" cannot be digested`);
      }
      // -0 and 0 are the same fact.
      return JSON.stringify(Object.is(value, -0) ? 0 : value);
    case "object": {
      if (Array.isArray(value)) {
        const items = value.map((item, i) => {
          if (item === undefined) {
            throw new AdaptiveStateDigestError(`${path}[${i}]`, `undefined array element at "${path}[${i}]"`);
          }
          return canonicalize(item, `${path}[]`);
        });
        if (DIGEST_SET_PATHS.has(path)) items.sort();
        return `[${items.join(",")}]`;
      }
      const proto = Object.getPrototypeOf(value);
      if (proto !== Object.prototype && proto !== null) {
        throw new AdaptiveStateDigestError(path, `unsupported object type at "${path}"`);
      }
      const entries = Object.entries(value as Record<string, unknown>)
        .filter(([, v]) => v !== undefined)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
      return `{${entries
        .map(([k, v]) => `${JSON.stringify(k)}:${canonicalize(v, path ? `${path}.${k}` : k)}`)
        .join(",")}}`;
    }
    default:
      throw new AdaptiveStateDigestError(path, `unsupported ${typeof value} at "${path}"`);
  }
}

/**
 * The schema-defined semantic snapshot the digest attests: every field the
 * planner consumes, minus WHEN it was read (`builtAt`, provenance fetch
 * times). Assessment times and source versions stay in — they are facts.
 */
export function adaptiveStateSemanticSnapshot(state: TutorAdaptiveStateV2): Record<string, unknown> {
  const { builtAt: _builtAt, fieldProvenance, ...rest } = state;
  const provenance: Record<string, unknown> = {};
  for (const [field, prov] of Object.entries(fieldProvenance ?? {})) {
    const kept: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(prov ?? {})) {
      if (!DIGEST_EXCLUDED_PROVENANCE_KEYS.has(k)) kept[k] = v;
    }
    provenance[field] = kept;
  }
  return { digestScheme: ADAPTIVE_STATE_DIGEST_SCHEME, ...rest, fieldProvenance: provenance };
}

/**
 * Canonical digest of an adaptive state — pinned into plan provenance so
 * "what the planner saw" is auditable without embedding the state.
 *
 * PF01: the legacy form (`JSON.stringify(state, Object.keys(state).sort())`)
 * applied its top-level key list at EVERY depth, so nested mastery, consent,
 * language and access fields never reached the hash. This scheme
 * canonicalizes the whole semantic snapshot recursively; plans record the
 * scheme alongside the digest, and legacy digests keep their old meaning.
 */
export function adaptiveStateDigest(state: TutorAdaptiveStateV2): string {
  const canonical = canonicalize(adaptiveStateSemanticSnapshot(state), "");
  return createHash("sha256").update(canonical).digest("hex");
}
