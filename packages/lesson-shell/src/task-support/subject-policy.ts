/**
 * Canonical subject × task-support policy.
 *
 * One row per canonical learner subject (16 rows, 14 tutors), keyed by the
 * canonical subject id from @aivo/aivo-intelligence-contracts. The rows are
 * not a competing subject list: tests pin them to `SUBJECT_IDS`,
 * `TUTOR_SUBJECTS` and @aivo/brand `LEARNER_SUBJECTS`, so a new subject
 * without a policy row fails CI.
 *
 * Every row answers, explicitly:
 *   - which task-understanding adapter applies and which relation language
 *     it anchors (never rewriting the task);
 *   - which families are taught as EXPLICIT targets in this subject;
 *   - whether expression is targeted, optional support or unscored;
 *   - whether grammar is ever scored (only when the rubric targets it);
 *   - what meaning support must never alter (code, notation, facts…).
 *
 * Cross-domain support is not cross-domain mastery: an observation in one
 * subject may RECOMMEND a support elsewhere (`recommendSupports`), it never
 * credits another subject's construct.
 */
import { SUBJECT_IDS, TUTOR_SUBJECTS, type SubjectId, type TutorKey } from "@aivo/aivo-intelligence-contracts";
import type { CompositionMethod, LanguageDemand, TaskFamily, TaskSupportCapabilityState } from "./vocabulary.js";

export type ExpressionPolicy = "targeted" | "optional_support" | "unscored_only";

export interface SubjectTaskSupportPolicy {
  subject: SubjectId;
  tutor: TutorKey;
  /** Stable adapter id (`<tutor>.<adapter>`). */
  adapter: string;
  /** The native application of the shared capability in this subject. */
  nativeApplication: string;
  taskUnderstanding: {
    applies: boolean;
    /** Relation language the adapter anchors in this subject's task text. */
    languageDemands: LanguageDemand[];
    /** Existing domain-task schemas whose task text the adapter reads. */
    domainSchemas: string[];
  };
  /** Families taught as explicit targets in this subject (empty = support only). */
  explicitInstruction: TaskFamily[];
  expression: ExpressionPolicy;
  /** Grammar is scored only when a reviewed rubric targets it; some subjects never. */
  grammarScoring: "only_when_targeted" | "never";
  /** Meaning that language support must never change. */
  preserves: string[];
  /** Things that are never graded in this subject. */
  neverGraded: string[];
  /** A written sentence is never required to finish this subject's non-language work. */
  writtenSentenceRequired: false;
}

const row = (p: Omit<SubjectTaskSupportPolicy, "writtenSentenceRequired">): SubjectTaskSupportPolicy => ({ ...p, writtenSentenceRequired: false });

