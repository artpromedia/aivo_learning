/**
 * Product-owned domain capability catalogue.
 *
 * This is authored content metadata, not the shared intelligence-plane
 * `TutorCapabilityPack` contract.  Keeping that boundary explicit lets the
 * product render and certify domain experiences without inventing a shadow
 * contract while the shared contract bootstrap is unavailable.
 */
export const CANONICAL_SUBJECTS = [
  "math",
  "reading",
  "writing",
  "science",
  "social-studies",
  "coding",
  "speech",
  "social",
  "geography",
  "music",
  "physical-education",
  "world-languages",
  "engineering",
  "executive-function",
  "life",
  "art",
] as const;

export type CanonicalSubject = (typeof CANONICAL_SUBJECTS)[number];
export type CanonicalTutor =
  | "nova"
  | "sage"
  | "spark"
  | "chrono"
  | "pixel"
  | "echo"
  | "harmony"
  | "atlas"
  | "cadence"
  | "vigor"
  | "lingua"
  | "forge"
  | "compass"
  | "muse";

export const PRODUCT_RESPONSE_MODES = [
  "touch",
  "keyboard",
  "mouse",
  "screen-reader",
  "switch",
  "aac",
  "eye-gaze",
  "partner-assisted",
  "voice",
  "handwriting",
  "camera",
] as const;
export type ProductResponseMode = (typeof PRODUCT_RESPONSE_MODES)[number];

export const PRODUCT_GRADE_BANDS = ["K-2", "3-5", "6-8", "9-12"] as const;
export type ProductGradeBand = (typeof PRODUCT_GRADE_BANDS)[number];

export const PRODUCT_READINESS_STATES = [
  "NOT_IMPLEMENTED",
  "ENGINEERING_IN_PROGRESS",
  "ENGINEERING_COMPLETE",
  "CONTENT_REVIEW_REQUIRED",
  "CONTENT_CERTIFIED",
  "DATA_INSUFFICIENT",
  "MODEL_OFFLINE_ONLY",
  "MODEL_SHADOW_READY",
  "MODEL_CANARY_READY",
  "DETERMINISTIC_PRODUCTION_READY",
  "MODEL_PRODUCTION_READY",
  "RESTRICTED",
  "BLOCKED",
  "RETIRED",
] as const;
export type ProductReadinessState = (typeof PRODUCT_READINESS_STATES)[number];

export interface DomainOperationalMetadata {
  gradeBands: readonly ProductGradeBand[];
  /** Interface locale support is not instructional-content certification. */
  interfaceLocales: readonly string[];
  curriculumFrameworkRefs: readonly string[];
  lessonSchemaRef: string;
  activitySchemaRef: string;
  assessmentPresentation: {
    scoredItemsImmutable: true;
    supportedEvidenceSeparated: true;
    accessBarriersAreIncorrect: false;
  };
  accessibility: {
    requiredAccommodationsEnforced: true;
    noLatencyPenalty: true;
    lowBandwidth: true;
    offline: true;
    captions: true;
    transcript: true;
    audioDescription: true;
    reducedMotion: true;
    largeText: true;
    highContrast: true;
  };
  scaffoldPresentation: readonly string[];
  retrievalCollectionRefs: readonly string[];
  authoredFallbackPackRef: string | null;
  modelTaskRequirements: readonly string[];
  /** Unbound is truthful until the frozen deployment contract is available. */
  deploymentBindingRef: null;
  evaluatorRefs: readonly string[];
  readiness: ProductReadinessState;
  featureFlag: string | null;
  killSwitch: string | null;
  effectiveAt: string | null;
  retiresAt: null;
  rollbackRef: string | null;
}

export interface DomainExperienceCapability extends DomainOperationalMetadata {
  tutor: CanonicalTutor;
  subject: CanonicalSubject;
  activitySystems: readonly string[];
  responseModes: readonly ProductResponseMode[];
  evidenceSemantics: readonly string[];
  prohibitedObjectives: readonly string[];
  safetyDisclosure: string;
}

const STANDARD_MODES = PRODUCT_RESPONSE_MODES;
const ALL_GRADE_BANDS = PRODUCT_GRADE_BANDS;

