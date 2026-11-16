// K12-7 open item A5 — assessment-svc's baseline item mode is stated by the
// deploy config in production and staging, not inherited from the code default.
//
// assessment-svc pods mount only aivo-common-env + aivo-svc-urls
// (values-<env>.yaml envFrom) — NOT the aivo-enterprise-flags ConfigMap that
// declares AIVO_BASELINE_ITEM_MODE — so the mode resolved to
// baseline-item-mode.ts's code default and no deploy artifact said what an
// environment serves. values-<env>-assessment-svc.yaml now pins it in the
// container `env` (a map: Helm deep-merges it over values-<env>.yaml, and k8s
// `env` beats any envFrom copy), and this gate holds the pin.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  ENVIRONMENTS,
  EXPECTED_ITEM_MODE,
  FLAGS_CONFIGMAP_REL,
  ITEM_MODE_KEY,
  SERVICE,
  checkAllEnvironments,
  checkAssessmentSvcItemMode,
  configMapDataValue,
  declaresTopLevelEnvFrom,
  serviceValuesRel,
} from "../check-assessment-svc-item-mode.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const rules = (result) => result.findings.map((f) => f.rule);
const shared = (environment) => ({ file: `values-${environment}.yaml`, text: `env:\n  NODE_ENV: ${environment}\n` });
const pinned = (environment, value) => ({
  file: `values-${environment}-${SERVICE}.yaml`,
  text: `env:\n  ${ITEM_MODE_KEY}: "${value}"\n`,
});

test("the committed values pin assessment-svc to reviewed_bank in production and staging", () => {
  const results = checkAllEnvironments();
  assert.deepEqual(
    results.map((r) => r.environment),
    ENVIRONMENTS,
  );
  for (const result of results) {
    assert.deepEqual(result.findings, [], JSON.stringify(result.findings, null, 2));
    assert.equal(result.resolved, EXPECTED_ITEM_MODE);
    assert.equal(result.source, serviceValuesRel(result.environment));
  }
});

test("the committed per-service files inherit the shared envFrom (the flags ConfigMap is not mounted)", () => {
  for (const environment of ENVIRONMENTS) {
    const text = readFileSync(join(ROOT, serviceValuesRel(environment)), "utf8");
    assert.equal(declaresTopLevelEnvFrom(text), false, serviceValuesRel(environment));
    assert.ok(!/^\s*name:\s*aivo-enterprise-flags\s*$/m.test(text), `${serviceValuesRel(environment)} must not mount the flags map`);
  }
});

test("the pin is the value the flags ConfigMap declares (no behaviour change, no disagreement)", () => {
  assert.ok(existsSync(join(ROOT, FLAGS_CONFIGMAP_REL)));
  const declared = configMapDataValue(readFileSync(join(ROOT, FLAGS_CONFIGMAP_REL), "utf8"), ITEM_MODE_KEY);
  assert.equal(declared, EXPECTED_ITEM_MODE);
  for (const result of checkAllEnvironments()) assert.equal(result.declaredInConfigMap, EXPECTED_ITEM_MODE);
});

test("the code default is the pinned value, so stating it changes nothing", () => {
  const source = readFileSync(join(ROOT, "services/assessment-svc/src/services/baseline-item-mode.ts"), "utf8");
  assert.match(source, /return \{ ok: true, mode: "reviewed_bank", source: "default" \};/);
});

test("the deploy script loads values-<env>-<service>.yaml after the shared file", () => {
  const script = readFileSync(join(ROOT, "scripts/deploy/deploy-from-manifest.sh"), "utf8");
  assert.match(script, /svc_values="\$\{REPO_ROOT\}\/infra\/helm\/aivo-service\/values-\$\{ENVIRONMENT\}-\$\{name\}\.yaml"/);
  assert.match(script, /\[ -f "\$\{svc_values\}" \] && cmd\+=\(-f "\$\{svc_values\}"\)/);
});

