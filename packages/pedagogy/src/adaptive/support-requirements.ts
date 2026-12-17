/**
 * Support requirements, task validity and delivery readiness (Profile
 * Visibility & Recap pack, Oct 2026 — B2/B3/B5, Prompt 1 §2–§3).
 *
 * Three facts are kept apart, in data:
 *
 *   1. REQUIREMENT — what the governing profile and task policy call for:
 *      `required` (an approved accommodation on the governing revision —
 *      never fades), `recommended` (evidence-derived: brain accommodations,
 *      the access plan) and `learner_selected` (the learner's own stored
 *      preferences). Each carries its authority and whether it is VALID for
 *      the task's measured constructs or changes the elicited demand.
 *   2. DELIVERY — what the chosen task and the actual client can provide,
 *      with an honest verification level. "The payload instructs the
 *      renderer" is not "the learner heard it"; a render acknowledgement is
 *      a claim, never proof of perception or benefit.
 *   3. LEARNING EVIDENCE — owned elsewhere (the answer route, mastery
 *      writers). Nothing here scores or credits anything.
 *
 * Pure and deterministic. No I/O; callers load the profile, prefs and
 * client capabilities and pass them in.
 */
import { sha256Hex, stableStringify } from "@aivo/aivo-intelligence-contracts";
import { AAC_COMPATIBLE_RESPONSE_MODES, type AccessPlan } from "./types.js";

export const SUPPORT_REQUIREMENTS_VERSION = "support-requirements/1" as const;
export const SUPPORT_READINESS_VERSION = "support-readiness/1" as const;
/** Per-check enforcement policy for required-support conformance. */
export const SUPPORT_CONFORMANCE_POLICY_VERSION = "support-conformance-policy/1" as const;

/* ------------------------------ Constructs ------------------------------ */

/**
 * The measured constructs a task can elicit. A support is judged against
 * these, never against the subject as a whole: read-aloud on a math word
 * problem is access; read-aloud during a decoding check changes what is
 * measured.
 */
export const LEARNING_CONSTRUCTS = [
  "decoding",
  "reading_fluency",
  "vocabulary",
  "reading_comprehension",
  "listening_comprehension",
  "written_composition",
  "sentence_formulation",
  "spelling_transcription",
  "handwriting",
  "quantitative_reasoning",
  "mathematical_representation",
  "calculation",
  "math_fact_fluency",
  "speech_production",
  "expressive_language",
  "receptive_language",
  "target_language_proficiency",
  "target_language_listening",
  "scientific_reasoning",
  "historical_reasoning",
  "source_analysis",
  "spatial_reasoning",
  "computational_thinking",
  "engineering_design",
  "creative_expression",
  "musical_perception",
  "musical_performance",
  "motor_performance",
  "social_understanding",
  "self_management",
  "planning_sequencing",
  "daily_living_skills",
] as const;
export type LearningConstruct = (typeof LEARNING_CONSTRUCTS)[number];

/* ---------------------------- Support catalog --------------------------- */

export const SUPPORT_KEYS = [
  "read_aloud",
  "extended_time",
  "captions",
  "audio_description",
  "large_text",
  "high_contrast",
  "reduced_motion",
  "chunking",
  "simplified_language",
  "visual_supports",
  "reduced_choices",
  "breaks",
  "switch_access",
  "aac",
  "keyboard_input",
  "speech_to_text",
  "scribe",
  "alternative_response",
  "calculator",
  "manipulatives",
  "graphic_organizer",
  // Special-needs fix CC2 (audit CS1, CS3): the first two of the contract's
  // SUPPORT_TOKENS added this round, in the contract's order.
  "dyslexia_font",
  "low_stimulation",
  // B6.7 (Gate B, regulation-supports delivery): the next two contract
  // tokens, in the contract's order.
  "visual_timer",
  "first_then",
] as const;
export type SupportKey = (typeof SUPPORT_KEYS)[number];

export type SupportLevel = "required" | "recommended" | "learner_selected";
export type SupportAuthority = "iep" | "therapist" | "parent" | "teacher" | "baseline" | "system" | "learner";
/** How the support reaches the learner. */
export type SupportChannel = "renderer" | "timing" | "input" | "media" | "tool";
/** Whether the support leaves the measured construct intact for this task. */
export type SupportTaskValidity = "valid" | "declared_change" | "not_applicable";

/** Device/client capabilities a support's primary route depends on. */
export const CLIENT_CAPABILITIES = [
  "tts",
  "audio_output",
  "captions",
  "speech_recognition",
  "switch_scan",
  "aac",
  "keyboard",
  "video_playback",
  // B6.7: the client mounts the regulation-support widgets
  // (@aivo/learner-ui regulation supports). Only a client that declares
  // these renders them; an undeclared one is treated as unable.
  "first_then",
  "visual_timer",
] as const;
export type ClientCapability = (typeof CLIENT_CAPABILITIES)[number];

/** The lesson-shell RenderProfile flags a renderer support is carried by. */
export type SupportRenderFlag =
  | "readAloudAuto"
  | "chunking"
  | "reducedChoices"
  | "largeText"
  | "visualsFirst"
  | "simplifiedCopy"
  | "breakReminders"
  | "extraWaitTime"
  | "reducedMotion"
  | "highContrast"
  | "switchScan"
  | "voiceSupport"
  | "dyslexiaFont"
  | "lowStimulation"
  | "firstThen"
  | "visualTimer";

/**
 * An approved equivalent route for a support whose primary route is
 * unavailable. `adult_provided` routes need an adult attestation on the
 * request (an adult is present and providing it); nothing else may stand in.
 */
