// D11 — learning-svc's lesson-script mode is stated by the deploy config, not
// inherited from the code default. C10 — and it may be exactly one of two
// values in staging and production:
//
//   authored_only  the current pin, reported as PENDING CERTIFICATION
//                  (target llm_required) — never as a steady state;
//   llm_required   the target: accepted only when the SAME values file wires
//                  the sealed-scorecard inputs the boot gate needs and states
//                  the kill switch.
//
// llm_preferred (authored fallback) is rejected for both environments.
//
// values-<env>-learning-svc.yaml pins the mode in the container `env` (a map:
// Helm deep-merges it over values-<env>.yaml, and k8s `env` beats any envFrom
// copy), and this gate holds the pin.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ALLOWED_MODES,
  ENVIRONMENTS,
  LESSON_MODE_KEY,
  PENDING_CERTIFICATION_MODE,
  TARGET_MODE,
  checkAllEnvironments,
  checkLearningSvcLessonMode,
  describeResult,
  parseTopLevelEnv,
  parseTopLevelMap,
  resolveServiceEnv,
  serviceValuesRel,
} from "../check-learning-svc-lesson-mode.mjs";

const rules = (result) => result.findings.map((f) => f.rule);

/** A per-service file that pins `mode`, with optional extra env lines and a trailing block. */
function serviceLayer(environment, mode, { env = [], tail = [] } = {}) {
  return {
    file: `values-${environment}-learning-svc.yaml`,
    text: ["env:", `  ${LESSON_MODE_KEY}: "${mode}"`, ...env, ...tail, ""].join("\n"),
  };
}
const sharedLayer = (environment) => ({ file: `values-${environment}.yaml`, text: "env:\n  LOG_LEVEL: info\n" });
const WIRED = ["lessonScorecard:", "  enabled: true", "  secretName: lesson-eval-scorecard"];
const FLAG_ON = ['  AIVO_FEATURE_GENERATED_LESSONS: "true"'];

test("the committed staging values pin llm_test_bridge (INFRA-0/T0) and production pins authored_only (unchanged)", () => {
  const results = checkAllEnvironments();
  assert.deepEqual(results.map((r) => r.environment), ["staging", "production"]);
  assert.deepEqual(ENVIRONMENTS, ["staging", "production"]);
  const [staging, production] = results;

  assert.deepEqual(staging.findings, [], JSON.stringify(staging.findings, null, 2));
  assert.equal(staging.resolved, "llm_test_bridge");
  assert.equal(staging.source, serviceValuesRel("staging"));
  assert.equal(staging.status, "test_bridge");
  assert.match(describeResult(staging), /TEST BRIDGE/);

  assert.deepEqual(production.findings, [], JSON.stringify(production.findings, null, 2));
  assert.equal(production.resolved, PENDING_CERTIFICATION_MODE);
  assert.equal(production.source, serviceValuesRel("production"));
  assert.equal(production.status, "pending_certification");
  assert.equal(production.target, "llm_required");
  const prodLine = describeResult(production);
  assert.match(prodLine, /PENDING CERTIFICATION/);
  assert.match(prodLine, /target llm_required/);
});

test("exactly three deployable values are allowed (authored_only, llm_test_bridge, llm_required)", () => {
  assert.deepEqual(ALLOWED_MODES, ["authored_only", "llm_test_bridge", "llm_required"]);
  assert.equal(TARGET_MODE, "llm_required");
});

test("parseTopLevelEnv reads quoted/unquoted scalars and ignores comments + nested keys", () => {
  const env = parseTopLevelEnv(
    [
      "image:",
      "  tag: x",
      "env:",
      "  # comment",
      '  A: "one"',
      "  B: two # trailing",
      "  C: 'three'",
      '  D: ""',
      "  nested:",
      "    E: ignored",
      "resources:",
      "  F: no",
    ].join("\n"),
  );
  assert.deepEqual(env, { A: "one", B: "two", C: "three", D: "" });
  assert.equal(parseTopLevelEnv("image:\n  tag: x\n"), null);
  assert.deepEqual(parseTopLevelMap("lessonScorecard:\n  # why\n  enabled: true\n  secretName: s\nenv:\n  A: b\n", "lessonScorecard"), {
    enabled: "true",
    secretName: "s",
  });
  assert.equal(parseTopLevelMap("env:\n  A: b\n", "lessonScorecard"), null);
});