export const SUBJECT_TASK_SUPPORT_POLICIES: Readonly<Record<SubjectId, SubjectTaskSupportPolicy>> = {
  reading: row({
    subject: "reading",
    tutor: "sage",
    adapter: "sage.comprehension",
    nativeApplication: "Identify question demand, referents, vocabulary, evidence and inference; compose a response.",
    taskUnderstanding: { applies: true, languageDemands: ["reference", "vocabulary", "causal", "negation", "temporal"], domainSchemas: ["SAGE-COMP@v1", "SAGE-FLU@v1"] },
    explicitInstruction: ["sentence"],
    expression: "optional_support",
    grammarScoring: "only_when_targeted",
    preserves: ["passage_text"],
    neverGraded: [],
  }),
  writing: row({
    subject: "writing",
    tutor: "sage",
    adapter: "sage.composition",
    nativeApplication: "Plan meaning; build, combine, expand, edit and independently generate sentences; apply time/tense where targeted.",
    taskUnderstanding: { applies: true, languageDemands: ["sentence_structure", "temporal", "reference"], domainSchemas: ["SAGE-WRI@v1"] },
    explicitInstruction: ["sentence", "tense"],
    expression: "targeted",
    grammarScoring: "only_when_targeted",
    preserves: ["learner_original_draft"],
    neverGraded: [],
  }),
  math: row({
    subject: "math",
    tutor: "nova",
    adapter: "nova.word_problem",
    nativeApplication: "Identify the question, quantities, relationships, unknowns, representation, strategy, calculation, units and reasonableness.",
    taskUnderstanding: { applies: true, languageDemands: ["comparative", "quantity", "negation", "temporal", "condition", "reference", "multi_step"], domainSchemas: ["NOVA-RATIO@v1"] },
    explicitInstruction: ["word_problem"],
    expression: "optional_support",
    grammarScoring: "only_when_targeted",
    preserves: ["quantities", "units", "comparisons", "negation", "temporal_order", "conditions", "referents"],
    neverGraded: [],
  }),
  speech: row({
    subject: "speech",
    tutor: "echo",
    adapter: "echo.language",
    nativeApplication: "Educational receptive/expressive language and sentence practice through approved speech/AAC/input methods; free communication retained.",
    taskUnderstanding: { applies: true, languageDemands: ["sentence_structure", "temporal", "reference", "multi_step"], domainSchemas: ["ECHO-COMM@v1"] },
    explicitInstruction: ["sentence", "tense"],
    expression: "targeted",
    grammarScoring: "only_when_targeted",
    preserves: ["free_aac_communication"],
    neverGraded: ["expressive_aac_communication"],
  }),
  "world-languages": row({
    subject: "world-languages",
    tutor: "lingua",
    adapter: "lingua.target_language",
    nativeApplication: "Language-specific comprehension, word order and morphology within the approved curriculum and proficiency scope.",
    taskUnderstanding: { applies: true, languageDemands: ["vocabulary", "sentence_structure", "temporal"], domainSchemas: ["LING-L@v1", "LING-R@v1", "LING-S@v1", "LING-W@v1"] },
    explicitInstruction: ["sentence", "tense"],
    expression: "targeted",
    grammarScoring: "only_when_targeted",
    preserves: ["target_language_morphology", "accents"],
    neverGraded: [],
  }),
  science: row({
    subject: "science",
    tutor: "spark",
    adapter: "spark.claim_evidence",
    nativeApplication: "Unpack questions and procedures; connect claim, evidence and explanation; separate science correctness from expression.",
    taskUnderstanding: { applies: true, languageDemands: ["causal", "condition", "temporal", "comparative", "multi_step"], domainSchemas: ["SPARK-POE@v1"] },
    explicitInstruction: [],
    expression: "optional_support",
    grammarScoring: "never",
    preserves: ["scientific_facts", "procedure_order", "units"],
    neverGraded: ["grammar_in_explanations"],
  }),
  "social-studies": row({
    subject: "social-studies",
    tutor: "chrono",
    adapter: "chrono.chronology_sources",
    nativeApplication: "Sequence, chronology, sources and cause/effect; distinguish narration of events from general claims.",
    taskUnderstanding: { applies: true, languageDemands: ["temporal", "causal", "reference", "negation"], domainSchemas: ["CHR-SEQ@v1", "CHR-SRC@v1"] },
    explicitInstruction: [],
    expression: "optional_support",
    grammarScoring: "never",
    preserves: ["historical_meaning", "source_text", "dates"],
    neverGraded: ["tense_in_historical_narration"],
  }),
  geography: row({
    subject: "geography",
    tutor: "atlas",
    adapter: "atlas.spatial",
    nativeApplication: "Parse map questions, locations, comparisons and routes; explain spatial relationships.",
    taskUnderstanding: { applies: true, languageDemands: ["spatial", "comparative", "multi_step"], domainSchemas: ["ATL-MAP@v1"] },
    explicitInstruction: [],
    expression: "optional_support",
    grammarScoring: "never",
    preserves: ["map_semantics", "place_names", "directions"],
    neverGraded: [],
  }),
  coding: row({
    subject: "coding",
    tutor: "pixel",
    adapter: "pixel.goal_conditions",
    nativeApplication: "Parse goals, conditions and ordered instructions; explain an algorithm without altering code semantics.",
    taskUnderstanding: { applies: true, languageDemands: ["condition", "multi_step", "temporal", "negation"], domainSchemas: ["PIXEL-CODE@v1"] },
    explicitInstruction: [],
    expression: "optional_support",
    grammarScoring: "never",
    preserves: ["program_text", "identifiers", "code_semantics"],
    neverGraded: [],
  }),
  engineering: row({
    subject: "engineering",
    tutor: "forge",
    adapter: "forge.constraints",
    nativeApplication: "Identify goals, constraints and criteria; plan steps; explain design choices and test evidence.",
    taskUnderstanding: { applies: true, languageDemands: ["constraint", "condition", "multi_step", "comparative"], domainSchemas: ["FRG-OUT@v1", "FRG-PROC@v1"] },
    explicitInstruction: [],
    expression: "optional_support",
    grammarScoring: "never",
    preserves: ["design_constraints", "measurements"],
    neverGraded: [],
  }),
  art: row({
    subject: "art",
    tutor: "muse",
    adapter: "muse.brief_process",
    nativeApplication: "Understand a brief; describe choices and sequence a process; preserve open creative interpretation.",
    taskUnderstanding: { applies: true, languageDemands: ["multi_step", "vocabulary"], domainSchemas: ["MUSE-PROC@v1"] },
    explicitInstruction: [],
    expression: "unscored_only",
    grammarScoring: "never",
    preserves: ["creative_interpretation"],
    neverGraded: ["creative_choices", "written_reflection"],
  }),
  music: row({
    subject: "music",
    tutor: "cadence",
    adapter: "cadence.directions",
    nativeApplication: "Understand musical directions and sequence; use appropriate musical vocabulary; retain nonverbal musical evidence.",
    taskUnderstanding: { applies: true, languageDemands: ["multi_step", "vocabulary", "temporal"], domainSchemas: ["CAD-BEAT@v1", "CAD-NOTE@v1"] },
    explicitInstruction: [],
    expression: "unscored_only",
    grammarScoring: "never",
    preserves: ["musical_notation", "nonverbal_performance_evidence"],
    neverGraded: ["written_explanation_of_performance"],
  }),
  "physical-education": row({
    subject: "physical-education",
    tutor: "vigor",
    adapter: "vigor.safe_instructions",
    nativeApplication: "Understand safe instructions and health scenarios; sequence actions; never infer motor competence from written explanations.",
    taskUnderstanding: { applies: true, languageDemands: ["multi_step", "condition", "negation", "spatial"], domainSchemas: ["VIG-HLTH@v1"] },
    explicitInstruction: [],
    expression: "unscored_only",
    grammarScoring: "never",
    preserves: ["safety_instructions"],
    neverGraded: ["motor_competence_from_text"],
  }),
  social: row({
    subject: "social",
    tutor: "harmony",
    adapter: "harmony.scenario",
    nativeApplication: "Understand scenario language and optional social expression; never grade personal feelings or require disclosure.",
    taskUnderstanding: { applies: true, languageDemands: ["reference", "negation", "causal"], domainSchemas: ["HAR-ID@v1"] },
    explicitInstruction: [],
    expression: "unscored_only",
    grammarScoring: "never",
    preserves: ["learner_disclosure_choice"],
    neverGraded: ["feelings", "disclosure", "personal_reflection"],
  }),
  "executive-function": row({
    subject: "executive-function",
    tutor: "compass",
    adapter: "compass.plan_steps",
    nativeApplication: "Turn goals into steps, identify what to do first, sequence, monitor and request clarification.",
    taskUnderstanding: { applies: true, languageDemands: ["multi_step", "temporal", "condition"], domainSchemas: ["COMP-SEQ@v1"] },
    explicitInstruction: [],
    expression: "optional_support",
    grammarScoring: "never",
    preserves: ["goal_order"],
    neverGraded: [],
  }),
  life: row({
    subject: "life",
    tutor: "compass",
    adapter: "compass.daily_living",
    nativeApplication: "Read schedules, instructions, quantities and transactions; sequence real-world actions and make requests.",
    taskUnderstanding: { applies: true, languageDemands: ["temporal", "quantity", "multi_step", "condition"], domainSchemas: ["COMP-SEQ@v1"] },
    explicitInstruction: [],
    expression: "optional_support",
    grammarScoring: "never",
    preserves: ["times", "amounts", "money"],
    neverGraded: [],
  }),
};

