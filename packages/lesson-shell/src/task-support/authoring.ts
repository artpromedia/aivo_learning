/**
 * Authoring validator for task-support items (domain_items rows whose
 * schema is NOVA-WP@v1 / LANG-SENT@v1 / LANG-TENSE@v1).
 *
 * It refuses, as errors:
 *   - a payload that fails its strict client schema (an answer key in the
 *     payload is an unknown key) or a key that fails its server schema;
 *   - a falsely generative claim: independent generation / transfer whose
 *     prompt, stimulus, model or ordered chip bank already supplies an
 *     accepted answer, or that ships a frame/model at all;
 *   - a model shown with a claim above what a model allows;
 *   - a word problem whose accepted relationships do not reach the keyed
 *     answer, whose quantities are not in the text, or whose "not enough
 *     information" flag disagrees with its answer;
 *   - a non-original presentation that changes meaning or lacks a review
 *     attestation;
 *   - support descriptors without a server classification (or vice versa);
 *   - examples the real scorer does not reproduce, or a key with no
 *     counterexample (valid alternatives AND counterexamples are required);
 *   - an approved row without a named reviewer.
 *
 * Engineering-authored rows may pass validation and still be `in_review`:
 * validation is necessary, review is the separate human step.
 */
import { checkMeaningPreservation } from "./language-demands.js";
import { canonicalForm, parseEquation, readRelationship } from "./equation.js";
import { compilePattern, matchPattern, normalizeTokens, RubricPatternError } from "./rubric.js";
import { scoreTaskSupportAttempt } from "./evidence.js";
import {
  type LanguageTaskKey,
  type SentencePayload,
  type TensePayload,
  type WordProblemKey,
  type WordProblemPayload,
  TASK_SUPPORT_KEY_SCHEMAS,
  TASK_SUPPORT_PAYLOAD_SCHEMAS,
  taskSupportKeyPaths,
} from "./schemas.js";
import { policyForSubject, TASK_SUPPORT_APPROVED_LANGUAGES } from "./subject-policy.js";
import { demandRank, FAMILY_FOR_SCHEMA, isTaskSupportSchema, type TaskSupportSchema } from "./vocabulary.js";

export interface TaskSupportItemDraft {
  itemKey: string;
  version: number;
  schema: string;
  construct: string;
  payload: unknown;
  answerKey: unknown;
  scoringMode: string;
  status: string;
  reviewedBy?: string | null;
}

export interface AuthoringIssue {
  code: string;
  message: string;
}

const issue = (code: string, message: string): AuthoringIssue => ({ code, message });

function matchesAnyPattern(text: string, patterns: readonly string[], language: string): boolean {
  const tokens = normalizeTokens(text, language);
  return patterns.some((p) => matchPattern(compilePattern(p, language), tokens));
}

/** Every sentence-like run inside a longer text, for "answer printed in the prompt" checks. */
function sentencesIn(text: string): string[] {
  const quoted = [...text.matchAll(/[“"']([^“”"']{3,})[”"']/g)].map((m) => m[1]);
  return [...text.split(/(?<=[.!?])\s+|[:—–]\s*/), ...quoted].map((s) => s.trim()).filter(Boolean);
}

