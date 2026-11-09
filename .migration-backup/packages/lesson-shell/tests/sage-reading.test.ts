/**
 * Sage's two reading lessons and the passage visual they hang on.
 *
 * Sage owns two different pedagogies and they must not be collapsed into one:
 *  - `sage.words-and-their-meanings.v1` teaches CONTEXT CLUES, and its
 *    sentence-level hot/clue word indexes are the lesson, not decoration;
 *  - `sage.reading-for-meaning.v1` is the redesign's reading workbench
 *    (W2 §5.2) — a continuous passage read for meaning.
 *
 * The passage assertions are the honest-rendering guarantee: the
 * narrator-follow highlight can only mark sentences that exist, and a glossed
 * word chip can only gloss a word the learner can actually see in the text.
 * Both are silent, plausible-looking failures at runtime otherwise.
 */
import { describe, expect, it } from "vitest";
import { SAGE_TEMPLATES } from "../src/templates/sage.js";
import { getTemplateById, getTemplatesForTutor } from "../src/templates/index.js";
import { lessonSchema, type Lesson, type Step, type StepVisual } from "../src/types.js";

type PassageVisual = Extract<StepVisual, { type: "passage" }>;

const passageSteps = (lesson: Lesson): Array<Step & { visual: PassageVisual }> =>
  lesson.steps.filter(
    (s): s is Step & { visual: PassageVisual } => s.visual?.type === "passage",
  );

/** "rose (the moon)" is glossed under its headword — the parenthetical disambiguates. */
const headword = (term: string): string => term.replace(/\s*\(.*\)\s*$/, "").trim();

describe("Sage reading templates", () => {
  it("both Sage lessons parse against the lesson schema", () => {
    expect(SAGE_TEMPLATES).toHaveLength(2);
    for (const template of SAGE_TEMPLATES) {
      const result = lessonSchema.safeParse(template.lesson);
      expect(
        result.success,
        `${template.id}: ${result.success ? "" : JSON.stringify(result.error.issues, null, 2)}`,
      ).toBe(true);
    }
  });

  it("both Sage lessons are registered and reachable by id", () => {
    const ids = getTemplatesForTutor("sage").map((t) => t.id);
    for (const template of SAGE_TEMPLATES) {
      expect(ids, `${template.id} is not registered for sage`).toContain(template.id);
      expect(getTemplateById(template.id)?.id).toBe(template.id);
    }
  });

  it("the context-clues lesson keeps its sentence visuals — the workbench never replaced them", () => {
    const clues = getTemplateById("sage.words-and-their-meanings.v1")!;
    const sentenceSteps = clues.lesson.steps.filter((s) => s.visual?.type === "sentence");
    expect(sentenceSteps.length).toBeGreaterThan(0);
    for (const step of sentenceSteps) {
      const visual = step.visual as Extract<StepVisual, { type: "sentence" }>;
      // hot/clue indexes address real words — that IS the context-clue lesson.
      for (const i of [...(visual.hot ?? []), ...(visual.clue ?? [])]) {
        expect(i, `${step.id}: clue index ${i} is outside the sentence`).toBeLessThan(visual.words.length);
      }
    }
    expect(passageSteps(clues.lesson)).toHaveLength(0);
  });

  it("the reading workbench carries the design's passage, question and free-response path", () => {
    const reading = getTemplateById("sage.reading-for-meaning.v1")!;
    const steps = passageSteps(reading.lesson);
    expect(steps.length).toBeGreaterThan(0);

    // W2 §5.2 authored passage, verbatim.
    const fox = steps[0].visual;
    expect(fox.sentences).toEqual([
      "The fox waited by the river until the moon rose.",
      "She was patient, because patience had fed her before.",
    ]);
    expect(fox.narrated).toEqual([0]);
    expect(fox.terms?.map((t) => t.term)).toEqual(["patient", "rose (the moon)", "fed"]);

    // The comprehension question is free response: a `speak` step, which
    // carries BOTH the say-it and the type path in the renderer.
    const question = reading.lesson.steps.find((s) => s.kind === "speak")!;
    expect(question.micLabel).toBe("Why did the fox wait?");
    expect(question.micSeed?.length ?? 0).toBeGreaterThan(0);
    expect(question.visual?.type).toBe("passage");
  });

  it("every passage's narrated indexes and glossed terms stay inside its own text", () => {
    for (const template of SAGE_TEMPLATES) {
      for (const step of passageSteps(template.lesson)) {
        const { sentences, narrated, terms } = step.visual;
        const where = `${template.id}/${step.id}`;

        for (const i of narrated ?? []) {
          expect(i, `${where}: narrated index ${i} has no sentence`).toBeLessThan(sentences.length);
          expect(i, `${where}: narrated index ${i} is negative`).toBeGreaterThanOrEqual(0);
        }

        const text = sentences.join(" ").toLowerCase();
        for (const { term, gloss } of terms ?? []) {
          expect(
            text.includes(headword(term).toLowerCase()),
            `${where}: glossed word "${term}" never appears in the passage`,
          ).toBe(true);
          expect(gloss.trim().length, `${where}: "${term}" has an empty gloss`).toBeGreaterThan(0);
        }
      }
    }
  });
});
