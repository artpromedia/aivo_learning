/**
 * Canonical per-subject access policy (Profile Visibility & Recap pack,
 * Oct 2026 — Section C, Prompt 1 §4).
 *
 * ONE explicit row per learner-facing subject in the brand registry
 * (`@aivo/brand` LEARNER_SUBJECTS — the test pins equality, so a subject
 * added there without a policy row fails CI). Every row names:
 *
 *   - the tutor that owns the subject and the planner/skill-graph domain;
 *   - the constructs tasks in this subject measure, and the conservative
 *     default a lesson is judged against when it does not declare its own;
 *   - which response methods are meaningful, and which can NEVER evidence a
 *     construct (a written explanation cannot prove a motor skill);
 *   - the scoring mode and the real scorer path (lesson-shell step scoring
 *     plus any domain scorer schema), and the constructs that are never
 *     correctness tests (feelings, disclosures, creative choices);
 *   - the subject's native access responsibility, in words an adult can
 *     check against what the learner actually saw.
 *
 * "Inapplicable to this task" is a legitimate value (`inapplicableSupports`);
 * a silently missing subject is not. The rows are policy, not capability
 * claims: what content actually exists per subject is reported by the
 * coverage ledger, never inferred from a row existing.
 */
import type { LearningConstruct, SupportKey } from "./support-requirements.js";

export const SUBJECT_ACCESS_POLICY_VERSION = "subject-access-policy/1" as const;

export type SubjectScoringMode = "graded" | "gentle" | "unscored_reflective";

export interface SubjectAccessPolicyRow {
  /** Brand LEARNER_SUBJECTS slug. */
  slug: string;
  tutorKey: string;
  /** @aivo/scoring canonicalSubjectKey of the subject. */
  subjectKey: string;
  /** tutor-svc / skill-graph subject id the planner and packs use. */
  planDomain: string;
  /** Native access/instruction responsibility (pack Section C), verbatim intent. */
  responsibility: string;
  /** Every construct a task in this subject may measure. */
  constructs: readonly LearningConstruct[];
  /** Constructs a lesson is judged against when it declares none (conservative). */
  defaultTaskConstructs: readonly LearningConstruct[];
  responseMethods: {
    /** Lesson-shell response methods that are meaningful for this subject. */
    meaningful: readonly string[];
    /** Methods whose output can never evidence the named construct. */
    neverEvidences?: Partial<Record<LearningConstruct, readonly string[]>>;
  };
  scoring: {
    mode: SubjectScoringMode;
    /** Lesson-shell step scoring is always present; domain schema ids add to it. */
    scorers: readonly string[];
    /** Constructs that are never correctness tests here (recorded, never graded). */
    unscoredConstructs: readonly LearningConstruct[];
  };
  /** Supports declared inapplicable for every task in this subject. */
  inapplicableSupports: readonly SupportKey[];
  /** Explicit construct rules, adult/operator readable. */
  rules: readonly string[];
}

const STEP_SCORER = "lesson-shell/score@response-validity/v1";