test("an absent pin is a finding in each environment (the code default is not a deploy statement)", () => {
  for (const environment of ENVIRONMENTS) {
    const result = checkAssessmentSvcItemMode(environment, { layers: [shared(environment)], configMap: null });
    assert.deepEqual(rules(result), ["ITEM-MODE-UNPINNED"], environment);
  }
});

test("an empty-string pin is a finding (the chart drops empty env values)", () => {
  const result = checkAssessmentSvcItemMode("production", {
    layers: [shared("production"), pinned("production", "")],
    configMap: null,
  });
  assert.deepEqual(rules(result), ["ITEM-MODE-UNPINNED"]);
});

test("any mode other than reviewed_bank is a finding", () => {
  for (const mode of ["llm_preferred", "llm_required", "Reviewed_Bank_typo"]) {
    for (const environment of ENVIRONMENTS) {
      const result = checkAssessmentSvcItemMode(environment, {
        layers: [shared(environment), pinned(environment, mode)],
        configMap: null,
      });
      assert.deepEqual(rules(result), ["ITEM-MODE-NOT-REVIEWED-BANK"], `${environment} ${mode}`);
    }
  }
});

test("a shared-file value does not stand in for the per-service file", () => {
  const result = checkAssessmentSvcItemMode("staging", {
    layers: [{ file: "values-staging.yaml", text: `env:\n  ${ITEM_MODE_KEY}: "reviewed_bank"\n` }],
    requireServiceFile: true,
    configMap: null,
  });
  assert.deepEqual(rules(result), ["SERVICE-VALUES-MISSING"]);
});

test("a per-service envFrom is a finding: it would replace the shared list or mount the whole flags map", () => {
  const text = [
    "envFrom:",
    "  - secretRef:",
    "      name: aivo-common-env",
    "  - configMapRef:",
    "      name: aivo-enterprise-flags",
    "env:",
    `  ${ITEM_MODE_KEY}: "reviewed_bank"`,
    "",
  ].join("\n");
  const result = checkAssessmentSvcItemMode("production", {
    layers: [shared("production"), { file: `values-production-${SERVICE}.yaml`, text }],
    configMap: null,
  });
  assert.deepEqual(rules(result), ["SERVICE-ENVFROM-OVERRIDDEN"]);
  assert.equal(declaresTopLevelEnvFrom("env:\n  A: b\n# envFrom: commented\n  envFrom: nested\n"), false);
});

test("a ConfigMap that declares another mode than the pin is a finding (the two statements may not drift apart)", () => {
  const configMap = { file: FLAGS_CONFIGMAP_REL, text: `apiVersion: v1\nkind: ConfigMap\ndata:\n  # comment\n  ${ITEM_MODE_KEY}: "llm_preferred"\n` };
  const result = checkAssessmentSvcItemMode("production", {
    layers: [shared("production"), pinned("production", "reviewed_bank")],
    configMap,
  });
  assert.deepEqual(rules(result), ["ITEM-MODE-CONFIGMAP-DISAGREES"]);
  assert.equal(result.declaredInConfigMap, "llm_preferred");
  // A manifest that does not declare the key raises nothing.
  const silent = checkAssessmentSvcItemMode("production", {
    layers: [shared("production"), pinned("production", "reviewed_bank")],
    configMap: { file: FLAGS_CONFIGMAP_REL, text: "data:\n  OTHER: x\n" },
  });
  assert.deepEqual(rules(silent), []);
});

test("configMapDataValue reads quoted and unquoted scalars of the data map only", () => {
  const text = ["metadata:", "  name: x", "data:", '  A: "one"', "  B: two # trailing", "  C: 'three'", "other:", "  A: no"].join("\n");
  assert.equal(configMapDataValue(text, "A"), "one");
  assert.equal(configMapDataValue(text, "B"), "two");
  assert.equal(configMapDataValue(text, "C"), "three");
  assert.equal(configMapDataValue(text, "D"), undefined);
  assert.equal(configMapDataValue("metadata:\n  name: x\n", "A"), undefined);
});