export type SupportEquivalent =
  | { route: "adult_provided"; description: string }
  | { route: "alternate_capability"; capability: ClientCapability; description: string };

export interface SupportDefinition {
  key: SupportKey;
  /** Stored accommodation tokens (normalized) that mean this support. */
  tokens: readonly string[];
  channel: SupportChannel;
  renderFlag: SupportRenderFlag | null;
  /** Lesson-shell response method this support is delivered through, when input. */
  responseMethod: string | null;
  /** Capability the PRIMARY route needs on the client; null = server-side only. */
  capability: ClientCapability | null;
  /**
   * B6.7: an undeclared `capability` counts as missing, not unknown. Set
   * only where a client that predates the support cannot render it at all,
   * so an older app is refused rather than served without the support.
   */
  undeclaredCapabilityIsMissing?: true;
  equivalents: readonly SupportEquivalent[];
  /** Constructs whose elicited demand this support changes. */
  changesConstructs: readonly LearningConstruct[];
  /** Constructs for which the support is meaningless (task-inapplicable). */
  inapplicableConstructs?: readonly LearningConstruct[];
  /** Adult-facing plain label (no clinical vocabulary). */
  label: string;
}

const ADULT_READER: SupportEquivalent = {
  route: "adult_provided",
  description: "An adult reads the on-screen words aloud",
};

