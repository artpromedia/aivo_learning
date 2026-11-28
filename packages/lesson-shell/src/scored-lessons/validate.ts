/**
 * scored-lesson/v1: the completeness gate.
 *
 * A scored objective is taught, corrected and revisited, or it is not a
 * scored objective. This gate is the offline check every definition passes
 * before it is registered. It returns every issue; it never throws on the
 * first. It checks what a machine can check:
 *
 *   GOAL       the lesson is bound to exactly its target skill, and every
 *              teaching and scored step works that target;
 *   SEQUENCE   a worked model precedes guided work, guided work precedes the
 *              independent check, nothing is scored before the model, and a
 *              transfer item and a reflection exist;
 *   CORRECTION every wrong choice or listed wrong value names a declared
 *              misconception and carries its own reply; every scored form
 *              has a hint and an alternative explanation; a guided item
 *              branches to a reteach in a different representation that ends
 *              on a fresh supported item;
 *   FRESHNESS  every form has its own item id and its own stimulus; nothing
 *              shown before a fresh form states its key; a form's own
 *              directions, hints and read-aloud script do not state its key;
 *   FAMILY     independent, recheck and delayed forms share one construct and
 *              one item family; the transfer form is set somewhere new;
 *   REVISIT    a reserve recheck and a reserve delayed form exist;
 *   AUDIO      a directions-only step's read-aloud script speaks neither the
 *              stimulus words nor a choice;
 *   REGISTER   learner copy claims no prior knowledge, names no grade, level
 *              or diagnosis, and replies to a wrong answer in neutral words;
 *   OWN WORK   a form scored from the learner's own work (constructed
 *              response) serves the projection of a registered definition,
 *              holds no key, offers no hint or alternative explanation, is
 *              a fresh form, and its cues neither state its key nor judge.
 *
 * It does not judge whether the content is right, kind or well pitched, or
 * whether two forms in one family are equally hard. Those are the reviewers'
 * decisions, recorded against the digest of the definition.
 */
import { rootItemId } from "../adaptive-insertion.js";
import { evidenceFormTag } from "../constructed-response.js";
import { constructedResponseProblems, constructedResponseRegistry, projectEvidenceForm } from "../constructed-response-scoring.js";
import { isScoredKind, lessonSchema, stepSchema, type Step } from "../types.js";
import {
  FRESH_FORM_ROLES,
  INDEPENDENT_FORM_ROLES,
  SCORED_LESSON_SCHEMA,
  type ScoredForm,
  type ScoredLessonDefinition,
} from "./forms.js";

export interface ScoredLessonIssue {
  code: string;
  path: string;
  message: string;
}

export interface ScoredLessonValidation {
  ok: boolean;
  issues: ScoredLessonIssue[];
}