/**
 * Target languages with reviewed sentence/tense content per subject. UI
 * translation is NOT on this list: a language appears here only when the
 * reviewed curriculum covers it (Lingua's approved Spanish scope).
 */
export const TASK_SUPPORT_APPROVED_LANGUAGES: Readonly<Record<TaskFamily, Partial<Record<SubjectId, readonly string[]>>>> = {
  word_problem: { math: ["en"] },
  sentence: { writing: ["en"], reading: ["en"], speech: ["en"], "world-languages": ["es"] },
  tense: { writing: ["en"], speech: ["en"], "world-languages": ["es"] },
};

export function policyForSubject(subject: string): SubjectTaskSupportPolicy | null {
  return (SUBJECT_TASK_SUPPORT_POLICIES as Record<string, SubjectTaskSupportPolicy>)[subject] ?? null;
}

/** Invariants the CI guard runs: every canonical subject has exactly one consistent row. */
export function subjectPolicyIssues(): string[] {
  const issues: string[] = [];
  for (const subject of SUBJECT_IDS) {
    const p = SUBJECT_TASK_SUPPORT_POLICIES[subject];
    if (!p) {
      issues.push(`missing_policy:${subject}`);
      continue;
    }
    if (!TUTOR_SUBJECTS[p.tutor]?.includes(subject)) issues.push(`tutor_mismatch:${subject}:${p.tutor}`);
    if (p.expression === "unscored_only" && p.grammarScoring !== "never") issues.push(`unscored_subject_scores_grammar:${subject}`);
    for (const fam of p.explicitInstruction) {
      if (!TASK_SUPPORT_APPROVED_LANGUAGES[fam][subject]) issues.push(`explicit_family_without_language_scope:${subject}:${fam}`);
    }
  }
  for (const subject of Object.keys(SUBJECT_TASK_SUPPORT_POLICIES)) {
    if (!(SUBJECT_IDS as readonly string[]).includes(subject)) issues.push(`unknown_subject_row:${subject}`);
  }
  return issues;
}

