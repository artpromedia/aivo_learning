/**
 * Shared construct registry + role instruments (ADR 0009, design handoff
 * SPECS §1). Constructs are the semantic spine: every prompt — any adult role,
 * and the learner baseline — stores to one construct ID, so evidence from
 * different respondents is COMPARABLE without being IDENTICAL. Consistency =
 * shared constructs + comparable response semantics, NOT identical wording:
 * each construct carries role-specific stems.
 *
 * First-class knowledge states ("not yet observed" / "doesn't apply" /
 * "I'm not sure") clear the value and are preserved as declared-missing-data
 * evidence — an adult is never forced to guess outside their direct knowledge.
 *
 * Dependency-free (no React/lucide) so mobile can import it, mirroring
 * ./instrument.ts. Persisted keys keep the repo scheme
 * `${sectionKey}.${questionId}` (see ./instrument answerKey).
 */

export const ROLE_INSTRUMENT_VERSION = "role-instrument/1.0.0";

export type AssessorRole = "parent" | "caregiver" | "teacher" | "therapist";

export const ASSESSOR_ROLES: AssessorRole[] = ["parent", "caregiver", "teacher", "therapist"];

/** Response semantics shared across roles (comparable, not identical). */
export type ResponseSemantics = "freq" | "multi" | "single" | "text";

/** The declared-missing-data states. Selecting one clears the value. */
export type KnowledgeState = "not_observed" | "not_applicable" | "unsure";

export const KNOWLEDGE_STATES: Array<{ id: KnowledgeState; label: string }> = [
  { id: "not_observed", label: "Not yet observed" },
  { id: "not_applicable", label: "Doesn't apply" },
  { id: "unsure", label: "I'm not sure" },
];

/** Shared frequency scale — one vocabulary for every informant. */
export const FREQ_SCALE = ["almost_always", "often", "sometimes", "rarely"] as const;
export const FREQ_LABELS: Record<string, string> = {
  almost_always: "Almost always",
  often: "Often",
  sometimes: "Sometimes",
  rarely: "Rarely",
};

/**
 * One answer cell. `v` is the response value; `k` a knowledge state (mutually
 * exclusive with `v`); the rest is per-answer evidence context.
 */
export interface ConstructAnswer {
  v?: string | string[] | null;
  k?: KnowledgeState | null;
  /** Observation settings (role-specific chip set). */
  settings?: string[];
  /** Observation recency: week | month | 3mo | older. */
  when?: string;
  /** Support level during the observation: independent | reminders | steps | physical. */
  support?: string;
  /** Optional narrative example. */
  example?: string;
}

export type RoleAssessmentAnswers = Record<string, ConstructAnswer>;

export type LearnerAgeBand = "early_childhood" | "elementary" | "middle" | "high";

export interface ConstructQuestion {
  /** Construct-registry id — the cross-role join key (e.g. "EF-01"). */
  id: string;
  label: string;
  type: ResponseSemantics;
  /** Role-worded stem. `{name}` interpolates the learner's first name. */
  stem: string;
  opts?: string[];
  /** Free-text option labels (when opts are ids, labels resolve elsewhere). */
  optLabels?: Record<string, string>;
  /** Domain the construct rolls up to in the profile. */
  domain: string;
  /** When true the question may be left blank without a knowledge state. */
  optional?: boolean;
  /** Optional conditional predicate: when present, the question is shown only when `when(answers)` is true. */
  when?: (answers: RoleAssessmentAnswers) => boolean;
  /** Optional age-band filter (`early_childhood` | `elementary` | `middle` | `high`). */
  ageBands?: LearnerAgeBand[];
}

export interface ConstructSection {
  key: string;
  eyebrow: string;
  title: string;
  sub: string;
  info?: string;
  coach?: string;
  questions: ConstructQuestion[];
}

/** Observation-setting chips per role (design SPECS: role context modules). */
export const SETTINGS_BY_ROLE: Record<AssessorRole, string[]> = {
  parent: ["Home", "Relative's home", "Community & errands", "Car & transitions"],
  caregiver: ["My home", "Learner's home", "After-school", "Community"],
  teacher: ["Whole group", "Small group", "Independent work", "Specials / recess"],
  therapist: ["Therapy room", "Push-in classroom", "Clinic", "Home visit"],
};

