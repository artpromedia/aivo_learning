// D11 — learning-svc's production lesson-script mode is stated by the deploy
// config, not inherited from the code default.
//
// learning-svc production pods mount only aivo-common-env + aivo-svc-urls
// (values-production.yaml envFrom) — NOT the aivo-enterprise-flags ConfigMap
// that declares AIVO_LESSON_SCRIPT_MODE — so the mode resolved to
// lesson-script-mode.ts's code default and no deploy artifact said what
// production serves. values-production-learning-svc.yaml now pins it in the
// container `env` (a map: Helm deep-merges it over values-production.yaml,
// and k8s `env` beats any envFrom copy), and this gate holds the pin.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  LESSON_MODE_KEY,
  EXPECTED_PRODUCTION_MODE,
  checkLearningSvcLessonMode,
  parseTopLevelEnv,
  resolveServiceEnv,
} from "../check-learning-svc-lesson-mode.mjs";

test("the committed production values pin learning-svc to authored_only", () => {
  const result = checkLearningSvcLessonMode();
  assert.deepEqual(result.findings, [], JSON.stringify(result.findings, null, 2));
  assert.equal(result.resolved, EXPECTED_PRODUCTION_MODE);
  assert.equal(result.source, "infra/helm/aivo-service/values-production-learning-svc.yaml");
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
  const result = checkLearningSvcLessonMode({
    layers: [
      { file: "values.yaml", text: "env:\n  NODE_ENV: production\n" },
      { file: "values-production.yaml", text: "env:\n  LOG_LEVEL: info\n" },
    ],
  });
  assert.deepEqual(
    result.findings.map((f) => f.rule),
    ["LESSON-MODE-UNPINNED"],
  );
});

test("an empty-string pin is a finding (the chart drops empty env values)", () => {
  const result = checkLearningSvcLessonMode({
    layers: [
      { file: "values-production.yaml", text: "env:\n  LOG_LEVEL: info\n" },
      { file: "values-production-learning-svc.yaml", text: `env:\n  ${LESSON_MODE_KEY}: ""\n` },
    ],
  });
  assert.deepEqual(result.findings.map((f) => f.rule), ["LESSON-MODE-UNPINNED"]);
});

test("any production mode other than authored_only is a finding", () => {
  for (const mode of ["llm_preferred", "llm_required", "Authored_Only_typo"]) {
    const result = checkLearningSvcLessonMode({
      layers: [
        { file: "values-production.yaml", text: "env:\n  LOG_LEVEL: info\n" },
        { file: "values-production-learning-svc.yaml", text: `env:\n  ${LESSON_MODE_KEY}: "${mode}"\n` },
      ],
    });
    assert.deepEqual(result.findings.map((f) => f.rule), ["LESSON-MODE-NOT-AUTHORED-ONLY"], mode);
  }
});

test("a missing per-service values file is a finding", () => {
  const result = checkLearningSvcLessonMode({
    layers: [{ file: "values-production.yaml", text: "env:\n  LOG_LEVEL: info\n" }],
    requireServiceFile: true,
  });
  assert.ok(result.findings.some((f) => f.rule === "SERVICE-VALUES-MISSING"));
});
