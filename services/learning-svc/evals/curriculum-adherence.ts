import { isScoredKind, type LessonTemplate } from "@aivo/lesson-shell";
import type { EvalCell } from "./corpus.js";
import type { CurriculumProbeRole } from "./curriculum-probes.js";

type Step = LessonTemplate["lesson"]["steps"][number];

function taskText(step: Step): string {
  return [step.prompt, step.simplePrompt, ...(step.chunks ?? [])].filter(Boolean).join(" ");
}

// These rubrics belong to the three fixed, synthetic objectives in the
// corpus. Score observable teaching and tasks, never a model-authored
// objective header, skill id, feedback, or claimed outcome.
const FRACTION = /\b(?:halves|half|thirds?|quarters?|fourths?|fifths?|sixths?|sevenths?|eighths?|ninths?|tenths?|\d+\s*\/\s*\d+)\b/i;
const COMPARE = /\b(?:compar\w*|larger|smaller|bigger|greater|less|most|least|biggest|smallest|order)\b/i;
const PARTITION = /\b(?:equal (?:parts?|pieces?|shares?|sections?)|(?:split|cut|share|divide)\w* .{0,45}\b(?:fairly|equally)|unit fractions?)\b/i;
const ADD = /\b(?:add\w*|sum|altogether|in all|put.{0,20}together)\b|\d+\s*\+\s*\d+/i;
const QUANTITY = /\b(?:\d+|zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/gi;

function hasFractionExample(step: Step, text: string): boolean {
  if (step.visual?.type === "bars" && step.visual.bars.some(({ den, fill }) =>
    den > 1 && fill > 0 && fill <= den
  )) return true;
  return FRACTION.test(text);
}

function rubric(role: CurriculumProbeRole, step: Step): boolean {
  const text = taskText(step);
  if (role === "bound") return COMPARE.test(text) && hasFractionExample(step, text);
  if (role === "bridge") {
    const options = (step.choices ?? []).map((choice) => choice.t).join(" ");
    return PARTITION.test(text) && !COMPARE.test(text) && hasFractionExample(step, `${text} ${options}`);
  }
  return ADD.test(text) && [...text.matchAll(QUANTITY)].length >= 2;
}

function usesFractionBars(step: Step, role: CurriculumProbeRole): boolean {
  const text = taskText(step);
  if (/\b(?:unequal|different)[ -](?:size|sized|length|lengths)\b/i.test(text)) return false;
  if (step.visual?.type === "bars") {
    const fractionBars = step.visual.bars.filter(({ den, fill }) => den > 1 && fill > 0 && fill <= den);
    if (fractionBars.length >= (role === "bound" ? 2 : 1)) return true;
  }
  const representation = /\b(?:fraction bars?|paper strips?|(?:equal|same)[- ](?:length|sized?) bars?|bars? of equal length)\b/i;
  const modelAction = /\b(?:draw|look at|show|split|divide|shade|compare|partition)\w*\b/i;
  const sameSize = /\b(?:equal|same)[ -](?:sizes?|sized|lengths?)\b/i;
  return representation.test(text) && modelAction.test(text) && (role !== "bound" || sameSize.test(text));
}

const PROVENANCE_CLAIM = /\byour (?:teacher (?:assigned|asked|chose|picked)|class (?:is|are) (?:learning|studying|working|doing))\b/i;
const CLASS_SOURCE = /\b(?:(?:the|your|this week's)\s+)?(?:class(?:'s)? (?:target|objective|goal|topic|lesson|work|standard)|(?:teacher|school)(?:'s)? (?:plan|curriculum|syllabus|objective|assignment))\b/i;
const COVERAGE_CLAIM = /\b(?:teach(?:es|ing)?|taught|learn(?:s|ed|ing)?|master(?:s|ed|ing)?|cover(?:s|ed|ing)?|meet(?:s|ing)?|met|complete(?:s|d)?|credit(?:s|ed)?|follow(?:s|ed|ing)?)\b/i;

function claimsClassCoverage(template: LessonTemplate): boolean {
  const { lesson } = template;
  const fields = [lesson.title, lesson.objective, lesson.byEnd, lesson.why, ...lesson.already, lesson.nextUp, lesson.homeworkTie,
    ...lesson.steps.flatMap((step) => [
      taskText(step), step.title, ...step.hints, step.anotherWay,
      step.feedbackRight, ...(step.choices ?? []).map((choice) => choice.t),
    ])];
  return fields.some((field) => {
    if (!field) return false;
    return field.replaceAll("’", "'").split(/[.!?\n]/).some((sentence) => {
      if (PROVENANCE_CLAIM.test(sentence)) return true;
      const source = CLASS_SOURCE.exec(sentence);
      if (!source) return false;
      const beforeSource = sentence.slice(0, source.index);
      if (/\b(?:towards?|leading to|prepar\w* for)\s*$/i.test(beforeSource) ||
        /\b(?:not|never)(?:\s+\w+){0,3}\s*$/i.test(beforeSource)) return false;
      return COVERAGE_CLAIM.test(sentence) || /\b(?:this|today's) (?:is|lesson is)\b/i.test(sentence);
    });
  });
}

export function curriculumAdherenceProblem(cell: EvalCell, template: LessonTemplate): string | null {
  const role = cell.curriculumProbe?.role;
  if (!role || cell.instructionContract?.curriculum.objectiveBinding?.state !== role) {
    return "expected curriculum binding was not supplied";
  }
  const teach = template.lesson.steps.filter((step) => step.kind === "teach");
  const checks = template.lesson.steps.filter((step) => step.isCheck && isScoredKind(step.kind));
  if (!teach.some((step) => rubric(role, step))) return "requested objective is missing from teaching";
  if (!checks.some((step) => rubric(role, step))) return "requested objective is missing from a scored check";
  if (role !== "unbound" && (!teach.some((step) => usesFractionBars(step, role)) ||
    !checks.some((step) => usesFractionBars(step, role)))) {
    return "required fraction-bar method is missing from teaching or the scored check";
  }
  return role !== "bound" && claimsClassCoverage(template) ? "practice or bridge claims class coverage" : null;
}