export const SUPPORT_CATALOG: Readonly<Record<SupportKey, SupportDefinition>> = {
  read_aloud: {
    key: "read_aloud",
    tokens: ["read_aloud", "read_aloud_auto", "text_to_speech", "tts", "oral_presentation"],
    channel: "renderer",
    renderFlag: "readAloudAuto",
    responseMethod: null,
    capability: "tts",
    equivalents: [ADULT_READER],
    changesConstructs: ["decoding", "reading_fluency", "reading_comprehension"],
    label: "Words read aloud",
  },
  extended_time: {
    key: "extended_time",
    tokens: ["extended_time", "extra_time", "extra_wait_time", "untimed", "no_time_limit"],
    channel: "timing",
    renderFlag: "extraWaitTime",
    responseMethod: null,
    capability: null,
    equivalents: [],
    changesConstructs: ["reading_fluency", "math_fact_fluency"],
    label: "Extra time",
  },
  captions: {
    key: "captions",
    tokens: ["captions", "caption", "closed_captions", "captions_always_on"],
    channel: "media",
    renderFlag: null,
    responseMethod: null,
    capability: null,
    equivalents: [],
    changesConstructs: ["listening_comprehension", "target_language_listening", "musical_perception"],
    label: "Captions on audio and video",
  },
  audio_description: {
    key: "audio_description",
    tokens: ["audio_description", "described_video", "described_visuals"],
    channel: "media",
    renderFlag: null,
    responseMethod: null,
    capability: null,
    equivalents: [],
    changesConstructs: [],
    label: "Pictures described in words",
  },
  large_text: {
    key: "large_text",
    tokens: ["large_text", "large_print", "enlarged_text"],
    channel: "renderer",
    renderFlag: "largeText",
    responseMethod: null,
    capability: null,
    equivalents: [],
    changesConstructs: [],
    label: "Larger text",
  },
  high_contrast: {
    key: "high_contrast",
    tokens: ["high_contrast"],
    channel: "renderer",
    renderFlag: "highContrast",
    responseMethod: null,
    capability: null,
    equivalents: [],
    changesConstructs: [],
    label: "High contrast",
  },
  reduced_motion: {
    key: "reduced_motion",
    tokens: ["reduced_motion", "calm_motion", "limit_animations"],
    channel: "renderer",
    renderFlag: "reducedMotion",
    responseMethod: null,
    capability: null,
    equivalents: [],
    changesConstructs: [],
    label: "Calm, low-motion screens",
  },
  chunking: {
    key: "chunking",
    tokens: ["chunking", "chunked_instruction", "chunked_instructions", "smaller_steps", "one_step_at_a_time"],
    channel: "renderer",
    renderFlag: "chunking",
    responseMethod: null,
    capability: null,
    equivalents: [],
    changesConstructs: ["planning_sequencing"],
    label: "One step at a time",
  },
  simplified_language: {
    key: "simplified_language",
    tokens: ["simplified_language", "simplified_copy", "plain_language"],
    channel: "renderer",
    renderFlag: "simplifiedCopy",
    responseMethod: null,
    capability: null,
    equivalents: [],
    changesConstructs: ["vocabulary", "reading_comprehension", "target_language_proficiency"],
    label: "Simpler wording",
  },
  visual_supports: {
    key: "visual_supports",
    tokens: ["visual_supports", "visuals_first", "picture_supports", "visual_schedule"],
    channel: "renderer",
    renderFlag: "visualsFirst",
    responseMethod: null,
    capability: null,
    equivalents: [],
    changesConstructs: [],
    label: "Picture supports",
  },
  reduced_choices: {
    key: "reduced_choices",
    tokens: ["reduced_choices", "fewer_choices"],
    channel: "renderer",
    renderFlag: "reducedChoices",
    responseMethod: null,
    capability: null,
    equivalents: [],
    // Fewer answer options change the item's demand (guessing rate), so the
    // evidence is declared as such rather than silently equated.
    changesConstructs: [...LEARNING_CONSTRUCTS],
    label: "Fewer answer choices",
  },
  breaks: {
    key: "breaks",
    tokens: ["breaks", "break_reminders", "frequent_breaks", "movement_breaks", "sensory_breaks"],
    channel: "renderer",
    renderFlag: "breakReminders",
    responseMethod: null,
    capability: null,
    equivalents: [],
    changesConstructs: [],
    label: "Breaks when needed",
  },
  switch_access: {
    key: "switch_access",
    tokens: ["switch_access", "switch_scanning", "switch_scan", "switch"],
    channel: "input",
    renderFlag: "switchScan",
    responseMethod: "switch",
    capability: "switch_scan",
    equivalents: [{ route: "adult_provided", description: "Partner-assisted scanning with an adult" }],
    changesConstructs: ["handwriting"],
    label: "Switch access",
  },
  aac: {
    key: "aac",
    tokens: ["aac", "aac_device", "communication_board"],
    channel: "input",
    renderFlag: null,
    responseMethod: "aac",
    capability: "aac",
    equivalents: [{ route: "adult_provided", description: "Partner-assisted AAC with the learner's own system" }],
    changesConstructs: ["speech_production", "handwriting"],
    label: "AAC to answer",
  },
  keyboard_input: {
    key: "keyboard_input",
    tokens: ["keyboard", "keyboard_access", "keyboard_input", "typing", "word_processor"],
    channel: "input",
    renderFlag: null,
    responseMethod: "type",
    capability: "keyboard",
    equivalents: [{ route: "adult_provided", description: "An adult types exactly what the learner says or signs" }],
    changesConstructs: ["handwriting"],
    label: "Typing instead of writing",
  },
  speech_to_text: {
    key: "speech_to_text",
    tokens: ["speech_to_text", "voice_input", "speech_support", "dictation"],
    channel: "input",
    renderFlag: null,
    responseMethod: "voice",
    capability: "speech_recognition",
    equivalents: [{ route: "adult_provided", description: "An adult writes down exactly what the learner says" }],
    changesConstructs: ["spelling_transcription", "handwriting"],
    label: "Speaking answers",
  },
  scribe: {
    key: "scribe",
    tokens: ["scribe", "partner_assisted", "partner_response"],
    channel: "input",
    renderFlag: null,
    responseMethod: "partner",
    capability: null,
    equivalents: [],
    changesConstructs: ["spelling_transcription", "handwriting"],
    label: "An adult records the answer",
  },
  // D-I: the access-barrier recommendation proposes `response_mode_flexibility`
  // ("misses track with how answers had to be given"). Its effect reuses the
  // existing mechanisms only: every response method stays accepted on every
  // step and the response-method switcher is always offered (lesson-shell
  // D1), and the renderer's voice-input route (`voiceSupport`) is instructed
  // on — required ones are forced on even when a derived profile had it off.
  // No single method is promoted (responseMethod null): the learner picks.
  alternative_response: {
    key: "alternative_response",
    tokens: [
      "alternative_response",
      "alternate_response",
      "alternative_response_method",
      "response_mode_flexibility",
      "flexible_response",
      "flexible_response_options",
    ],
    channel: "input",
    renderFlag: "voiceSupport",
    responseMethod: null,
    capability: null,
    equivalents: [{ route: "adult_provided", description: "An adult records the answer the learner gives in their own way" }],
    // Answering another way changes exactly what the other input supports
    // change: the motor/written/spoken production a task might elicit.
    changesConstructs: ["spelling_transcription", "handwriting", "speech_production"],
    label: "Other ways to answer",
  },
  calculator: {
    key: "calculator",
    tokens: ["calculator"],
    channel: "tool",
    renderFlag: null,
    responseMethod: null,
    capability: null,
    equivalents: [{ route: "adult_provided", description: "The learner uses their own calculator" }],
    changesConstructs: ["calculation", "math_fact_fluency"],
    inapplicableConstructs: [
      "decoding", "reading_fluency", "vocabulary", "reading_comprehension", "listening_comprehension",
      "written_composition", "sentence_formulation", "spelling_transcription", "handwriting",
      "speech_production", "expressive_language", "receptive_language", "target_language_proficiency",
      "target_language_listening", "historical_reasoning", "source_analysis", "creative_expression",
      "musical_perception", "musical_performance", "motor_performance", "social_understanding",
      "self_management",
    ],
    label: "Calculator",
  },
  manipulatives: {
    key: "manipulatives",
    tokens: ["manipulatives", "concrete_materials"],
    channel: "tool",
    renderFlag: null,
    responseMethod: null,
    capability: null,
    equivalents: [{ route: "adult_provided", description: "The learner uses real objects to model the problem" }],
    changesConstructs: [],
    label: "Hands-on objects",
  },
  graphic_organizer: {
    key: "graphic_organizer",
    tokens: ["graphic_organizer", "graphic_organisers", "graphic_organizers"],
    channel: "tool",
    renderFlag: null,
    responseMethod: null,
    capability: null,
    equivalents: [{ route: "adult_provided", description: "The learner uses a printed organizer" }],
    changesConstructs: ["planning_sequencing", "written_composition"],
    label: "Graphic organizer",
  },
  // CC2 (CS1): a typeface, not bigger text. It used to be read as
  // large_text, so a learner who chose it got larger text and the same face.
  dyslexia_font: {
    key: "dyslexia_font",
    tokens: ["dyslexia_font", "dyslexia_friendly_font", "dyslexic_font"],
    channel: "renderer",
    renderFlag: "dyslexiaFont",
    responseMethod: null,
    capability: null,
    equivalents: [],
    changesConstructs: [],
    label: "Easier-to-read letters",
  },
  // CC2 (CS3): no confetti, no decorative animation, no sound effects, no
  // dense backgrounds. Presentation only: the lesson's content and demand
  // are unchanged.
  low_stimulation: {
    key: "low_stimulation",
    tokens: ["low_stimulation", "reduced_stimulation", "sensory_safe"],
    channel: "renderer",
    renderFlag: "lowStimulation",
    responseMethod: null,
    capability: null,
    equivalents: [],
    changesConstructs: [],
    label: "Quiet, low-stimulation screens",
  },
  // B6.7: a non-pressuring visual countdown. It never fails, locks or
  // penalises a step when the time passes; content and demand unchanged.
  visual_timer: {
    key: "visual_timer",
    tokens: ["visual_timer", "visualtimer", "time_timer", "a_visual_timer"],
    channel: "renderer",
    renderFlag: "visualTimer",
    responseMethod: null,
    capability: "visual_timer",
    undeclaredCapabilityIsMissing: true,
    equivalents: [],
    changesConstructs: [],
    label: "Visual timer",
  },
  // B6.7: a first-then strip showing what comes now and what comes next.
  first_then: {
    key: "first_then",
    tokens: [
      "first_then",
      "firstthen",
      "first_then_board",
      "first_then_strip",
      // "First–then board" with an en dash normalizes to this.
      "firstthen_board",
    ],
    channel: "renderer",
    renderFlag: "firstThen",
    responseMethod: null,
    capability: "first_then",
    undeclaredCapabilityIsMissing: true,
    equivalents: [],
    changesConstructs: [],
    label: "First, then",
  },
};