export const WHEN_OPTIONS = [
  { id: "week", label: "This week" },
  { id: "month", label: "This month" },
  { id: "3mo", label: "Past 3 months" },
  { id: "older", label: "Longer ago" },
];

export const SUPPORT_OPTIONS = [
  { id: "independent", label: "On their own" },
  { id: "reminders", label: "With reminders" },
  { id: "steps", label: "With step-by-step help" },
  { id: "physical", label: "With physical support" },
];

const n = (stem: string, name: string) => stem.replaceAll("{name}", name);

function hasSelectedOption(
  answers: RoleAssessmentAnswers,
  key: string,
  matchers: readonly string[],
): boolean {
  const cell = answers[key];
  if (!cell || cell.k || cell.v == null) return false;
  const values = Array.isArray(cell.v) ? cell.v : [cell.v];
  return values.some((v) => matchers.includes(v));
}

/** True when a construct question is active for the current answer state and age band. */
export function isQuestionVisible(
  q: ConstructQuestion,
  answers: RoleAssessmentAnswers,
  ageBand?: LearnerAgeBand,
): boolean {
  if (q.ageBands && q.ageBands.length > 0 && (!ageBand || !q.ageBands.includes(ageBand))) {
    return false;
  }
  if (q.when) {
    return q.when(answers);
  }
  return true;
}

/**
 * Education-context capture (CTX program) — the Parent Assessment OWNS the
 * initial structured education-context capture. Closed vocabularies only:
 * these ids mirror identity-svc's affiliation command and
 * @aivo/aivo-intelligence-contracts education-context.ts; free text can
 * never populate a structured context field.
 */
export const EDUCATION_SCHOOLING_MODES = [
  "in_school",
  "homeschool",
  "hybrid",
  "not_in_school",
  "unknown",
] as const;

export const EDUCATION_SCHEDULE_RHYTHMS = [
  "traditional_year",
  "year_round",
  "semesters",
  "trimesters",
  "quarters",
  "custom_cycles",
  "rolling",
] as const;

export const EDUCATION_CURRICULUM_FRAMEWORKS = [
  "us_common_core",
  "state_standards",
  "uk_national_curriculum",
  "ib",
  "classical",
  "charlotte_mason",
  "montessori",
  "unit_studies",
  "eclectic",
  "other",
] as const;

/** Subject grid for the hybrid school/home split (EDU-SUBJECTS). */
export const EDUCATION_SUBJECTS = [
  "math",
  "reading",
  "writing",
  "science",
  "social_studies",
  "arts",
  "world_languages",
  "physical_education",
] as const;

/** Modes that can carry school identity (district/school binding). */
export const EDUCATION_SCHOOL_BOUND_MODES: ReadonlySet<string> = new Set(["in_school", "hybrid"]);

/**
 * Academic-year chips for EDU-YEAR (stored as the plain `YYYY-YYYY` string).
 * The school year is treated as rolling over in June.
 */
export function academicYearOptions(now = new Date()): string[] {
  const y = now.getMonth() >= 5 ? now.getFullYear() : now.getFullYear() - 1;
  return [`${y}-${y + 1}`, `${y + 1}-${y + 2}`];
}

/**
 * Core constructs — asked of EVERY adult role with role-specific stems.
 * Construct ids (STR/INT/COM/ACC/EF/REG) are the profile join keys.
 */