function validateLanguageItem(schema: TaskSupportSchema, payload: SentencePayload | TensePayload, key: LanguageTaskKey): AuthoringIssue[] {
  const out: AuthoringIssue[] = [];
  const rubric = key.rubric;
  const lang = rubric.language;
  if (payload.language.target && payload.language.target.split("-")[0] !== lang.split("-")[0]) {
    out.push(issue("language_mismatch", `payload target language ${payload.language.target} ≠ rubric language ${lang}`));
  }
  for (const p of [...rubric.accepted, ...rubric.errors.map((e) => e.pattern)]) {
    try {
      compilePattern(p, lang);
    } catch (err) {
      out.push(issue("bad_pattern", err instanceof RubricPatternError ? err.message : String(err)));
    }
  }
  if (out.some((i) => i.code === "bad_pattern")) return out;

  const measured = new Set(rubric.measures.map((m) => m.dimension));
  if (!rubric.measures.some((m) => m.role === "target")) out.push(issue("no_target_dimension", "the rubric must name at least one target dimension"));
  for (const e of rubric.errors) {
    if (!measured.has(e.dimension)) out.push(issue("error_dimension_not_measured", `error ${e.code} names ${e.dimension}, which the rubric does not measure`));
  }

  // The family-level shape of the demand.
  const demand = payload.demand;
  if (demand === "recognition") {
    if (!rubric.choice || !payload.choices?.length) out.push(issue("recognition_without_choices", "recognition items need keyed choices"));
    else if (!rubric.choice.acceptedIds.every((id) => payload.choices!.some((c) => c.id === id))) out.push(issue("unknown_choice_key", "a keyed choice is not offered"));
    if (!payload.responseMethods.includes("choice")) out.push(issue("recognition_without_choice_method", "recognition items must accept the choice method"));
  } else if (demand === "reconstruction") {
    if (!rubric.reconstruction && !payload.model) out.push(issue("reconstruction_without_model", "reconstruction needs the model shown or accepted token orders"));
  } else if (!rubric.accepted.length) {
    out.push(issue("no_accepted_patterns", "production items need accepted patterns (valid alternatives)"));
  }

  // A displayed model caps the claim.
  if (payload.model) {
    const modelIsAnswer = matchesAnyPattern(payload.model.text, rubric.accepted, lang) || (rubric.reconstruction?.sequences ?? []).some((s) => normalizeTokens(s.join(" "), lang).join(" ") === normalizeTokens(payload.model!.text, lang).join(" "));
    const cap = modelIsAnswer ? "reconstruction" : "cued_formulation";
    if (demandRank(demand) > demandRank(cap)) {
      out.push(issue("model_overclaims_demand", `a displayed model ${modelIsAnswer ? "that is an accepted answer " : ""}caps the claim at ${cap}, not ${demand}`));
    }
  }

  // Falsely generative / falsely independent: the answer is supplied.
  if (demandRank(demand) >= demandRank("cued_formulation")) {
    const texts = [payload.prompt, payload.stimulus.text ?? "", payload.stimulus.alt ?? ""];
    for (const t of texts) {
      for (const s of sentencesIn(t)) {
        if (rubric.accepted.length && matchesAnyPattern(s, rubric.accepted, lang)) {
          out.push(issue("answer_in_prompt", `the prompt/stimulus already contains an accepted answer ("${s}")`));
        }
      }
    }
    if (payload.tokens?.length && rubric.accepted.length && matchesAnyPattern(payload.tokens.map((t) => t.text).join(" "), rubric.accepted, lang)) {
      out.push(issue("answer_in_token_order", "the chip bank in its given order is already an accepted answer"));
    }
  }
  if (demandRank(demand) >= demandRank("independent_generation")) {
    if (payload.frame) out.push(issue("frame_overclaims_demand", "a sentence frame is a partial model: claim cued_formulation"));
    if (payload.model) out.push(issue("model_overclaims_demand", "a shown model cannot support an independent-generation claim"));
    if (payload.connectives?.length && !payload.clauses?.length) out.push(issue("connective_only_overclaims", "a connector choice is cued formulation"));
  }
  if (schema === "LANG-TENSE@v1") {
    const tense = payload as TensePayload;
    if (tense.phase === "transfer" && demand !== "transfer") out.push(issue("transfer_phase_demand", "a transfer-phase item must claim transfer"));
    if (tense.phase === "model" && demandRank(demand) > demandRank("reconstruction")) out.push(issue("model_phase_overclaims", "the model phase is reconstruction or recognition"));
    if (!measured.has("verb_form") && !measured.has("time_meaning")) out.push(issue("tense_without_time_dimension", "a tense item must measure verb_form or time_meaning"));
  }
  if (demand !== "recognition" && demand !== "reconstruction" && rubric.accepted.length && !matchesAnyPattern(key.workedSolution, rubric.accepted, lang)) {
    out.push(issue("worked_solution_not_accepted", "the worked solution must itself be an accepted answer"));
  }
  return out;
}

/** The result a step equation states: the unknown's value, or its bare-number side. */
function resultOf(src: string): number | null {
  const rel = readRelationship(src);
  if (rel.unknownValue !== null) return rel.unknownValue;
  const eq = parseEquation(src);
  if (eq.right.kind === "num") return eq.right.value;
  if (eq.left.kind === "num") return eq.left.value;
  return null;
}

