/**
 * B24 — generated-lesson certification harness hardening:
 *   - `--fake` is the CI lane: the deterministic fixture engine produces a
 *     scorecard that is valid against docs/quality/
 *     generated-lesson-scorecard.schema.json, UNSEALED (uncertified-local),
 *     and the independent verifier still refuses it — that refusal is the
 *     test;
 *   - a live run refuses to start when any hosted-model configuration is
 *     present, and fails when a non-self-hosted model id is observed;
 *   - the live lane's request carries `traffic_data_class: "synthetic"`;
 *   - the harness prints the sealing steps (who signs, how the seal binds
 *     to the learning-svc image digest) and never seals anything itself.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  HOSTED_MODEL_ENV_VARS,
  hostedModelConfigError,
  parseArgs,
  runLessonEval,
  sealingInstructions,
  selfHostedViolations,
} from "../cli.js";
import { EVAL_TRAFFIC_DATA_CLASS, makeLiveGenerator } from "../live-generator.js";
import type { CellRunResult } from "../runner.js";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..");
const SCHEMA = JSON.parse(
  readFileSync(join(REPO_ROOT, "docs", "quality", "generated-lesson-scorecard.schema.json"), "utf8"),
);
const VERIFIER = join(REPO_ROOT, "scripts", "ci", "verify-lesson-scorecard.mjs");

function tmpOut(name: string): string {
  return join(mkdtempSync(join(tmpdir(), "lesson-eval-b24-")), name);
}

/**
 * Explicit check of every constraint the schema document states for the
 * fields the harness emits (no schema library — the repo adds no deps).
 */
function schemaErrors(card: Record<string, unknown>): string[] {
  const errors: string[] = [];
  for (const field of SCHEMA.required as string[]) {
    if (!(field in card)) errors.push(`missing required: ${field}`);
  }
  if (card.schemaVersion !== SCHEMA.properties.schemaVersion.const) errors.push("schemaVersion");
  if (!(SCHEMA.properties.status.enum as string[]).includes(card.status as string)) {
    errors.push("status enum");
  }
  for (const field of ["boundModelPolicy", "promptVersion", "lessonSchemaVersion", "evaluatorVersion"]) {
    if (typeof card[field] !== "string" || (card[field] as string).length === 0) errors.push(field);
  }
  if (!new RegExp(SCHEMA.properties.imageDigest.pattern).test(String(card.imageDigest))) {
    errors.push("imageDigest pattern");
  }
  if (!new RegExp(SCHEMA.properties.sha256.pattern).test(String(card.sha256))) {
    errors.push("sha256 pattern");
  }
  if (Number.isNaN(Date.parse(String(card.sealedAt)))) errors.push("sealedAt date-time");
  const results = card.results as Record<string, Record<string, unknown>> | undefined;
  if (!results || typeof results !== "object") {
    errors.push("results object");
  } else {
    for (const gate of SCHEMA.properties.results.required as string[]) {
      const entry = results[gate];
      if (!entry) errors.push(`results.${gate} missing`);
      else if (typeof entry.pass !== "boolean") errors.push(`results.${gate}.pass boolean`);
    }
  }
  return errors;
}

test("--fake is the deterministic fixture lane (alias of --dry-run)", () => {
  assert.equal(parseArgs(["--fake"]).dryRun, true);
  assert.equal(parseArgs(["--dry-run"]).dryRun, true);
  assert.equal(parseArgs([]).dryRun, false);
});

test("--fake produces a schema-valid UNSEALED scorecard that the verifier refuses", async () => {
  const out = tmpOut("fake-scorecard.json");
  const { scorecard } = await runLessonEval(
    parseArgs(["--fake", "--out", out, "--budget", "30"]),
    undefined,
    () => {},
  );
  assert.equal(scorecard.status, "uncertified-local", "the fake lane must never seal");
  assert.deepEqual(schemaErrors(scorecard as Record<string, unknown>), [], "schema-valid");

  const written = JSON.parse(readFileSync(out, "utf8"));
  assert.deepEqual(schemaErrors(written), []);

  // The refusal IS the test: an unsealed scorecard certifies nothing.
  const verdict = spawnSync("node", [VERIFIER, "--scorecard", out], { encoding: "utf8" });
  assert.equal(verdict.status, 1, "verifier must refuse the unsealed scorecard");
  assert.match(verdict.stderr, /uncertified-local/);
});