function coreSections(role: AssessorRole, name: string): ConstructSection[] {
  const stem = (m: Partial<Record<AssessorRole | "any", string>>) => n(m[role] ?? m.any ?? "", name);
  return [
    {
      key: "strengths",
      eyebrow: "Strengths & interests",
      title: "Start with what's strong.",
      sub: n("Strengths and motivators anchor {name}'s whole profile — lessons are built on them.", name),
      info: "Aivo opens every lesson from a strength or interest. Pick anything you've genuinely seen.",
      coach: "Only answer what you've seen yourself — “not observed” is a helpful answer too.",
      questions: [
        {
          id: "STR-01", label: "Strengths", type: "multi", domain: "strengths",
          stem: stem({
            parent: "What is {name} great at? Pick anything you've seen at home.",
            caregiver: "What is {name} great at when you're together?",
            teacher: "Where does {name} shine in your classroom?",
            therapist: "What strengths does {name} show in your sessions?",
          }),
          opts: ["Solving puzzles", "Remembering details", "Making & building things", "Helping others", "Big imagination", "Noticing patterns", "Physical activity", "Kindness & empathy"],
        },
        {
          id: "INT-01", label: "Interests & motivators", type: "multi", domain: "interests",
          stem: stem({ any: "Which interests reliably pull {name} in?" }),
          opts: ["Space", "Animals", "Music", "Building & LEGO", "Drawing & art", "Video games", "Sports & movement", "Stories", "Numbers & patterns", "Cooking & helping"],
        },
      ],
    },
    {
      key: "communication",
      eyebrow: "Communication & access",
      title: n("How {name} communicates & responds.", name),
      sub: "Every communication form counts equally — spoken, AAC, sign, gesture, behavior.",
      info: n("AAC and gesture are communication, full stop. This never implies anything about what {name} understands.", name),
      coach: "Describe what communication looks like in YOUR setting — it often differs by place, and that's exactly the signal.",
      questions: [
        {
          id: "COM-01", label: "Communication forms", type: "multi", domain: "communication",
          stem: stem({
            parent: "How does {name} communicate with you at home?",
            caregiver: "How does {name} communicate during your time together?",
            teacher: "How does {name} communicate in class?",
            therapist: "Which communication forms do you observe in sessions?",
          }),
          opts: ["Spoken words", "AAC device or app", "Sign language", "Gestures & pointing", "Pictures or symbols", "Typing or writing", "Shows me through behavior"],
        },
        {
          id: "COM-AAC-01",
          label: "AAC system & layout",
          type: "multi",
          domain: "communication",
          optional: true,
          when: (ans) =>
            hasSelectedOption(ans, "communication.COM-01", ["AAC device or app", "Pictures or symbols"]) ||
            hasSelectedOption(ans, "communicationMode.mode", ["aac_device"]),
          stem: n("Which AAC setup or vocabulary layout does {name} use?", name),
          opts: [
            "Dedicated speech-generating device",
            "Tablet AAC app (Proloquo2Go / TouchChat / TD Snap)",
            "Core word board (low-tech)",
            "Picture exchange (PECS)",
            "2–4 symbol grid",
            "8–15 symbol grid",
            "High-density robust vocabulary (20+ symbols)",
          ],
        },
        {
          id: "ACC-01", label: "Response & access methods", type: "multi", domain: "access",
          stem: stem({ any: "Which ways of responding work best for {name}?" }),
          opts: ["Touchscreen", "Mouse & keyboard", "Speaking answers", "Switch access", "Eye gaze", "With a partner's help"],
        },
        {
          id: "ACC-SW-01",
          label: "Switch & eye-gaze access parameters",
          type: "multi",
          domain: "access",
          optional: true,
          when: (ans) =>
            hasSelectedOption(ans, "communication.ACC-01", ["Switch access", "Eye gaze"]) ||
            hasSelectedOption(ans, "deviceInteraction.mode", ["switch_access", "eye_gaze"]) ||
            hasSelectedOption(ans, "responseMethod.method", ["switch_scan", "eye_gaze"]),
          stem: n("Which scanning or dwell settings work best for {name}?", name),
          opts: [
            "Single-switch auto-scan",
            "Two-switch step scan",
            "Slow scan speed (2+ seconds)",
            "Standard scan speed",
            "Short eye-gaze dwell (0.5–0.8s)",
            "Extended eye-gaze dwell (1.0s+)",
            "Auditory scan cues",
          ],
        },
        {
          id: "ACC-PARTNER-01",
          label: "Partner-assisted response protocol",
          type: "multi",
          domain: "access",
          optional: true,
          when: (ans) =>
            hasSelectedOption(ans, "communication.ACC-01", ["With a partner's help"]) ||
            hasSelectedOption(ans, "deviceInteraction.mode", ["partner_assisted", "hand_over_hand"]) ||
            hasSelectedOption(ans, "responseMethod.method", ["partner_response"]),
          stem: n("How does a partner support {name} when recording responses?", name),
          opts: [
            "Partner reads options aloud and waits for signal",
            "Partner points/scans while learner confirms (yes/no)",
            "Learner points/gazes and partner enters selection",
            "Physical steadying of hand/arm only",
            "Hand-under-hand guidance",
          ],
        },
      ],
    },
    {
      key: "attention",
      eyebrow: "Attention & regulation",
      title: "Focus, energy, and what helps.",
      sub: "Attention varies by task and setting — your setting's view is one piece of the picture.",
      info: "Different answers across settings are expected. The profile keeps home, class, and therapy observations separate and shows the range.",
      coach: "An example with minutes and supports (“~20 min with preferred activities”) is gold — add it under “Add context.”",
      questions: [
        {
          id: "EF-01", label: "Sustained attention", type: "freq", domain: "attention",
          stem: stem({
            parent: "At home, {name} stays with an activity they chose for 10+ minutes.",
            caregiver: "During your time together, {name} stays with one activity for 10+ minutes.",
            teacher: "In class, {name} stays with an assigned independent task for 10+ minutes.",
            therapist: "In sessions, {name} sustains attention to a structured task for 10+ minutes.",
          }),
          opts: [...FREQ_SCALE],
          optLabels: FREQ_LABELS,
        },
        {
          id: "REG-01", label: "Effective supports", type: "multi", domain: "regulation",
          stem: stem({ any: "Which supports actually help {name} settle and re-focus?" }),
          opts: ["Movement breaks", "Quiet space", "Visual timer", "First–then board", "Fidget tool", "Music or headphones", "Deep pressure", "Warning before changes"],
        },
        {
          id: "REG-04", label: "Frustration triggers", type: "multi", domain: "regulation",
          stem: stem({ any: "What tends to frustrate {name}?" }),
          opts: ["Loud sounds", "Waiting", "Changes in routine", "Too many choices", "Being rushed"],
        },
        {
          id: "SEN-01",
          label: "Sensory presentation preferences",
          type: "multi",
          domain: "sensory",
          optional: true,
          when: (ans) =>
            hasSelectedOption(ans, "attention.REG-01", ["Quiet space", "Music or headphones", "Movement breaks", "Deep pressure"]) ||
            hasSelectedOption(ans, "home.HIS-01", ["Sensory processing", "Autism spectrum"]),
          stem: n("Which screen or audio adjustments help {name} stay comfortable?", name),
          opts: [
            "Reduced motion & calm animations",
            "Lower volume / gentle audio cues",
            "High-contrast visuals",
            "Uncluttered screen (fewer items at once)",
            "No timed countdown visuals",
          ],
        },
      ],
    },
  ];
}