export const SUBJECT_ACCESS_POLICY: readonly SubjectAccessPolicyRow[] = [
  {
    slug: "reading",
    tutorKey: "sage",
    subjectKey: "reading",
    planDomain: "ela",
    responsibility: "Decoding, vocabulary, comprehension and response, with explicit construct-valid use of read-aloud.",
    constructs: ["decoding", "reading_fluency", "vocabulary", "reading_comprehension", "listening_comprehension"],
    defaultTaskConstructs: ["vocabulary", "reading_comprehension"],
    responseMethods: { meaningful: ["tap", "voice", "type", "aac", "switch", "partner", "look"] },
    scoring: { mode: "graded", scorers: [STEP_SCORER, "SAGE-COMP@v1"], unscoredConstructs: [] },
    inapplicableSupports: ["calculator"],
    rules: [
      "Read-aloud of a passage changes a decoding, fluency or reading-comprehension construct: evidence is declared as listening-supported, never equated with independent reading.",
      "AAC, typing, switch or partner responses leave comprehension evidence valid.",
    ],
  },
  {
    slug: "writing",
    tutorKey: "sage",
    subjectKey: "writing",
    planDomain: "writing",
    responsibility: "Planning, sentence formulation, spelling/transcription and composition as distinct demands.",
    constructs: ["planning_sequencing", "sentence_formulation", "spelling_transcription", "handwriting", "written_composition"],
    defaultTaskConstructs: ["sentence_formulation", "written_composition"],
    responseMethods: {
      meaningful: ["type", "voice", "aac", "switch", "partner", "tap"],
      neverEvidences: { spelling_transcription: ["voice", "partner"], handwriting: ["type", "voice", "aac", "switch", "partner", "tap"] },
    },
    scoring: { mode: "graded", scorers: [STEP_SCORER], unscoredConstructs: [] },
    inapplicableSupports: ["calculator"],
    rules: [
      "Dictation or a scribe keeps composition and sentence-formulation evidence valid but can never evidence spelling or transcription.",
      "Completing the learner's target sentence for them changes the evidence for that sentence.",
    ],
  },
  {
    slug: "math",
    tutorKey: "nova",
    subjectKey: "math",
    planDomain: "math",
    responsibility: "Quantities, relationships, representations, strategy and calculation without unnecessary reading/writing barriers.",
    constructs: ["quantitative_reasoning", "mathematical_representation", "calculation", "math_fact_fluency"],
    defaultTaskConstructs: ["quantitative_reasoning", "mathematical_representation"],
    responseMethods: { meaningful: ["tap", "type", "voice", "aac", "switch", "partner", "look"] },
    scoring: { mode: "graded", scorers: [STEP_SCORER, "NOVA-RATIO@v1"], unscoredConstructs: [] },
    inapplicableSupports: [],
    rules: [
      "Read-aloud of a word problem is access: the mathematics construct is unchanged.",
      "A calculator changes calculation and fact-fluency evidence only.",
    ],
  },
  {
    slug: "speech",
    tutorKey: "echo",
    subjectKey: "speech",
    planDomain: "speech",
    responsibility: "Approved educational language/communication practice and alternative responses; retain free communication.",
    constructs: ["speech_production", "expressive_language", "receptive_language"],
    defaultTaskConstructs: ["expressive_language", "receptive_language"],
    responseMethods: {
      meaningful: ["voice", "aac", "tap", "switch", "partner", "look"],
      neverEvidences: { speech_production: ["aac", "tap", "type", "switch", "partner", "look"] },
    },
    scoring: { mode: "gentle", scorers: [STEP_SCORER, "ECHO-COMM@v1"], unscoredConstructs: ["speech_production"] },
    inapplicableSupports: ["calculator"],
    rules: [
      "Expressive AAC is communication, never right or wrong; only comprehension-mode items score.",
      "Speech production is not graded by the platform (no qualified speech scorer); it is recorded as practice.",
    ],
  },
  {
    slug: "world-languages",
    tutorKey: "lingua",
    subjectKey: "world-languages",
    planDomain: "world_languages",
    responsibility: "Approved target-language content, morphology, word order and proficiency; keep language axes distinct.",
    constructs: ["target_language_proficiency", "target_language_listening", "vocabulary"],
    defaultTaskConstructs: ["target_language_proficiency"],
    responseMethods: { meaningful: ["tap", "voice", "type", "aac", "switch", "partner"] },
    scoring: { mode: "graded", scorers: [STEP_SCORER], unscoredConstructs: [] },
    inapplicableSupports: ["calculator"],
    rules: [
      "Instruction language, target language and response language are separate axes; UI locale never changes the target language.",
      "Captions or a transcript of target-language audio change a listening construct.",
    ],
  },
  {
    slug: "science",
    tutorKey: "spark",
    subjectKey: "science",
    planDomain: "science",
    responsibility: "Accessible observations, procedures, representations and explanations that preserve science meaning.",
    constructs: ["scientific_reasoning", "vocabulary"],
    defaultTaskConstructs: ["scientific_reasoning"],
    responseMethods: { meaningful: ["tap", "type", "voice", "aac", "switch", "partner", "look"] },
    scoring: { mode: "graded", scorers: [STEP_SCORER], unscoredConstructs: [] },
    inapplicableSupports: [],
    rules: ["Read-aloud and simpler wording are access; the scientific idea and its evidence stay unchanged."],
  },
  {
    slug: "social-studies",
    tutorKey: "chrono",
    subjectKey: "social-studies",
    planDomain: "social_studies",
    responsibility: "Chronology, sources, causal language and perspective without substituting vocabulary drills for history.",
    constructs: ["historical_reasoning", "source_analysis", "vocabulary"],
    defaultTaskConstructs: ["historical_reasoning"],
    responseMethods: { meaningful: ["tap", "type", "voice", "aac", "switch", "partner", "look"] },
    scoring: { mode: "graded", scorers: [STEP_SCORER, "CHR-SEQ@v1"], unscoredConstructs: [] },
    inapplicableSupports: ["calculator"],
    rules: ["A vocabulary-only item never stands in for a chronology, source or causation objective."],
  },
  {
    slug: "geography",
    tutorKey: "atlas",
    subjectKey: "geography",
    planDomain: "geography",
    responsibility: "Spatial language, accessible map/route alternatives and location/comparison reasoning.",
    constructs: ["spatial_reasoning", "vocabulary"],
    defaultTaskConstructs: ["spatial_reasoning"],
    responseMethods: { meaningful: ["tap", "type", "voice", "aac", "switch", "partner", "look"] },
    scoring: { mode: "graded", scorers: [STEP_SCORER, "ATL-MAP@v1"], unscoredConstructs: [] },
    inapplicableSupports: ["calculator"],
    rules: ["A described or list-based route alternative keeps location/comparison reasoning valid when a map cannot be perceived."],
  },
  {
    slug: "coding",
    tutorKey: "pixel",
    subjectKey: "coding",
    planDomain: "coding",
    responsibility: "Accessible goal/condition/sequence understanding without changing code semantics.",
    constructs: ["computational_thinking", "planning_sequencing"],
    defaultTaskConstructs: ["computational_thinking"],
    responseMethods: { meaningful: ["tap", "type", "voice", "aac", "switch", "partner"] },
    scoring: { mode: "graded", scorers: [STEP_SCORER], unscoredConstructs: [] },
    inapplicableSupports: [],
    rules: ["Block, list or spoken sequences are equivalent representations; the program's meaning never changes with the input method."],
  },
  {
    slug: "engineering",
    tutorKey: "forge",
    subjectKey: "engineering",
    planDomain: "stem_engineering",
    responsibility: "Accessible constraints, criteria, design steps and test evidence.",
    constructs: ["engineering_design", "planning_sequencing", "quantitative_reasoning"],
    defaultTaskConstructs: ["engineering_design"],
    responseMethods: { meaningful: ["tap", "type", "voice", "aac", "switch", "partner", "look"] },
    scoring: { mode: "gentle", scorers: [STEP_SCORER], unscoredConstructs: [] },
    inapplicableSupports: [],
    rules: ["Design reasoning is evidenced through criteria, tests and revisions, never through drawing skill."],
  },
  {
    slug: "art",
    tutorKey: "muse",
    subjectKey: "art",
    planDomain: "creative_arts",
    responsibility: "Accessible briefs, process and expression while preserving legitimate creative variation.",
    constructs: ["creative_expression"],
    defaultTaskConstructs: ["creative_expression"],
    responseMethods: { meaningful: ["tap", "voice", "type", "aac", "switch", "partner", "look", "move"] },
    scoring: { mode: "unscored_reflective", scorers: [STEP_SCORER], unscoredConstructs: ["creative_expression"] },
    inapplicableSupports: ["calculator", "reduced_choices"],
    rules: ["Creative choices are never right or wrong; process and reflection are recorded, not graded."],
  },
  {
    slug: "music",
    tutorKey: "cadence",
    subjectKey: "music",
    planDomain: "music",
    responsibility: "Musical directions, rhythm/notation alternatives and appropriate nonverbal evidence.",
    constructs: ["musical_perception", "musical_performance"],
    defaultTaskConstructs: ["musical_perception", "musical_performance"],
    responseMethods: {
      meaningful: ["tap", "move", "voice", "switch", "partner", "aac"],
      neverEvidences: { musical_performance: ["type"] },
    },
    scoring: { mode: "graded", scorers: [STEP_SCORER, "CAD-BEAT@v1", "CAD-NOTE@v1", "CAD-SORT@v1", "CAD-STAFF@v1", "CAD-CHORD@v1", "CAD-LISTEN@v1"], unscoredConstructs: [] },
    inapplicableSupports: ["calculator"],
    rules: ["A tapped, moved or switched beat is valid rhythm evidence; a typed description of a rhythm is not a performance."],
  },
  {
    slug: "physical-education",
    tutorKey: "vigor",
    subjectKey: "physical-education",
    planDomain: "pe_health",
    responsibility: "Safe accessible instruction and approved movement alternatives; written explanation cannot prove motor performance.",
    constructs: ["motor_performance", "self_management"],
    defaultTaskConstructs: ["motor_performance"],
    responseMethods: {
      meaningful: ["move", "tap", "voice", "aac", "switch", "partner"],
      neverEvidences: { motor_performance: ["type", "voice", "aac", "tap", "look"] },
    },
    scoring: { mode: "gentle", scorers: [STEP_SCORER, "VIG-BODY@v1", "VIG-SORT@v1", "VIG-PLAN@v1", "VIG-LIT@v1"], unscoredConstructs: ["motor_performance"] },
    inapplicableSupports: ["calculator"],
    rules: [
      "Movement is never timed and never failed; approved movement alternatives are equal routes.",
      "A written or spoken explanation can never evidence a motor skill.",
    ],
  },
  {
    slug: "social",
    tutorKey: "harmony",
    subjectKey: "social",
    planDomain: "sel",
    responsibility: "Accessible scenario understanding and voluntary expression; feelings/disclosures are not correctness tests.",
    constructs: ["social_understanding", "self_management"],
    defaultTaskConstructs: ["social_understanding"],
    responseMethods: { meaningful: ["tap", "voice", "type", "aac", "switch", "partner", "look"] },
    scoring: { mode: "gentle", scorers: [STEP_SCORER, "HAR-ID@v1"], unscoredConstructs: ["self_management"] },
    inapplicableSupports: ["calculator"],
    rules: [
      "A learner's own feelings, check-ins and disclosures are never scored and never a correctness test.",
      "Disclosures route to the existing safety path whatever the lesson state.",
    ],
  },
  {
    slug: "executive-function",
    tutorKey: "compass",
    subjectKey: "executive-function",
    planDomain: "executive_function",
    responsibility: "Persistent steps, sequencing, planning, self-monitoring and clarification.",
    constructs: ["planning_sequencing", "self_management"],
    defaultTaskConstructs: ["planning_sequencing"],
    responseMethods: { meaningful: ["tap", "type", "voice", "aac", "switch", "partner", "look"] },
    scoring: { mode: "graded", scorers: [STEP_SCORER, "COMP-TIME@v1", "COMP-SORT@v1"], unscoredConstructs: [] },
    inapplicableSupports: ["calculator"],
    rules: ["Persistent step lists are access for every task except one that measures planning itself, where they are declared."],
  },
  {
    slug: "life",
    tutorKey: "compass",
    subjectKey: "life-skills",
    planDomain: "life_skills",
    responsibility: "Accessible routines, schedules, transactions, quantities and real-world requests.",
    constructs: ["daily_living_skills", "planning_sequencing", "quantitative_reasoning"],
    defaultTaskConstructs: ["daily_living_skills"],
    responseMethods: { meaningful: ["tap", "type", "voice", "aac", "switch", "partner", "look", "move"] },
    scoring: { mode: "graded", scorers: [STEP_SCORER, "COMP-ROUT@v1", "COMP-PLAN@v1", "COMP-CHANGE@v1", "COMP-SAFE@v1"], unscoredConstructs: [] },
    inapplicableSupports: [],
    rules: ["A visual schedule or picture support is access for routines; the routine's steps stay the learner's own."],
  },
];