const UNEVIDENCED_CLAIM = /\b(you already know|you know how to|you've (already )?learned|you have (already )?learned|you remember)\b/i;
const NOT_NEUTRAL = /\b(wrong|incorrect|bad|careless|silly|lazy|fail|failed|failure|mistake)\b/i;
const NOT_FOR_LEARNERS =
  /\b(grade\s*\d+|grade[- ]level|kindergarten|below[- ]grade|above[- ]grade|iep|diagnos\w*|disab\w*|deficit|disorder|remedial|low[- ]functioning|high[- ]functioning)\b/i;

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Whether `text` contains `token` standing on its own (a word, or a fraction that is not part of a longer number). */
export function containsToken(text: string, token: string): boolean {
  const body = escapeRegExp(token.trim()).replace(/\s+/g, "\\s+");
  if (!body) return false;
  return new RegExp(`(?<![\\p{L}\\p{N}/])${body}(?![\\p{L}\\p{N}/])`, "iu").test(text.normalize("NFKC"));
}

/** Whether a piece of copy discloses a form: it contains every token of one of the form's disclosure sets. */
export function disclosesForm(text: string, form: Pick<ScoredForm, "disclosure">): boolean {
  return form.disclosure.some((set) => set.length > 0 && set.every((token) => containsToken(text, token)));
}

/** Every learner-readable string a step carries, labelled by field. */
function stepCopy(step: Step, scope: "all" | "before_answer"): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  const push = (field: string, value: string | undefined | null) => {
    if (value) out.push([field, value]);
  };
  push("prompt", step.prompt);
  push("simplePrompt", step.simplePrompt);
  push("title", step.title);
  push("readAloud", step.readAloud);
  push("brainWhy", step.brainWhy);
  (step.chunks ?? []).forEach((c, i) => push(`chunks[${i}]`, c));
  (step.vocab ?? []).forEach((c, i) => push(`vocab[${i}]`, c));
  step.hints.forEach((h, i) => push(`hints[${i}]`, h));
  const visual = step.visual;
  if (visual?.type === "scene") push("visual.caption", visual.caption);
  if (visual?.type === "passage") {
    visual.sentences.forEach((s, i) => push(`visual.sentences[${i}]`, s));
    (visual.terms ?? []).forEach((t, i) => push(`visual.terms[${i}]`, `${t.term} ${t.gloss}`));
  }
  if (visual?.type === "bars") {
    visual.bars.forEach((b, i) => push(`visual.bars[${i}]`, `${b.label} ${b.fill}/${b.den}`));
    (visual.numberline?.points ?? []).forEach((p, i) => push(`visual.numberline.points[${i}]`, p.label));
  }
  // A sentence visual is the stimulus the learner reads. Its words are
  // checked by the audio rule, never as disclosure: the task prints them.
  if (step.scene) {
    push("scene.prompt", step.scene.prompt);
    push("scene.greet", step.scene.greet);
    push("scene.nudge", step.scene.nudge);
    push("scene.oops", step.scene.oops);
  }
  // An evidence form's own words are shown before an answer.
  (step.evidenceForm?.fields ?? []).forEach((field, i) => {
    push(`evidenceForm.fields[${i}].label`, field.label);
    (field.columns ?? []).forEach((c, j) => push(`evidenceForm.fields[${i}].columns[${j}]`, c));
    (field.rowLabels ?? []).forEach((r, j) => push(`evidenceForm.fields[${i}].rowLabels[${j}]`, r));
    (field.options ?? []).forEach((o, j) => push(`evidenceForm.fields[${i}].options[${j}]`, o.label));
  });
  if (scope === "all") {
    push("anotherWay", step.anotherWay);
    push("feedbackRight", step.feedbackRight);
    (step.choices ?? []).forEach((c, i) => push(`choices[${i}].misconception`, c.misconception?.feedback));
    (step.responseMisconceptions ?? []).forEach((m, i) => push(`responseMisconceptions[${i}]`, m.feedback));
    if (step.scene) {
      push("scene.another", step.scene.another);
      push("scene.win", step.scene.win);
    }
  }
  return out;
}

function hasHint(step: Step): boolean {
  return step.hints.length > 0 || Boolean(step.scene?.nudge);
}
function hasAnotherWay(step: Step): boolean {
  return Boolean(step.anotherWay) || Boolean(step.scene?.another);
}
function hasFeedback(step: Step): boolean {
  return Boolean(step.feedbackRight) || Boolean(step.scene?.win);
}

/** The registered definition a step's evidence form names, or null. Never throws: a registry that cannot be built reads as "not registered". */
function registeredDefinition(step: Step) {
  if (!step.evidenceForm) return null;
  try {
    return constructedResponseRegistry().get(step.evidenceForm.formId, step.evidenceForm.version);
  } catch {
    return null;
  }
}

/** Every cue a definition can return for a criterion that is not met or not finished. */
function definitionCues(step: Step): Array<[string, string]> {
  const definition = registeredDefinition(step);
  if (!definition) return [];
  return definition.criteria.flatMap((criterion) => [
    [`criterion(${criterion.id}).cue`, criterion.cue] as [string, string],
    ...Object.entries(criterion.cues ?? {}).map(([detail, cue]) => [`criterion(${criterion.id}).cues.${detail}`, cue] as [string, string]),
  ]);
}