test("resolution layers chart → env → service file, later files winning", () => {
  const layers = [
    { file: "values.yaml", text: "env:\n  NODE_ENV: production\n" },
    { file: "values-production.yaml", text: `env:\n  ${LESSON_MODE_KEY}: "llm_preferred"\n` },
    { file: "values-production-learning-svc.yaml", text: `env:\n  ${LESSON_MODE_KEY}: "authored_only"\n` },
  ];
  const r = resolveServiceEnv(layers, LESSON_MODE_KEY);
  assert.equal(r.value, "authored_only");
  assert.equal(r.source, "values-production-learning-svc.yaml");
});

test("an absent pin is a finding (the code default is not a deploy statement)", () => {
  for (const environment of ENVIRONMENTS) {
    const result = checkLearningSvcLessonMode({
      environment,
      layers: [{ file: "values.yaml", text: `env:\n  NODE_ENV: ${environment}\n` }, sharedLayer(environment)],
    });
    assert.deepEqual(rules(result), ["LESSON-MODE-UNPINNED"], environment);
    assert.equal(result.status, "rejected");
  }
});

test("an empty-string pin is a finding (the chart drops empty env values)", () => {
  const result = checkLearningSvcLessonMode({
    layers: [sharedLayer("production"), serviceLayer("production", "")],
  });
  assert.deepEqual(rules(result), ["LESSON-MODE-UNPINNED"]);
});

test("llm_preferred is rejected for staging and production — wired or not", () => {
  for (const environment of ENVIRONMENTS) {
    for (const extras of [{}, { env: FLAG_ON, tail: WIRED }]) {
      const result = checkLearningSvcLessonMode({
        environment,
        layers: [sharedLayer(environment), serviceLayer(environment, "llm_preferred", extras)],
      });
      assert.deepEqual(rules(result), ["LESSON-MODE-AUTHORED-FALLBACK"], environment);
      assert.equal(result.status, "rejected");
      assert.match(result.findings[0].message, /not a deployable learner mode/);
    }
    // It is rejected wherever it resolves from, including the shared file.
    const fromShared = checkLearningSvcLessonMode({
      environment,
      layers: [{ file: `values-${environment}.yaml`, text: `env:\n  ${LESSON_MODE_KEY}: "llm_preferred"\n` }],
    });
    assert.deepEqual(rules(fromShared), ["LESSON-MODE-AUTHORED-FALLBACK"]);
  }
});

test("any value outside the two is a finding", () => {
  for (const mode of ["Authored_Only_typo", "llm", "reviewed_bank", "LLM_REQUIRED"]) {
    const result = checkLearningSvcLessonMode({
      layers: [sharedLayer("production"), serviceLayer("production", mode)],
    });
    assert.deepEqual(rules(result), ["LESSON-MODE-INVALID"], mode);
  }
});

test("llm_required without the sealed-scorecard wiring in the same file is a finding (the pods would refuse to boot)", () => {
  for (const environment of ENVIRONMENTS) {
    // Bare flip: no block, no stated kill switch.
    const bare = checkLearningSvcLessonMode({
      environment,
      layers: [sharedLayer(environment), serviceLayer(environment, "llm_required")],
    });
    assert.deepEqual(rules(bare), ["LESSON-MODE-SCORECARD-UNWIRED", "LESSON-MODE-KILL-SWITCH-UNSTATED"], environment);
    assert.equal(bare.status, "rejected");

    // Block present but disabled, or enabled with no Secret name.
    for (const tail of [
      ["lessonScorecard:", "  enabled: false", "  secretName: lesson-eval-scorecard"],
      ["lessonScorecard:", "  enabled: true", '  secretName: ""'],
      ["lessonScorecard:", "  enabled: true"],
    ]) {
      const result = checkLearningSvcLessonMode({
        environment,
        layers: [sharedLayer(environment), serviceLayer(environment, "llm_required", { env: FLAG_ON, tail })],
      });
      assert.deepEqual(rules(result), ["LESSON-MODE-SCORECARD-UNWIRED"], tail.join("|"));
    }

    // The wiring must be in the file that pins the mode — not another layer.
    const wiredElsewhere = checkLearningSvcLessonMode({
      environment,
      layers: [
        { file: `values-${environment}.yaml`, text: ["env:", "  LOG_LEVEL: info", ...WIRED, ""].join("\n") },
        serviceLayer(environment, "llm_required", { env: FLAG_ON }),
      ],
    });
    assert.deepEqual(rules(wiredElsewhere), ["LESSON-MODE-SCORECARD-UNWIRED"]);
  }
});

