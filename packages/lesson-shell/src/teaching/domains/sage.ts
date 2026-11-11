import type { TeachingDomainModule } from "./types.js";
import { SAGE_MODEL_SCHEMAS } from "./sage-schema.js";
import { generateSageSegment, type SageSpec } from "./sage-generators.js";
import { resolveSageTopic } from "./sage-topic-map.js";
import { readingWords } from "./sage-reading-engine.js";
import type { Lesson } from "../../types.js";

function authoredSpec(lesson: Lesson, avoid: string[], grade: string): SageSpec | null {
  const eligible = lesson.steps.filter((step) => step.stage === "learn" || step.stage === "guided");
  const passage = eligible.find((step) => step.visual?.type === "passage")?.visual;
  const safe = (text: string) => !avoid.some((token) => token && text.toLowerCase().includes(token.toLowerCase()));
  if (passage?.type === "passage") {
    const excerpts = passage.sentences.map((sentence, index) => ({ sentence, index })).filter((item) => safe(item.sentence));
    const first = excerpts[0];
    if (!first) return null;
    const words = readingWords(first.sentence);
    if (words.length < 4) return null;
    let index = words.findIndex((_, i) => i > 1 && words[i - 2]!.toLowerCase() === "by" && words[i - 1]!.toLowerCase() === "the");
    if (index < 0) index = Math.min(3, words.length - 1);
    return { kind: "text_evidence", family: "READ-07", mode: "authored_locate", grade, source: { passages: [{ title: "From this lesson", sentences: excerpts.map((item) => item.sentence) }], query: { sentence: 0, words: [index] }, sentenceNumbers: excerpts.map((item) => item.index + 1) } };
  }
  const visual = eligible.find((step) => step.visual?.type === "sentence" && step.visual.clue?.length && step.visual.hot?.length)?.visual;
  if (visual?.type === "sentence" && safe(visual.words.join(" "))) return { kind: "word_meaning", family: "READ-06", mode: "authored_clue", grade, source: { passages: [{ title: "From this lesson", sentences: [visual.words.join(" ")] }], query: { sentence: 0, words: visual.clue!, target: visual.hot! }, sentenceNumbers: [1] } };
  return null;
}

export const sageTeachingDomain: TeachingDomainModule = {
  tutor: "sage",
  resolveTopic: (ids) => resolveSageTopic(ids) ?? null,
  modelSchemas: SAGE_MODEL_SCHEMAS,
  attach(lesson, ctx) {
    if (ctx.tutorSlug !== "sage") return lesson;
    if (!ctx.skillCode && !ctx.graphSkillIds?.length) return lesson;
    const index = lesson.steps.findIndex((step) => step.stage === "learn" && step.kind === "teach" && !step.teaching && !step.id.includes("~reteach") && !/~a\d+(?:-|$)/.test(step.id));
    if (index < 0) return lesson;
    try {
      const topic = resolveSageTopic([...(ctx.graphSkillIds ?? []), ...(ctx.skillCode ? [ctx.skillCode] : [])]);
      const avoid: string[] = [];
      for (const step of lesson.steps) {
        if (step.stage === "learn" || step.kind === "teach" || /reteach/i.test(step.id)) continue;
        for (const choice of step.choices ?? []) if (choice.correct) avoid.push(choice.t);
        if (step.scene?.answer) {
          const collect = (value: unknown): void => {
            if (typeof value === "string" || typeof value === "number") avoid.push(String(value));
            else if (Array.isArray(value)) value.forEach(collect);
            else if (value && typeof value === "object") Object.values(value).forEach(collect);
          };
          collect(step.scene.answer);
        }
      }
      const source = authoredSpec(lesson, avoid, topic?.grade ?? ctx.skillCode?.match(/\d+/)?.[0] ?? "3");
      const hasSource = lesson.steps.some((item) => (item.stage === "learn" || item.stage === "guided") && (item.visual?.type === "passage" || item.visual?.type === "sentence"));
      if (hasSource && !source) return lesson;
      const spec = source ?? topic?.spec;
      if (!spec) return lesson;
      const step = lesson.steps[index]!;
      const teaching = generateSageSegment(spec, { segmentId: `${ctx.templateId}#${step.id}/auto`.slice(0, 80), avoid });
      if (!teaching) return lesson;
      const steps = lesson.steps.slice();
      steps[index] = { ...step, teaching };
      return { ...lesson, steps };
    } catch { return lesson; }
  },
};