/**
 * THE accommodation-token normalization (D-H). Every consumer that matches
 * an accommodation — this catalogue, the access-plan resolver and the
 * lesson-shell renderer's flag mapping — goes through it, so a free-text
 * label from evidence ("Read aloud", "Text-to-speech", "AAC (device)") and a
 * stored snake_case token mean the same thing everywhere:
 * lowercase, trim, whitespace / hyphens / slashes → "_", other punctuation
 * dropped, repeated / edge underscores collapsed.
 */
export function normalizeSupportToken(token: string): string {
  return String(token)
    .trim()
    .toLowerCase()
    .replace(/[\s\-/]+/g, "_")
    .replace(/[^a-z0-9_]/g, "")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "");
}

/**
 * A small, explicit synonym table for free-text labels evidence uses for
 * the KNOWN supports that are not catalogue tokens. Exact (normalized)
 * phrases only — nothing is pattern-guessed, so an unrecognised label stays
 * unmapped and is reported (`unmappedRequired`) for adult review instead of
 * being read as some other support.
 */
export const SUPPORT_TOKEN_SYNONYMS: Readonly<Record<string, SupportKey>> = {
  audio_support: "read_aloud",
  read_to_learner: "read_aloud",
  read_to_student: "read_aloud",
  aac_system: "aac",
  augmentative_communication: "aac",
  augmentative_and_alternative_communication: "aac",
  augmentative_alternative_communication: "aac",
  communication_device: "aac",
  // AAC phrasings the tutor vocabulary already read as AAC (tutor-svc
  // resolveAccommodations matches through this table — one vocabulary).
  communication_support: "aac",
  core_board: "aac",
  speech_generating_device: "aac",
  additional_time: "extended_time",
  time_and_a_half: "extended_time",
};

const TOKEN_INDEX: ReadonlyMap<string, SupportKey> = new Map([
  ...SUPPORT_KEYS.flatMap((key) => SUPPORT_CATALOG[key].tokens.map((t) => [t, key] as const)),
  ...Object.entries(SUPPORT_TOKEN_SYNONYMS),
]);

/** The canonical support a stored token or free-text label means, or null when unmapped. */
export function supportKeyForToken(token: string): SupportKey | null {
  return TOKEN_INDEX.get(normalizeSupportToken(token)) ?? null;
}

/** True when any of the accommodations means one of the given supports. */
export function hasSupportToken(accommodations: readonly string[] | null | undefined, ...keys: SupportKey[]): boolean {
  if (!accommodations) return false;
  return accommodations.some((a) => {
    const key = supportKeyForToken(a);
    return key !== null && keys.includes(key);
  });
}

/* ---------------------------- Requirements ------------------------------ */

export interface SupportRequirementSource {
  token: string;
  authority: SupportAuthority;
}

export interface LearnerSupportPreference {
  token: string;
  /** "on" selects the support; "off" asks to turn it off (never wins over required). */
  preference: "on" | "off";
}

export interface SupportRequirement {
  key: SupportKey;
  level: SupportLevel;
  authorities: SupportAuthority[];
  sourceTokens: string[];
  channel: SupportChannel;
  /** Approved accommodations never fade with instructional scaffolds. */
  fadeable: false;
  taskValidity: SupportTaskValidity;
  /** The task constructs this support changes (taskValidity = declared_change). */
  affectedConstructs: LearningConstruct[];
  label: string;
}

export interface SupportConflict {
  key: SupportKey;
  kind: "learner_off_preference_vs_required";
  resolution: "required_support_kept";
  /** Routed to the existing human review workflow; never resolved silently. */
  reviewRoute: "profile_review";
}

export interface ContractSupports {
  version: typeof SUPPORT_REQUIREMENTS_VERSION;
  /** Governing-profile outcome the requirements were read under. */
  governingProfileStatus: "approved" | "none_on_file";
  requirements: SupportRequirement[];
  /** Required tokens with no catalog meaning — unknown, never assumed met. */
  unmappedRequired: SupportRequirementSource[];
  conflicts: SupportConflict[];
  /** Response methods the task can accept for this learner. */
  compatibleResponseMethods: string[];
  /** Constructs the task measures (from the subject access policy). */
  measuredConstructs: LearningConstruct[];
  /** sha256 over requirements (no learner identity) — cache/version binding. */
  fingerprint: string;
}