function operationalMetadata(): DomainOperationalMetadata {
  return {
    gradeBands: ALL_GRADE_BANDS,
    interfaceLocales: ["en-US"],
    // These bindings belong to the frozen contract/control plane. Empty/null
    // is an explicit unavailable state, never a syntactically plausible fake.
    curriculumFrameworkRefs: [],
    lessonSchemaRef: "@aivo/lesson-shell:LessonTemplate:v1",
    activitySchemaRef: "@aivo/content-pack:Activity:v1",
    assessmentPresentation: {
      scoredItemsImmutable: true,
      supportedEvidenceSeparated: true,
      accessBarriersAreIncorrect: false,
    },
    accessibility: {
      requiredAccommodationsEnforced: true,
      noLatencyPenalty: true,
      lowBandwidth: true,
      offline: true,
      captions: true,
      transcript: true,
      audioDescription: true,
      reducedMotion: true,
      largeText: true,
      highContrast: true,
    },
    scaffoldPresentation: [
      "another-way",
      "show-me",
      "read-aloud",
      "scratch-pad",
      "break",
      "pause-resume",
    ],
    retrievalCollectionRefs: [],
    authoredFallbackPackRef: null,
    modelTaskRequirements: [
      "authorized-pedagogical-plan",
      "schema-validation",
      "grounding",
      "safety-check",
      "accessibility-check",
      "version-attribution",
    ],
    deploymentBindingRef: null,
    evaluatorRefs: [],
    readiness: "CONTENT_REVIEW_REQUIRED",
    featureFlag: null,
    killSwitch: null,
    effectiveAt: null,
    retiresAt: null,
    rollbackRef: null,
  };
}