/** Role modules — questions only that role can meaningfully answer. */
function roleModuleSections(role: AssessorRole, name: string, ageBand?: LearnerAgeBand): ConstructSection[] {
  const transitionQuestions: ConstructQuestion[] =
    ageBand === "middle" || ageBand === "high"
      ? [
          {
            id: "TRAN-01",
            label: "Self-advocacy & transition readiness",
            type: "multi",
            domain: "transition",
            optional: true,
            ageBands: ["middle", "high"],
            stem: n("How does {name} participate in requesting supports or planning next steps?", name),
            opts: [
              "Asks for breaks or accommodations independently",
              "Uses a checklist or planner to track assignments",
              "Participates in goal-setting / IEP discussions",
              "Identifies post-school or career interests",
              "Building self-advocacy with adult coaching",
            ],
          },
        ]
      : [];

  switch (role) {
    case "parent":
      return [
        {
          key: "home",
          eyebrow: "Home routines & history",
          title: "Life at home.",
          sub: "Routines, strategies that work, and anything you'd like the team to know.",
          info: "Diagnoses or services you report are labeled “parent reported” until an official record verifies them. Sharing is optional.",
          coach: "Family priorities steer the plan — the team reads these first.",
          questions: [
            { id: "ADL-01", label: "Routines", type: "freq", domain: "adaptive", stem: n("{name} follows their morning routine with the same steps each day.", name), opts: [...FREQ_SCALE], optLabels: FREQ_LABELS },
            { id: "REG-02", label: "Strategies at home", type: "multi", domain: "regulation", stem: "Which strategies work at home?", opts: ["Set routines", "A choice between two options", "Countdown warnings", "Breaks before hard tasks", "Praise & rewards", "Doing it together first"] },
            { id: "PRI-01", label: "Family priorities", type: "multi", domain: "priorities", stem: "What matters most to your family this year?", opts: ["Reading confidence", "Enjoying math", "Making friends", "Independence", "Communication growth", "Less frustration"] },
            { id: "HIS-01", label: "Reported context (optional)", type: "multi", domain: "reported_history", optional: true, stem: n("Has {name} received any of these? Optional — always labeled “parent reported.”", name), opts: ["Autism spectrum", "ADHD", "Dyslexia", "Speech-language services", "Occupational therapy", "Sensory processing", "Anxiety", "Prefer not to say"] },
            ...transitionQuestions,
          ],
        },
      ];
    case "caregiver":
      return [
        {
          key: "routines",
          eyebrow: "Daily routines",
          title: n("Your time with {name}.", name),
          sub: "Familiar-setting routines and communication — a view the classroom can't see.",
          info: "Caregiver answers inform teaching. They don't change who holds educational decision authority.",
          coach: "Transitions and snack-time wins are real data. Share them.",
          questions: [
            { id: "ADL-02", label: "Transitions", type: "freq", domain: "adaptive", stem: n("{name} manages transitions between activities when I give a heads-up.", name), opts: [...FREQ_SCALE], optLabels: FREQ_LABELS },
            { id: "COM-03", label: "Communication in familiar settings", type: "freq", domain: "communication", stem: n("{name} lets me know what they need (words, AAC, gestures) in familiar places.", name), opts: [...FREQ_SCALE], optLabels: FREQ_LABELS },
            { id: "REG-02", label: "Strategies that work", type: "multi", domain: "regulation", stem: "Which strategies work during your time together?", opts: ["Set routines", "A choice between two options", "Countdown warnings", "Breaks before hard tasks", "Praise & rewards", "Doing it together first"] },
            ...transitionQuestions,
          ],
        },
      ];
    case "teacher":
      return [
        {
          key: "classroom",
          eyebrow: "Classroom & curriculum",
          title: "Participation in your class.",
          sub: "Independent work, group participation, and what you've already tried.",
          info: "If attendance or schedule limited your chance to observe, say “not yet observed” — the profile flags the gap instead of guessing.",
          coach: "Your “accommodations tried” list saves the next teacher a semester of trial and error.",
          questions: [
            { id: "APA-01", label: "Independent work", type: "freq", domain: "academic_participation", stem: n("{name} completes independent work at their level with standard directions.", name), opts: [...FREQ_SCALE], optLabels: FREQ_LABELS },
            { id: "APA-02", label: "Group participation", type: "freq", domain: "academic_participation", stem: n("{name} participates in small-group work (any communication form counts).", name), opts: [...FREQ_SCALE], optLabels: FREQ_LABELS },
            { id: "ACM-01", label: "Accommodations tried", type: "multi", domain: "accommodations", stem: "Which accommodations have you tried this year?", opts: ["Extended time", "Read-aloud directions", "Preferential seating", "Chunked assignments", "Visual schedule", "Movement breaks", "Speech-to-text", "None yet"] },
            { id: "RTI-01", label: "Response to support", type: "single", domain: "response_to_support", stem: n("If extra support was tried, how did {name} respond?", name), opts: ["Strong response", "Some response", "Little response so far", "Not tried yet"] },
            { id: "CTX-01", label: "Language of instruction", type: "single", domain: "context", stem: n("What language is {name} instructed in?", name), opts: ["English", "Spanish", "Bilingual", "Other"] },
            ...transitionQuestions,
          ],
        },
      ];
    case "therapist":
      return [
        {
          key: "service",
          eyebrow: "Service context",
          title: n("Your sessions with {name}.", name),
          sub: "Discipline, setting, prompting response, and what you recommend for learning.",
          info: "Share what applies to learning. Formal measure details stay clearly separated from informal observation.",
          coach: "Note the prompting level that gets success — that's what lessons will replicate.",
          questions: [
            { id: "SVC-01", label: "Discipline", type: "single", domain: "service", stem: "Your discipline", opts: ["Speech-language", "Occupational therapy", "Physical therapy", "Behavior (BCBA)", "Counseling", "Other"] },
            { id: "SVC-02", label: "Service setting", type: "single", domain: "service", stem: n("Where do you usually see {name}?", name), opts: ["School therapy room", "Push-in classroom", "Clinic", "Home", "Telehealth"] },
            { id: "REG-03", label: "Prompting level", type: "single", domain: "prompting", stem: "Typical prompting level for a new task to succeed:", opts: ["Independent", "Gesture or visual cue", "Verbal model", "Step-by-step guidance", "Hand-under-hand"] },
            { id: "ACM-02", label: "Recommended accommodations", type: "multi", domain: "accommodations", stem: "Which accommodations do you recommend for learning time?", opts: ["Extended time", "Read-aloud", "Visual supports", "Movement breaks", "Reduced choices", "AAC always available", "Sensory breaks"] },
            {
              id: "SVC-SLP-01",
              label: "Speech-language focus areas",
              type: "multi",
              domain: "communication",
              optional: true,
              when: (ans) => hasSelectedOption(ans, "service.SVC-01", ["Speech-language"]),
              stem: n("Which speech-language focus areas apply in your sessions with {name}?", name),
              opts: [
                "Receptive language & multi-step directions",
                "Expressive syntax & vocabulary",
                "AAC navigation & pragmatic functions",
                "Phonological awareness & speech sound production",
                "Social-pragmatic communication",
              ],
            },
            {
              id: "SVC-OT-01",
              label: "Occupational therapy access & sensory focus",
              type: "multi",
              domain: "access",
              optional: true,
              when: (ans) => hasSelectedOption(ans, "service.SVC-01", ["Occupational therapy"]),
              stem: n("Which fine-motor or sensory-motor supports help {name} access digital tasks?", name),
              opts: [
                "Larger tap targets & tap-instead-of-drag",
                "Stylus or keyguard support",
                "Seated positioning & postural support",
                "Proprioceptive / vestibular warm-up before table tasks",
                "Visual-motor integration scaffolds",
              ],
            },
            {
              id: "SVC-PT-01",
              label: "Physical therapy positioning & endurance",
              type: "multi",
              domain: "access",
              optional: true,
              when: (ans) => hasSelectedOption(ans, "service.SVC-01", ["Physical therapy"]),
              stem: n("Which positioning or endurance considerations apply to {name}'s learning sessions?", name),
              opts: [
                "Adaptive seating or stander schedule",
                "Switch mount / device angle positioning",
                "Frequent gross-motor position changes",
                "Fatigue monitoring during extended seated work",
              ],
            },
            {
              id: "SVC-BCBA-01",
              label: "Behavioral & reinforcement supports",
              type: "multi",
              domain: "regulation",
              optional: true,
              when: (ans) => hasSelectedOption(ans, "service.SVC-01", ["Behavior (BCBA)", "Counseling"]),
              stem: n("Which antecedent or reinforcement strategies support {name}'s task engagement?", name),
              opts: [
                "Token economy / visual progress tracker",
                "High-probability request sequence (momentum)",
                "Non-contingent scheduled breaks",
                "Choice of task order",
                "Clear functional communication alternative for escape/help",
              ],
            },
            { id: "MEAS-01", label: "Formal measures (optional)", type: "text", domain: "service", optional: true, stem: "If you used a formal instrument, note it here." },
            ...transitionQuestions,
          ],
        },
      ];
  }
}

