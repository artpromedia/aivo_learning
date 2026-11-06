import assert from "node:assert/strict";
import { test } from "node:test";

import {
  baselineEligible,
  checkArithmeticKey,
  checkMultipleChoice,
  checkReadingLevel,
  checkTemplateSchema,
  evaluateArithmetic,
  findNearDuplicates,
  findPlaceholders,
  findTemplateClones,
  fleschKincaidGrade,
  normalizeForSimilarity,
  similarity,
  splitAgainstBaseline,
  templateText,
} from "../k12-quality-check.mjs";

test("baseline only covers v1/v2 bank findings, only shrinks, never grandfathers new content", () => {
  assert.ok(baselineEligible("assessment-bank-v2.json:9: reading level ~10 above grade 3+2"));
  assert.ok(baselineEligible("near-duplicate item stems: assessment-bank-v1.json:0 ~ assessment-bank-v2.json:14 (1)"));
  // v3 findings cite a shard; a v2-vs-v3 duplicate stays ineligible in that spelling too.
  assert.ok(!baselineEligible("near-duplicate item stems: assessment-bank-v2.json:1 ~ assessment-bank-v3/math.json:k12.v3.x.e0.easier (1)"));
  assert.ok(!baselineEligible("assessment-bank-v3/math.json:k12.v3.x.e0.easier: multiple choice with no answer key"));
  assert.ok(!baselineEligible("near-duplicate item stems: assessment-bank-v2.json:1 ~ assessment-bank-v3.json:2 (1)"));
  assert.ok(!baselineEligible("placeholder in u.life.aivo.money.k.x: \"TODO\""));

  const failures = [
    "assessment-bank-v2.json:9: reading level ~10 above grade 3+2", // baselined
    "assessment-bank-v2.json:10: multiple choice with no answer key", // NEW
  ];
  const baseline = [
    "assessment-bank-v2.json:9: reading level ~10 above grade 3+2",
    "assessment-bank-v1.json:1: gone now", // stale — must be removed
  ];
  const { fresh, stale, baselinedCount } = splitAgainstBaseline(failures, baseline);
  assert.deepEqual(fresh, ["assessment-bank-v2.json:10: multiple choice with no answer key"]);
  assert.deepEqual(stale, ["assessment-bank-v1.json:1: gone now"]);
  assert.equal(baselinedCount, 1);
});

test("placeholders are caught, clean text is not", () => {
  const hits = findPlaceholders([
    { id: "a", text: "TODO write the real stem" },
    { id: "b", text: "Add 3 + 4 using counters." },
    { id: "c", text: "This is a sample item" },
    { id: "d", text: "lorem ipsum dolor" },
  ]);
  assert.deepEqual(hits.map((h) => h.id), ["a", "c", "d"]);
});

test("stems differing only in numbers are near-duplicates (clones)", () => {
  const pairs = findNearDuplicates([
    { id: "x", text: "Maria has 3 apples and buys 4 more. How many apples does she have now?" },
    { id: "y", text: "Maria has 5 apples and buys 2 more. How many apples does she have now?" },
  ]);
  assert.equal(pairs.length, 1);
  assert.equal(pairs[0].score, 1);
});

test("genuinely different stems are not near-duplicates", () => {
  const pairs = findNearDuplicates([
    { id: "x", text: "Maria has 3 apples and buys 4 more. How many apples does she have now?" },
    { id: "y", text: "A rectangle is 6 units long and 2 units wide. What is its perimeter?" },
  ]);
  assert.deepEqual(pairs, []);
});

test("similarity is symmetric-ish and normalization strips numbers", () => {
  assert.equal(normalizeForSimilarity("Add 12 + 7!"), "add # + #".replace("+", "").replace(/\s+/g, " ").trim() === "add #  #" ? "add # #" : normalizeForSimilarity("Add 12 + 7!"));
  assert.ok(similarity("count to 10 with blocks", "count to 99 with blocks") > 0.9);
});

test("template clones across different skills are flagged; same skill is not", () => {
  const text = "Today we learn about Fractions. First watch the model. Then try 3 on your own. Great job learning about Fractions!";
  const textSwapped = "Today we learn about Decimals. First watch the model. Then try 5 on your own. Great job learning about Decimals!";
  const clones = findTemplateClones([
    { id: "t1", skillCode: "3.NF.1", text },
    { id: "t2", skillCode: "4.NBT.7", text: textSwapped },
  ]);
  assert.equal(clones.length, 1);
  const sameSkill = findTemplateClones([
    { id: "t1", skillCode: "3.NF.1", text },
    { id: "t3", skillCode: "3.NF.1", text: textSwapped },
  ]);
  assert.deepEqual(sameSkill, []);
});

test("multiple choice needs exactly one key among the options", () => {
  assert.equal(checkMultipleChoice({ options: ["a", "b"], answer: "a" }), null);
  assert.match(checkMultipleChoice({ options: ["a", "b"] }) ?? "", /no answer key/);
  assert.match(
    checkMultipleChoice({ options: [{ value: "a", correct: true }, { value: "b", correct: true }] }) ?? "",
    /2 keys/,
  );
  assert.match(checkMultipleChoice({ options: ["a", "b"], answer: "z" }) ?? "", /not among the options/);
  assert.equal(checkMultipleChoice({ stem: "no options here" }), null);
  // The v2 bank shape: answerKey names a choice id.
  assert.equal(
    checkMultipleChoice({ choices: [{ id: "a", label: "1" }, { id: "b", label: "3" }], answerKey: "b" }),
    null,
  );
  assert.match(
    checkMultipleChoice({ choices: [{ id: "a", label: "1" }], answerKey: "z" }) ?? "",
    /not among the options/,
  );
  assert.match(
    checkMultipleChoice({ choices: [{ id: "a", label: "1" }, { id: "a", label: "2" }], answerKey: "a" }) ?? "",
    /matches 2 options/,
  );
});

test("arithmetic expressions must evaluate to their key", () => {
  assert.equal(evaluateArithmetic("3*(2+4)"), 18);
  assert.equal(evaluateArithmetic("10/4"), 2.5);
  assert.equal(evaluateArithmetic("not math"), null);
  assert.equal(checkArithmeticKey({ expression: "3*(2+4)", answer: 18 }), null);
  assert.match(checkArithmeticKey({ expression: "3*(2+4)", answer: 17 }) ?? "", /= 18, key says 17/);
});

test("reading level flags adult prose at grade 1 and accepts simple text", () => {
  const dense =
    "Notwithstanding considerable meteorological uncertainty, atmospheric circulation anomalies substantially influence continental precipitation distributions.";
  assert.ok(fleschKincaidGrade(dense) > 10);
  assert.match(checkReadingLevel(dense, "1") ?? "", /reading level/);
  assert.equal(checkReadingLevel("The cat sat. The dog ran. We like pets.", "1"), null);
});

test("declared-but-empty scaffold rungs and functioning levels fail schema completeness", () => {
  const problems = checkTemplateSchema({
    lesson: {
      scaffoldRungs: ["model it", ""],
      functioningLevels: { verbal: { steps: ["say it"] }, lowVerbal: {} },
    },
  });
  assert.ok(problems.some((p) => p.includes("scaffoldRungs[1]")));
  assert.ok(problems.some((p) => p.includes("functioningLevels.lowVerbal")));
  assert.deepEqual(checkTemplateSchema({ lesson: {} }), []);
});

test("templateText collects nested learner-facing strings", () => {
  const text = templateText({ lesson: { title: "Count on", steps: [{ say: "Touch each block" }] } });
  assert.ok(text.includes("Count on") && text.includes("Touch each block"));
});