/** Exactly one entry per canonical subject; dual-domain tutors stay separate. */
export const DOMAIN_EXPERIENCE_CAPABILITIES: readonly DomainExperienceCapability[] =
  [
    {
      ...operationalMetadata(),
      tutor: "nova",
      subject: "math",
      activitySystems: [
        "manipulatives",
        "number-lines",
        "fraction-bars",
        "geometry",
        "graphing",
        "equations",
        "multi-step-work",
        "accessible-math-notation",
        "calculator-policy",
      ],
      responseModes: STANDARD_MODES,
      evidenceSemantics: [
        "construct-scored",
        "work-visible",
        "support-attributed",
      ],
      prohibitedObjectives: [
        "motor-speed-as-mastery",
        "access-barrier-as-error",
      ],
      safetyDisclosure:
        "Handwriting and calculator use follow the authored construct policy.",
    },
    {
      ...operationalMetadata(),
      tutor: "sage",
      subject: "reading",
      activitySystems: [
        "passages",
        "annotation",
        "vocabulary",
        "comprehension",
        "oral-response",
        "aac-response",
      ],
      responseModes: STANDARD_MODES,
      evidenceSemantics: [
        "reading-construct-only",
        "support-attributed",
        "independent-separate",
      ],
      prohibitedObjectives: ["dialect-penalty", "aac-penalty", "motor-penalty"],
      safetyDisclosure:
        "Language difference and access modality do not lower reading evidence.",
    },
    {
      ...operationalMetadata(),
      tutor: "sage",
      subject: "writing",
      activitySystems: [
        "composition",
        "revision",
        "annotation",
        "multidimensional-feedback",
        "aac-composition",
      ],
      responseModes: STANDARD_MODES,
      evidenceSemantics: [
        "dimension-specific",
        "revision-history",
        "support-attributed",
      ],
      prohibitedObjectives: [
        "single-score-writing",
        "dialect-penalty",
        "motor-penalty",
      ],
      safetyDisclosure:
        "Feedback is dimension-specific and never treats dialect as deficiency.",
    },
    {
      ...operationalMetadata(),
      tutor: "spark",
      subject: "science",
      activitySystems: [
        "inquiry",
        "safe-simulation",
        "data",
        "models",
        "claim-evidence-reasoning",
        "lab-safety",
      ],
      responseModes: STANDARD_MODES,
      evidenceSemantics: [
        "prediction-unscored",
        "cer-dimensions",
        "support-attributed",
      ],
      prohibitedObjectives: ["unsafe-experiment", "unsupervised-lab"],
      safetyDisclosure:
        "Physical investigations expose explicit supervision and safety states.",
    },
    {
      ...operationalMetadata(),
      tutor: "chrono",
      subject: "social-studies",
      activitySystems: [
        "timelines",
        "approved-sources",
        "corroboration",
        "multiple-perspectives",
        "argument",
        "source-date-disclosure",
      ],
      responseModes: STANDARD_MODES,
      evidenceSemantics: [
        "source-linked",
        "claim-evidence-separated",
        "perspective-disclosed",
      ],
      prohibitedObjectives: [
        "undated-current-events",
        "single-perspective-as-fact",
      ],
      safetyDisclosure:
        "Sources, dates, and perspective limits are visible with every contextual claim.",
    },
    {
      ...operationalMetadata(),
      tutor: "pixel",
      subject: "coding",
      activitySystems: [
        "block-editor",
        "text-editor",
        "trace",
        "tests",
        "debugging",
        "approved-sandbox",
      ],
      responseModes: STANDARD_MODES,
      evidenceSemantics: [
        "test-receipts",
        "trace-visible",
        "debug-attempts-not-penalized",
      ],
      prohibitedObjectives: [
        "direct-host-execution",
        "unapproved-network-access",
      ],
      safetyDisclosure:
        "Learner code runs only through the approved sandbox API.",
    },
    {
      ...operationalMetadata(),
      tutor: "echo",
      subject: "speech",
      activitySystems: [
        "aac-first-choice",
        "practice",
        "narrative",
        "vocabulary",
        "consented-voice",
      ],
      responseModes: STANDARD_MODES,
      evidenceSemantics: ["adult-goal-linked", "consent-recorded", "aac-equal"],
      prohibitedObjectives: ["diagnosis", "slp-replacement", "reduced-aac"],
      safetyDisclosure:
        "Practice follows an adult-approved goal and never diagnoses or replaces an SLP.",
    },
    {
      ...operationalMetadata(),
      tutor: "harmony",
      subject: "social",
      activitySystems: [
        "emotional-vocabulary",
        "learner-choice",
        "self-advocacy",
        "regulation-options",
        "social-narratives",
        "reflection",
      ],
      responseModes: STANDARD_MODES,
      evidenceSemantics: [
        "reflection-unscored",
        "choice-respected",
        "support-attributed",
      ],
      prohibitedObjectives: [
        "compliance-scoring",
        "masking",
        "eye-contact",
        "stillness",
        "reduced-aac",
        "fewer-breaks",
      ],
      safetyDisclosure:
        "Regulation and self-advocacy choices never affect mastery.",
    },
    {
      ...operationalMetadata(),
      tutor: "atlas",
      subject: "geography",
      activitySystems: [
        "maps",
        "scale",
        "spatial-reasoning",
        "geopolitical-context",
        "text-map-alternative",
      ],
      responseModes: STANDARD_MODES,
      evidenceSemantics: [
        "source-dated",
        "spatial-construct-only",
        "text-alternative-equal",
      ],
      prohibitedObjectives: ["undated-boundary-claim", "visual-only-evidence"],
      safetyDisclosure:
        "Geopolitical context is source/date aware and every map has an equivalent text route.",
    },
    {
      ...operationalMetadata(),
      tutor: "cadence",
      subject: "music",
      activitySystems: [
        "rhythm",
        "notation",
        "listening",
        "composition",
        "visual-alternative",
        "haptic-alternative",
      ],
      responseModes: STANDARD_MODES,
      evidenceSemantics: [
        "latency-adjusted",
        "modality-equivalent",
        "creative-process-visible",
      ],
      prohibitedObjectives: [
        "device-latency-penalty",
        "hearing-only-construct",
      ],
      safetyDisclosure:
        "Device and assistive-modality latency are excluded from evidence.",
    },
    {
      ...operationalMetadata(),
      tutor: "vigor",
      subject: "physical-education",
      activitySystems: [
        "health-literacy",
        "safe-movement-choice",
        "adaptive-movement",
        "non-camera-reflection",
      ],
      responseModes: STANDARD_MODES,
      evidenceSemantics: [
        "choice-respected",
        "knowledge-separate-from-movement",
        "support-attributed",
      ],
      prohibitedObjectives: [
        "diagnosis",
        "body-shaming",
        "unsafe-exertion",
        "camera-effort-score",
      ],
      safetyDisclosure:
        "Learners choose safe adaptive movement; cameras never score effort or bodies.",
    },
    {
      ...operationalMetadata(),
      tutor: "lingua",
      subject: "world-languages",
      activitySystems: [
        "listening",
        "speaking",
        "reading",
        "writing",
        "script-direction",
        "locale-certified-asr-tts",
      ],
      responseModes: STANDARD_MODES,
      evidenceSemantics: [
        "accent-fair",
        "code-switch-aware",
        "locale-certification-visible",
      ],
      prohibitedObjectives: [
        "accent-penalty",
        "code-switch-penalty",
        "uncertified-locale-claim",
      ],
      safetyDisclosure:
        "Instruction is gated by content and speech-service locale certification.",
    },
    {
      ...operationalMetadata(),
      tutor: "forge",
      subject: "engineering",
      activitySystems: [
        "design-notebook",
        "constraints",
        "prototypes",
        "simulations",
        "tradeoffs",
        "safety-review",
      ],
      responseModes: STANDARD_MODES,
      evidenceSemantics: [
        "process-visible",
        "tradeoff-reasoning",
        "simulation-limits-disclosed",
      ],
      prohibitedObjectives: ["certified-engineering-claim", "unsafe-build"],
      safetyDisclosure:
        "Conceptual activities are clearly distinguished from certified engineering advice.",
    },
    {
      ...operationalMetadata(),
      tutor: "compass",
      subject: "executive-function",
      activitySystems: [
        "flexible-planning",
        "visual-schedules",
        "task-decomposition",
        "self-advocacy",
        "learner-selected-supports",
      ],
      responseModes: STANDARD_MODES,
      evidenceSemantics: [
        "learner-choice",
        "plan-revision-positive",
        "completion-not-mastery",
      ],
      prohibitedObjectives: [
        "surveillance",
        "caregiver-convenience-score",
        "fewer-supports-as-success",
      ],
      safetyDisclosure:
        "Plans are learner-controlled supports, not surveillance or compliance measures.",
    },
    {
      ...operationalMetadata(),
      tutor: "compass",
      subject: "life",
      activitySystems: [
        "task-decomposition",
        "visual-sequences",
        "safe-practice",
        "self-advocacy",
        "learner-selected-supports",
      ],
      responseModes: STANDARD_MODES,
      evidenceSemantics: [
        "task-specific",
        "support-attributed",
        "independent-separate",
      ],
      prohibitedObjectives: [
        "surveillance",
        "caregiver-convenience-score",
        "placement-decision",
      ],
      safetyDisclosure:
        "Life-skills practice cannot determine placement or reduce required support.",
    },
    {
      ...operationalMetadata(),
      tutor: "muse",
      subject: "art",
      activitySystems: [
        "canvas",
        "portfolio",
        "creative-process",
        "reflection",
        "nonvisual-expression",
        "provenance",
      ],
      responseModes: STANDARD_MODES,
      evidenceSemantics: [
        "process-not-aesthetic",
        "reflection-unscored",
        "provenance-visible",
      ],
      prohibitedObjectives: [
        "single-aesthetic-ranking",
        "style-imitation",
        "originality-fabrication",
      ],
      safetyDisclosure:
        "Prompts are copyright-safe and never rank a single aesthetic as correct.",
    },
  ] as const;