/**
 * Access & communication intake (canonical enums) — parent/caregiver only.
 * These are the three fields assessment-svc's canonical parent model requires
 * (communicationMode / deviceInteraction / responseMethod) plus reported
 * diagnoses; option ids ARE the canonical enum values (see
 * services/assessment-svc canonical-assessment.ts). They drive HOW the
 * baseline is presented — never an ability estimate.
 */
function accessIntakeSections(name: string): ConstructSection[] {
  return [
    {
      key: "communicationMode",
      eyebrow: "Access profile",
      title: n("How {name} communicates most of the time.", name),
      sub: "This chooses how Aivo presents and listens — it is never a measure of understanding.",
      questions: [
        { id: "mode", label: "Communication mode", type: "single", domain: "communication",
          stem: n("Which best describes {name}'s communication most of the time?", name),
          opts: ["verbal", "aac_device", "sign_language", "limited_verbal", "non_verbal", "pre_symbolic"],
          optLabels: { verbal: "Speaks in words & sentences", aac_device: "Uses an AAC device or app", sign_language: "Uses sign language", limited_verbal: "Uses some words", non_verbal: "Communicates without spoken words", pre_symbolic: "Communicates through behavior & movement" } },
      ],
    },
    {
      key: "deviceInteraction",
      eyebrow: "Access profile",
      title: n("How {name} works with a device.", name),
      sub: "So practice starts with the right kind of help.",
      questions: [
        { id: "mode", label: "Device interaction", type: "single", domain: "access",
          stem: n("How does {name} usually interact with a tablet or computer?", name),
          opts: ["independent", "with_prompts", "guided", "switch_access", "eye_gaze", "partner_assisted", "hand_over_hand"],
          optLabels: { independent: "On their own", with_prompts: "With reminders/prompts", guided: "With step-by-step guidance", switch_access: "With a switch", eye_gaze: "With eye gaze", partner_assisted: "With a partner's help", hand_over_hand: "Hand-under-hand" } },
      ],
    },
    {
      key: "responseMethod",
      eyebrow: "Access profile",
      title: n("How {name} answers best.", name),
      sub: "Every response method is a full answer.",
      questions: [
        { id: "method", label: "Response method", type: "single", domain: "access",
          stem: n("How does {name} answer questions most comfortably?", name),
          opts: ["typing", "voice", "touch_select", "switch_scan", "eye_gaze", "partner_response"],
          optLabels: { typing: "Typing", voice: "Speaking", touch_select: "Tapping choices", switch_scan: "Switch scanning", eye_gaze: "Eye gaze", partner_response: "Through a partner" } },
      ],
    },
  ];
}