/** Validate one definition. Pure. */
export function validateScoredLesson(def: ScoredLessonDefinition): ScoredLessonValidation {
  const issues: ScoredLessonIssue[] = [];
  const add = (code: string, path: string, message: string) => issues.push({ code, path, message });

  if (def.schema !== SCORED_LESSON_SCHEMA) add("schema", "schema", `expected ${SCORED_LESSON_SCHEMA}`);
  const parsed = lessonSchema.safeParse(def.template.lesson);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) add("schema", `template.lesson.${issue.path.join(".")}`, issue.message);
    const onlyCustomStepOrdering = parsed.error.issues.every(
      (issue) => issue.code === "custom" && issue.path[0] === "steps",
    );
    if (!onlyCustomStepOrdering) return { ok: false, issues };
  }
  for (const [name, steps] of Object.entries(def.reserve)) {
    steps.forEach((step, i) => {
      const r = stepSchema.safeParse(step);
      if (!r.success) for (const issue of r.error.issues) add("schema", `reserve.${name}[${i}].${issue.path.join(".")}`, issue.message);
    });
  }
  if (issues.some((i) => !i.path.startsWith("template.lesson.steps"))) return { ok: false, issues };

  const lessonSteps = def.template.lesson.steps;
  /** The reteach branch of a guided step: stored on the step, served only when the branch fires. */
  const reteachSteps = lessonSteps.flatMap((s) => (s.misconceptionReteach?.steps ?? []) as Step[]);
  const reserveSteps = [...def.reserve.recheck, ...def.reserve.delayed];
  const allSteps = [...lessonSteps, ...reteachSteps, ...reserveSteps];
  const stepById = new Map(allSteps.map((s) => [s.id, s]));

  // GOAL ---------------------------------------------------------------
  const t = def.template;
  if (t.tutorSlug !== def.tutorSlug) add("goal_unbound", "template.tutorSlug", "the template belongs to another tutor");
  if ((t.graphSkillIds ?? []).length !== 1 || t.graphSkillIds![0] !== def.targetSkillId) {
    add("goal_unbound", "template.graphSkillIds", `the lesson must be bound to exactly ${def.targetSkillId}`);
  }
  if (t.scoredLesson?.key !== def.key || t.scoredLesson?.version !== def.version || t.version !== def.version) {
    add("goal_unbound", "template.scoredLesson", "the template must carry this definition's review key and version");
  }
  if (t.evidenceRole && t.evidenceRole !== "graph") add("goal_unbound", "template.evidenceRole", "a scored lesson is authored as graph evidence; the server downgrades it while review is pending");
  if (t.gradeBand !== def.gradeBand) add("goal_unbound", "template.gradeBand", "the template's grade must be the definition's");
  if (!def.goal.learner.trim() || def.goal.evidenceStatements.length === 0) add("goal_missing", "goal", "a learner goal and the skill's evidence statements are required");
  if (def.template.lesson.already.length > 0) add("unevidenced_prior_knowledge", "template.lesson.already", "nothing may be listed as already known without evidence");
  for (const step of allSteps) {
    const works = step.purpose === "teaching" || step.purpose === "practice" || step.purpose === "independent_check" || step.purpose === "transfer" || step.purpose === "retention";
    if (works && (step.objectiveRole !== "target" || step.constructId !== def.targetSkillId)) {
      add("goal_unbound", `step(${step.id})`, "every teaching and scored step works the target skill and names it");
    }
  }

  // SEQUENCE -----------------------------------------------------------
  const firstIndex = (test: (s: Step) => boolean) => lessonSteps.findIndex(test);
  const modelAt = firstIndex((s) => s.kind === "teach" && s.purpose === "teaching");
  const guidedAt = firstIndex((s) => s.stage === "guided" && s.purpose === "practice" && isScoredKind(s.kind));
  const checks = lessonSteps.filter((s) => s.purpose === "independent_check");
  const checkAt = firstIndex((s) => s.purpose === "independent_check");
  if (modelAt < 0) add("missing_phase", "model", "the lesson has no worked model");
  if (guidedAt < 0) add("missing_phase", "guided", "the lesson has no guided item");
  if (checks.length !== 1) add("missing_phase", "independent", "the lesson has exactly one independent check");
  if (!lessonSteps.some((s) => s.purpose === "transfer")) add("missing_phase", "transfer", "the lesson has no transfer item");
  if (!lessonSteps.some((s) => s.stage === "reflect")) add("missing_phase", "reflect", "the lesson has no reflection");
  if (modelAt >= 0 && guidedAt >= 0 && guidedAt < modelAt) add("phase_out_of_order", "guided", "guided work follows the worked model");
  if (guidedAt >= 0 && checkAt >= 0 && checkAt < guidedAt) add("phase_out_of_order", "independent", "the independent check follows guided work");
  lessonSteps.forEach((step, i) => {
    if (modelAt >= 0 && i < modelAt && isScoredKind(step.kind) && (step.masteryDelta ?? 0) > 0) {
      add("scored_before_teaching", `step(${step.id})`, "nothing is scored before the worked model");
    }
  });
  for (const step of checks) {
    if (!step.isCheck) add("check_not_marked", `step(${step.id})`, "the independent check must be marked isCheck");
  }

  // FORMS: one per scored item, each with its own id --------------------
  const formById = new Map<string, ScoredForm>();
  const roots = new Map<string, string>();
  const fingerprints = new Map<string, string>();
  def.forms.forEach((form, i) => {
    const path = `forms[${i}](${form.formId})`;
    if (formById.has(form.formId)) add("duplicate_form", path, "a form id is used twice");
    formById.set(form.formId, form);
    const root = rootItemId(form.formId);
    if (roots.has(root)) add("shared_root", path, `forms ${roots.get(root)} and ${form.formId} share the root item id ${root}`);
    roots.set(root, form.formId);
    if (fingerprints.has(form.stimulusFingerprint)) add("repeated_stimulus", path, `the same stimulus as ${fingerprints.get(form.stimulusFingerprint)}`);
    fingerprints.set(form.stimulusFingerprint, form.formId);
    if (form.construct !== def.targetSkillId) add("construct_mismatch", path, "every form measures the lesson's target");
    if (!(form.evidenceStatement >= 0 && form.evidenceStatement < def.goal.evidenceStatements.length)) add("evidence_statement_missing", path, "the form names no evidence statement of the skill");
    if (form.disclosure.length === 0 || form.disclosure.some((set) => set.length === 0)) add("disclosure_missing", path, "a form states what gives its key away");
    const step = stepById.get(form.formId);
    if (!step) {
      add("form_without_step", path, "no stored step serves this form");
      return;
    }
    if (form.scoring.rule === "choice_key" && (step.choices ?? []).filter((c) => c.correct).length !== 1) add("ambiguous_key", path, "a choice form has exactly one keyed choice");
    if (form.scoring.rule === "scene_count" && step.scene?.answer.kind !== "count") add("scoring_rule_mismatch", path, "a scene_count form is scored by the scene's count rule");
    // OWN WORK: a constructed response is read by a registered definition and by nothing else.
    if ((form.scoring.rule === "constructed_response") !== Boolean(step.evidenceForm)) {
      add("scoring_rule_mismatch", path, "a constructed_response form serves an evidence form, and only such a form does");
    } else if (step.evidenceForm) {
      const definition = registeredDefinition(step);
      if (!definition) {
        add("constructed_response_unregistered", path, `no registered definition for ${evidenceFormTag(step.evidenceForm)}`);
      } else {
        for (const problem of constructedResponseProblems(definition)) add("constructed_response_definition", path, problem);
        if (JSON.stringify(projectEvidenceForm(definition)) !== JSON.stringify(step.evidenceForm)) {
          add("constructed_response_projection", path, "the step serves something other than the projection of its registered definition");
        }
      }
      if ((step.choices ?? []).some((c) => c.correct) || step.answer?.length || step.scene) add("constructed_response_keyed", path, "a step scored from the learner's own work holds no key");
      if (step.hints.length > 0 || step.anotherWay) add("constructed_response_assisted", path, "an evidence form offers no hint and no alternative explanation");
      if (!FRESH_FORM_ROLES.includes(form.role) || form.role === "guided_reteach") add("constructed_response_not_fresh", path, "an evidence form is an independent, transfer, recheck or delayed form");
    }
    const inReserve = (list: Step[]) => list.some((s) => s.id === form.formId);
    const inReteach = reteachSteps.some((s) => s.id === form.formId);
    const where = inReserve(def.reserve.recheck) ? "recheck" : inReserve(def.reserve.delayed) ? "delayed" : inReteach ? "guided_reteach" : "lesson";
    if ((form.role === "recheck" || form.role === "delayed" || form.role === "guided_reteach") !== (where !== "lesson") || (where !== "lesson" && where !== form.role)) {
      add("form_misplaced", path, `a ${form.role} form is stored ${where === "lesson" ? "in the lesson script" : `as ${where}`}`);
    }
  });
  for (const step of allSteps) {
    const scored = isScoredKind(step.kind) && step.purpose !== "reflection" && step.purpose !== "entry_check" && step.kind !== "exit";
    if (scored && !formById.has(step.id)) add("step_without_form", `step(${step.id})`, "a scored step has no form record");
  }
  for (const role of ["guided", "independent", "transfer", "recheck", "delayed"] as const) {
    if (!def.forms.some((f) => f.role === role)) add("missing_form", role, `the definition has no ${role} form`);
  }

  // CORRECTION ---------------------------------------------------------
  const declared = new Set(def.misconceptions.map((m) => m.id));
  for (const form of def.forms) {
    const step = stepById.get(form.formId);
    if (!step) continue;
    const path = `step(${step.id})`;
    const ownWork = form.scoring.rule === "constructed_response";
    // An evidence form offers no assistance by contract: what a learner is
    // told after a miss is the cue of the criterion that was not met.
    if (!ownWork && !hasHint(step)) add("missing_hint", path, "a scored form has at least one hint");
    if (!ownWork && !hasAnotherWay(step)) add("missing_alternative", path, "a scored form has an alternative explanation");
    if (!hasFeedback(step)) add("missing_feedback", path, "a scored form says what was right about a right answer");
    const replies: Array<{ id: string; feedback: string; at: string }> = [];
    if (ownWork) {
      for (const [at, cue] of definitionCues(step)) {
        if (NOT_NEUTRAL.test(cue)) add("feedback_not_neutral", `${path}.${at}`, "a cue says what to look at next, in neutral words");
        if (disclosesForm(cue, form)) add("feedback_states_key", `${path}.${at}`, "a cue must not state the key");
      }
    } else if (form.scoring.rule === "choice_key") {
      (step.choices ?? []).forEach((choice, i) => {
        if (choice.correct) {
          if (choice.misconception) add("misconception_on_key", `${path}.choices[${i}]`, "the keyed choice names no misconception");
          return;
        }
        if (!choice.misconception) add("missing_misconception_feedback", `${path}.choices[${i}]`, "every wrong choice names the misconception it shows and replies to it");
        else replies.push({ ...choice.misconception, at: `${path}.choices[${i}]` });
      });
    } else {
      const rule = step.scene?.answer;
      const listed = step.responseMisconceptions ?? [];
      if (listed.length === 0) add("missing_misconception_feedback", path, "a scene form lists the wrong values that show a known misconception");
      listed.forEach((m, i) => {
        if (rule?.kind === "count" && Number(m.value) === rule.target) add("misconception_on_key", `${path}.responseMisconceptions[${i}]`, "the keyed value names no misconception");
        replies.push({ id: m.id, feedback: m.feedback, at: `${path}.responseMisconceptions[${i}]` });
      });
    }
    for (const reply of replies) {
      if (!declared.has(reply.id)) add("undeclared_misconception", reply.at, `misconception ${reply.id} is not declared`);
      if (NOT_NEUTRAL.test(reply.feedback)) add("feedback_not_neutral", reply.at, "a reply to a wrong answer says what to look at next, in neutral words");
      if (disclosesForm(reply.feedback, form)) add("feedback_states_key", reply.at, "a reply to a wrong answer must not state the key");
    }
  }
  const guidedWithReteach = lessonSteps.filter((s) => s.stage === "guided" && s.misconceptionReteach);
  if (guidedWithReteach.length === 0) add("missing_reteach", "guided", "a guided item branches to a reteach when it is missed");
  if (def.representations.model.trim().toLowerCase() === def.representations.reteach.trim().toLowerCase()) {
    add("reteach_same_representation", "representations", "the reteach shows the idea a different way from the model");
  }
  const model = modelAt >= 0 ? lessonSteps[modelAt]! : null;
  for (const guided of guidedWithReteach) {
    const branch = guided.misconceptionReteach!.steps as Step[];
    const path = `step(${guided.id}).misconceptionReteach`;
    if (!declared.has(guided.misconceptionReteach!.misconceptionId)) add("undeclared_misconception", path, "the reteach names an undeclared misconception");
    const teach = branch.find((s) => s.kind === "teach");
    const followUp = branch[branch.length - 1];
    if (!teach) add("reteach_without_model", path, "a reteach re-models before it asks again");
    if (teach && model && JSON.stringify(teach.visual ?? null) === JSON.stringify(model.visual ?? null) && JSON.stringify(teach.chunks ?? []) === JSON.stringify(model.chunks ?? [])) {
      add("reteach_same_representation", path, "the reteach repeats the model's picture and words");
    }
    if (!followUp || !isScoredKind(followUp.kind) || formById.get(followUp.id)?.role !== "guided_reteach") {
      add("reteach_without_fresh_item", path, "a reteach ends on a fresh supported item with its own form");
    }
  }

  // FRESHNESS ----------------------------------------------------------
  // What a learner may have met before a form is served: every step of the
  // lesson script that precedes it, and the reteach branch (it may have
  // fired). A reserve form may be served after the whole lesson.
  const scriptIndex = new Map(lessonSteps.map((s, i) => [s.id, i]));
  for (const form of def.forms) {
    const own = stepById.get(form.formId);
    if (!own) continue;
    const path = `forms(${form.formId})`;
    for (const [field, text] of stepCopy(own, "before_answer")) {
      if (disclosesForm(text, form)) add("answer_leak", `${path}.${field}`, "copy shown before an answer states the key");
    }
    if (!FRESH_FORM_ROLES.includes(form.role)) continue;
    const position = scriptIndex.get(form.formId);
    const earlier = position === undefined ? lessonSteps : lessonSteps.slice(0, position);
    const before = [...earlier, ...reteachSteps.filter((s) => s.id !== form.formId)];
    for (const step of before) {
      for (const [field, text] of stepCopy(step, "all")) {
        if (disclosesForm(text, form)) add("fresh_form_exposed", `${path} <- step(${step.id}).${field}`, "an earlier step states this form's key");
      }
      for (const choice of step.choices ?? []) {
        if (choice.correct && disclosesForm(choice.t, form)) add("fresh_form_exposed", `${path} <- step(${step.id}).choices`, "an earlier step's key is this form's key");
      }
    }
  }

  // FAMILY -------------------------------------------------------------
  const independent = def.forms.filter((f) => INDEPENDENT_FORM_ROLES.includes(f.role));
  const families = new Set(independent.map((f) => f.family));
  if (families.size > 1) add("family_mismatch", "forms", `independent, recheck and delayed forms must share one item family (found ${[...families].join(", ")})`);
  const check = def.forms.find((f) => f.role === "independent");
  for (const form of def.forms.filter((f) => f.role === "transfer")) {
    if (check && form.context === check.context) add("transfer_same_context", `forms(${form.formId})`, "a transfer form is set in a new context");
  }

  // REVISIT ------------------------------------------------------------
  for (const step of def.reserve.recheck) {
    if (!step.isCheck || step.purpose !== "independent_check") add("reserve_not_a_check", `reserve.recheck(${step.id})`, "a reserve recheck is an independent check");
  }
  for (const step of def.reserve.delayed) {
    if (!step.isCheck || step.purpose !== "retention") add("reserve_not_a_check", `reserve.delayed(${step.id})`, "a delayed form is a retention check");
  }
  const scriptIds = new Set(lessonSteps.map((s) => rootItemId(s.id)));
  for (const step of reserveSteps) {
    if (scriptIds.has(rootItemId(step.id))) add("reserve_in_script", `reserve(${step.id})`, "a reserve form is never part of the lesson script");
  }

  // AUDIO --------------------------------------------------------------
  for (const step of allSteps) {
    if (step.readAloudScope !== "directions_only") continue;
    const path = `step(${step.id}).readAloud`;
    if (!step.readAloud) {
      add("audio_script_missing", path, "a directions-only step carries its own read-aloud script");
      continue;
    }
    for (const choice of step.choices ?? []) {
      if (containsToken(step.readAloud, choice.t)) add("audio_reads_target", path, `the directions speak the choice "${choice.t}"`);
    }
    if (step.visual?.type === "sentence") {
      const hot = new Set(step.visual.hot ?? []);
      step.visual.words.forEach((word, i) => {
        const bare = word.replace(/[^\p{L}\p{N}'-]/gu, "");
        if (hot.has(i) && bare && containsToken(step.readAloud!, bare)) add("audio_reads_target", path, `the directions speak the highlighted word "${bare}"`);
      });
    }
  }
  for (const form of def.forms) {
    const step = stepById.get(form.formId);
    // The guided item is read with the tutor (guided practice by design);
    // every form that can earn credit keeps the reading with the learner.
    if (step && form.role !== "guided" && form.family.startsWith("read.") && step.readAloudScope !== "directions_only") {
      add("audio_scope_missing", `step(${step.id})`, "a reading form declares that its read-aloud is directions only");
    }
  }

  // REGISTER -----------------------------------------------------------
  const lesson = def.template.lesson;
  const lessonCopy: Array<[string, string]> = [
    ["lesson.title", lesson.title],
    ["lesson.objective", lesson.objective],
    ["lesson.why", lesson.why],
    ["lesson.byEnd", lesson.byEnd],
    ["lesson.nextUp", lesson.nextUp],
    ["goal.learner", def.goal.learner],
  ];
  const everything = [...lessonCopy, ...allSteps.flatMap((s) => stepCopy(s, "all").map(([f, text]) => [`step(${s.id}).${f}`, text] as [string, string]))];
  for (const step of allSteps) for (const choice of step.choices ?? []) everything.push([`step(${step.id}).choices`, choice.t]);
  for (const step of allSteps) for (const [at, cue] of definitionCues(step)) everything.push([`step(${step.id}).${at}`, cue]);
  for (const [path, text] of everything) {
    if (UNEVIDENCED_CLAIM.test(text)) add("unevidenced_prior_knowledge", path, "copy asserts prior knowledge");
    if (NOT_FOR_LEARNERS.test(text)) add("not_for_learner_surfaces", path, "learner copy names a grade, a level or a diagnosis");
  }

  // AIDS AND METHODS ---------------------------------------------------
  if (def.aids.preserveIndependence.length === 0 || def.aids.changeEvidence.length === 0) {
    add("aids_missing", "aids", "the definition separates access tools from help that changes the evidence");
  }
  if (def.responseMethods.supported.length === 0) add("response_methods_missing", "responseMethods", "at least one response method is supported");

  return { ok: issues.length === 0, issues };
}
