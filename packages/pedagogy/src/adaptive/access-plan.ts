/**
 * Access-level resolver (spec §7) — HOW material is presented, decided by
 * EVIDENCE, never by diagnosis or age.
 *
 * Pure policy: inputs are the learner's adaptive/access evidence and the
 * lesson's curriculum target; output is the subject-specific AccessPlan the
 * planner persists, the generator obeys, the composer renders, and the
 * tutors receive. Rules are deliberately legible — every mapping cites the
 * evidence it keys on, because every line here must be explainable to a
 * parent (§17).
 *
 * The resolver NEVER touches the curriculum target. Lower access never
 * means a lower objective.
 */
import {
  AAC_COMPATIBLE_RESPONSE_MODES,
  LANGUAGE_COMPLEXITY_CAP_SOURCES,
  type AccessPlan,
  type AccessProfile,
  type AdaptationExplanation,
  type CognitiveLearningProfile,
  type EvidenceSource,
  type ResponseMode,
  type ScaffoldTier,
} from "./types.js";
import { hasSupportToken } from "./support-requirements.js";
import { supportPresentationFor, type LearnerSupportProfile } from "./support-presentation.js";

export interface ResolveAccessLevelInput {
  subjectKey: string;
  /** From the curriculum target — the anchor the plan may not change. */
  targetGrade: string;
  /** Per-subject delivery band from placement (curriculum_alignment). */
  deliveryLevel: string;
  /** Persisted access evidence (baseline + adult-entered), when present. */
  accessProfile?: Partial<AccessProfile> | null;
  cognitiveProfile?: Partial<CognitiveLearningProfile> | null;
  /**
   * The stored support profile (`learners.support_profile`, CC5). When present
   * it alone decides choice load, visual support and step size, through
   * `presentationFor` and `academicTargetFor`.
   */
  supportProfile?: LearnerSupportProfile | null;
  /**
   * Legacy `functioning_level`, read only for rows with no support profile.
   * It never caps choices (D1; CX1 made the same removal in brain-svc).
   */
  functioningLevel?: string;
  /** Accommodation tokens currently active (IEP et al. — never faded here). */
  activeAccommodations?: readonly string[];
  /** Baseline learning-profile evidence. */
  baseline?: {
    readingDifficulty?: boolean;
    /** Best→worst modality keys from the baseline profile. */
    modalityOrder?: readonly string[];
    frustrationTolerance?: "low" | "moderate" | "high" | "not_assessed";
    processingSpeedMs?: number;
    attentionRunLength?: number;
  } | null;
  /** Persisted scaffold rung 0..3 for the lesson's skill. */
  scaffoldRung?: number;
}

/** The most choices a plan presents when nothing reduces it. */
const PLAN_CHOICE_CEILING = 4;

const RUNG_TO_TIER: Record<number, ScaffoldTier> = {
  3: "high",
  2: "moderate",
  1: "light",
  0: "independent",
};


function bandFloor(a: string, b: string): string {
  const order = ["K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"];
  const ia = order.indexOf(a);
  const ib = order.indexOf(b);
  if (ia < 0) return b;
  if (ib < 0) return a;
  return order[Math.min(ia, ib)]!;
}

/**
 * The adult-set language-complexity cap on a profile, or null. Provenance
 * travels with the value: `languageComplexityLevel` is a cap only when
 * `languageComplexitySource` names an adult source (simplified language as a
 * deliberate accommodation). Revisions written before D7 carry the baseline's
 * GLOBAL θ band in `languageComplexityLevel` with no source — no adult writer
 * ever set that key — so an unattributed (or `baseline`) value is not a cap.
 * Pure.
 */
export function adultLanguageComplexityCap(
  access: Partial<AccessProfile> | null | undefined,
): string | null {
  const level = access?.languageComplexityLevel;
  const source = access?.languageComplexitySource;
  if (typeof level !== "string" || level.length === 0) return null;
  return typeof source === "string" && LANGUAGE_COMPLEXITY_CAP_SOURCES.has(source) ? level : null;
}

export interface ResolvedAccessLevel {
  plan: AccessPlan;
  /** One explanation per non-default decision — persisted by the planner. */
  explanations: AdaptationExplanation[];
}