/** Content availability facts the resolver needs (from the item bank). */
export interface TaskSupportContentFacts {
  /** Items at this scope by review status. */
  approved: number;
  inReview: number;
  /**
   * Approved items at this scope that also carry a scored mode (`scoringMode !== "unscored"`)
   * and a registered task-support scorer. Optional for callers evaluating raw
   * counts without per-item scoring mode inspection.
   */
  scoredApproved?: number;
  /** Composition methods any item at this scope can evidence through. */
  methods: readonly CompositionMethod[];
}

export interface CapabilityResolution {
  state: TaskSupportCapabilityState;
  reasonCode: string;
}

/**
 * Factual capability for one subject × family × language × method. Never
 * silently substitutes another language or family; an unsupported
 * combination is an explicit state the client renders.
 */
export function resolveTaskSupportCapability(input: {
  subject: string;
  family: TaskFamily;
  targetLanguage: string | null;
  method: CompositionMethod | null;
  content: TaskSupportContentFacts;
  bindingEnabled: boolean;
  scoringMode?: string | null;
  scorerQualified?: boolean;
}): CapabilityResolution {
  const policy = policyForSubject(input.subject);
  if (!policy) return { state: "not_applicable", reasonCode: "unknown_subject" };
  if (!policy.explicitInstruction.includes(input.family)) {
    return { state: "not_applicable", reasonCode: `${input.family}_not_taught_in_${input.subject}` };
  }
  if (policy.expression === "unscored_only") {
    return { state: "practice_only", reasonCode: "subject_expression_unscored" };
  }
  const languages = TASK_SUPPORT_APPROVED_LANGUAGES[input.family][policy.subject] ?? [];
  const lang = (input.targetLanguage ?? languages[0] ?? "").toLowerCase().split("-")[0];
  if (!languages.includes(lang)) return { state: "unavailable_language", reasonCode: `no_reviewed_${input.family}_content_in_${lang || "unknown"}` };
  if (input.content.approved + input.content.inReview === 0) return { state: "awaiting_reviewed_content", reasonCode: "no_items_at_scope" };
  if (input.method && !input.content.methods.includes(input.method)) {
    return { state: "unavailable_method", reasonCode: `method_${input.method}_not_offered_at_scope` };
  }
  if (input.content.approved === 0) return { state: "practice_only", reasonCode: "items_awaiting_review" };
  if (input.scoringMode === "unscored") return { state: "practice_only", reasonCode: "item_scoring_mode_unscored" };
  if (input.scorerQualified === false) return { state: "practice_only", reasonCode: "scorer_not_qualified" };
  if (input.content.scoredApproved !== undefined && input.content.scoredApproved === 0) {
    return { state: "practice_only", reasonCode: "no_scored_items_at_scope" };
  }
  if (!input.bindingEnabled) return { state: "practice_only", reasonCode: "binding_flag_off" };
  return { state: "usable", reasonCode: "approved_content_and_scorer" };
}

/**
 * Cross-domain SUPPORT recommendations from observed task-language
 * difficulty. Returns supports to OFFER (access to the same anchoring
 * help) in other subjects whose tasks carry the same relation language —
 * with the observation ids as basis. It never returns mastery, never
 * diagnoses, and never applies a support automatically.
 */
export function recommendSupports(input: {
  observations: ReadonlyArray<{ id: string; subject: string; demand: LanguageDemand; difficulty: boolean }>;
  minObservations?: number;
}): Array<{ subject: SubjectId; demand: LanguageDemand; basis: string[]; kind: "offer_anchor_support" }> {
  const min = input.minObservations ?? 2;
  const byDemand = new Map<LanguageDemand, string[]>();
  for (const o of input.observations) {
    if (!o.difficulty) continue;
    byDemand.set(o.demand, [...(byDemand.get(o.demand) ?? []), o.id]);
  }
  const out: Array<{ subject: SubjectId; demand: LanguageDemand; basis: string[]; kind: "offer_anchor_support" }> = [];
  for (const [demand, basis] of byDemand) {
    if (basis.length < min) continue;
    for (const subject of SUBJECT_IDS) {
      if (SUBJECT_TASK_SUPPORT_POLICIES[subject].taskUnderstanding.languageDemands.includes(demand)) {
        out.push({ subject, demand, basis: [...basis].sort(), kind: "offer_anchor_support" });
      }
    }
  }
  return out;
}