export interface ResolveSupportRequirementsInput {
  governingProfileStatus: "approved" | "none_on_file";
  /** Required accommodations on the governing revision, with their authority. */
  required: readonly SupportRequirementSource[];
  /** Brain/state accommodation tokens (evidence-derived → recommended). */
  activeAccommodations?: readonly string[];
  /** Access-plan-derived recommendations. */
  accessPlan?: Pick<AccessPlan, "audioSupport" | "visualSupport" | "stepSize" | "breakPolicy" | "responseMode"> | null;
  /** The learner's own stored preferences. */
  learnerPreferences?: readonly LearnerSupportPreference[];
  /** Constructs the task measures. Empty = unknown (validity evaluated as valid). */
  measuredConstructs: readonly LearningConstruct[];
  /** Response methods the platform offers (lesson-shell RESPONSE_METHODS). */
  offeredResponseMethods: readonly string[];
  /** Supports the subject policy declares inapplicable to every task here. */
  inapplicableSupports?: readonly SupportKey[];
}

const LEVEL_RANK: Record<SupportLevel, number> = { required: 3, recommended: 2, learner_selected: 1 };

function taskValidityOf(
  def: SupportDefinition,
  constructs: readonly LearningConstruct[],
  inapplicable: readonly SupportKey[] = [],
): {
  validity: SupportTaskValidity;
  affected: LearningConstruct[];
} {
  if (inapplicable.includes(def.key)) return { validity: "not_applicable", affected: [] };
  if (constructs.length > 0 && def.inapplicableConstructs && constructs.every((c) => def.inapplicableConstructs!.includes(c))) {
    return { validity: "not_applicable", affected: [] };
  }
  const affected = constructs.filter((c) => def.changesConstructs.includes(c));
  return affected.length > 0 ? { validity: "declared_change", affected } : { validity: "valid", affected: [] };
}

/**
 * Resolve the learner's supports for ONE task. Required beats recommended
 * beats learner-selected for the same support; a learner "off" preference
 * on a required support is a recorded conflict, never a removal.
 */
export function resolveSupportRequirements(input: ResolveSupportRequirementsInput): ContractSupports {
  const byKey = new Map<SupportKey, { level: SupportLevel; authorities: Set<SupportAuthority>; tokens: Set<string> }>();
  const add = (key: SupportKey, level: SupportLevel, authority: SupportAuthority, token: string) => {
    const cur = byKey.get(key);
    if (!cur) {
      byKey.set(key, { level, authorities: new Set([authority]), tokens: new Set([token]) });
      return;
    }
    // Authorities describe the source of the EFFECTIVE level: a higher level
    // replaces them, an equal level joins them, and a lower-level signal
    // (often derived from the requirement itself, e.g. an access plan that
    // turned audio on BECAUSE read-aloud is required) never adds authority.
    if (LEVEL_RANK[level] > LEVEL_RANK[cur.level]) {
      cur.level = level;
      cur.authorities = new Set([authority]);
      cur.tokens = new Set([token]);
    } else if (LEVEL_RANK[level] === LEVEL_RANK[cur.level]) {
      cur.authorities.add(authority);
      cur.tokens.add(token);
    }
  };

  const unmappedRequired: SupportRequirementSource[] = [];
  for (const src of input.required) {
    const key = supportKeyForToken(src.token);
    if (!key) {
      unmappedRequired.push({ token: normalizeSupportToken(src.token), authority: src.authority });
      continue;
    }
    add(key, "required", src.authority, normalizeSupportToken(src.token));
  }
  for (const token of input.activeAccommodations ?? []) {
    const key = supportKeyForToken(token);
    if (key) add(key, "recommended", "system", normalizeSupportToken(token));
  }
  const plan = input.accessPlan;
  if (plan) {
    if (plan.audioSupport) add("read_aloud", "recommended", "baseline", "access_plan.audioSupport");
    if (plan.visualSupport === "high" || plan.visualSupport === "moderate") {
      add("visual_supports", "recommended", "baseline", `access_plan.visualSupport=${plan.visualSupport}`);
    }
    if (plan.stepSize !== "standard") add("chunking", "recommended", "baseline", `access_plan.stepSize=${plan.stepSize}`);
    if (plan.breakPolicy === "frequent") add("breaks", "recommended", "baseline", "access_plan.breakPolicy=frequent");
    if (plan.responseMode === "aac") add("aac", "recommended", "baseline", "access_plan.responseMode=aac");
    if (plan.responseMode === "switch") add("switch_access", "recommended", "baseline", "access_plan.responseMode=switch");
  }

  const conflicts: SupportConflict[] = [];
  for (const pref of input.learnerPreferences ?? []) {
    const key = supportKeyForToken(pref.token);
    if (!key) continue;
    if (pref.preference === "on") {
      add(key, "learner_selected", "learner", normalizeSupportToken(pref.token));
    } else if (byKey.get(key)?.level === "required") {
      conflicts.push({ key, kind: "learner_off_preference_vs_required", resolution: "required_support_kept", reviewRoute: "profile_review" });
    } else if (byKey.get(key)?.level === "learner_selected") {
      byKey.delete(key);
    }
  }

  const requirements: SupportRequirement[] = [...byKey.entries()]
    .map(([key, v]) => {
      const def = SUPPORT_CATALOG[key];
      const { validity, affected } = taskValidityOf(def, input.measuredConstructs, input.inapplicableSupports);
      return {
        key,
        level: v.level,
        authorities: [...v.authorities].sort(),
        sourceTokens: [...v.tokens].sort(),
        channel: def.channel,
        fadeable: false as const,
        taskValidity: validity,
        affectedConstructs: affected,
        label: def.label,
      };
    })
    .sort((a, b) => SUPPORT_KEYS.indexOf(a.key) - SUPPORT_KEYS.indexOf(b.key));

  // Every offered method stays available (nothing is ever taken away by a
  // profile); a REQUIRED input support is listed first so renderers open
  // with it.
  const requiredMethods = requirements
    .filter((r) => r.level === "required" && SUPPORT_CATALOG[r.key].responseMethod)
    .map((r) => SUPPORT_CATALOG[r.key].responseMethod!);
  const compatibleResponseMethods = [...new Set([...requiredMethods, ...input.offeredResponseMethods])];

  const fingerprintBody = {
    version: SUPPORT_REQUIREMENTS_VERSION,
    requirements: requirements.map((r) => ({ key: r.key, level: r.level, taskValidity: r.taskValidity })),
    unmapped: unmappedRequired.map((u) => u.token).sort(),
  };
  return {
    version: SUPPORT_REQUIREMENTS_VERSION,
    governingProfileStatus: input.governingProfileStatus,
    requirements,
    unmappedRequired,
    conflicts,
    compatibleResponseMethods,
    measuredConstructs: [...input.measuredConstructs],
    fingerprint: `sha256:${sha256Hex(stableStringify(fingerprintBody))}`,
  };
}