/**
 * Education-context section — PARENT ONLY, first section (CTX program).
 * This is the ONE onboarding surface that asks the schooling mode; every
 * other surface (Curriculum Hub, assistants, builder) READS the canonical
 * learner context this projects into. EDU-SCHOOL / EDU-SUBJECTS are stored
 * as structured JSON cells written by the embedded affiliation form and the
 * hybrid subject grid — never free text; when a mode makes them
 * inapplicable the UI records `not_applicable` explicitly so nothing is
 * silently skipped. EDU-YEAR / EDU-SCHOOL / EDU-SUBJECTS use type "text"
 * so their dynamic values render verbatim (custom UI constrains them to
 * the closed vocabularies above).
 */
function educationContextSection(name: string): ConstructSection {
  return {
    key: "educationContext",
    eyebrow: "Learning context",
    title: n("Where {name}'s learning happens.", name),
    sub: n(
      "This anchors {name}'s plan: who sets the curriculum, the school year rhythm, and any school connection. You confirm it — Aivo never guesses.",
      name,
    ),
    info: "You can update this any time from the Curriculum hub — no need to redo the assessment.",
    coach: "Answer for right now. If things are in flux, “I'm not sure yet” is an honest answer and nothing gets locked in.",
    questions: [
      {
        id: "EDU-MODE", label: "Schooling mode", type: "single", domain: "education_context",
        stem: n("How is {name} schooled right now?", name),
        opts: [...EDUCATION_SCHOOLING_MODES],
        optLabels: {
          in_school: "Enrolled in a school",
          homeschool: "Homeschooled",
          hybrid: "A mix of school and home",
          not_in_school: "Not in school right now",
          unknown: "I'm not sure yet",
        },
      },
      {
        id: "EDU-YEAR", label: "Academic year", type: "text", domain: "education_context",
        stem: "Which academic year is this?",
      },
      {
        id: "EDU-RHYTHM", label: "Schedule rhythm", type: "single", domain: "education_context",
        stem: n("What rhythm does {name}'s learning year follow?", name),
        opts: [...EDUCATION_SCHEDULE_RHYTHMS],
        optLabels: {
          traditional_year: "Traditional school year",
          year_round: "Year-round",
          semesters: "Semesters",
          trimesters: "Trimesters",
          quarters: "Quarters",
          custom_cycles: "Our own cycles",
          rolling: "Rolling — no fixed terms",
        },
      },
      {
        id: "EDU-FRAME", label: "Curriculum framework (optional)", type: "single",
        domain: "education_context", optional: true,
        stem: "Do you follow a particular curriculum framework?",
        opts: [...EDUCATION_CURRICULUM_FRAMEWORKS],
        optLabels: {
          us_common_core: "Common Core (US)",
          state_standards: "Our state's standards",
          uk_national_curriculum: "UK National Curriculum",
          ib: "International Baccalaureate",
          classical: "Classical",
          charlotte_mason: "Charlotte Mason",
          montessori: "Montessori",
          unit_studies: "Unit studies",
          eclectic: "Eclectic — we mix",
          other: "Other",
        },
      },
      {
        id: "EDU-SCHOOL", label: "School connection", type: "text", domain: "education_context",
        stem: n("Which school or district is {name} connected to?", name),
      },
      {
        id: "EDU-SUBJECTS", label: "Subject sources", type: "text", domain: "education_context",
        stem: "For each subject, who leads it — the school or home?",
      },
      {
        id: "EDU-CONFIRM", label: "Confirmation", type: "single", domain: "education_context",
        stem: "Does this reflect your current arrangement?",
        opts: ["confirm_accurate"],
        optLabels: { confirm_accurate: "Yes — I confirm this is accurate" },
      },
    ],
  };
}