test("the harness prints the sealing steps and performs none of them", async () => {
  const lines: string[] = [];
  const out = tmpOut("instructions.json");
  await runLessonEval(parseArgs(["--fake", "--out", out, "--budget", "12"]), undefined, (m) =>
    lines.push(m),
  );
  const printed = lines.join("\n");
  assert.match(printed, /UNSEALED/);
  assert.match(printed, /SEAL=1 LESSON_IMAGE_DIGEST=sha256:<digest>/);
  assert.match(printed, /lesson:eval:verify/);
  assert.match(printed, /D-24 reviewers \(security, legal, educational, release/);
  assert.match(printed, /LESSON_SCORECARD_PATH/);
  assert.match(printed, /fresh sealed run/);
  // And the one source of those lines is reusable for the CLI entrypoint.
  assert.ok(sealingInstructions(out).length >= 5);
});

test("hosted-model configuration disqualifies a live run (fail closed)", () => {
  assert.equal(hostedModelConfigError({}), null);
  assert.equal(hostedModelConfigError({ AIVO_INFERENCE_MODE: "self_hosted_only" }), null);
  for (const name of HOSTED_MODEL_ENV_VARS) {
    const error = hostedModelConfigError({ [name]: "sk-xxx" });
    assert.ok(error && error.includes(name), `${name} must disqualify the run`);
  }
  const hybrid = hostedModelConfigError({ AIVO_INFERENCE_MODE: "hybrid" });
  assert.ok(hybrid && hybrid.includes("AIVO_INFERENCE_MODE=hybrid"));
});

test("an observed non-self-hosted model fails the live run", () => {
  const result = (model: string | null): CellRunResult =>
    ({
      cell: { cellId: "x" },
      outcome: { outcome: "failed", reason: "schema_invalid" },
      captured: model
        ? { content: "", model, promptTokens: 0, completionTokens: 0, qualityScore: 0, qualityGatePassed: false, qualityGateLog: {} }
        : null,
    }) as unknown as CellRunResult;
  assert.deepEqual(selfHostedViolations([result("aivo-tutor"), result(null)]), []);
  assert.deepEqual(
    selfHostedViolations([result("aivo-tutor"), result("claude-haiku-4-5"), result("gemini-pro")]),
    ["claude-haiku-4-5", "gemini-pro"],
  );
});

test("the live lane sends synthetic traffic with the lesson grounding and learner context intact", async () => {
  const bodies: Record<string, unknown>[] = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (_url: unknown, init?: { body?: string }) => {
    bodies.push(JSON.parse(init?.body ?? "{}"));
    return {
      ok: true,
      json: async () => ({
        content: "{}",
        model: "aivo-tutor",
        prompt_tokens: 1,
        completion_tokens: 1,
        quality_score: 1,
        quality_gate_passed: false,
        quality_gate_log: {},
      }),
    };
  }) as unknown as typeof fetch;
  const curriculumContext = {
    sourcesRequired: true,
    sourceMaterials: [{ sourceId: "synthetic-source", label: "essential distinction", text: "Matter cycles." }],
  };
  const learnerContext = { version: "generation-learner-context/2" };
  try {
    const generate = makeLiveGenerator({ AI_SVC_URL: "http://ai.test", INTERNAL_AI_TOKEN: "t" });
    await generate({
      subject: "Mathematics",
      topic: "Comparing fractions",
      gradeTarget: "3",
      deliveryLevel: "3",
      functioningLevel: "STANDARD",
      brainContext: {},
      contentType: "LESSON_SHELL",
      curriculumContext,
      learnerContext,
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
  assert.equal(bodies.length, 1);
  assert.equal(bodies[0]!.traffic_data_class, EVAL_TRAFFIC_DATA_CLASS);
  assert.equal(bodies[0]!.content_type, "LESSON_SHELL");
  assert.equal(bodies[0]!.grade_target, "3");
  assert.deepEqual(bodies[0]!.curriculum_context, curriculumContext);
  assert.deepEqual(bodies[0]!.learner_context, learnerContext);
  // The production client's own request fields all ride along unchanged.
  for (const field of ["subject", "topic", "delivery_level", "functioning_level", "brain_context"]) {
    assert.ok(field in bodies[0]!, `missing production request field ${field}`);
  }
});

test("the live lane refuses to build without its endpoints", () => {
  assert.throws(() => makeLiveGenerator({}), /AI_SVC_URL and INTERNAL_AI_TOKEN/);
});
