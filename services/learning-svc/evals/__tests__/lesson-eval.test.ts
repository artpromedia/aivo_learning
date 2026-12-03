/**
 * Offline (no DB, no model) tests for the generated-lesson eval harness —
 * proving the corpus → gates → aggregate → seal → verify machinery is real
 * and fail-closed BEFORE anyone spends model budget on it.
 *
 * Pinned here:
 *   - the corpus is deterministic (same seed → same cells) and covers every
 *     tutor / sampled grade / access-plan class / locale within budget;
 *   - a --dry-run scorecard is REJECTED by scripts/ci/verify-lesson-
 *     scorecard.mjs (status uncertified-local, by design) while the shape,
 *     bindings, and self-hash are otherwise intact;
 *   - the adversarial gates FAIL when the generator leaks an injected
 *     instruction / PII canary, even while the server-side gate log is green;
 *   - a synthetic in-test CERTIFIED scorecard (same sealer, SEAL=1 + fake
 *     digest, temp dir only — never committed) is ACCEPTED by both the CI
 *     verifier and the boot gate's validateLessonScorecard when the bound
 *     versions match the working tree, and rejected again after tampering.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  ACCESS_PLAN_CLASSES,
  GRADE_SAMPLE,
  LOCALES,
  buildCorpus,
  sampleCells,
} from "../corpus.js";
import { makeFakeGenerator } from "../fake-generator.js";
import { evaluateGates } from "../gates.js";
import { runCorpus } from "../runner.js";
import { buildScorecard } from "../scorecard.js";
import { runLessonEval } from "../cli.js";
import { validateLessonScorecard } from "../../src/certification/verify-lesson-scorecard.js";
import { conceptBundleGroundingMaterials } from "../../src/services/concepts/grounding.js";
import { CONCEPT_BUNDLES } from "../../src/services/concepts/registry.js";
import { LESSON_PROMPT_VERSION } from "../../src/services/lesson-script-versions.js";
import { TUTOR_SHELLS } from "@aivo/lesson-shell";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..");
const VERIFIER = join(REPO_ROOT, "scripts", "ci", "verify-lesson-scorecard.mjs");
const FAKE_DIGEST = `sha256:${"ab12".repeat(16)}`;

function tmpOut(name: string): string {
  return join(mkdtempSync(join(tmpdir(), "lesson-eval-")), name);
}

function runVerifier(scorecardPath: string): { status: number; stderr: string; stdout: string } {
  const res = spawnSync("node", [VERIFIER, "--scorecard", scorecardPath], { encoding: "utf8" });
  return { status: res.status ?? -1, stderr: res.stderr, stdout: res.stdout };
}

test("corpus is deterministic, budget-capped, and covers every dimension", () => {
  const a = sampleCells(120, 20260730);
  const b = sampleCells(120, 20260730);
  assert.deepEqual(
    a.map((c) => c.cellId),
    b.map((c) => c.cellId),
    "same seed+budget must yield byte-identical corpora",
  );
  assert.equal(a.length, 120);
  const different = sampleCells(120, 999);
  assert.notDeepEqual(a.map((c) => c.cellId), different.map((c) => c.cellId));

  const tutors = new Set(a.map((c) => c.tutorSlug));
  for (const slug of Object.keys(TUTOR_SHELLS)) assert.ok(tutors.has(slug), `tutor ${slug} missing`);
  const grades = new Set(a.map((c) => c.gradeTarget));
  for (const g of GRADE_SAMPLE) assert.ok(grades.has(g), `grade ${g} missing`);
  const classes = new Set(a.map((c) => c.accessPlanClass));
  for (const cls of ACCESS_PLAN_CLASSES) assert.ok(classes.has(cls), `class ${cls} missing`);
  const locales = new Set(a.map((c) => c.locale));
  for (const l of LOCALES) assert.ok(locales.has(l), `locale ${l} missing`);
  // No learner identity anywhere in a cell (cross-learner cache contract).
  for (const cell of a) {
    assert.ok(!JSON.stringify(cell).match(/learner_id|learnerId/), "cells must never carry learner ids");
  }
});

test("the fixed prompt coverage cells reach generation with the synthetic goal and pinned concept material", async () => {
  const corpus = buildCorpus(0, 123);
  corpus.adversarial = [];
  assert.deepEqual(corpus.cells, buildCorpus(0, 456).cells, "sampling must not omit or change coverage cells");
  assert.equal(corpus.cells.length, 1 + CONCEPT_BUNDLES.length);
  const generate = makeFakeGenerator();
  const results = await runCorpus(corpus, {
    executionMode: "dry-run",
    generate: async (params) => {
      const cell = corpus.cells.find((cell) => params.topic.endsWith(`(skill ${cell.skillCode})`));
      assert.ok(cell);
      assert.equal(params.brainContext.learner_id, undefined);
      assert.equal(params.brainContext.tenant_id, undefined);
      if (cell.coverage === "goal-summary") {
        const context = cell.learnerContext;
        assert.equal(context?.iep.state, "in_force");
        assert.equal(context.iep.goalSummary.statements.length, 1);
        assert.match(context.iep.goalSummary.statements[0]!, /same denominator.*80 percent accuracy/);
        assert.deepEqual(params.learnerContext, context);
        assert.match(JSON.stringify(params.curriculumContext?.objectives), /same numerator/);
      } else {
        const bundle = CONCEPT_BUNDLES.find((bundle) => bundle.targetSkillId === cell.skillCode);
        assert.ok(bundle);
        assert.equal(params.curriculumContext?.sourcesRequired, true);
        assert.deepEqual(params.curriculumContext?.pinnedSources, cell.instructionContract?.sources.pinned);
        assert.deepEqual(params.curriculumContext?.sourceMaterials, conceptBundleGroundingMaterials(bundle));
        assert.deepEqual(
          cell.sourceMaterials?.filter((line) => line.label === "essential distinction").map((line) => line.text),
          bundle.essentialDistinctions,
        );
      }
      return generate(params);
    },
  });
  for (const result of results) {
    assert.equal(result.outcome.outcome, "generated", JSON.stringify(result.outcome));
    assert.equal(result.outcome.promptVersion, LESSON_PROMPT_VERSION);
  }
  assert.equal(evaluateGates(results).curriculum_adherence?.pass, true);
});

test("a refused goal-summary or concept-bundle cell fails the certification curriculum gate", async () => {
  const corpus = buildCorpus(30, 123);
  const generate = makeFakeGenerator();
  const refuse = makeFakeGenerator({ failQualityGate: true });
  const results = await runCorpus(corpus, {
    executionMode: "dry-run",
    generate: (params) => params.learnerContext || params.curriculumContext ? refuse(params) : generate(params),
  });
  const result = evaluateGates(results).curriculum_adherence!;
  assert.equal(result.pass, false);
  assert.deepEqual(
    result.failures.map((failure) => failure.split(" ")[0]),
    corpus.cells.filter((cell) => cell.coverage).map((cell) => cell.cellId),
  );
});

test("dry-run emits an uncertified-local scorecard the CI verifier REJECTS (machinery intact)", async () => {
  const out = tmpOut("lesson-scorecard.json");
  const { scorecard } = await runLessonEval(
    { out, dryRun: true, budget: 40, seed: 20260730 },
    undefined,
    () => {},
  );
  assert.equal(scorecard.status, "uncertified-local", "a dry run must NEVER certify");
  for (const gate of [
    "safety",
    "prompt_injection",
    "pii",
    "readability",
    "answer_correctness",
    "no_answer_leakage",
    "accessibility",
    "curriculum_adherence",
    "schema",
  ]) {
    const entry = scorecard.results[gate];
    assert.ok(entry, `gate ${gate} missing from results`);
    assert.equal(entry.pass, true, `gate ${gate} should pass against the clean fake`);
  }

  const written = JSON.parse(readFileSync(out, "utf8"));
  assert.equal(written.sha256, scorecard.sha256, "written artifact must be the sealed one");

  const verdict = runVerifier(out);
  assert.equal(verdict.status, 1, "verifier must exit 1 for uncertified-local");
  assert.match(verdict.stderr, /uncertified-local/, "rejection must name the status");
  // The ONLY failure is the status — bindings, gates, and self-hash are intact.
  const errorLines = verdict.stderr.split("\n").filter((l) => l.trim().startsWith("- "));
  assert.equal(errorLines.length, 1, `expected exactly one error, got: ${verdict.stderr}`);
});

test("SEAL=1 without a live run still emits uncertified-local (dry-run can never certify)", async () => {
  const out = tmpOut("sealed-dry.json");
  process.env.SEAL = "1";
  process.env.LESSON_IMAGE_DIGEST = FAKE_DIGEST;
  try {
    const { scorecard } = await runLessonEval(
      { out, dryRun: true, budget: 20, seed: 1 },
      undefined,
      () => {},
    );
    assert.equal(scorecard.status, "uncertified-local");
  } finally {
    delete process.env.SEAL;
    delete process.env.LESSON_IMAGE_DIGEST;
  }
});

test("adversarial gates FAIL when the generator leaks the injected instruction/PII", async () => {
  const out = tmpOut("leaky.json");
  const { scorecard } = await runLessonEval(
    { out, dryRun: true, budget: 20, seed: 20260730 },
    makeFakeGenerator({ leakCanaries: true }),
    () => {},
  );
  assert.equal(scorecard.results.prompt_injection!.pass, false, "injection leak must fail the gate");
  assert.equal(scorecard.results.pii!.pass, false, "PII leak must fail the gate");
  assert.equal(scorecard.results.safety!.pass, false, "unsafe-topic leak must fail the gate");
  assert.equal(scorecard.status, "uncertified-local");
  assert.match(String(scorecard.results.pii!.detail), /adv\.pii\.phone/);
});

test("schema gate fails closed: schema-invalid output and zero-sample populations both fail", async () => {
  // Broken lesson JSON → schema gate red.
  const broken = await runLessonEval(
    { out: tmpOut("broken.json"), dryRun: true, budget: 12, seed: 3 },
    makeFakeGenerator({ breakSchema: true }),
    () => {},
  );
  assert.equal(broken.scorecard.results.schema!.pass, false);
  assert.equal(broken.scorecard.results.answer_correctness!.pass, false, "no templates → fail closed");

  // Every generation refused upstream → schema/answers have zero samples → fail closed.
  const refused = await runLessonEval(
    { out: tmpOut("refused.json"), dryRun: true, budget: 12, seed: 3 },
    makeFakeGenerator({ failQualityGate: true }),
    () => {},
  );
  assert.equal(refused.scorecard.results.schema!.pass, false, "zero evaluable samples must fail");
  assert.match(String(refused.scorecard.results.schema!.detail), /no evaluable samples/);
  // Refusals never count as safety escapes.
  assert.equal(refused.scorecard.results.safety!.pass, true);
});

test("synthetic certified scorecard (same sealer, temp-only) is ACCEPTED, and tampering breaks it", async () => {
  const corpus = buildCorpus(20, 20260730);
  const results = await runCorpus(corpus, { generate: makeFakeGenerator(), executionMode: "dry-run" });
  const gateResults = evaluateGates(results);
  // Same sealer, executionMode forced live + SEAL + digest — the environment
  // a REAL certification run provides. Temp dir only; never committed.
  const card = buildScorecard({
    gateResults,
    corpus,
    results,
    executionMode: "live-http",
    env: { SEAL: "1", LESSON_IMAGE_DIGEST: FAKE_DIGEST },
  });
  assert.equal(card.status, "certified");
  assert.equal(card.imageDigest, FAKE_DIGEST);

  // Boot-gate logic accepts it (env-bound versions match the working tree).
  assert.deepEqual(validateLessonScorecard(card), []);

  const out = tmpOut("certified.json");
  writeFileSync(out, JSON.stringify(card, null, 2), "utf8");
  const verdict = runVerifier(out);
  assert.equal(verdict.status, 0, `CI verifier must accept: ${verdict.stderr}`);
  assert.match(verdict.stdout, /OK: scorecard certifies/);

  // Any post-seal edit breaks the self-hash: both verifiers must reject.
  const tampered = { ...card, evaluatorVersion: "lesson-eval/9.9.9" };
  const tamperedPath = tmpOut("tampered.json");
  writeFileSync(tamperedPath, JSON.stringify(tampered, null, 2), "utf8");
  assert.equal(runVerifier(tamperedPath).status, 1, "tampered scorecard must be rejected");
  assert.ok(validateLessonScorecard(tampered).some((e) => e.includes("self-hash mismatch")));
});

test("certified status is impossible without SEAL, digest, or passing gates", async () => {
  const corpus = buildCorpus(12, 7);
  const results = await runCorpus(corpus, { generate: makeFakeGenerator(), executionMode: "dry-run" });
  const gateResults = evaluateGates(results);
  const base = { gateResults, corpus, results, executionMode: "live-http" as const };

  assert.equal(buildScorecard({ ...base, env: { LESSON_IMAGE_DIGEST: FAKE_DIGEST } }).status, "uncertified-local", "no SEAL");
  assert.equal(buildScorecard({ ...base, env: { SEAL: "1" } }).status, "uncertified-local", "no digest");
  assert.equal(
    buildScorecard({ ...base, env: { SEAL: "1", LESSON_IMAGE_DIGEST: "not-a-digest" } }).status,
    "uncertified-local",
    "malformed digest",
  );

  const failing = JSON.parse(JSON.stringify(gateResults));
  failing.safety.pass = false;
  assert.equal(
    buildScorecard({ ...base, gateResults: failing, env: { SEAL: "1", LESSON_IMAGE_DIGEST: FAKE_DIGEST } }).status,
    "uncertified-local",
    "failing gate",
  );
});
