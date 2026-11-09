/**
 * Cross-subject task-understanding annotation (task-support@v1).
 *
 * For every ordinary step in a subject whose policy row applies, the
 * server anchors the relation language in the step's OWN prompt (and marks
 * the question sentence) so a client can offer "what is it asking?" help in
 * science, history, maps, coding, engineering, life skills… The text is
 * never rewritten: anchors are offsets into the original prompt, so code,
 * historical meaning, scientific facts and musical directions are untouched.
 * Only the relation kinds the subject's policy names are anchored, and
 * nothing is annotated in a language without a reviewed lexicon.
 */
import { z } from "zod";
import type { Lesson } from "../types.js";
import { detectLanguageDemands } from "./language-demands.js";
import { policyForSubject } from "./subject-policy.js";
import { LANGUAGE_DEMANDS, TASK_SUPPORT_CONTRACT_VERSION } from "./vocabulary.js";

export const taskUnderstandingSchema = z
  .object({
    contractVersion: z.literal(TASK_SUPPORT_CONTRACT_VERSION),
    subject: z.string(),
    adapter: z.string(),
    language: z.string(),
    /** Which step field the offsets index into. */
    source: z.literal("prompt"),
    /** The sentence that asks the question, when the prompt has one. */
    question: z.object({ start: z.number().int().min(0), end: z.number().int().min(0) }).strict().nullable(),
    anchors: z
      .array(z.object({ demand: z.enum(LANGUAGE_DEMANDS), start: z.number().int().min(0), end: z.number().int().min(0), text: z.string() }).strict())
      .max(24),
  })
  .strict();
export type TaskUnderstanding = z.infer<typeof taskUnderstandingSchema>;

function questionSpan(text: string): { start: number; end: number } | null {
  const q = text.indexOf("?");
  if (q < 0) return null;
  const before = text.slice(0, q);
  const start = Math.max(before.lastIndexOf(". "), before.lastIndexOf("! "), before.lastIndexOf("? "));
  return { start: start < 0 ? 0 : start + 2, end: q + 1 };
}

/** Annotate one prompt for one subject; null when nothing applies. */
export function taskUnderstandingFor(prompt: string, subject: string, language: string): TaskUnderstanding | null {
  const policy = policyForSubject(subject);
  if (!policy || !policy.taskUnderstanding.applies || !prompt.trim()) return null;
  const analysis = detectLanguageDemands(prompt, language);
  if (!analysis.supported) return null;
  const wanted = new Set(policy.taskUnderstanding.languageDemands);
  const anchors = analysis.anchors.filter((a) => wanted.has(a.demand)).slice(0, 24);
  const question = questionSpan(prompt);
  if (anchors.length === 0 && !question) return null;
  return {
    contractVersion: TASK_SUPPORT_CONTRACT_VERSION,
    subject: policy.subject,
    adapter: policy.adapter,
    language: language.split("-")[0]!,
    source: "prompt",
    question,
    anchors,
  };
}

/**
 * Annotate a composed lesson in place-free fashion (returns a new lesson).
 * Task-support steps carry their own workspace and are skipped; steps with
 * no prompt are left untouched.
 */
export function annotateLessonTaskUnderstanding(lesson: Lesson, input: { subject: string; language: string }): Lesson {
  let changed = false;
  const steps = lesson.steps.map((step) => {
    if (step.taskUnderstanding || step.domainTask?.taskSupport) return step;
    if (step.kind === "welcome" || step.kind === "intake") return step;
    const annotation = taskUnderstandingFor(step.prompt, input.subject, input.language);
    if (!annotation) return step;
    changed = true;
    return { ...step, taskUnderstanding: annotation };
  });
  return changed ? { ...lesson, steps } : lesson;
}
