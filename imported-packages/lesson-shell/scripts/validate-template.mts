/**
 * Validate a single template module without importing the whole store:
 *   pnpm --filter @aivo/lesson-shell exec tsx scripts/validate-template.mts spark
 * Checks: schema parse, six-stage coverage + monotonic order, unique step ids,
 * scored-check presence, reduced-subset integrity, learner-copy leak audit.
 */
import { lessonSchema, LESSON_STAGES, isScoredKind } from "../src/types.js";
import type { LessonTemplate } from "../src/types.js";

const name = process.argv[2];
if (!name) {
  console.error("usage: tsx scripts/validate-template.mts <template-module-name>");
  process.exit(2);
}

const FORBIDDEN =
  /\b(iep|diagnos|adhd|autis|dyslex|disabilit|deficit|percentile|functioning level|low.verbal|non.verbal|pre.symbolic|remedial|below grade)\b/i;

const mod = (await import(`../src/templates/${name}.js`)) as Record<string, LessonTemplate[]>;
const lists = Object.entries(mod).filter(([k]) => k.endsWith("_TEMPLATES"));
if (lists.length === 0) {
  console.error(`✗ ${name}: module exports no *_TEMPLATES array`);
  process.exit(1);
}

let failures = 0;
const fail = (msg: string) => {
  failures += 1;
  console.error(`✗ ${msg}`);
};

for (const [exportName, templates] of lists) {
  if (!Array.isArray(templates) || templates.length === 0) {
    fail(`${exportName} is empty`);
    continue;
  }
  for (const template of templates) {
    const tag = template.id ?? exportName;
    const parsed = lessonSchema.safeParse(template.lesson);
    if (!parsed.success) {
      fail(`${tag}: schema — ${parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`);
      continue;
    }
    const steps = template.lesson.steps;
    const stages = steps.map((s) => s.stage);
    for (const stage of LESSON_STAGES) {
      if (!stages.includes(stage)) fail(`${tag}: missing stage "${stage}"`);
    }
    const order = stages.map((s) => LESSON_STAGES.indexOf(s));
    for (let i = 1; i < order.length; i++) {
      if (order[i] < order[i - 1]) fail(`${tag}: stage order regresses at step index ${i}`);
    }
    const ids = steps.map((s) => s.id);
    if (new Set(ids).size !== ids.length) fail(`${tag}: duplicate step ids`);
    if (!steps.some((s) => isScoredKind(s.kind))) fail(`${tag}: no scored steps`);
    for (const step of steps) {
      if (step.reduced && step.choices) {
        const correct = step.choices.flatMap((c, i) => (c.correct ? [i] : []));
        if (correct.length > 0 && !step.reduced.some((i) => correct.includes(i))) {
          fail(`${tag}/${step.id}: reduced subset drops the correct choice`);
        }
        if (step.reduced.some((i) => i >= step.choices!.length)) {
          fail(`${tag}/${step.id}: reduced index out of range`);
        }
      }
      const texts = [
        step.prompt, step.simplePrompt, step.title, step.brainWhy, step.readAloud,
        step.feedbackRight, step.anotherWay, ...step.hints, ...(step.chunks ?? []),
        ...(step.vocab ?? []), ...(step.choices ?? []).map((c) => c.t), ...(step.items ?? []).map((i) => i.t),
      ].filter((t): t is string => Boolean(t));
      for (const text of texts) {
        if (FORBIDDEN.test(text)) fail(`${tag}/${step.id}: learner copy leaks internal label: "${text}"`);
      }
    }
  }
  if (failures === 0) console.log(`✓ ${exportName}: ${templates.length} template(s) valid`);
}

process.exit(failures === 0 ? 0 : 1);