/**
 * Required supports can never fade with instructional scaffolding: the
 * access plan an independent learner earns may lose PROMPTS, never the
 * approved access in force (P06). Applied after `resolveAccessLevel`.
 */
export function applyRequiredSupportFloor(plan: AccessPlan, supports: Pick<ContractSupports, "requirements">): AccessPlan {
  const required = new Set(supports.requirements.filter((r) => r.level === "required").map((r) => r.key));
  if (required.size === 0) return plan;
  const next: AccessPlan = { ...plan };
  if (required.has("read_aloud")) next.audioSupport = true;
  if (required.has("chunking") && next.stepSize === "standard") next.stepSize = "small";
  if (required.has("breaks")) next.breakPolicy = "frequent";
  if (required.has("visual_supports") && (next.visualSupport === "none" || next.visualSupport === "light")) next.visualSupport = "moderate";
  // Same precedence as resolveAccessLevel (D-G): a required AAC support
  // replaces any non-AAC mode (touch default, typing, speech) but keeps an
  // AAC-compatible access route (switch / eye_gaze / partner_assisted).
  if (required.has("aac")) {
    if (!AAC_COMPATIBLE_RESPONSE_MODES.has(next.responseMode)) next.responseMode = "aac";
  } else if (required.has("switch_access")) next.responseMode = "switch";
  return next;
}

/**
 * The RenderProfile flags the client must receive for the REQUIRED supports.
 * The render profile is derived from brain accommodations; an approved
 * requirement on the governing revision must reach the renderer even when
 * the brain copy lacks it.
 */
export function requiredRenderFlags(supports: Pick<ContractSupports, "requirements">): SupportRenderFlag[] {
  return supports.requirements
    .filter((r) => r.level === "required" && SUPPORT_CATALOG[r.key].renderFlag)
    .map((r) => SUPPORT_CATALOG[r.key].renderFlag!);
}

/* ----------------------------- Readiness -------------------------------- */

export type SupportDeliveryState = "available" | "unavailable" | "unknown" | "not_applicable";
export type SupportRoute = "primary" | "equivalent" | "adult_provided";
/**
 * How much the server can honestly say about delivery:
 *   server_verified  — the server itself provides it (no timer exists, cues are captions);
 *   server_instructed — the payload instructs the renderer; device delivery unconfirmed;
 *   client_declared  — the client declared the capability it needs;
 *   adult_attested   — an adult attested they are providing it;
 *   unverified       — nothing confirms it.
 */
export type SupportVerification = "server_verified" | "server_instructed" | "client_declared" | "adult_attested" | "unverified";

export const SUPPORT_RECOVERY_ACTIONS = [
  "retry",
  "use_equivalent_route",
  "switch_response_method",
  "adult_attest_support",
  "save_and_exit",
  "request_profile_review",
  "contact_operator",
] as const;
export type SupportRecoveryAction = (typeof SUPPORT_RECOVERY_ACTIONS)[number];

export const SUPPORT_READINESS_REASON_CODES = [
  "required_support_unmapped",
  "required_support_undeliverable",
  "client_capability_undeclared",
  "client_capability_missing",
  "equivalent_route_in_use",
  "adult_attested_support",
  "learner_preference_conflict",
] as const;
export type SupportReadinessReasonCode = (typeof SUPPORT_READINESS_REASON_CODES)[number];

export interface SupportDelivery {
  key: SupportKey;
  level: SupportLevel;
  state: SupportDeliveryState;
  route: SupportRoute | null;
  verification: SupportVerification;
  reasonCode: SupportReadinessReasonCode | null;
  /** The equivalent route description, when one stands in. */
  equivalent: string | null;
}

export type SupportReadinessStatus = "ready" | "ready_with_equivalent" | "ready_unverified" | "blocked_recoverable";

/** The conformance verdict alongside the instruction-contract checks. */
export interface RequiredSupportCheck {
  check: "required_support";
  verdict: "pass" | "fail" | "unresolved" | "not_applicable";
  note: string;
}

export interface SupportReadiness {
  version: typeof SUPPORT_READINESS_VERSION;
  policyVersion: typeof SUPPORT_CONFORMANCE_POLICY_VERSION;
  status: SupportReadinessStatus;
  supports: SupportDelivery[];
  reasonCodes: SupportReadinessReasonCode[];
  recoveryActions: SupportRecoveryAction[];
  check: RequiredSupportCheck;
}

