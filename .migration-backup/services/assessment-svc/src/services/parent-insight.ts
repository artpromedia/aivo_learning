/**
 * Parent-assessment insight engine.
 *
 * The platform previously reduced a parent intake to ONE coarse global
 * "functioning level" (`level-router.ts`) derived from three communication
 * signals, and dropped reported diagnoses on the floor. That is exactly the
 * shortcut AIVO must not take: a single global level is not a substitute for
 * a multidimensional profile, and a reported diagnosis is documented
 * background — never an automatic ability or functioning adjustment.
 *
 * This module turns the canonical parent assessment (plus any teacher /
 * therapist / co-parent informant rows) into a deterministic, explainable
 * `ParentAssessmentInsightProfile`: domain-specific, evidence-backed insights
 * that each declare their evidence source and type (reported / observed /
 * documented / inferred), a calibrated confidence, an alternative
 * interpretation, and what the insight implies for *assessment planning* vs
 * *instruction*. It surfaces contradictions between informants, the evidence
 * that is missing, and — only when warranted — educational referral
 * indicators phrased with uncertainty and qualified-professional language.
 *
 * Hard boundaries enforced here (see `assertNoDiagnosticClaims`):
 *   - AIVO never asserts a learner "has" / "does not have" a condition.
 *   - A reported diagnosis is stored as documented context, and is NOT used
 *     to set ability, functioning, or difficulty.
 *   - Access/communication/motor support needs never imply low academic
 *     ability.
 *   - Referral suggestions are educational, uncertain, and point to a
 *     qualified professional — they are not diagnoses.
 *
 * Pure: no DB, no IO, no workspace deps. The route layer loads the rows and
 * calls `generateParentInsightProfile`.
 */

export const PARENT_INSIGHT_RULE_VERSION = "parent-insight-1.0.0";

// ---------------------------------------------------------------------------
// Vocabulary
// ---------------------------------------------------------------------------

export type EvidenceType = "reported" | "observed" | "documented" | "inferred";

export type InformantRelationship =
  | "parent"
  | "caregiver"
  | "teacher"
  | "therapist"
  | "self";

/** Source of an insight: a human informant, or AIVO's own inference. */
export type InsightSource = InformantRelationship | "aivo";

// "unknown" is the explicit no-signal value (the adult answered "I'm not
// sure / not observed / doesn't apply", BD-1 item 1): a complete answer that
// every consumer reads as "no access signal — presentation defaults".
export type CommunicationMode =
  | "verbal"
  | "mixed"
  | "sign_language"
  | "aac_device"
  | "limited_verbal"
  | "non_verbal"
  | "pre_symbolic"
  | "unknown";

export type DeviceInteraction =
  | "independent"
  | "with_prompts"
  | "guided"
  | "switch_access"
  | "eye_gaze"
  | "partner_assisted"
  | "hand_over_hand"
  | "unknown";

export type ResponseMethod =
  | "typing"
  | "voice"
  | "touch_select"
  | "switch_scan"
  | "eye_gaze"
  | "partner_response"
  | "unknown";

export type PreferredPace = "slow" | "steady" | "fast";

/**
 * Reported academic comfort. Accepts the unioned vocabulary of both repos'
 * intakes (web-v2: new/growing/confident/advanced; enterprise web:
 * new/buildingLevel/ongrade/loves) plus explicit grade-relative bands.
 */
export type ComfortBand =
  | "new"
  | "growing"
  | "building"
  | "buildingLevel"
  | "approaching"
  | "confident"
  | "ongrade"
  | "on_grade"
  | "advanced"
  | "above_grade"
  | "loves";

// ---------------------------------------------------------------------------
// Canonical input (the richer parent-assessment section model)
// ---------------------------------------------------------------------------

export interface CanonicalParentAssessment {
  // Provenance
  submitterRelationship?: InformantRelationship;

  // Background / documented context
  diagnoses?: string[];
  services?: string[];

  // Goals, strengths, interests
  goals?: string[];
  strengths?: { loves?: string; goodAt?: string[]; motivates?: string };
  interests?: string[];

  // Academic (reported comfort + free-text concern note)
  reading?: { comfort?: ComfortBand; notes?: string };
  writing?: { comfort?: ComfortBand; notes?: string };
  math?: { comfort?: ComfortBand; notes?: string };
  language?: {
    receptive?: ComfortBand;
    expressive?: ComfortBand;
    pragmatic?: ComfortBand;
    notes?: string;
  };

  // Communication & access
  communication?: {
    mode?: CommunicationMode;
    aacUsed?: boolean;
    receptive?: string;
    expressive?: string;
    pragmatic?: string;
    notes?: string;
  };
  deviceInteraction?: DeviceInteraction;
  responseMethod?: ResponseMethod;

  // Executive function & attention
  attention?: {
    focusWindowMinutes?: number;
    breakStyle?: string;
    movementHelps?: boolean;
    sustained?: "short" | "moderate" | "long";
  };
  workingMemory?: SupportRating;
  taskInitiation?: SupportRating;
  planningOrganization?: SupportRating;
  cognitiveFlexibility?: SupportRating;

  // Regulation & motivation
  frustration?: { triggers?: string[]; calmingStrategies?: string[] };
  emotionalRegulation?: SupportRating;
  motivation?: { rewardsThatHelp?: string[]; avoidanceFactors?: string[] };

  // Sensory & motor
  sensory?: { sensitivities?: string[]; seekingOrAvoiding?: string };
  motorAccess?: SupportRating | { fineMotor?: SupportRating; notes?: string };

  // Adaptive / functional
  adaptiveSkills?: SupportRating;
  safetyAwareness?: SupportRating;
  routines?: { needsCoaching?: boolean; notes?: string };
  pace?: PreferredPace;

  // Accommodations & concerns
  accommodations?: {
    known?: string[];
    extendedTime?: boolean;
    readAloud?: boolean;
    speechToText?: boolean;
  };
  concerns?: string;
}

/** A coarse functional support rating used by several functional domains. */
export type SupportRating = "independent" | "emerging" | "with_support" | "significant_support";

/**
 * A non-parent informant (teacher, therapist, co-parent). Only the fields a
 * given informant can speak to need be present; everything degrades
 * gracefully when absent. Used for corroboration and contradiction detection.
 */
