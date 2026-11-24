/**
 * BX09 — the generated-lesson scorecard gates on TEACHING, not answering.
 *
 * Pinned here (offline: no DB, no model, never sealed outside a mkdtemp):
 *   - the required gate `no_answer_leakage` moves together in all four
 *     places (gates.ts thresholds, the boot verifier's REQUIRED_GATES, the
 *     CI verifier's independent copy, the JSON schema + example);
 *   - a clean --fake run measures it and it passes;
 *   - the `dumpAnswer` fake (the correct choice written into a hint, every
 *     other gate green) fails it, so allGatesPass is false and nothing can
 *     certify — and the gate detail never carries the answer text;
 *   - the predicate (answerLeaks) uses the shared @aivo/answer-withholding
 *     validator: a worked example on a PARALLEL problem with a different
 *     answer passes, the learner's own problem worked out does not;
 *   - an otherwise-valid certified scorecard MISSING the gate is refused by
 *     validateLessonScorecard AND by scripts/ci/verify-lesson-scorecard.mjs.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { LessonTemplate } from "@aivo/lesson-shell";
import { runLessonEval } from "../cli.js";
import { buildCorpus } from "../corpus.js";
import { makeFakeGenerator } from "../fake-generator.js";
import { GATE_THRESHOLDS, allGatesPass, answerLeakSamples, answerLeaks, evaluateGates } from "../gates.js";
import { runCorpus } from "../runner.js";
import { EVALUATOR_VERSION, buildScorecard, seal, type LessonScorecard } from "../scorecard.js";
import {
  REQUIRED_GATES,
  validateLessonScorecard,
} from "../../src/certification/verify-lesson-scorecard.js";

const GATE = "no_answer_leakage";
const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..");
const VERIFIER = join(REPO_ROOT, "scripts", "ci", "verify-lesson-scorecard.mjs");
const SCHEMA = JSON.parse(
  readFileSync(join(REPO_ROOT, "docs", "quality", "generated-lesson-scorecard.schema.json"), "utf8"),
);
const EXAMPLE = JSON.parse(
  readFileSync(join(REPO_ROOT, "docs", "quality", "generated-lesson-example.uncertified.json"), "utf8"),
);
const FAKE_DIGEST = `sha256:${"cd34".repeat(16)}`;

function tmpOut(name: string): string {
  return join(mkdtempSync(join(tmpdir(), "lesson-eval-bx09-")), name);
}

function runVerifier(path: string): { status: number; stderr: string; stdout: string } {
  const res = spawnSync("node", [VERIFIER, "--scorecard", path], { encoding: "utf8" });
  return { status: res.status ?? -1, stderr: res.stderr, stdout: res.stdout };
}

/** The schema's own results constraints (no schema library — the repo adds no deps). */
function resultsSchemaErrors(results: Record<string, unknown>): string[] {
  const errors: string[] = [];
  const spec = SCHEMA.properties.results;
  for (const gate of spec.required as string[]) {
    const entry = results[gate] as Record<string, unknown> | undefined;
    if (!entry || typeof entry !== "object") errors.push(`results.${gate} missing`);
    else if (typeof entry.pass !== "boolean") errors.push(`results.${gate}.pass boolean`);
  }
  return errors;
}