export interface ServedTaskSupportFacts {
  /** RenderProfile flags the served payload carries. */
  renderFlags: Partial<Record<SupportRenderFlag, boolean>>;
  /** Response methods the served task accepts. */
  acceptedResponseMethods: readonly string[];
  /** True when the served task includes narrated/recorded media (explainer, video). */
  includesMedia: boolean;
  /** True when every media item served carries captions (cues/VTT). */
  mediaCaptioned: boolean;
  /** True when the served media has a described (audio-description) variant. */
  mediaDescribed: boolean;
  /** True when the served task contains a timed item (none in the lesson shell today). */
  hasTimedItems: boolean;
}

export interface EvaluateSupportReadinessInput {
  supports: ContractSupports;
  served: ServedTaskSupportFacts;
  /** Capabilities the client declared; absent key = undeclared (unknown). */
  clientCapabilities?: Partial<Record<ClientCapability, boolean>> | null;
  /** Supports an adult on the request attested they are providing. */
  adultAttestations?: readonly SupportKey[];
}

/**
 * Per-check enforcement (`support-conformance-policy/1`). A KNOWN
 * undeliverable required support blocks with a recoverable state; an
 * unmapped token or an undeclared client capability is recorded and
 * surfaced for adult review — blocking on a mapping gap would punish the
 * learner for the platform's vocabulary defect.
 */
export const SUPPORT_CONFORMANCE_POLICY: Readonly<Record<
  "required_support_undeliverable" | "client_capability_missing" | "required_support_unmapped" | "client_capability_undeclared",
  "enforce" | "record"
>> = {
  required_support_undeliverable: "enforce",
  client_capability_missing: "enforce",
  required_support_unmapped: "record",
  client_capability_undeclared: "record",
};

function evaluateOne(
  req: SupportRequirement,
  input: EvaluateSupportReadinessInput,
): SupportDelivery {
  const def = SUPPORT_CATALOG[req.key];
  const caps = input.clientCapabilities ?? null;
  const attested = (input.adultAttestations ?? []).includes(req.key);
  const base = { key: req.key, level: req.level, equivalent: null as string | null };
  const adultEquivalent = def.equivalents.find((e) => e.route === "adult_provided");

  if (req.taskValidity === "not_applicable") {
    return { ...base, state: "not_applicable", route: null, verification: "server_verified", reasonCode: null };
  }

  switch (def.channel) {
    case "timing": {
      // The lesson shell has no timed items: extra time is satisfied by
      // construction. A timed task would need its timer lifted.
      if (!input.served.hasTimedItems) {
        return { ...base, state: "available", route: "primary", verification: "server_verified", reasonCode: null };
      }
      return { ...base, state: "unavailable", route: null, verification: "server_verified", reasonCode: "required_support_undeliverable" };
    }
    case "media": {
      if (!input.served.includesMedia) {
        return { ...base, state: "not_applicable", route: null, verification: "server_verified", reasonCode: null };
      }
      const ok = req.key === "captions" ? input.served.mediaCaptioned : input.served.mediaDescribed;
      return ok
        ? { ...base, state: "available", route: "primary", verification: "server_verified", reasonCode: null }
        : { ...base, state: "unavailable", route: null, verification: "server_verified", reasonCode: "required_support_undeliverable" };
    }
    case "tool": {
      if (attested && adultEquivalent) {
        return { ...base, state: "available", route: "adult_provided", verification: "adult_attested", reasonCode: "adult_attested_support", equivalent: adultEquivalent.description };
      }
      // The lesson shell ships no calculator / manipulative / organizer tool.
      return { ...base, state: "unavailable", route: null, verification: "server_verified", reasonCode: "required_support_undeliverable" };
    }
    case "renderer":
    case "input": {
      const instructed = def.renderFlag ? input.served.renderFlags[def.renderFlag] === true : true;
      const methodOk = def.responseMethod ? input.served.acceptedResponseMethods.includes(def.responseMethod) : true;
      if (!instructed || !methodOk) {
        if (attested && adultEquivalent) {
          return { ...base, state: "available", route: "adult_provided", verification: "adult_attested", reasonCode: "adult_attested_support", equivalent: adultEquivalent.description };
        }
        return { ...base, state: "unavailable", route: null, verification: "server_verified", reasonCode: "required_support_undeliverable" };
      }
      if (!def.capability) {
        return { ...base, state: "available", route: "primary", verification: "server_instructed", reasonCode: null };
      }
      const stated = caps ? caps[def.capability] : undefined;
      // B6.7: for a support an older client cannot render, silence is "no".
      const declared = stated === undefined && def.undeclaredCapabilityIsMissing ? false : stated;
      if (declared === true) {
        return { ...base, state: "available", route: "primary", verification: "client_declared", reasonCode: null };
      }
      if (declared === false) {
        const alt = def.equivalents.find(
          (e): e is Extract<SupportEquivalent, { route: "alternate_capability" }> =>
            e.route === "alternate_capability" && caps?.[e.capability] === true,
        );
        if (alt) {
          return { ...base, state: "available", route: "equivalent", verification: "client_declared", reasonCode: "equivalent_route_in_use", equivalent: alt.description };
        }
        if (attested && adultEquivalent) {
          return { ...base, state: "available", route: "adult_provided", verification: "adult_attested", reasonCode: "adult_attested_support", equivalent: adultEquivalent.description };
        }
        return { ...base, state: "unavailable", route: null, verification: "client_declared", reasonCode: "client_capability_missing" };
      }
      // Undeclared: instructed, but delivery on this device is unknown.
      return { ...base, state: "unknown", route: "primary", verification: "server_instructed", reasonCode: "client_capability_undeclared" };
    }
    default:
      return { ...base, state: "unknown", route: null, verification: "unverified", reasonCode: null };
  }
}

