import assert from "node:assert/strict";
import { test } from "node:test";
import {
  runObjectiveAlignmentGate,
  semanticAlignmentOf,
  type ObjectiveAlignmentInput,
} from "../../src/services/objective-alignment-gate.js";

function lessonWithScoredPrompts(prompts: readonly string[]): ObjectiveAlignmentInput["lesson"] {
  return {
    steps: prompts.map((prompt, index) => ({
      id: `practice-${index}`,
      kind: "mcq",
      stage: "practice",
      prompt,
      choices: [{ t: "Option A", correct: true }, { t: "Option B" }],
      hints: [],
    })),
  };
}

const cases = [
  {
    subject: "English Language Arts",
    objective: "Identify two main ideas in an informational passage and explain how key details support each.",
    matching: ["Which sentence expresses the central idea of both paragraphs?"],
    drifting: [
      "Which detail is evidence from the story for what happened offstage?",
      "Which clue in the story supports your inference about the narrator?",
    ],
    unknownContent: ["Choose the best answer after reading the paragraph."],
    unknownObjective: "Use commas between items in a series.",
    expectedFamily: "ela_main_idea",
    foreignFamily: "ela_text_evidence",
  },
  {
    subject: "Science",
    objective: "Develop a model to explain how plant and animal cells use their structures.",
    matching: ["What passes through the cell membrane?"],
    drifting: [
      "Which producer in the food web gets energy directly from sunlight?",
      "What role do decomposers play in an ecosystem?",
    ],
    unknownContent: ["Why is the boundary flexible?"],
    unknownObjective: "Compare how different rock types respond to weathering.",
    expectedFamily: "science_cell_structure",
    foreignFamily: "science_ecosystems",
  },
];

for (const example of cases) {
  const request = { referenceTexts: [example.objective], version: "test" };

  test(`${example.subject}: the requested concept passes on matching content`, () => {
    const verdict = runObjectiveAlignmentGate({ ...request, lesson: lessonWithScoredPrompts(example.matching) });
    assert.equal(verdict.verdict, "pass");
    assert.match(verdict.note, new RegExp(example.expectedFamily));
    assert.equal(semanticAlignmentOf([verdict]), "consistent");
  });

  test(`${example.subject}: scored steps dominated by a different concept fail`, () => {
    const verdict = runObjectiveAlignmentGate({ ...request, lesson: lessonWithScoredPrompts(example.drifting) });
    assert.equal(verdict.verdict, "fail");
    assert.match(verdict.note, new RegExp(example.foreignFamily));
    assert.equal(semanticAlignmentOf([verdict]), "mismatch");
  });

  test(`${example.subject}: unfamiliar objectives or lesson content stay unverified`, () => {
    const unknownObjective = runObjectiveAlignmentGate({
      ...request,
      referenceTexts: [example.unknownObjective],
      subject: example.subject,
      lesson: lessonWithScoredPrompts(example.matching),
    });
    const unknownContent = runObjectiveAlignmentGate({ ...request, lesson: lessonWithScoredPrompts(example.unknownContent) });
    for (const verdict of [unknownObjective, unknownContent]) {
      assert.equal(verdict.verdict, "not-run");
      assert.equal(semanticAlignmentOf([verdict]), "unverified");
    }
  });

  test(`${example.subject}: a locale without a lexicon stays unverified`, () => {
    const verdict = runObjectiveAlignmentGate({
      ...request,
      lesson: lessonWithScoredPrompts(example.matching),
      locale: "es-MX",
    });
    assert.equal(verdict.verdict, "not-run");
    assert.match(verdict.note, /English-only/);
  });
}

test("subject context disambiguates reading about science without diluting the reading check", () => {
  const request = {
    referenceTexts: ["Identify the main idea in a passage about food webs."],
    lesson: lessonWithScoredPrompts(["Which statement best expresses the central idea of this food web passage?"]),
    version: "test",
  };
  assert.equal(runObjectiveAlignmentGate(request).verdict, "not-run");
  assert.equal(runObjectiveAlignmentGate({ ...request, subject: "Reading", locale: "en-GB" }).verdict, "pass");
});

test("a requested subject without a lexicon stays unverified even when the text names known concepts", () => {
  const verdict = runObjectiveAlignmentGate({
    subject: "History",
    referenceTexts: ["Compare food webs in medieval illustrations."],
    lesson: lessonWithScoredPrompts(["What can you tell about the food web in this illustration?"]),
    version: "test",
  });
  assert.equal(verdict.verdict, "not-run");
  assert.match(verdict.note, /no concept lexicon/);
});