export function getDomainExperienceCapability(
  tutor: CanonicalTutor,
  subject: CanonicalSubject,
): DomainExperienceCapability | undefined {
  return DOMAIN_EXPERIENCE_CAPABILITIES.find(
    (entry) => entry.tutor === tutor && entry.subject === subject,
  );
}

/** Fails closed when authored catalogue metadata loses canonical coverage. */
export function validateDomainExperienceCapabilities(
  entries: readonly DomainExperienceCapability[] = DOMAIN_EXPERIENCE_CAPABILITIES,
): readonly string[] {
  const issues: string[] = [];
  const keys = new Set<string>();
  for (const entry of entries) {
    const key = `${entry.tutor}/${entry.subject}`;
    if (keys.has(key)) issues.push(`duplicate tutor/subject: ${key}`);
    keys.add(key);
    if (entry.activitySystems.length < 4)
      issues.push(`${key}: insufficient domain activity systems`);
    if (
      !entry.responseModes.includes("aac") ||
      !entry.responseModes.includes("switch")
    )
      issues.push(`${key}: missing AAC or switch access`);
    if (entry.deploymentBindingRef !== null)
      issues.push(`${key}: product metadata may not bind a model deployment`);
    if (entry.readiness === "MODEL_PRODUCTION_READY")
      issues.push(`${key}: product metadata cannot certify a production model`);
  }
  for (const subject of CANONICAL_SUBJECTS) {
    if (!entries.some((entry) => entry.subject === subject))
      issues.push(`missing subject: ${subject}`);
  }
  return issues;
}