function validateWordProblem(payload: WordProblemPayload, key: WordProblemKey): AuthoringIssue[] {
  const out: AuthoringIssue[] = [];
  const segIds = new Set(payload.problem.segments.map((s) => s.id));
  const joined = payload.problem.segments.map((s) => s.text).join(" ").replace(/\s+/g, " ").trim();
  if (joined !== payload.problem.text.replace(/\s+/g, " ").trim()) out.push(issue("segments_not_original", "segments must join back to the original problem text"));
  const original = payload.presentations.find((p) => p.kind === "original");
  if (!original || original.text !== payload.problem.text) out.push(issue("original_presentation_missing", "the original presentation must be present and verbatim"));
  const lang = payload.language.instruction;
  for (const p of payload.presentations) {
    if (p.kind === "original") continue;
    const check = checkMeaningPreservation(payload.problem.text, p.text, lang);
    if (!check.supported) out.push(issue("presentation_language_unsupported", `no meaning check for ${lang}`));
    else if (!check.preserved) out.push(issue("presentation_changes_meaning", `${p.id}: ${check.issues.map((i) => i.kind).join(", ")}`));
    if (!key.presentationReview[p.id]) out.push(issue("presentation_unreviewed", `${p.id} has no meaning-preservation review`));
  }
  for (const q of key.quantities) {
    const seg = payload.problem.segments.find((s) => s.id === q.segmentId);
    if (!seg) out.push(issue("quantity_segment_unknown", q.segmentId));
    else if (!new RegExp(`(?<![\\d.])${String(q.value).replace(".", "\\.")}(?![\\d])`).test(seg.text)) {
      out.push(issue("quantity_not_in_segment", `${q.value} is not written in segment ${q.segmentId}`));
    }
  }
  for (const s of [...key.irrelevantSegmentIds, ...key.question.segmentIds]) if (!segIds.has(s)) out.push(issue("segment_unknown", s));
  const optionIds = (opts?: Array<{ id: string }>) => new Set((opts ?? []).map((o) => o.id));
  const qIds = optionIds(payload.questionChoices);
  for (const c of key.question.choiceIds) if (!qIds.has(c)) out.push(issue("question_choice_unknown", c));
  const sIds = optionIds(payload.strategyChoices);
  for (const c of key.strategy?.acceptedChoiceIds ?? []) if (!sIds.has(c)) out.push(issue("strategy_choice_unknown", c));
  const cIds = optionIds(payload.checkChoices);
  for (const c of key.check?.acceptedChoiceIds ?? []) if (!cIds.has(c)) out.push(issue("check_choice_unknown", c));

  const unresolved = "notEnoughInfo" in key.answer;
  if (unresolved !== Boolean(key.unresolved)) out.push(issue("unresolved_mismatch", "unresolved reason and notEnoughInfo answer must agree"));
  if (unresolved && !payload.allowNotEnoughInfo) out.push(issue("not_enough_info_not_allowed", "an unresolvable problem must allow the not-enough-information answer"));
  if (!unresolved && key.relationship.acceptedForms.length === 0 && !key.bar) out.push(issue("no_relationship_key", "a solvable problem needs accepted relationship forms or a bar model"));
  for (const form of key.relationship.acceptedForms) {
    try {
      for (const eq of form) {
        if (!readRelationship(eq).arithmeticHeld) out.push(issue("accepted_form_false", eq));
      }
      if ("value" in key.answer && resultOf(form[form.length - 1]) !== key.answer.value) {
        out.push(issue("accepted_form_misses_answer", form.join(" ; ")));
      }
    } catch (err) {
      out.push(issue("accepted_form_unparseable", `${form.join(" ; ")}: ${String(err)}`));
    }
  }
  const accepted = key.relationship.acceptedForms.map((f) => canonicalForm(f)?.join("&"));
  for (const m of key.misconceptions) {
    if (accepted.includes(canonicalForm(m.form)?.join("&"))) out.push(issue("misconception_is_accepted", m.code));
  }
  if (payload.stages.join(",") !== [...payload.stages].sort((a, b) => ["understand", "facts", "represent", "strategy", "solve", "check"].indexOf(a) - ["understand", "facts", "represent", "strategy", "solve", "check"].indexOf(b)).join(",")) {
    out.push(issue("stages_out_of_order", "stages must be listed in canonical order"));
  }
  if (!payload.stages.includes("solve")) out.push(issue("solve_stage_missing", "the solve stage is required"));
  return out;
}