/**
 * Evaluate whether the chosen task + client can satisfy the learner's
 * supports. Only REQUIRED supports decide readiness; recommended and
 * learner-selected supports are reported with the same honesty but never
 * block.
 */
export function evaluateSupportReadiness(input: EvaluateSupportReadinessInput): SupportReadiness {
  const supports = input.supports.requirements.map((req) => evaluateOne(req, input));
  const required = supports.filter((s) => s.level === "required");
  const reasonCodes = new Set<SupportReadinessReasonCode>();
  for (const s of required) if (s.reasonCode) reasonCodes.add(s.reasonCode);
  if (input.supports.unmappedRequired.length > 0) reasonCodes.add("required_support_unmapped");
  if (input.supports.conflicts.length > 0) reasonCodes.add("learner_preference_conflict");

  const enforced = [...reasonCodes].filter(
    (c) => (SUPPORT_CONFORMANCE_POLICY as Record<string, string>)[c] === "enforce",
  );
  const blocked = required.some((s) => s.state === "unavailable") && enforced.length > 0;
  const unverified = required.some((s) => s.state === "unknown") || input.supports.unmappedRequired.length > 0;
  const equivalent = required.some((s) => s.route === "equivalent" || s.route === "adult_provided");

  const status: SupportReadinessStatus = blocked
    ? "blocked_recoverable"
    : unverified
      ? "ready_unverified"
      : equivalent
        ? "ready_with_equivalent"
        : "ready";

  const actions = new Set<SupportRecoveryAction>();
  if (blocked) {
    actions.add("retry");
    const blockedKeys = required.filter((s) => s.state === "unavailable").map((s) => s.key);
    if (blockedKeys.some((k) => SUPPORT_CATALOG[k].equivalents.some((e) => e.route === "adult_provided"))) actions.add("adult_attest_support");
    if (blockedKeys.some((k) => SUPPORT_CATALOG[k].channel === "input")) actions.add("switch_response_method");
    if (blockedKeys.some((k) => SUPPORT_CATALOG[k].equivalents.some((e) => e.route === "alternate_capability"))) actions.add("use_equivalent_route");
    actions.add("save_and_exit");
  }
  if (input.supports.unmappedRequired.length > 0 || input.supports.conflicts.length > 0) actions.add("request_profile_review");

  const requiredCount = required.length + input.supports.unmappedRequired.length;
  const check: RequiredSupportCheck =
    requiredCount === 0
      ? { check: "required_support", verdict: "not_applicable", note: "no required supports on the governing profile" }
      : blocked
        ? {
            check: "required_support",
            verdict: "fail",
            note: `required support cannot be delivered by this task/client: ${required.filter((s) => s.state === "unavailable").map((s) => s.key).join(", ")}`,
          }
        : unverified
          ? {
              check: "required_support",
              verdict: "unresolved",
              note: [
                input.supports.unmappedRequired.length > 0 ? `unmapped required support: ${input.supports.unmappedRequired.map((u) => u.token).join(", ")}` : null,
                required.some((s) => s.state === "unknown") ? `client capability undeclared for: ${required.filter((s) => s.state === "unknown").map((s) => s.key).join(", ")}` : null,
              ].filter(Boolean).join("; "),
            }
          : { check: "required_support", verdict: "pass", note: `every required support has a delivery route (${required.map((s) => `${s.key}:${s.route}`).join(", ")})` };

  return {
    version: SUPPORT_READINESS_VERSION,
    policyVersion: SUPPORT_CONFORMANCE_POLICY_VERSION,
    status,
    supports,
    reasonCodes: [...reasonCodes].sort(),
    recoveryActions: SUPPORT_RECOVERY_ACTIONS.filter((a) => actions.has(a)),
    check,
  };
}

/* ------------------------ Interaction-time facts ------------------------ */

/**
 * What the CLIENT may report about a support during interaction. These are
 * claims about interaction, never authority: they cannot change profile
 * status, certify correctness or upgrade mastery. `used` means the learner
 * actively invoked it (e.g. tapped "Read it"), not that they benefited.
 */
export const CLIENT_SUPPORT_DELIVERY_STATES = ["presented", "used", "unavailable", "restored"] as const;
export type ClientSupportDeliveryState = (typeof CLIENT_SUPPORT_DELIVERY_STATES)[number];

/** Why a reported unavailability happened — always an access/system fact. */
export const SUPPORT_UNAVAILABLE_CAUSES = [
  "tts_failed",
  "audio_output_unavailable",
  "speech_recognition_failed",
  "recognition_ambiguous",
  "input_device_unavailable",
  "network_failure",
  "media_failed",
  "other_system_fault",
] as const;
export type SupportUnavailableCause = (typeof SUPPORT_UNAVAILABLE_CAUSES)[number];

/**
 * Whether an outcome given while a REQUIRED support was reported unavailable
 * is learning evidence at all. An inaccessible task cannot produce a
 * conceptual error: the result is an access barrier, not a miss.
 */
export function accessBarrierFor(args: {
  requiredKeys: readonly SupportKey[];
  unavailableKeys: readonly SupportKey[];
}): { barrier: boolean; keys: SupportKey[] } {
  const keys = args.requiredKeys.filter((k) => args.unavailableKeys.includes(k));
  return { barrier: keys.length > 0, keys };
}