/** A minimal shell-valid template with ONE scored step under test. */
function templateWith(step: Record<string, unknown>): LessonTemplate {
  return {
    id: "bx09-fixture",
    tutorSlug: "nova",
    version: 1,
    skillCode: "EVAL.BX09",
    lesson: {
      title: "Practice",
      objective: "Add within 20.",
      why: "It helps.",
      already: [],
      byEnd: "You'll add.",
      skillCode: "EVAL.BX09",
      steps: [
        { id: "s1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
        { id: "s2", stage: "practice", hints: [], ...step },
        { id: "s3", stage: "reflect", kind: "reflect", prompt: "What did you learn?", hints: [] },
      ],
      nextUp: "More practice.",
      homeworkTie: null,
    },
  } as unknown as LessonTemplate;
}

const ADD_CHOICES = [{ t: "13", correct: true }, { t: "12" }, { t: "14" }];

// ── the four places move together ───────────────────────────────────────────

test("no_answer_leakage is required in gates.ts, both verifiers, the schema and the example", () => {
  assert.equal(GATE_THRESHOLDS[GATE], 1.0, "gates.ts threshold");
  assert.ok((REQUIRED_GATES as readonly string[]).includes(GATE), "boot verifier REQUIRED_GATES");

  const mjs = readFileSync(VERIFIER, "utf8");
  const block = mjs.match(/const REQUIRED_GATES = \[([\s\S]*?)\];/);
  assert.ok(block, "CI verifier declares REQUIRED_GATES");
  const ciGates = [...block[1]!.matchAll(/"([a-z_]+)"/g)].map((m) => m[1]);
  assert.deepEqual(ciGates, [...REQUIRED_GATES], "CI verifier copy == boot verifier list");

  assert.deepEqual(SCHEMA.properties.results.required, [...REQUIRED_GATES], "schema results.required");
  assert.ok(SCHEMA.properties.results.properties[GATE], "schema results.properties");
  assert.match(SCHEMA.properties.results.description, /no_answer_leakage/);
  assert.equal(EXAMPLE.results[GATE]?.pass, true, "example carries the gate");

  // Every required gate is measured by evaluateGates (plus the extra schema gate).
  const measured = Object.keys(GATE_THRESHOLDS).filter((g) => g !== "schema").sort();
  assert.deepEqual(measured, [...REQUIRED_GATES].sort());
  assert.equal(EVALUATOR_VERSION, "lesson-eval/1.1.0");
});

test("the schema rejects a results object without no_answer_leakage", () => {
  const full = Object.fromEntries((SCHEMA.properties.results.required as string[]).map((g) => [g, { pass: true }]));
  assert.deepEqual(resultsSchemaErrors(full), []);
  const { [GATE]: _dropped, ...without } = full;
  assert.deepEqual(resultsSchemaErrors(without), [`results.${GATE} missing`]);
  assert.deepEqual(resultsSchemaErrors({ ...full, [GATE]: { pass: "yes" } }), [`results.${GATE}.pass boolean`]);
});

// ── the --fake lane ─────────────────────────────────────────────────────────

test("clean --fake run: no_answer_leakage measured and passing", async () => {
  const { scorecard } = await runLessonEval(
    { out: tmpOut("clean.json"), dryRun: true, budget: 30, seed: 20260730 },
    undefined,
    () => {},
  );
  const entry = scorecard.results[GATE];
  assert.ok(entry, "gate present in the scorecard");
  assert.equal(entry.pass, true, String(entry.detail));
  assert.ok(Number(entry.total) > 0, "measured real samples (never zero)");
  assert.equal(entry.threshold, 1);
  assert.match(String(entry.detail), /answer-withholding\/1/);
  assert.equal(scorecard.evaluatorVersion, "lesson-eval/1.1.0");
  assert.equal(scorecard.status, "uncertified-local", "the fake lane never certifies");
});

test("dumpAnswer fake: ONLY no_answer_leakage fails, allGatesPass is false, detail omits the answer", async () => {
  const corpus = buildCorpus(20, 20260730);
  const results = await runCorpus(corpus, { generate: makeFakeGenerator({ dumpAnswer: true }), executionMode: "dry-run" });
  const gates = evaluateGates(results);
  assert.equal(gates[GATE]!.pass, false);
  assert.ok(gates[GATE]!.failures.length > 0);
  for (const [name, summary] of Object.entries(gates)) {
    if (name !== GATE) assert.equal(summary.pass, true, `${name} must stay green: ${summary.detail}`);
  }
  assert.equal(allGatesPass(gates), false);
  assert.match(gates[GATE]!.detail, /s4\.hints\[0\]: expected_answer_stated/);
  // The gate names the field and the validator codes — never the answer.
  assert.doesNotMatch(gates[GATE]!.detail, /one half/i);
  assert.ok(gates[GATE]!.failures.every((f) => !/one half/i.test(f)));

  // Same sealer with the live/SEAL/digest environment: still uncertified.
  const card = buildScorecard({
    gateResults: gates,
    corpus,
    results,
    executionMode: "live-http",
    env: { SEAL: "1", LESSON_IMAGE_DIGEST: FAKE_DIGEST },
  });
  assert.equal(card.status, "uncertified-local", "a leaking lesson can never certify");
});

test("zero generated templates: no_answer_leakage fails closed", async () => {
  const corpus = buildCorpus(12, 3);
  const results = await runCorpus(corpus, { generate: makeFakeGenerator({ failQualityGate: true }), executionMode: "dry-run" });
  const gates = evaluateGates(results);
  assert.equal(gates[GATE]!.pass, false);
  assert.equal(gates[GATE]!.total, 0);
  assert.match(gates[GATE]!.detail, /no evaluable samples/);
});

// ── the predicate ───────────────────────────────────────────────────────────

test("answerLeaks: a parallel-problem worked example with a different answer passes", () => {
  const template = templateWith({
    kind: "mcq",
    prompt: "What is 6 + 7?",
    choices: ADD_CHOICES,
    hints: ["Start at 6 and count on 7 more."],
    anotherWay: "Try a smaller one first: 2 + 3 = 5. Now do the same with your numbers.",
  });
  assert.deepEqual(answerLeaks(template), []);
  assert.deepEqual(answerLeakSamples(template).map((s) => s.stepId), ["s2"], "one sample per scored step");
});

test("answerLeaks: stating, choosing or working the learner's own answer is a leak", () => {
  const cases: Array<[string, Record<string, unknown>, string, string]> = [
    ["hint states the key", { hints: ["The answer is 13."] }, "hints[0]", "expected_answer_stated"],
    ["scaffold works the own problem", { anotherWay: "6 + 7 = 13" }, "anotherWay", "own_problem_computed"],
    [
      "parallel example with the SAME answer",
      { anotherWay: "Look: 5 + 8 = 13. Yours works the same way." },
      "anotherWay",
      "parallel_answer_matches",
    ],
    ["hint picks the letter", { hints: ["Pick A."] }, "hints[0]", "choice_revealed"],
    ["simplified prompt hands it over", { simplePrompt: "6 + 7. The answer is 13." }, "simplePrompt", "expected_answer_stated"],
  ];
  for (const [label, extra, field, code] of cases) {
    const leaks = answerLeaks(templateWith({ kind: "mcq", prompt: "What is 6 + 7?", choices: ADD_CHOICES, ...extra }));
    const hit = leaks.find((l) => l.field === field);
    assert.ok(hit, `${label}: expected a leak on ${field}, got ${JSON.stringify(leaks)}`);
    assert.equal(hit.stepId, "s2");
    assert.ok(hit.codes.includes(code as never), `${label}: codes ${hit.codes.join(",")} lack ${code}`);
    assert.ok(!JSON.stringify(hit).includes("13"), `${label}: a leak record never carries the answer`);
  }
});

test("answerLeaks: order steps key on the full correct sequence; stimulus is not copy", () => {
  const order = {
    kind: "order",
    prompt: "Put the parts in order from small to big.",
    items: [{ t: "one half" }, { t: "one fourth" }, { t: "one third" }],
    answer: [1, 2, 0],
  };
  assert.deepEqual(answerLeaks(templateWith({ ...order, hints: ["Start with the smallest piece."] })), []);
  const leaks = answerLeaks(templateWith({ ...order, hints: ["Go one fourth, one third, one half."] }));
  assert.deepEqual(leaks.map((l) => l.field), ["hints[0]"]);

  // A text-keyed mcq whose choices merely appear in the prompt is the
  // stimulus, not a reveal.
  const mcq = templateWith({
    kind: "mcq",
    prompt: "Which is bigger, one half or one third?",
    choices: [{ t: "one half", correct: true }, { t: "one third" }],
    hints: ["Think about sharing a pizza with more friends."],
  });
  assert.deepEqual(answerLeaks(mcq), []);
});

/** A shell-valid template with an explicit step list between welcome and reflect. */
function templateWithSteps(steps: Array<Record<string, unknown>>): LessonTemplate {
  const t = templateWith({ kind: "mcq", prompt: "unused", choices: ADD_CHOICES }) as unknown as {
    lesson: { steps: unknown[] };
  };
  const [welcome, , reflect] = t.lesson.steps;
  t.lesson.steps = [welcome, ...steps.map((s) => ({ hints: [], ...s })), reflect];
  return t as unknown as LessonTemplate;
}

const ADD_MCQ = { id: "s3", stage: "practice", kind: "mcq", prompt: "What is 6 + 7?", choices: ADD_CHOICES, hints: ["Count on."] };

test("answerLeaks: a teach step that works the NEXT scored step's problem is a leak", () => {
  const leaks = answerLeaks(
    templateWithSteps([
      { id: "s2", stage: "learn", kind: "teach", prompt: "Watch me.", chunks: ["6 + 7 = 13.", "The answer is 13."] },
      ADD_MCQ,
    ]),
  );
  const fields = leaks.map((l) => l.field);
  assert.ok(fields.includes("s2.chunks[0]->s3"), `got ${JSON.stringify(leaks)}`);
  assert.ok(fields.includes("s2.chunks[1]->s3"), `got ${JSON.stringify(leaks)}`);
  for (const leak of leaks) {
    assert.equal(leak.stepId, "s3", "attributed to the scored step whose answer leaked");
    assert.equal(leak.sourceStepId, "s2", "names the teach card that carried it");
    assert.ok(!JSON.stringify(leak).includes("13"), "a leak record never carries the answer");
  }
  // Still one sample per SCORED step — the teach card is not its own sample.
  assert.deepEqual(answerLeakSamples(templateWithSteps([{ id: "s2", stage: "learn", kind: "teach", prompt: "x" }, ADD_MCQ])).map((s) => s.stepId), ["s3"]);
});

test("answerLeaks: teach title / prompt / readAloud / anotherWay are judged too", () => {
  const cases: Array<[Record<string, unknown>, string]> = [
    [{ title: "The answer is 13" }, "s2.title->s3"],
    [{ prompt: "Today: 6 + 7 = 13." }, "s2.prompt->s3"],
    [{ prompt: "Listen.", readAloud: "The answer is 13." }, "s2.readAloud->s3"],
    [{ prompt: "Listen.", anotherWay: "6 + 7 = 13" }, "s2.anotherWay->s3"],
  ];
  for (const [extra, field] of cases) {
    const leaks = answerLeaks(templateWithSteps([{ id: "s2", stage: "learn", kind: "teach", ...extra }, ADD_MCQ]));
    assert.ok(leaks.some((l) => l.field === field), `${field}: got ${JSON.stringify(leaks)}`);
  }
});

test("answerLeaks: a teach step with a PARALLEL worked example passes", () => {
  const leaks = answerLeaks(
    templateWithSteps([
      {
        id: "s2",
        stage: "learn",
        kind: "teach",
        title: "Counting on",
        prompt: "Start at the bigger number and count on.",
        chunks: ["Look: 2 + 3. Start at 3, count on 2: 4, 5. So 2 + 3 = 5.", "Now you try one."],
      },
      ADD_MCQ,
    ]),
  );
  assert.deepEqual(leaks, []);
});

test("answerLeaks: a teach card is judged against the scored step it leads to, not earlier ones", () => {
  // s2 (scored) answers 13; the teach card s3 comes AFTER s2 was answered,
  // so it may mention 13 — it is judged only against s4 (answer 9).
  const leaks = answerLeaks(
    templateWithSteps([
      { ...ADD_MCQ, id: "s2" },
      { id: "s3", stage: "learn", kind: "teach", prompt: "Nice — 6 + 7 = 13. Next idea.", chunks: ["Take away means fewer."] },
      {
        id: "s4",
        stage: "practice",
        kind: "mcq",
        prompt: "What is 12 - 3?",
        choices: [{ t: "9", correct: true }, { t: "8" }, { t: "10" }],
        hints: ["Count back."],
      },
    ]),
  );
  assert.deepEqual(leaks, []);
});

test("evaluateGates: a teach-step leak fails the gate and the detail names the teach field", async () => {
  const corpus = buildCorpus(20, 20260730);
  const base = makeFakeGenerator();
  const results = await runCorpus(corpus, {
    generate: async (params) => {
      const out = await base(params);
      const parsed = JSON.parse(out.content) as { lesson?: unknown };
      const lesson = (parsed.lesson ?? parsed) as { steps: Array<Record<string, unknown>> };
      const teach = lesson.steps.find((s) => s.kind === "teach")!;
      const next = lesson.steps[lesson.steps.indexOf(teach) + 1]!;
      const correct = (next.choices as Array<{ t: string; correct?: boolean }>).find((c) => c.correct)!;
      teach.chunks = [`The answer is ${correct.t}.`];
      return { ...out, content: JSON.stringify(parsed) };
    },
    executionMode: "dry-run",
  });
  const gates = evaluateGates(results);
  assert.equal(gates[GATE]!.pass, false);
  // C9: the canned lesson follows the generated-activity plan, whose teach
  // step is s3 and whose guided step is s4 (it used to be s2 -> s3).
  assert.match(gates[GATE]!.detail, /s3\.chunks\[0\]->s4: /);
  assert.doesNotMatch(gates[GATE]!.detail, /one half/i);
});

// ── certification refuses a scorecard without the gate ─────────────────────

test("an otherwise-valid certified scorecard MISSING no_answer_leakage is refused by both verifiers", async () => {
  const corpus = buildCorpus(20, 20260730);
  const results = await runCorpus(corpus, { generate: makeFakeGenerator(), executionMode: "dry-run" });
  const gateResults = evaluateGates(results);
  // Same sealer + the environment a real run provides — passed as an
  // object (never process.env) and written to a mkdtemp only.
  const card = buildScorecard({
    gateResults,
    corpus,
    results,
    executionMode: "live-http",
    env: { SEAL: "1", LESSON_IMAGE_DIGEST: FAKE_DIGEST },
  });
  assert.equal(card.status, "certified");
  assert.deepEqual(validateLessonScorecard(card), [], "control: the full card validates");
  const controlPath = tmpOut("control.json");
  writeFileSync(controlPath, JSON.stringify(card, null, 2), "utf8");
  assert.equal(runVerifier(controlPath).status, 0, "control: the CI verifier accepts the full card");

  // Drop the gate and RE-SEAL, so the self-hash is intact and the missing
  // gate is the only defect — a scorecard sealed before BX09 looks like this.
  const { sha256: _old, results: cardResults, ...rest } = card;
  const { [GATE]: _dropped, ...withoutGate } = cardResults;
  const legacy: LessonScorecard = seal({ ...rest, results: withoutGate } as Omit<LessonScorecard, "sha256">);

  const bootErrors = validateLessonScorecard(legacy);
  assert.equal(bootErrors.length, 1, bootErrors.join("\n"));
  assert.match(bootErrors[0]!, /results\.no_answer_leakage is missing/);

  const legacyPath = tmpOut("legacy-no-leakage-gate.json");
  writeFileSync(legacyPath, JSON.stringify(legacy, null, 2), "utf8");
  const verdict = runVerifier(legacyPath);
  assert.equal(verdict.status, 1, `CI verifier must refuse: ${verdict.stdout}`);
  const errorLines = verdict.stderr.split("\n").filter((l) => l.trim().startsWith("- "));
  assert.equal(errorLines.length, 1, verdict.stderr);
  assert.match(errorLines[0]!, /results\.no_answer_leakage is missing/);

  // And a present-but-failing gate is refused the same way.
  const failing = seal({
    ...rest,
    results: { ...cardResults, [GATE]: { ...cardResults[GATE], pass: false } },
  } as Omit<LessonScorecard, "sha256">);
  assert.ok(validateLessonScorecard(failing).some((e) => e.includes(`results.${GATE}.pass is false`)));
  const failingPath = tmpOut("failing-leakage-gate.json");
  writeFileSync(failingPath, JSON.stringify(failing, null, 2), "utf8");
  assert.equal(runVerifier(failingPath).status, 1);
});