export function validateTaskSupportItem(item: TaskSupportItemDraft): AuthoringIssue[] {
  if (!isTaskSupportSchema(item.schema)) return [issue("not_task_support_schema", item.schema)];
  const schema = item.schema;
  const out: AuthoringIssue[] = [];
  const payload = TASK_SUPPORT_PAYLOAD_SCHEMAS[schema].safeParse(item.payload);
  if (!payload.success) {
    out.push(...payload.error.issues.map((i) => issue(i.code === "unrecognized_keys" ? "payload_unknown_key" : "payload_invalid", `${i.path.join(".")}: ${i.message}`)));
  }
  const leaks = taskSupportKeyPaths(item.payload);
  if (leaks.length) out.push(issue("payload_contains_key_field", leaks.join(", ")));
  const key = TASK_SUPPORT_KEY_SCHEMAS[schema].safeParse(item.answerKey);
  if (!key.success) out.push(...key.error.issues.map((i) => issue("key_invalid", `${i.path.join(".")}: ${i.message}`)));
  if (!payload.success || !key.success) return out;
  if (payload.data.family !== FAMILY_FOR_SCHEMA[schema] || key.data.family !== payload.data.family) {
    out.push(issue("family_mismatch", `${schema} payload/key family`));
    return out;
  }

  // Every served subject must teach this family, in this target language.
  const family = payload.data.family;
  const lang = (payload.data.language.target ?? payload.data.language.instruction).split("-")[0];
  for (const subject of payload.data.subjects) {
    const policy = policyForSubject(subject);
    if (!policy) out.push(issue("unknown_subject", subject));
    else if (!policy.explicitInstruction.includes(family)) out.push(issue("family_not_taught_in_subject", `${family} in ${subject}`));
    else if (!(TASK_SUPPORT_APPROVED_LANGUAGES[family][policy.subject] ?? []).includes(lang)) out.push(issue("language_not_in_reviewed_scope", `${lang} for ${family} in ${subject}`));
  }
  if (key.data.alignment.length === 0) out.push(issue("no_alignment", "an item must name the objective(s) it teaches"));

  // Support descriptors and their server classifications must pair up.
  const described = new Map(payload.data.supports.map((s) => [s.id, s.category] as const));
  const classified = new Map(key.data.supports.map((s) => [s.id, s] as const));
  for (const [id, category] of described) {
    const s = classified.get(id);
    if (!s) out.push(issue("support_unclassified", id));
    else if (s.category !== category) out.push(issue("support_category_mismatch", id));
  }
  for (const id of classified.keys()) if (!described.has(id)) out.push(issue("support_undescribed", id));
  for (const s of key.data.supports) {
    if ((s.category === "read_aloud" || s.category === "repeat") && s.assistanceKind !== "accommodation") {
      out.push(issue("access_support_misclassified", `${s.id} is access and must be an accommodation`));
    }
    if (s.category === "read_aloud" && payload.data.readAloud === "not_permitted") out.push(issue("read_aloud_not_permitted", s.id));
    if (s.presentationId && payload.data.family === "word_problem" && !(payload.data as WordProblemPayload).presentations.some((p) => p.id === s.presentationId)) {
      out.push(issue("support_presentation_unknown", s.id));
    }
  }

  if (payload.data.family === "word_problem") out.push(...validateWordProblem(payload.data as WordProblemPayload, key.data as WordProblemKey));
  else out.push(...validateLanguageItem(schema, payload.data as SentencePayload | TensePayload, key.data as LanguageTaskKey));

  // Educator examples through the REAL scorer: valid alternatives and counterexamples.
  let sawPositive = false;
  let sawNegative = false;
  for (const ex of key.data.examples) {
    const scored = scoreTaskSupportAttempt({
      schema,
      itemKey: item.itemKey,
      itemVersion: item.version,
      payload: item.payload,
      key: item.answerKey,
      approved: true,
      response: ex.response,
      assistance: [],
    });
    if (scored.kind !== "evaluated") {
      out.push(issue("example_not_scorable", `${ex.label}: ${scored.kind}`));
      continue;
    }
    for (const [dim, want] of Object.entries(ex.expect)) {
      const got = scored.receipt.dimensions.find((d) => d.dimension === dim)?.status ?? "not_assessed";
      if (got !== want) out.push(issue("example_mismatch", `${ex.label}: ${dim} expected ${want}, scorer gave ${got}`));
    }
    if (scored.receipt.result === "correct") sawPositive = true;
    if (scored.receipt.result === "incorrect" || scored.receipt.result === "needs_review") sawNegative = true;
  }
  if (!sawPositive) out.push(issue("no_valid_example", "at least one example must be credited (a valid answer or alternative)"));
  if (!sawNegative) out.push(issue("no_counterexample", "at least one counterexample must not be credited"));

  if (item.status === "approved" && !item.reviewedBy) out.push(issue("approved_without_reviewer", "approval requires a named reviewer"));
  if (item.scoringMode === "auto" && payload.data.demand === "unscored_expression") out.push(issue("unscored_demand_auto_scored", "unscored expression cannot be auto-scored"));
  return out;
}