export interface InformantSubmission {
  relationship: InformantRelationship;
  submittedByUserId?: string;
  discipline?: string; // e.g. "speech", "occupational"
  reading?: { comfort?: ComfortBand };
  writing?: { comfort?: ComfortBand };
  math?: { comfort?: ComfortBand };
  attention?: { sustained?: "short" | "moderate" | "long" };
  communication?: { mode?: CommunicationMode };
  strengths?: string[];
  challenges?: string[];
  observations?: string;
}

export interface ParentInsightInput {
  learnerId: string;
  assessmentId: string;
  tenantId?: string;
  primary: CanonicalParentAssessment;
  informants?: InformantSubmission[];
}

// ---------------------------------------------------------------------------
// Output contracts (Section 4 of the audit brief)
// ---------------------------------------------------------------------------

export interface ConfidenceEstimate {
  value: number; // 0..1
  band: "very_low" | "low" | "moderate" | "high";
  basis: string;
  informantCount: number;
  /** Parent intake is reported, never directly observed by AIVO. */
  hasDirectEvidence: boolean;
}

export interface EvidenceBackedInsight {
  domain: string;
  claim: string;
  evidenceSource: InsightSource;
  /** The specific response/observation that supports the claim. */
  supportingResponse: string;
  evidenceType: EvidenceType;
  confidence: number; // 0..1
  alternativeInterpretation: string;
  assessmentImplication: string;
  instructionalImplication: string;
  professionalReviewRecommended: boolean;
}

export type SupportNeed =
  | "none_indicated"
  | "monitor"
  | "some_support"
  | "substantial_support"
  | "unknown";

export interface DomainInsight {
  domain: string;
  summary: string;
  supportNeed: SupportNeed;
  insights: EvidenceBackedInsight[];
  confidence: ConfidenceEstimate;
  planningImplications: string[];
}

export interface AcademicDomainPrior {
  domain: "reading" | "writing" | "math" | "language";
  reportedComfort: string | null;
  /** A HYPOTHESIS to test in the baseline, never a placement. */
  priorBand:
    | "below_grade_hypothesis"
    | "approaching_grade_hypothesis"
    | "on_grade_hypothesis"
    | "above_grade_hypothesis"
    | "unknown";
  hypothesisToTest: string;
  evidenceType: EvidenceType;
  source: InsightSource;
  confidence: ConfidenceEstimate;
  instructionalImplication: string;
  note: string;
}

export interface ModalityHypothesis {
  modality: string;
  rationale: string;
  evidenceType: EvidenceType;
  source: InsightSource;
  confidence: number;
}

export interface AccessRequirement {
  requirement: string;
  reason: string;
  evidenceType: EvidenceType;
  source: InsightSource;
  /** Does this access need say anything about academic ability? Always false. */
  impliesAbility: false;
}

export interface AccommodationEvidence {
  accommodation: string;
  evidenceType: EvidenceType;
  source: InsightSource;
  note: string;
}

export interface PlanningConstraint {
  constraint: string;
  rationale: string;
  evidenceType: EvidenceType;
  source: InsightSource;
}

export interface EvidenceConflict {
  domain: string;
  description: string;
  positions: Array<{ source: InsightSource; value: string; evidenceType: EvidenceType }>;
  resolution: string;
}

export interface MissingEvidence {
  domain: string;
  why: string;
  howToCollect: string;
}

export interface ReferralIndicator {
  area: string;
  rationale: string;
  recommendedProfessionals: string[];
  urgency: "routine" | "timely";
  /** Fixed uncertainty + qualified-professional framing. Never a diagnosis. */
  uncertaintyStatement: string;
  isDiagnosis: false;
}

/** Documented background context — stored verbatim, never an AIVO claim. */
export interface DocumentedCondition {
  label: string;
  source: InsightSource;
  evidenceType: "documented";
  usedToSetAbility: false;
  note: string;
}

export interface ParentAssessmentInsightProfile {
  learnerId: string;
  assessmentId: string;
  version: string;

  strengths: EvidenceBackedInsight[];
  interests: EvidenceBackedInsight[];

  communication: DomainInsight;
  socialInteraction: DomainInsight;
  sensoryProcessing: DomainInsight;
  executiveFunction: DomainInsight;
  emotionalRegulation: DomainInsight;
  adaptiveSkills: DomainInsight;
  motorAccess: DomainInsight;

  reading: AcademicDomainPrior;
  writing: AcademicDomainPrior;
  math: AcademicDomainPrior;
  language: AcademicDomainPrior;

  attentionAndEndurance: DomainInsight;
  preferredModalities: ModalityHypothesis[];
  accessRequirements: AccessRequirement[];
  knownAccommodations: AccommodationEvidence[];
  assessmentPlanningConstraints: PlanningConstraint[];

  documentedConditions: DocumentedCondition[];
  contradictions: EvidenceConflict[];
  missingEvidence: MissingEvidence[];
  referralIndicators: ReferralIndicator[];
  confidenceByDomain: Record<string, ConfidenceEstimate>;