export function resolveAccessLevel(input: ResolveAccessLevelInput): ResolvedAccessLevel {
  const explanations: AdaptationExplanation[] = [];
  const now = new Date().toISOString();
  const ev = (source: EvidenceSource["source"], detail: string): EvidenceSource => ({
    source,
    detail,
    at: now,
  });

  const support = supportPresentationFor({
    supportProfile: input.supportProfile ?? null,
    subject: input.subjectKey,
    adult: { accommodations: input.activeAccommodations ?? [] },
    legacyFunctioningLevel: input.functioningLevel ?? null,
  });
  const access = input.accessProfile ?? {};
  const cognitive = input.cognitiveProfile ?? {};
  const baseline = input.baseline ?? {};

  // --- Language + reading load ------------------------------------------
  // Language complexity is THIS SUBJECT's delivery band (D7), so a subject's
  // own placement — and a parent-approved delivery change on it — moves its
  // language and reading demand. A profile language level only CAPS it, and
  // only when an adult set it (adultLanguageComplexityCap); a baseline-
  // derived global band never overrides the subject band. Reading DEMAND
  // additionally floors to the reading access level when one is on file — a
  // math lesson may run at instructional band 3 while its word problems stay
  // at the learner's reading band 2. The target grade is never read here.
  const languageCap = adultLanguageComplexityCap(access);
  const languageComplexity = languageCap ? bandFloor(languageCap, input.deliveryLevel) : input.deliveryLevel;
  const readingDemand = access.readingAccessLevel
    ? bandFloor(access.readingAccessLevel, languageComplexity)
    : languageComplexity;
  if (readingDemand !== input.targetGrade) {
    explanations.push({
      decision: `reading demand capped at grade ${readingDemand}`,
      reason: `placement/access evidence puts comfortable reading at grade ${readingDemand}; the grade-${input.targetGrade} objective is unchanged`,
      evidenceSources: [
        ev(
          "baseline",
          `deliveryLevel=${input.deliveryLevel}, readingAccessLevel=${access.readingAccessLevel ?? "n/a"}` +
            (languageCap ? `, languageComplexityCap=${languageCap} (${access.languageComplexitySource})` : ""),
        ),
      ],
      confidence: 0.8,
      learnerFacingSummary: "We use words that feel comfortable so you can focus on the ideas.",
      parentFacingSummary: `Lessons keep grade-${input.targetGrade} goals but are written at a grade-${readingDemand} reading level.`,
      teacherFacingSummary: `Reading demand capped at ${readingDemand}; target standard remains grade ${input.targetGrade}.`,
    });
  }

  // --- Audio / read-aloud -------------------------------------------------
  const modalityOrder = baseline.modalityOrder ?? [];
  const audioBeatsReading =
    modalityOrder.includes("auditory") &&
    modalityOrder.includes("reading") &&
    modalityOrder.indexOf("auditory") < modalityOrder.indexOf("reading");
  // Accommodations are matched through the support catalogue's shared
  // normalization + synonym table (D-H), so "Read aloud", "Text-to-speech"
  // and "read-aloud" all mean read_aloud; an unrecognised label moves
  // nothing here and is reported by the support plan (unmappedRequired).
  const readAloudAccommodation = hasSupportToken(input.activeAccommodations, "read_aloud");
  const audioSupport =
    access.requiresReadAloud === true ||
    access.audioSupportRequired === true ||
    baseline.readingDifficulty === true ||
    readAloudAccommodation ||
    audioBeatsReading ||
    support.presentation.audioRequired;
  if (audioSupport) {
    explanations.push({
      decision: "read-aloud enabled",
      reason: baseline.readingDifficulty
        ? "the baseline flagged reading difficulty"
        : "accommodations or modality evidence favour audio",
      evidenceSources: [ev(access.requiresReadAloud || readAloudAccommodation ? "iep" : "baseline", "readAloud evidence")],
      confidence: 0.9,
      learnerFacingSummary: "You can listen to anything instead of reading it.",
      parentFacingSummary: "Read-aloud is on for every instruction and question.",
      teacherFacingSummary: "Audio support active (baseline/accommodation evidence).",
    });
  }

  // --- Visuals -------------------------------------------------------------
  const visualsStrong = modalityOrder[0] === "visual";
  const visualSupport: AccessPlan["visualSupport"] =
    access.visualSupportLevel ?? (support.visualsFirst ? "high" : visualsStrong ? "moderate" : "light");

  // --- Response mode + choices ---------------------------------------------
  // Precedence (D-G). Every baseline revision carries a responseMode — the
  // assessment writer's neutral default is "touch" — so the profile's mode
  // alone can never prove an adult chose it over an AAC accommodation.
  //   1. An AAC need (profile requiresAAC, or an `aac` accommodation, required
  //      or active — the planner passes brain tokens ∪ required entries) sets
  //      "aac", UNLESS the profile names an AAC-compatible access route
  //      (switch / eye_gaze / partner_assisted): that is how the learner
  //      operates their AAC, so an adult's explicit choice there is kept.
  //      Any other mode (touch, typing, speech) conflicts with the AAC need
  //      and yields. Nothing is taken away: every response method stays
  //      offered to the learner (lesson-shell D1).
  //   2. Otherwise the profile's mode is honoured as recorded.
  //   3. Otherwise "touch".
  // The response mode never feeds language complexity or reading demand.
  const profileMode = access.responseMode as ResponseMode | undefined;
  const aacNeed = access.requiresAAC === true || hasSupportToken(input.activeAccommodations, "aac");
  const responseMode: ResponseMode = aacNeed
    ? profileMode && AAC_COMPATIBLE_RESPONSE_MODES.has(profileMode)
      ? profileMode
      : "aac"
    : profileMode ?? "touch";
  const requiresAAC = aacNeed || responseMode === "aac";
  // Choice load comes from the subject's placement, an assessed early stage or
  // an adult's choice (presentationFor). No communication mode, access route
  // or legacy label lowers it.
  const choiceCount = Math.min(
    access.choiceCountMax ?? Number.POSITIVE_INFINITY,
    support.presentation.choiceLoad,
    PLAN_CHOICE_CEILING,
  );

  // --- Pace, chunking, breaks ----------------------------------------------
  const rawFrustration = baseline.frustrationTolerance;
  const frustration =
    rawFrustration && rawFrustration !== "not_assessed" ? rawFrustration : "high";
  const scaffoldRung = input.scaffoldRung ?? 1;
  const stepSize: AccessPlan["stepSize"] =
    access.instructionChunkSize === "short" || scaffoldRung >= 3 || support.chunked
      ? "micro"
      : scaffoldRung === 2 || frustration === "low"
        ? "small"
        : "standard";
  const breakPolicy: AccessPlan["breakPolicy"] =
    access.requiresSensoryBreaks || frustration === "low"
      ? "frequent"
      : frustration === "moderate"
        ? "standard"
        : "minimal";
  const attentionIsDefault =
    cognitive.isDefault === true ||
    (Array.isArray(cognitive.defaultedFields) &&
      cognitive.defaultedFields.includes("attentionEnduranceMinutes"));
  const measuredAttention = attentionIsDefault ? undefined : cognitive.attentionEnduranceMinutes;
  const attention = measuredAttention ?? (frustration === "low" ? 10 : 20);
  const estimatedSessionLengthMinutes = Math.max(5, Math.min(30, attention));
  const processingTimeMultiplier = access.processingTimeMultiplier ?? 1;

  // --- Scaffold + prompting -------------------------------------------------
  const scaffoldLevel = RUNG_TO_TIER[Math.max(0, Math.min(3, scaffoldRung))] ?? "light";
  const examplesRequired = scaffoldRung >= 2 ? 2 : 1;
  const hintPolicy: AccessPlan["hintPolicy"] =
    scaffoldRung >= 2 ? "after_first_error" : "on_request";
  const promptHierarchy = [
    "independent_attempt",
    "visual_model",
    "worked_example",
    "verbal_hint",
    "guided_solve_together",
  ];

  const plan: AccessPlan = {
    languageComplexity,
    readingDemand,
    visualSupport,
    audioSupport,
    responseMode,
    choiceCount: Number.isFinite(choiceCount) ? choiceCount : PLAN_CHOICE_CEILING,
    stepSize,
    examplesRequired,
    hintPolicy,
    promptHierarchy,
    breakPolicy,
    estimatedSessionLengthMinutes: Math.round(estimatedSessionLengthMinutes * processingTimeMultiplier),
    scaffoldLevel,
  };

  if (support.presentation.choiceLoad < PLAN_CHOICE_CEILING && plan.choiceCount === support.presentation.choiceLoad) {
    const early = support.academicTarget === "early_learning";
    explanations.push({
      decision: `choices limited to ${plan.choiceCount}`,
      reason: early
        ? "the learner's assessed early learning stage sets how many options they choose among"
        : "an adult chose fewer choices for this learner",
      evidenceSources: [ev(early ? "baseline" : "iep", `choiceLoad=${support.presentation.choiceLoad}`)],
      confidence: 0.9,
      learnerFacingSummary: "You choose from a few clear options at a time.",
      parentFacingSummary: `Questions show ${plan.choiceCount} options at a time; the learning goal is unchanged.`,
      teacherFacingSummary: `Choice load ${plan.choiceCount} from ${early ? "the early learning stage" : "an adult accommodation"}; not from communication mode.`,
    });
  }

  if (requiresAAC) {
    explanations.push({
      decision: "AAC-compatible responses",
      reason: "the learner's response mode is AAC — comprehension is assessed through their mode, never assumed low because of it",
      evidenceSources: [ev("iep", `responseMode=${responseMode}`)],
      confidence: 0.95,
      learnerFacingSummary: "You answer in the way that works for you.",
      parentFacingSummary: "All questions accept AAC responses.",
      teacherFacingSummary: `Response mode: ${responseMode === "aac" ? "AAC" : `${responseMode} (AAC access route)`}. Do not interpret mode as comprehension level.`,
    });
  }

  return { plan, explanations };
}