const BY_SLUG: ReadonlyMap<string, SubjectAccessPolicyRow> = new Map(SUBJECT_ACCESS_POLICY.map((r) => [r.slug, r]));

export function subjectAccessPolicyFor(slug: string): SubjectAccessPolicyRow | null {
  return BY_SLUG.get(slug) ?? null;
}

/**
 * The policy row for a tutor + served skill. Umbrella tutors (Sage reading/
 * writing, Compass executive function/life skills) pick by the served skill
 * code; every other tutor has exactly one row.
 */
export function subjectAccessPolicyForTask(args: { tutorSlug: string; skillCode?: string | null }): SubjectAccessPolicyRow | null {
  const rows = SUBJECT_ACCESS_POLICY.filter((r) => r.tutorKey === args.tutorSlug);
  if (rows.length <= 1) return rows[0] ?? null;
  const code = String(args.skillCode ?? "").toLowerCase();
  if (args.tutorSlug === "sage") {
    const writing = /(^|[.\-_])w(riting)?([.\-_]|\d|$)|writing/.test(code);
    return BY_SLUG.get(writing ? "writing" : "reading") ?? null;
  }
  if (args.tutorSlug === "compass") {
    const life = /(^|[.\-_])ls\d?|life/.test(code);
    return BY_SLUG.get(life ? "life" : "executive-function") ?? null;
  }
  return rows[0] ?? null;
}

/**
 * Whether a response given through `method` can evidence `construct` in this
 * subject. False means the attempt is recorded but cannot claim that construct.
 */
export function responseMethodEvidences(row: SubjectAccessPolicyRow, construct: LearningConstruct, method: string): boolean {
  return !(row.responseMethods.neverEvidences?.[construct] ?? []).includes(method);
}
