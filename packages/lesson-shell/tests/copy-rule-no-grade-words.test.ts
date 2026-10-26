/**
 * Copy rule: the authored lesson copy this package ships never names a grade
 * or a level to the child. The web client renders `brainWhy` in the "why
 * this step" chip and `already` on the welcome card, so a "your Grade 3
 * path" there tells a child the grade the lesson was pitched at — a gap
 * claim the server never made.
 *
 * Scope: every learner-visible prose field the package authors on every
 * template (the same fields templates.test.ts scans for clinical labels).
 * A step's `scene` is a vetted seed from @aivo/content-pack and
 * `skillCode` is a curriculum code; neither is authored here.
 */
import { describe, expect, it } from "vitest";
import { getAllTemplates, getTemplateById } from "../src/templates/index.js";
import { isChallengeStep } from "../src/compose.js";

const GRADE_OR_LEVEL_WORDS = /grade\s*\d|grade level|year \d|\bG\d\b|level \d/i;

describe("copy rule: no grade or level words in authored lesson copy", () => {
  it("no template's learner-visible prose names a grade or a level", () => {
    const hits: string[] = [];
    for (const template of getAllTemplates()) {
      const lesson = template.lesson;
      const fields: Array<[string, string]> = [
        ["title", lesson.title],
        ["objective", lesson.objective],
        ["why", lesson.why],
        ["byEnd", lesson.byEnd],
        ["nextUp", lesson.nextUp],
        ...(lesson.homeworkTie ? [["homeworkTie", lesson.homeworkTie] as [string, string]] : []),
        ...lesson.already.map((a, i) => [`already[${i}]`, a] as [string, string]),
        ...lesson.steps.flatMap((s) =>
          [
            ["prompt", s.prompt],
            ["simplePrompt", s.simplePrompt ?? ""],
            ["title", s.title ?? ""],
            ["brainWhy", s.brainWhy ?? ""],
            ["readAloud", s.readAloud ?? ""],
            ["feedbackRight", s.feedbackRight ?? ""],
            ["anotherWay", s.anotherWay ?? ""],
            ...s.hints.map((h, i) => [`hints[${i}]`, h]),
            ...(s.chunks ?? []).map((c, i) => [`chunks[${i}]`, c]),
            ...(s.vocab ?? []).map((v, i) => [`vocab[${i}]`, v]),
            ...(s.choices ?? []).map((c, i) => [`choices[${i}]`, c.t]),
            ...(s.items ?? []).map((it, i) => [`items[${i}]`, it.t]),
          ].map(([k, v]) => [`${s.id}.${k}`, v] as [string, string]),
        ),
      ];
      for (const [at, text] of fields) {
        if (GRADE_OR_LEVEL_WORDS.test(text)) hits.push(`${template.id} ${at}: "${text}"`);
      }
    }
    expect(hits).toEqual([]);
  });

  it("the rewritten nova challenge step is still marked a challenge", () => {
    const nova = getTemplateById("nova.comparing-fractions.v1");
    expect(nova).not.toBeNull();
    const n7 = nova!.lesson.steps.find((s) => s.id === "n7")!;
    expect(n7.difficultyTier).toBe("challenge");
    expect(isChallengeStep(n7)).toBe(true);
    // Without the explicit tier the legacy brainWhy sniff still finds it.
    expect(isChallengeStep({ ...n7, difficultyTier: undefined })).toBe(true);
  });
});