/**
 * The role instrument: core constructs (role stems) + role module (+ access
 * intake for parent/caregiver). Same construct ids across roles; different
 * wording; comparable semantics. The parent instrument OPENS with the
 * education-context section — the single initial capture surface for the
 * canonical learner context (CTX non-duplication mandate).
 */
export function roleInstrument(
  role: AssessorRole,
  learnerName = "your learner",
  options?: { ageBand?: LearnerAgeBand },
): ConstructSection[] {
  const education = role === "parent" ? [educationContextSection(learnerName)] : [];
  const core = coreSections(role, learnerName);
  const mods = roleModuleSections(role, learnerName, options?.ageBand);
  const access = role === "parent" || role === "caregiver" ? accessIntakeSections(learnerName) : [];
  return [...education, ...core, ...mods, ...access];
}

/** Provenance labels per role (fixed badge vocabulary, design README). */
export const ROLE_PROVENANCE: Record<AssessorRole, string> = {
  parent: "Parent reported",
  caregiver: "Caregiver reported",
  teacher: "Teacher observed",
  therapist: "Therapist observed",
};

/** True when a question is answered OR explicitly knowledge-marked. */
export function isConstructAnswered(q: ConstructQuestion, a: ConstructAnswer | undefined): boolean {
  if (!a) return false;
  if (a.k) return true;
  if (q.type === "multi") return Array.isArray(a.v) && a.v.length > 0;
  return typeof a.v === "string" && a.v.trim().length > 0;
}

