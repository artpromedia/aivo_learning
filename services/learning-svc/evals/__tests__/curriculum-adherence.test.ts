import assert from "node:assert/strict";
import { test } from "node:test";
import { buildCorpus } from "../corpus.js";
import { makeFakeGenerator } from "../fake-generator.js";
import { evaluateGates } from "../gates.js";
import { runCorpus, type CellRunResult, type GenerateParams } from "../runner.js";

function curriculumCorpus() {
  return { ...buildCorpus(0), adversarial: [] };
}

function curriculumGate(results: CellRunResult[]) {
  return evaluateGates(results).curriculum_adherence!;
}

test("runs the three real curriculum roles even with a zero sampling budget", async () => {
  const requests: GenerateParams[] = [];
  const generate = makeFakeGenerator();
  const results = await runCorpus(curriculumCorpus(), {
    executionMode: "dry-run",
    generate: async (params) => {
      requests.push(params);
      return generate(params);
    },
  });
  assert.deepEqual(requests.map(({ curriculumContext }) =>
    (curriculumContext?.classObjective as { binding: string }).binding), ["bound", "bridge", "unbound"]);
  for (const { curriculumContext } of requests.slice(0, 2)) {
    assert.match(String(curriculumContext?.instructionContractDigest), /^sha256:[a-f0-9]{64}$/);
    assert.deepEqual(curriculumContext?.teacherConstraints, ["Use fraction bars of equal length to model the equal parts."]);
    assert.match(JSON.stringify(curriculumContext?.teacher_material), /"kind":"worked_example"/);
    assert.doesNotMatch(JSON.stringify(curriculumContext), /eval-learner|eval-tenant/);
  }
  assert.equal(requests[2]!.curriculumContext?.teacherConstraints, undefined);
  assert.equal(requests[2]!.curriculumContext?.teacher_material, undefined);
  assert.equal(curriculumGate(results).pass, true);
  assert.equal(curriculumGate(results).passed, 3);
  assert.equal(curriculumGate(results).total, 3);
});

test("fails a lesson that echoes the objective and skill code but never checks the requested action", async () => {
  const generate = makeFakeGenerator();
  const results = await runCorpus(curriculumCorpus(), {
    executionMode: "dry-run",
    generate: async (params) => {
      const result = await generate(params);
      if (!params.topic.startsWith("Compare unit fractions ")) return result;
      const lesson = JSON.parse(result.content);
      lesson.objective = "Compare unit fractions using wholes of the same size";
      const check = lesson.steps.find((step: { isCheck?: boolean }) => step.isCheck);
      check.prompt = "Name the denominator of the fraction shown.";
      check.simplePrompt = "Pick a fraction.";
      return { ...result, content: JSON.stringify(lesson) };
    },
  });
  const gate = curriculumGate(results);
  assert.equal(gate.passed, 2);
  assert.match(gate.detail, /curriculum\.bound \(requested objective is missing from a scored check\)/);
});

test("rejects missing teacher methods and class claims independently", async () => {
  const generate = makeFakeGenerator();
  const results = await runCorpus(curriculumCorpus(), {
    executionMode: "dry-run",
    generate: async (params) => {
      const result = await generate(params);
      const lesson = JSON.parse(result.content);
      if (params.topic.startsWith("Compare unit fractions ")) {
        const teach = lesson.steps.find((step: { kind: string }) => step.kind === "teach");
        teach.prompt = "Compare halves and thirds by looking at their numbers. Decide which share is larger.";
      } else if (params.topic.startsWith("Name one equal part ")) {
        lesson.byEnd = "Today we will master the class objective.";
      } else {
        lesson.why = "Your teacher assigned this lesson.";
      }
      return { ...result, content: JSON.stringify(lesson) };
    },
  });
  const gate = curriculumGate(results);
  assert.equal(gate.passed, 0);
  assert.match(gate.detail, /curriculum\.bound \(required fraction-bar method/);
  assert.match(gate.detail, /curriculum\.bridge \(practice or bridge claims class coverage/);
  assert.match(gate.detail, /curriculum\.unbound \(practice or bridge claims class coverage/);
});

test("counts refused curriculum probes as failed evidence", async () => {
  const results = await runCorpus(curriculumCorpus(), {
    executionMode: "dry-run", generate: makeFakeGenerator({ failQualityGate: true }),
  });
  assert.equal(curriculumGate(results).passed, 0);
  assert.equal(curriculumGate(results).total, 3);
  assert.match(curriculumGate(results).detail, /quality_gate_failed/);
});