  boundary: {
    isDiagnostic: false;
    disclaimer: string;
  };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const BOUNDARY_DISCLAIMER =
  "AIVO is an educational personalization tool. These are observed learning " +
  "patterns and parent-reported information, not a clinical or psychoeducational " +
  "evaluation. AIVO does not diagnose any condition and cannot determine whether " +
  "a learner has or does not have a disability.";

const REFERRAL_UNCERTAINTY =
  "This is an educational observation, not a diagnosis. AIVO cannot determine " +
  "whether any condition is present. Please discuss with a qualified professional, " +
  "who can decide whether a formal evaluation is appropriate.";

function band(value: number): ConfidenceEstimate["band"] {
  if (value >= 0.7) return "high";
  if (value >= 0.5) return "moderate";
  if (value >= 0.3) return "low";
  return "very_low";
}

/**
 * Calibrate confidence. Parent intake is *reported*, never directly observed,
 * so a single reported signal is capped at "moderate"; cross-informant
 * corroboration raises it; an unresolved contradiction lowers it.
 */
function confidence(opts: {
  informantCount: number;
  contradicted?: boolean;
  present: boolean;
}): ConfidenceEstimate {
  if (!opts.present) {
    return {
      value: 0.1,
      band: "very_low",
      basis: "No evidence collected for this domain.",
      informantCount: 0,
      hasDirectEvidence: false,
    };
  }
  let value = 0.5; // single reported source
  let basis = "Single parent-reported source; not directly observed by AIVO.";
  if (opts.informantCount >= 2 && !opts.contradicted) {
    value = 0.75;
    basis = "Corroborated by multiple informants (still reported, not direct task evidence).";
  }
  if (opts.contradicted) {
    value = 0.3;
    basis = "Informants disagree; treat as a hypothesis and collect direct evidence.";
  }
  return {
    value,
    band: band(value),
    basis,
    informantCount: opts.informantCount,
    hasDirectEvidence: false,
  };
}

function nonEmpty(s?: string | null): s is string {
  return typeof s === "string" && s.trim().length > 0;
}

function list(a?: string[]): string[] {
  return Array.isArray(a) ? a.filter(nonEmpty) : [];
}

/** Normalize a reported comfort band to a coarse rank: 0 low … 3 high. */
function comfortRank(c?: ComfortBand): number | null {
  if (!c) return null;
  switch (c) {
    case "new":
      return 0;
    case "growing":
    case "building":
    case "buildingLevel":
    case "approaching":
      return 1;
    case "confident":
    case "ongrade":
    case "on_grade":
      return 2;
    case "advanced":
    case "above_grade":
    case "loves":
      return 3;
    default:
      return null;
  }
}

function priorBandFromRank(rank: number | null): AcademicDomainPrior["priorBand"] {
  if (rank === null) return "unknown";
  if (rank <= 0) return "below_grade_hypothesis";
  if (rank === 1) return "approaching_grade_hypothesis";
  if (rank === 2) return "on_grade_hypothesis";
  return "above_grade_hypothesis";
}

function ratingToSupportNeed(r?: SupportRating): SupportNeed {
  switch (r) {
    case "independent":
      return "none_indicated";
    case "emerging":
      return "monitor";
    case "with_support":
      return "some_support";
    case "significant_support":
      return "substantial_support";
    default:
      return "unknown";
  }
}

// ---------------------------------------------------------------------------
// Engine
// ---------------------------------------------------------------------------

export function generateParentInsightProfile(
  input: ParentInsightInput,
): ParentAssessmentInsightProfile {
  const a = input.primary;
  const informants = input.informants ?? [];
  const submitter: InsightSource = a.submitterRelationship ?? "parent";

  const confidenceByDomain: Record<string, ConfidenceEstimate> = {};
  const contradictions: EvidenceConflict[] = [];
  const missingEvidence: MissingEvidence[] = [];
  const referralIndicators: ReferralIndicator[] = [];
  const planningConstraints: PlanningConstraint[] = [];
  const accessRequirements: AccessRequirement[] = [];
  const preferredModalities: ModalityHypothesis[] = [];
  const documentedConditions: DocumentedCondition[] = [];

  // --- Strengths & interests -------------------------------------------------
  const strengths: EvidenceBackedInsight[] = [];
  if (nonEmpty(a.strengths?.loves)) {
    strengths.push(
      strengthInsight("passion", a.strengths!.loves!, submitter, "Anchor activities and word problems in this interest to sustain engagement."),
    );
  }
  for (const s of list(a.strengths?.goodAt)) {
    strengths.push(strengthInsight("skill", s, submitter, `Use "${s}" as a confidence-building entry point and a bridge to harder skills.`));
  }
  const interests: EvidenceBackedInsight[] = list(a.interests).map((i) =>
    strengthInsight("interest", i, submitter, `Theme practice items around ${i}; do not score the theme itself.`, "interests"),
  );

  // --- Academic priors (reported comfort → hypothesis to test) --------------
  const reading = academicPrior("reading", a.reading?.comfort, a.reading?.notes, submitter, informants, contradictions);
  const writing = academicPrior("writing", a.writing?.comfort, a.writing?.notes, submitter, informants, contradictions);
  const math = academicPrior("math", a.math?.comfort, a.math?.notes, submitter, informants, contradictions);
  const language = academicPrior(
    "language",
    a.language?.receptive ?? a.language?.expressive,
    a.language?.notes,
    submitter,
    informants,
    contradictions,
  );
  confidenceByDomain.reading = reading.confidence;
  confidenceByDomain.writing = writing.confidence;
  confidenceByDomain.math = math.confidence;
  confidenceByDomain.language = language.confidence;
  for (const ap of [reading, writing, math, language]) {
    if (ap.priorBand === "unknown") {
      missingEvidence.push({
        domain: ap.domain,
        why: `No parent-reported comfort for ${ap.domain}.`,
        howToCollect: `Administer direct ${ap.domain} tasks in the baseline to establish a starting point.`,
      });
    }
  }

  // --- Communication & access -----------------------------------------------
  const mode = a.communication?.mode;
  const usesAac = a.communication?.aacUsed === true || mode === "aac_device";
  const commInsights: EvidenceBackedInsight[] = [];
  let commSupport: SupportNeed = "unknown";

  if (mode) {
    commSupport = mode === "verbal" || mode === "mixed" ? "none_indicated" : "some_support";
    commInsights.push({
      domain: "communication",
      claim: `Primary communication mode is reported as "${mode}".`,
      evidenceSource: submitter,
      supportingResponse: `communication.mode = ${mode}`,
      evidenceType: "reported",
      confidence: 0.5,
      alternativeInterpretation:
        "Reported mode may differ by context (home vs. school) or have changed since intake.",
      assessmentImplication:
        "Select baseline tasks and a response method compatible with this mode; verify comprehension separately from expressive output.",
      instructionalImplication:
        "Deliver instruction and accept responses in a way that matches this communication mode.",
      professionalReviewRecommended: mode === "non_verbal" || mode === "pre_symbolic",
    });
  }
  if (usesAac) {
    accessRequirements.push({
      requirement: "AAC-compatible response capture",
      reason: "Learner uses augmentative/alternative communication; spoken or free-typed responses must not be required.",
      evidenceType: "reported",
      source: submitter,
      impliesAbility: false,
    });
    planningConstraints.push({
      constraint:
        "Present receptive-language and conceptual tasks through AAC-compatible selection; never infer low ability from communication or motor access.",
      rationale: "Uses AAC — access mode is independent of conceptual understanding.",
      evidenceType: "reported",
      source: submitter,
    });
    commInsights.push(guardAbilityVsAccess("AAC use", "communication", submitter));
  }

  // Device interaction / response method → access, never ability.
  const device = a.deviceInteraction;
  if (device === "hand_over_hand" || device === "partner_assisted") {
    accessRequirements.push({
      requirement: "Partner-assisted / facilitated response path with facilitator protocol",
      reason: `Device interaction reported as "${device}"; independent completion may not be valid.`,
      evidenceType: "reported",
      source: submitter,
      impliesAbility: false,
    });
    planningConstraints.push({
      constraint:
        "Record who facilitated, the prompting provided, and whether the response was independent; mark conclusions that cannot be validly drawn.",
      rationale: `Reported "${device}" interaction requires a facilitator protocol to keep evidence valid.`,
      evidenceType: "reported",
      source: submitter,
    });
    commInsights.push(guardAbilityVsAccess(`"${device}" device interaction`, "motor_access", submitter));
  }
  if (a.responseMethod === "switch_scan" || device === "switch_access") {
    accessRequirements.push({
      requirement: "Switch-scanning compatible activities (no touch/drag-only items)",
      reason: "Learner accesses via switch scanning.",
      evidenceType: "reported",
      source: submitter,
      impliesAbility: false,
    });
  }
  if (a.responseMethod === "eye_gaze" || device === "eye_gaze") {
    accessRequirements.push({
      requirement: "Eye-gaze compatible selection (no touch-only targets)",
      reason: "Learner accesses via eye gaze.",
      evidenceType: "reported",
      source: submitter,
      impliesAbility: false,
    });
  }

  // Cross-informant communication-mode contradiction.
  for (const inf of informants) {
    if (inf.communication?.mode && mode && inf.communication.mode !== mode) {
      contradictions.push({
        domain: "communication",
        description: `Parent reports communication mode "${mode}" but ${inf.relationship} reports "${inf.communication.mode}".`,
        positions: [
          { source: submitter, value: mode, evidenceType: "reported" },
          { source: inf.relationship, value: inf.communication.mode, evidenceType: "reported" },
        ],
        resolution: "Collect a direct communication sample across contexts before fixing a mode; lower confidence until resolved.",
      });
    }
  }
  const commContradicted = contradictions.some((c) => c.domain === "communication");
  const communication = domainInsight(
    "communication",
    commInsights,
    commSupport,
    confidence({ informantCount: 1 + informants.filter((i) => i.communication?.mode).length, contradicted: commContradicted, present: !!mode || usesAac }),
    planningConstraints.filter((p) => p.constraint.includes("AAC") || p.constraint.includes("facilitat")).map((p) => p.constraint),
  );
  confidenceByDomain.communication = communication.confidence;
  if (!mode && !usesAac) {
    missingEvidence.push({
      domain: "communication",
      why: "No communication mode reported.",
      howToCollect: "Observe receptive direction-following and an expressive/choice-making task in the baseline.",
    });
  }

  // --- Social interaction (kept distinct from communication) ----------------
  const socialSignals: EvidenceBackedInsight[] = [];
  const pragmatic = a.language?.pragmatic ?? a.communication?.pragmatic;
  if (nonEmpty(typeof pragmatic === "string" ? pragmatic : undefined) || comfortRank(a.language?.pragmatic) !== null) {
    socialSignals.push({
      domain: "social_interaction",
      claim: "Parent provided information about social/pragmatic communication.",
      evidenceSource: submitter,
      supportingResponse: `pragmatic = ${String(pragmatic)}`,
      evidenceType: "reported",
      confidence: 0.4,
      alternativeInterpretation: "Social behavior is highly context-dependent; home and peer settings may differ.",
      assessmentImplication: "Use light social/SEL observation tasks (help-seeking, turn-taking) rather than a single score.",
      instructionalImplication: "Offer structured, low-stakes social opportunities and scaffold help-seeking.",
      professionalReviewRecommended: false,
    });
  }
  const socialInteraction = domainInsight(
    "social_interaction",
    socialSignals,
    socialSignals.length ? "monitor" : "unknown",
    confidence({ informantCount: 1, present: socialSignals.length > 0 }),
    ["Observe perspective-taking and help-seeking; do not derive social traits from a questionnaire."],
  );
  confidenceByDomain.socialInteraction = socialInteraction.confidence;
  if (!socialSignals.length) {
    missingEvidence.push({
      domain: "social_interaction",
      why: "No social/pragmatic information reported.",
      howToCollect: "Add SEL observation tasks (emotion recognition, help-seeking) to the baseline.",
    });
  }

  // --- Sensory processing ----------------------------------------------------
  const sensitivities = list(a.sensory?.sensitivities);
  const sensoryInsights: EvidenceBackedInsight[] = [];
  for (const s of sensitivities) {
    sensoryInsights.push({
      domain: "sensory_processing",
      claim: `Reported sensitivity to ${s}.`,
      evidenceSource: submitter,
      supportingResponse: `sensory.sensitivities includes "${s}"`,
      evidenceType: "reported",
      confidence: 0.5,
      alternativeInterpretation: `What looks like ${s} sensitivity may be situational or a response to novelty.`,
      assessmentImplication: `Lower ${s}-related load during assessment and watch for a sensory-break request signal.`,
      instructionalImplication: `Reduce ${s} load in lessons and provide a predictable way to request a break.`,
      professionalReviewRecommended: false,
    });
  }
  if (nonEmpty(a.sensory?.seekingOrAvoiding)) {
    planningConstraints.push({
      constraint: `Plan for a ${a.sensory!.seekingOrAvoiding} sensory profile (pacing, stimulation level, break schedule).`,
      rationale: "Reported sensory seeking/avoiding pattern.",
      evidenceType: "reported",
      source: submitter,
    });
  }
  const sensoryProcessing = domainInsight(
    "sensory_processing",
    sensoryInsights,
    sensoryInsights.length ? "some_support" : "unknown",
    confidence({ informantCount: 1, present: sensoryInsights.length > 0 }),
    sensitivities.length ? [`Control sensory load: ${sensitivities.join(", ")}.`] : [],
  );
  confidenceByDomain.sensoryProcessing = sensoryProcessing.confidence;

  // --- Executive function ----------------------------------------------------
  const efInsights: EvidenceBackedInsight[] = [];
  const efRatings: Array<[string, SupportRating | undefined]> = [
    ["working_memory", a.workingMemory],
    ["task_initiation", a.taskInitiation],
    ["planning_organization", a.planningOrganization],
    ["cognitive_flexibility", a.cognitiveFlexibility],
  ];
  let efWorst: SupportNeed = "unknown";
  for (const [key, rating] of efRatings) {
    if (!rating) continue;
    const need = ratingToSupportNeed(rating);
    efWorst = worseSupport(efWorst, need);
    efInsights.push({
      domain: `executive_function.${key}`,
      claim: `${key.replace(/_/g, " ")} reported as "${rating}".`,
      evidenceSource: submitter,
      supportingResponse: `${key} = ${rating}`,
      evidenceType: "reported",
      confidence: 0.5,
      alternativeInterpretation: "Executive demands vary by task interest and structure; a low rating may be task-specific.",
      assessmentImplication: `Probe ${key.replace(/_/g, " ")} with a short direct task before concluding.`,
      instructionalImplication: needToScaffold(key, need),
      professionalReviewRecommended: false,
    });
  }
  const executiveFunction = domainInsight(
    "executive_function",
    efInsights,
    efWorst,
    confidence({ informantCount: 1, present: efInsights.length > 0 }),
    efInsights.length ? ["Scaffold initiation/planning; use working-memory and inhibition probes in the baseline."] : [],
  );
  confidenceByDomain.executiveFunction = executiveFunction.confidence;

  // --- Emotional regulation --------------------------------------------------
  const triggers = list(a.frustration?.triggers);
  const calming = list(a.frustration?.calmingStrategies);
  const erInsights: EvidenceBackedInsight[] = [];
  for (const t of triggers) {
    erInsights.push({
      domain: "emotional_regulation",
      claim: `Frustration trigger reported: ${t}.`,
      evidenceSource: submitter,
      supportingResponse: `frustration.triggers includes "${t}"`,
      evidenceType: "reported",
      confidence: 0.55,
      alternativeInterpretation: "Triggers can be context-specific; the underlying need may be predictability or control.",
      assessmentImplication: `Design assessment to minimize "${t}"; pre-plan a recovery path if it appears.`,
      instructionalImplication: `Pre-empt "${t}" and teach/reinforce known calming strategies.`,
      professionalReviewRecommended: false,
    });
    if (/transition|unpredict|change|surprise|new/i.test(t)) {
      planningConstraints.push({
        constraint: "Use explicit transition warnings and predictable activity ordering; schedule breaks around transitions.",
        rationale: `Reported distress around "${t}".`,
        evidenceType: "reported",
        source: submitter,
      });
    }
  }
  if (calming.length) {
    planningConstraints.push({
      constraint: `Have known calming strategies ready: ${calming.join(", ")}.`,
      rationale: "Parent-reported strategies that help this learner recover.",
      evidenceType: "reported",
      source: submitter,
    });
  }
  const emotionalRegulation = domainInsight(
    "emotional_regulation",
    erInsights,
    triggers.length ? "some_support" : "unknown",
    confidence({ informantCount: 1, present: triggers.length > 0 || calming.length > 0 || !!a.emotionalRegulation }),
    triggers.length ? ["Frustration controls reduce difficulty without prematurely terminating valid evidence collection."] : [],
  );
  confidenceByDomain.emotionalRegulation = emotionalRegulation.confidence;

  // --- Adaptive / functional skills -----------------------------------------
  const adaptiveInsights: EvidenceBackedInsight[] = [];
  if (a.adaptiveSkills) {
    adaptiveInsights.push(simpleRatingInsight("adaptive_skills", a.adaptiveSkills, submitter));
  }
  if (a.safetyAwareness) {
    adaptiveInsights.push(simpleRatingInsight("safety_awareness", a.safetyAwareness, submitter));
  }
  const adaptiveSkills = domainInsight(
    "adaptive_skills",
    adaptiveInsights,
    adaptiveInsights.length ? worstOfRatings([a.adaptiveSkills, a.safetyAwareness]) : "unknown",
    confidence({ informantCount: 1, present: adaptiveInsights.length > 0 }),
    [],
  );
  confidenceByDomain.adaptiveSkills = adaptiveSkills.confidence;

  // --- Motor access ----------------------------------------------------------
  const motorRating: SupportRating | undefined =
    typeof a.motorAccess === "string"
      ? a.motorAccess
      : (a.motorAccess && "fineMotor" in a.motorAccess ? a.motorAccess.fineMotor : undefined);
  const motorInsights: EvidenceBackedInsight[] = [];
  if (motorRating) {
    motorInsights.push(simpleRatingInsight("motor_access", motorRating, submitter));
    motorInsights.push(guardAbilityVsAccess("reported motor-access support need", "motor_access", submitter));
  }
  const motorAccess = domainInsight(
    "motor_access",
    motorInsights,
    motorRating ? ratingToSupportNeed(motorRating) : "unknown",
    confidence({ informantCount: 1, present: motorInsights.length > 0 || !!device }),
    motorRating ? ["Separate motor-access errors from conceptual errors when scoring."] : [],
  );
  confidenceByDomain.motorAccess = motorAccess.confidence;

  // --- Attention & endurance -------------------------------------------------
  const attnInsights: EvidenceBackedInsight[] = [];
  const focusWin = a.attention?.focusWindowMinutes;
  const sustained = a.attention?.sustained;
  if (typeof focusWin === "number" || sustained) {
    attnInsights.push({
      domain: "attention_endurance",
      claim: `Reported attention: ${typeof focusWin === "number" ? `${focusWin} min focus window` : `${sustained} sustained attention`}.`,
      evidenceSource: submitter,
      supportingResponse: typeof focusWin === "number" ? `attention.focusWindowMinutes = ${focusWin}` : `attention.sustained = ${sustained}`,
      evidenceType: "reported",
      confidence: 0.5,
      alternativeInterpretation: "Attention is highly dependent on interest and task difficulty; reported windows may understate engaged attention.",
      assessmentImplication: "Cap session length and schedule breaks accordingly; measure attention run-length directly.",
      instructionalImplication: "Chunk lessons to the reported window and offer movement breaks if they help.",
      professionalReviewRecommended: false,
    });
  }
  // Attention contradiction (Section 4 example: teacher sustained vs home short).
  for (const inf of informants) {
    if (inf.attention?.sustained && sustained && inf.attention.sustained !== sustained) {
      contradictions.push({
        domain: "attention_endurance",
        description: `Parent reports "${sustained}" attention but ${inf.relationship} reports "${inf.attention.sustained}".`,
        positions: [
          { source: submitter, value: sustained, evidenceType: "reported" },
          { source: inf.relationship, value: inf.attention.sustained, evidenceType: "reported" },
        ],
        resolution: "Measure attention run-length directly across contexts; do not pick one report.",
      });
    }
  }
  const attnContradicted = contradictions.some((c) => c.domain === "attention_endurance");
  const attentionAndEndurance = domainInsight(
    "attention_endurance",
    attnInsights,
    attnInsights.length ? "monitor" : "unknown",
    confidence({ informantCount: 1 + informants.filter((i) => i.attention?.sustained).length, contradicted: attnContradicted, present: attnInsights.length > 0 }),
    attnInsights.length ? ["Set session length and break schedule from the attention evidence."] : [],
  );
  confidenceByDomain.attentionAndEndurance = attentionAndEndurance.confidence;

  // --- Preferred modalities (hypotheses) ------------------------------------
  if (a.attention?.movementHelps) {
    preferredModalities.push({
      modality: "kinesthetic",
      rationale: "Parent reports movement helps focus.",
      evidenceType: "reported",
      source: submitter,
      confidence: 0.45,
    });
  }
  if (list(a.interests).length) {
    preferredModalities.push({
      modality: "interest-anchored",
      rationale: `Reported interests: ${list(a.interests).join(", ")}.`,
      evidenceType: "reported",
      source: submitter,
      confidence: 0.4,
    });
  }
  if (usesAac || a.responseMethod === "touch_select") {
    preferredModalities.push({
      modality: "visual-selection",
      rationale: "Selection-based response method reported.",
      evidenceType: "reported",
      source: submitter,
      confidence: 0.4,
    });
  }

  // --- Known accommodations --------------------------------------------------
  const knownAccommodations: AccommodationEvidence[] = [];
  for (const acc of list(a.accommodations?.known)) {
    knownAccommodations.push({ accommodation: acc, evidenceType: "reported", source: submitter, note: "Parent-reported existing accommodation; confirm effectiveness in practice." });
  }
  if (a.accommodations?.extendedTime) knownAccommodations.push(accFlag("extended_time", submitter));
  if (a.accommodations?.readAloud) knownAccommodations.push(accFlag("read_aloud", submitter));
  if (a.accommodations?.speechToText) knownAccommodations.push(accFlag("speech_to_text", submitter));

  // --- Documented conditions (NEVER an ability/functioning adjustment) -------
  for (const dx of list(a.diagnoses)) {
    documentedConditions.push({
      label: dx,
      source: submitter,
      evidenceType: "documented",
      usedToSetAbility: false,
      note: "Documented background context reported by the family. Used to inform supports and what to discuss with professionals — never to set ability, functioning, or task difficulty.",
    });
  }

  // --- Referral indicators (educational, uncertain, non-diagnostic) ----------
  const services = list(a.services).map((s) => s.toLowerCase());
  const hasSpeechService = services.some((s) => /speech|slp|language/.test(s));
  const hasOtPt = services.some((s) => /occupational|\bot\b|physical|\bpt\b/.test(s));
  if ((mode === "non_verbal" || mode === "pre_symbolic" || usesAac) && !hasSpeechService) {
    referralIndicators.push(referral(
      "communication",
      "Communication access needs are reported and no speech-language service is on file.",
      ["speech-language pathologist"],
      "timely",
    ));
  }
  if ((device === "hand_over_hand" || device === "partner_assisted" || a.responseMethod === "switch_scan" || a.responseMethod === "eye_gaze") && !hasOtPt) {
    referralIndicators.push(referral(
      "motor access",
      "Significant motor-access support is reported and no occupational/physical therapy service is on file.",
      ["occupational therapist", "physical therapist"],
      "routine",
    ));
  }
  // Breadth-of-need indicator: several functional domains reporting substantial
  // support is an educational signal worth discussing — not a diagnosis.
  const substantialDomains = [communication, executiveFunction, emotionalRegulation, adaptiveSkills, motorAccess, sensoryProcessing]
    .filter((d) => d.supportNeed === "substantial_support").length;
  if (substantialDomains >= 3) {
    referralIndicators.push(referral(
      "multi-domain support needs",
      "Several functional domains show substantial reported support needs across contexts.",
      ["school team", "pediatrician", "psychologist"],
      "timely",
    ));
  }

  // Parent concerns — investigated, never treated as fact.
  if (nonEmpty(a.concerns)) {
    planningConstraints.push({
      constraint: `Investigate the parent-reported concern during assessment (not treated as established fact): "${truncate(a.concerns!, 160)}"`,
      rationale: "Parent concern guides the evidence plan; it is a hypothesis to test, not a finding.",
      evidenceType: "reported",
      source: submitter,
    });
  }

  const profile: ParentAssessmentInsightProfile = {
    learnerId: input.learnerId,
    assessmentId: input.assessmentId,
    version: PARENT_INSIGHT_RULE_VERSION,
    strengths,
    interests,
    communication,
    socialInteraction,
    sensoryProcessing,
    executiveFunction,
    emotionalRegulation,
    adaptiveSkills,
    motorAccess,
    reading,
    writing,
    math,
    language,
    attentionAndEndurance,
    preferredModalities,
    accessRequirements,
    knownAccommodations,
    assessmentPlanningConstraints: planningConstraints,
    documentedConditions,
    contradictions,
    missingEvidence,
    referralIndicators,
    confidenceByDomain,
    boundary: { isDiagnostic: false, disclaimer: BOUNDARY_DISCLAIMER },
  };

  // Defense in depth: the profile must never contain an AIVO-authored
  // diagnostic claim. Throws (caught by the route → 500 + audit) rather than
  // ever shipping a boundary violation to a parent.
  assertNoDiagnosticClaims(profile);
  return profile;
}

// ---------------------------------------------------------------------------
// Small builders
// ---------------------------------------------------------------------------

function strengthInsight(
  kind: string,
  value: string,
  source: InsightSource,
  instructional: string,
  domain = "strengths",
): EvidenceBackedInsight {
  return {
    domain,
    claim: `Reported ${kind}: ${value}.`,
    evidenceSource: source,
    supportingResponse: `${domain}.${kind} = ${value}`,
    evidenceType: "reported",
    confidence: 0.6,
    alternativeInterpretation: "Self/parent-reported preference; engagement should still be confirmed in practice.",
    assessmentImplication: "Use as an engagement anchor and a low-stakes entry point; do not score the theme.",
    instructionalImplication: instructional,
    professionalReviewRecommended: false,
  };
}

/**
 * Encodes the rule that access/communication/motor support needs say NOTHING
 * about academic ability. This insight is emitted whenever an access support
 * is detected.
 */
function guardAbilityVsAccess(trigger: string, domain: string, source: InsightSource): EvidenceBackedInsight {
  return {
    domain,
    claim: `${trigger} affects how the learner accesses tasks, not whether they understand the content.`,
    evidenceSource: source,
    supportingResponse: trigger,
    evidenceType: "inferred",
    confidence: 0.9,
    alternativeInterpretation:
      "None for the boundary itself: an access barrier must never be read as a conceptual limitation.",
    assessmentImplication:
      "Provide an accessible response path and assess conceptual understanding separately from motor/communication output.",
    instructionalImplication: "Keep the curriculum target intact; adapt only the delivery and response method.",
    professionalReviewRecommended: false,
  };
}

function academicPrior(
  domain: AcademicDomainPrior["domain"],
  comfort: ComfortBand | undefined,
  notes: string | undefined,
  source: InsightSource,
  informants: InformantSubmission[],
  contradictions: EvidenceConflict[],
): AcademicDomainPrior {
  const rank = comfortRank(comfort);
  // Cross-informant academic contradiction (parent high vs informant low / challenge).
  const infComforts = informants
    .map((inf) => ({ inf, c: (inf as any)[domain]?.comfort as ComfortBand | undefined }))
    .filter((x) => x.c !== undefined);
  let contradicted = false;
  if (rank !== null) {
    for (const { inf, c } of infComforts) {
      const r2 = comfortRank(c);
      if (r2 !== null && Math.abs(r2 - rank) >= 2) {
        contradicted = true;
        contradictions.push({
          domain,
          description: `Parent reports ${domain} comfort "${comfort}" but ${inf.relationship} reports "${c}".`,
          positions: [
            { source, value: String(comfort), evidenceType: "reported" },
            { source: inf.relationship, value: String(c), evidenceType: "reported" },
          ],
          resolution: `Resolve with direct ${domain} tasks in the baseline; treat both reports as hypotheses.`,
        });
      }
    }
    const challengeRe: Record<AcademicDomainPrior["domain"], RegExp> = {
      reading: /read|decod|fluency|comprehen|phonic/i,
      writing: /writ|spell|handwrit|composit/i,
      math: /math|number|numerac|calcul|arithmet/i,
      language: /languag|decod|vocab|grammar|articulat/i,
    };
    for (const inf of informants) {
      if (rank >= 2 && list(inf.challenges).some((ch) => challengeRe[domain].test(ch))) {
        contradicted = true;
        contradictions.push({
          domain,
          description: `Parent reports strong ${domain} ("${comfort}") but ${inf.relationship} lists ${domain} as a challenge.`,
          positions: [
            { source, value: String(comfort), evidenceType: "reported" },
            { source: inf.relationship, value: list(inf.challenges).join(", "), evidenceType: "reported" },
          ],
          resolution: `Probe ${domain} directly (e.g., unfamiliar-item decoding) before fixing a starting point.`,
        });
      }
    }
  }
  const conf = confidence({ informantCount: 1 + infComforts.length, contradicted, present: rank !== null });
  const hypothesis =
    rank === null
      ? `No reported comfort — establish a ${domain} starting point with direct tasks.`
      : rank >= 2
        ? `Test whether reported strength holds for unfamiliar/grade-level ${domain} items, not just familiar ones.`
        : `Test prerequisite ${domain} skills and provide scaffolding; confirm where the gap begins.`;
  return {
    domain,
    reportedComfort: comfort ?? null,
    priorBand: priorBandFromRank(rank),
    hypothesisToTest: nonEmpty(notes) ? `${hypothesis} Parent note: "${truncate(notes!, 120)}".` : hypothesis,
    evidenceType: "reported",
    source,
    confidence: conf,
    instructionalImplication:
      rank === null
        ? `Start ${domain} at a diagnostic, low-stakes level and adjust from direct evidence.`
        : rank >= 2
          ? `Offer stretch ${domain} items but verify before accelerating.`
          : `Begin ${domain} with prerequisite review and scaffolding.`,
    note: "Reported comfort is a HYPOTHESIS to test in the adaptive baseline, never a placement or score.",
  };
}

function domainInsight(
  domain: string,
  insights: EvidenceBackedInsight[],
  supportNeed: SupportNeed,
  conf: ConfidenceEstimate,
  planningImplications: string[],
): DomainInsight {
  return {
    domain,
    summary:
      insights.length === 0
        ? `No parent-reported evidence for ${domain}; collect in the baseline.`
        : `${insights.length} parent-reported signal(s) for ${domain}; treat as hypotheses to verify.`,
    supportNeed,
    insights,
    confidence: conf,
    planningImplications,
  };
}

function simpleRatingInsight(domain: string, rating: SupportRating, source: InsightSource): EvidenceBackedInsight {
  return {
    domain,
    claim: `${domain.replace(/_/g, " ")} reported as "${rating}".`,
    evidenceSource: source,
    supportingResponse: `${domain} = ${rating}`,
    evidenceType: "reported",
    confidence: 0.5,
    alternativeInterpretation: "A single reported rating; performance may vary by context and support.",
    assessmentImplication: `Confirm ${domain.replace(/_/g, " ")} with a short direct or observational task.`,
    instructionalImplication: `Provide ${rating === "significant_support" ? "substantial" : "graduated"} scaffolding and fade prompts as the learner succeeds.`,
    professionalReviewRecommended: false,
  };
}

function accFlag(name: string, source: InsightSource): AccommodationEvidence {
  return { accommodation: name, evidenceType: "reported", source, note: "Parent-selected accommodation flag; apply to delivery and confirm benefit." };
}

function referral(
  area: string,
  rationale: string,
  professionals: string[],
  urgency: ReferralIndicator["urgency"],
): ReferralIndicator {
  return {
    area,
    rationale,
    recommendedProfessionals: professionals,
    urgency,
    uncertaintyStatement: REFERRAL_UNCERTAINTY,
    isDiagnosis: false,
  };
}

function needToScaffold(key: string, need: SupportNeed): string {
  if (need === "none_indicated") return `Light-touch ${key.replace(/_/g, " ")} supports; monitor only.`;
  return `Provide explicit ${key.replace(/_/g, " ")} scaffolds (checklists, prompts, models) and fade as success grows.`;
}

const SUPPORT_ORDER: SupportNeed[] = ["none_indicated", "monitor", "some_support", "substantial_support"];
function worseSupport(a: SupportNeed, b: SupportNeed): SupportNeed {
  const ai = SUPPORT_ORDER.indexOf(a === "unknown" ? "none_indicated" : a);
  const bi = SUPPORT_ORDER.indexOf(b === "unknown" ? "none_indicated" : b);
  return SUPPORT_ORDER[Math.max(ai, bi)];
}
function worstOfRatings(ratings: Array<SupportRating | undefined>): SupportNeed {
  return ratings.filter(Boolean).map((r) => ratingToSupportNeed(r!)).reduce(worseSupport, "none_indicated");
}

function truncate(s: string, n: number): string {
  return s.length <= n ? s : s.slice(0, n - 1) + "…";
}

// ---------------------------------------------------------------------------
// Clinical-safety guard
// ---------------------------------------------------------------------------

/**
 * Patterns that would constitute AIVO *asserting* a clinical conclusion. The
 * verbatim documented-condition labels are intentionally excluded from the
 * scan (a parent-reported diagnosis stored as context is allowed); only
 * AIVO-authored narrative is checked.
 */
const DIAGNOSTIC_CLAIM_PATTERNS: RegExp[] = [
  /\b(has|have|shows? signs of|exhibits|presents? with|is)\s+(autis|adhd|a\.?d\.?h\.?d|dyslexi|dyscalculi|dysgraphi|intellectual disabilit|language disorder|a (learning )?disabilit)/i,
  /\bdiagnos(e|ed|is|able)\b/i,
  /\b(does not have|doesn't have|rule out|ruled out|not autistic|no autism)\b/i,
  /\b(is|are)\s+(autistic|neurodivergent|disabled)\b/i,
  /\bmeets?\s+criteria\b/i,
];

export function findDiagnosticClaims(profile: ParentAssessmentInsightProfile): string[] {
  const hits: string[] = [];
  const scan = (text: unknown, where: string) => {
    if (typeof text !== "string") return;
    for (const re of DIAGNOSTIC_CLAIM_PATTERNS) {
      if (re.test(text)) hits.push(`${where}: "${text}"`);
    }
  };
  const scanInsight = (i: EvidenceBackedInsight, where: string) => {
    scan(i.claim, `${where}.claim`);
    scan(i.alternativeInterpretation, `${where}.alternativeInterpretation`);
    scan(i.assessmentImplication, `${where}.assessmentImplication`);
    scan(i.instructionalImplication, `${where}.instructionalImplication`);
  };
  const scanDomain = (d: DomainInsight) => {
    scan(d.summary, `${d.domain}.summary`);
    d.insights.forEach((i, idx) => scanInsight(i, `${d.domain}.insights[${idx}]`));
    d.planningImplications.forEach((p, idx) => scan(p, `${d.domain}.planningImplications[${idx}]`));
  };
  profile.strengths.forEach((i, idx) => scanInsight(i, `strengths[${idx}]`));
  profile.interests.forEach((i, idx) => scanInsight(i, `interests[${idx}]`));
  [
    profile.communication,
    profile.socialInteraction,
    profile.sensoryProcessing,
    profile.executiveFunction,
    profile.emotionalRegulation,
    profile.adaptiveSkills,
    profile.motorAccess,
    profile.attentionAndEndurance,
  ].forEach(scanDomain);
  for (const ap of [profile.reading, profile.writing, profile.math, profile.language]) {
    scan(ap.hypothesisToTest, `${ap.domain}.hypothesisToTest`);
    scan(ap.instructionalImplication, `${ap.domain}.instructionalImplication`);
    scan(ap.note, `${ap.domain}.note`);
  }
  profile.assessmentPlanningConstraints.forEach((p, idx) => scan(p.constraint, `planningConstraints[${idx}]`));
  profile.referralIndicators.forEach((r, idx) => {
    scan(r.rationale, `referral[${idx}].rationale`);
    scan(r.area, `referral[${idx}].area`);
  });
  profile.contradictions.forEach((c, idx) => scan(c.description, `contradiction[${idx}]`));
  // documentedConditions[].label is verbatim parent input and is NOT scanned.
  profile.documentedConditions.forEach((d, idx) => scan(d.note, `documentedConditions[${idx}].note`));
  return hits;
}

export function assertNoDiagnosticClaims(profile: ParentAssessmentInsightProfile): void {
  const hits = findDiagnosticClaims(profile);
  if (hits.length) {
    throw new Error(
      `Clinical boundary violation: AIVO-authored diagnostic claim(s) detected — ${hits.join("; ")}`,
    );
  }
}