test("llm_required with a hand-set scorecard path or image digest is a finding (a literal digest goes stale)", () => {
  const result = checkLearningSvcLessonMode({
    layers: [
      sharedLayer("production"),
      serviceLayer("production", "llm_required", {
        env: [...FLAG_ON, `  LESSON_IMAGE_DIGEST: "sha256:${"a".repeat(64)}"`, '  LESSON_SCORECARD_PATH: "/tmp/card.json"'],
        tail: WIRED,
      }),
    ],
  });
  assert.deepEqual(rules(result), ["LESSON-MODE-SCORECARD-HANDSET"]);
  // Hand-set variables are not a substitute for the chart wiring either.
  const noBlock = checkLearningSvcLessonMode({
    layers: [
      sharedLayer("production"),
      serviceLayer("production", "llm_required", {
        env: [...FLAG_ON, `  LESSON_IMAGE_DIGEST: "sha256:${"a".repeat(64)}"`, '  LESSON_SCORECARD_PATH: "/tmp/card.json"'],
      }),
    ],
  });
  assert.deepEqual(rules(noBlock), ["LESSON-MODE-SCORECARD-UNWIRED", "LESSON-MODE-SCORECARD-HANDSET"]);
});

test("llm_required must state the kill switch in the same file (the ConfigMap's false would silently pause it)", () => {
  const unstated = checkLearningSvcLessonMode({
    environment: "staging",
    layers: [
      // Stated only in the shared file: not enough — the pin file must say it.
      { file: "values-staging.yaml", text: 'env:\n  AIVO_FEATURE_GENERATED_LESSONS: "true"\n' },
      serviceLayer("staging", "llm_required", { tail: WIRED }),
    ],
  });
  assert.deepEqual(rules(unstated), ["LESSON-MODE-KILL-SWITCH-UNSTATED"]);
});

test("llm_required with the wiring and a stated kill switch is accepted — serving, or deployed paused", () => {
  for (const environment of ENVIRONMENTS) {
    const serving = checkLearningSvcLessonMode({
      environment,
      layers: [sharedLayer(environment), serviceLayer(environment, "llm_required", { env: FLAG_ON, tail: WIRED })],
    });
    assert.deepEqual(serving.findings, [], JSON.stringify(serving.findings));
    assert.equal(serving.status, "generated_required");
    assert.match(describeResult(serving), /generated-only; boot requires the sealed scorecard/);

    for (const env of [
      ['  AIVO_FEATURE_GENERATED_LESSONS: "false"'],
      [...FLAG_ON, '  AIVO_KILL_GENERATED_LESSONS: "true"'],
    ]) {
      const paused = checkLearningSvcLessonMode({
        environment,
        layers: [sharedLayer(environment), serviceLayer(environment, "llm_required", { env, tail: WIRED })],
      });
      assert.deepEqual(paused.findings, []);
      assert.equal(paused.status, "generated_paused");
      assert.match(describeResult(paused), /PAUSED/);
    }
  }
});

test("a missing per-service values file is a finding", () => {
  for (const environment of ENVIRONMENTS) {
    const result = checkLearningSvcLessonMode({
      environment,
      layers: [sharedLayer(environment)],
      requireServiceFile: true,
    });
    assert.ok(result.findings.some((f) => f.rule === "SERVICE-VALUES-MISSING"), environment);
    assert.equal(result.status, "rejected");
  }
});
