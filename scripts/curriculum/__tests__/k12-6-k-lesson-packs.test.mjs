import assert from "node:assert/strict";
import { test } from "node:test";

import { generate, variantPromptProblems } from "../k12-6-k-lesson-packs.mjs";

const QUESTION = "We are counting by ones on the hundred chart and my pointer is on 29. Which number does the pointer land on next?";

test("variantPromptProblems flags a level variant that keeps only the first sentence", () => {
  const truncated = [
    "We are counting by ones on the hundred chart and my pointer is on 29. One step at a time: I show one, then you try one.",
    "We are counting by ones on the hundred chart and my pointer is on 29. Point to it or say one word.",
    "We are counting by ones on the hundred chart and my pointer is on 29. Point to, look at or tap your answer.",
    "with the real beads on the table, we are counting by ones on the hundred chart and my pointer is on 29. Reaching is the answer.",
  ];
  const problems = variantPromptProblems("x-guided", QUESTION, truncated);
  assert.equal(problems.length, 4);
  assert.match(problems[0], /x-guided SUPPORTED/);
  assert.match(problems[3], /x-guided PRE_SYMBOLIC/);
});

test("variantPromptProblems accepts variants that carry the whole question, case-insensitively", () => {
  const whole = [
    `${QUESTION} One step at a time.`,
    `${QUESTION} Point to it or say one word.`,
    `${QUESTION} Point to, look at or tap your answer.`,
    `with the real beads on the table, ${QUESTION.charAt(0).toLowerCase()}${QUESTION.slice(1)} Reaching is the answer.`,
  ];
  assert.deepEqual(variantPromptProblems("x-guided", QUESTION, whole), []);
});

test("the generated K lesson packs have no level variant that loses its question", async () => {
  const { outputs, problems } = await generate();
  assert.deepEqual(problems, []);
  assert.equal(outputs.length, 16);
  assert.equal(outputs.reduce((a, o) => a + o.skills, 0), 328);
  assert.equal(outputs.reduce((a, o) => a + o.activities, 0), 2624);
  for (const o of outputs) assert.deepEqual(o.variantProblems, [], o.packId);
});