export interface SubmissionValidation {
  complete: boolean;
  /** `${sectionKey}.${questionId}` of every unanswered required question. */
  missing: string[];
}

/**
 * Submission gate: every non-optional visible question must be answered or carry an
 * explicit knowledge state. “Not observed / doesn't apply / unsure” are
 * complete answers — nobody is forced to guess.
 */
export function validateRoleSubmission(
  role: AssessorRole,
  answers: RoleAssessmentAnswers,
  learnerName = "",
  options?: { ageBand?: LearnerAgeBand },
): SubmissionValidation {
  const missing: string[] = [];
  for (const section of roleInstrument(role, learnerName || "the learner", options)) {
    for (const q of section.questions) {
      if (q.optional) continue;
      if (!isQuestionVisible(q, answers, options?.ageBand)) continue;
      const a = answers[`${section.key}.${q.id}`];
      if (!isConstructAnswered(q, a)) missing.push(`${section.key}.${q.id}`);
    }
  }
  return { complete: missing.length === 0, missing };
}

/** Design SVC-01 label → canonical therapy discipline enum. */
export const THERAPY_DISCIPLINE_CANONICAL: Record<string, string> = {
  "Speech-language": "speech",
  "Occupational therapy": "occupational",
  "Physical therapy": "physical",
  "Behavior (BCBA)": "behavioral",
  Counseling: "sel",
  Other: "other",
};

/** HIS-01 reported-context label → canonical diagnosis id (reported, unverified). */
export const REPORTED_CONTEXT_CANONICAL: Record<string, string> = {
  "Autism spectrum": "autism_spectrum",
  ADHD: "adhd",
  Dyslexia: "dyslexia",
  "Speech-language services": "speech_language",
  "Occupational therapy": "occupational_therapy_history",
  "Sensory processing": "sensory_processing",
  Anxiety: "anxiety",
};

/**
 * Stable slug for an option/setting label, used as the i18n key segment for
 * its DISPLAY translation (`assessmentEcosystem.instrument.opts.<slug>`). The
 * stored value stays the English id — evidence comparability never varies by
 * locale; only labels translate.
 */
export function optSlug(label: string): string {
  return label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

/** Extract the plain answer value (or undefined) from a bag for one key. */
export function constructValue(
  answers: RoleAssessmentAnswers,
  sectionKey: string,
  questionId: string,
): string | string[] | undefined {
  const a = answers[`${sectionKey}.${questionId}`];
  if (!a || a.k || a.v == null) return undefined;
  return a.v;
}
