import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { buildPolicy, configMapEntries, FLAGS, helmEnvFrom, helmEnvMap, podSources, topLevelBlock } from "../adaptive-runtime-policy.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

const SHARED = `image:
  tag: x
envFrom:
  - secretRef:
      name: aivo-common-env
  - configMapRef:
      name: aivo-svc-urls
env:
  NODE_ENV: production
  # AIVO_COMMENTED_OUT: "true"
  AIVO_SHARED: "yes"
ingress: {}
`;
const SERVICE_ENV_ONLY = `# pins one key; envFrom is inherited
env:
  AIVO_LESSON_SCRIPT_MODE: "authored_only"
`;
const SERVICE_MOUNTS_FLAGS = `envFrom:
  - secretRef:
      name: aivo-common-env
  - configMapRef:
      name: aivo-svc-urls
  - configMapRef:
      name: aivo-enterprise-flags
`;
const CONFIGMAPS = `apiVersion: v1
kind: ConfigMap
metadata:
  name: aivo-enterprise-flags
  namespace: aivo
data:
  AIVO_A: "true"
  # AIVO_HIDDEN: "true"
  AIVO_B: reviewed_bank
---
apiVersion: v1
kind: Service
metadata:
  name: not-a-configmap
---
apiVersion: v1
kind: ConfigMap
metadata:
  name: aivo-web-flags
data:
  AIVO_A: "false"
`;

describe("reading committed deploy sources", () => {
  test("a top-level block ends at the next top-level key", () => {
    const block = topLevelBlock(SHARED, "env");
    assert.equal(block.line, 8);
    assert.deepEqual(block.body.map((b) => b.text.trim()).filter(Boolean), ["NODE_ENV: production", '# AIVO_COMMENTED_OUT: "true"', 'AIVO_SHARED: "yes"']);
    assert.equal(topLevelBlock(SHARED, "absent"), null);
  });

  test("the Helm env map ignores comments and unquotes values", () => {
    const env = helmEnvMap(SHARED);
    assert.deepEqual([...env.keys()], ["NODE_ENV", "AIVO_SHARED"]);
    assert.deepEqual(env.get("AIVO_SHARED"), { line: 11, value: "yes" });
  });

  test("envFrom lists ConfigMaps and Secrets by kind; a file that does not declare it returns null", () => {
    assert.deepEqual(helmEnvFrom(SHARED).map((r) => `${r.kind}:${r.name}`), ["secret:aivo-common-env", "configMap:aivo-svc-urls"]);
    assert.equal(helmEnvFrom(SERVICE_ENV_ONLY), null);
  });

  test("ConfigMap entries carry the ConfigMap's own name, per document", () => {
    const entries = configMapEntries(CONFIGMAPS);
    assert.deepEqual(entries.map((e) => `${e.configMap}/${e.key}=${e.value}@${e.line}`), [
      "aivo-enterprise-flags/AIVO_A=true@7",
      "aivo-enterprise-flags/AIVO_B=reviewed_bank@9",
      "aivo-web-flags/AIVO_A=false@21",
    ]);
  });

  test("a service file that only pins an env key inherits the shared envFrom; one that declares envFrom replaces it", () => {
    const files = {
      "infra/helm/aivo-service/values.yaml": "replicaCount: 1\n",
      "infra/helm/aivo-service/values-production.yaml": SHARED,
      "infra/helm/aivo-service/values-production-learning-svc.yaml": SERVICE_ENV_ONLY,
      "infra/helm/aivo-service/values-production-tutor-svc.yaml": SERVICE_MOUNTS_FLAGS,
    };
    const read = (f) => files[f] ?? null;
    const learning = podSources(read, "learning-svc", "production");
    assert.deepEqual(learning.envFrom.map((r) => r.name), ["aivo-common-env", "aivo-svc-urls"]);
    assert.equal(learning.envFromFile, "infra/helm/aivo-service/values-production.yaml");
    assert.equal(learning.env.get("AIVO_LESSON_SCRIPT_MODE").value, "authored_only");
    assert.equal(learning.env.get("NODE_ENV").value, "production");
    const tutor = podSources(read, "tutor-svc", "production");
    assert.deepEqual(tutor.envFrom.map((r) => r.name), ["aivo-common-env", "aivo-svc-urls", "aivo-enterprise-flags"]);
    const assessment = podSources(read, "assessment-svc", "production");
    assert.deepEqual(assessment.valuesFiles, ["infra/helm/aivo-service/values.yaml", "infra/helm/aivo-service/values-production.yaml"]);
    assert.deepEqual(assessment.envFrom.map((r) => r.name), ["aivo-common-env", "aivo-svc-urls"]);
  });
});

describe("the committed policy", () => {
  const policy = buildPolicy();
  const flag = (name) => policy.flags.find((f) => f.flag === name);

  test("every flag resolves for both environments and no value conflicts", () => {
    assert.equal(policy.flags.length, FLAGS.length);
    for (const f of policy.flags) {
      for (const environment of ["production", "staging"]) {
        assert.ok(["explicit", "code_default"].includes(f[environment].source), `${f.flag} ${environment}: ${f[environment].source}`);
        assert.ok(f[environment].value !== null && f[environment].value !== undefined && f[environment].value !== "", `${f.flag} ${environment} has no value`);
      }
    }
  });

  test("a flag declared only in a ConfigMap the pod does not mount is a code default, and the declaration is listed", () => {
    // assessment-svc does not mount aivo-enterprise-flags.
    for (const name of ["AIVO_FEATURE_ADAPTIVE_BASELINE_V2"]) {
      const f = flag(name);
      assert.equal(f.production.source, "code_default", name);
      assert.ok(f.declaredButNotMounted.some((u) => u.environment === "production" && u.configMap === "aivo-enterprise-flags"), name);
    }
    // learning-svc mounts it (values-<env>-learning-svc.yaml), so a flag the
    // map declares is explicit there and is no longer listed as unmounted.
    // During the time-boxed hosted-vendor test window production states the
    // switch in its Helm env, which wins over the mounted map's "false".
    const generated = flag("AIVO_FEATURE_GENERATED_LESSONS");
    assert.deepEqual(
      [generated.production.source, generated.production.via, generated.production.value],
      ["explicit", "helm_env", "true"],
    );
    assert.ok(!generated.declaredButNotMounted.some((u) => u.environment === "production" && u.configMap === "aivo-enterprise-flags"));
    const baselineMode = flag("AIVO_BASELINE_ITEM_MODE");
    assert.deepEqual([baselineMode.production.source, baselineMode.production.via, baselineMode.staging.source, baselineMode.staging.via], ["explicit", "helm_env", "explicit", "helm_env"]);
    assert.ok(policy.pods["learning-svc"].production.mounts.includes("configMap:aivo-enterprise-flags"));
    assert.ok(policy.pods["learning-svc"].staging.mounts.includes("configMap:aivo-enterprise-flags"));
    assert.ok(!policy.pods["assessment-svc"].production.mounts.includes("configMap:aivo-enterprise-flags"));
    assert.ok(policy.pods["tutor-svc"].production.mounts.includes("configMap:aivo-enterprise-flags"));
  });

  test("the lesson mode is pinned in the Helm env map in both environments", () => {
    const f = flag("AIVO_LESSON_SCRIPT_MODE");
    assert.deepEqual([f.production.value, f.production.via, f.staging.value, f.staging.via], ["llm_test_bridge", "helm_env", "llm_required", "helm_env"]);
    const staging = policy.routes.find((r) => r.route === "lesson_shell_prepare").staging;
    assert.equal(staging.contentMode, "llm_required");
    assert.match(staging.detail, /Fresh lessons require generated content and return a typed refusal when it is unavailable/);
  });

  test("the agentic tutor surface is enabled in the committed production configuration (boot still requires a sealed scorecard), and the K route's assignment has no committed caller", () => {
    const route = (name) => policy.routes.find((r) => r.route === name).production;
    assert.equal(route("tutor_agent_plan").enabled, true);
    assert.match(route("tutor_agent_plan").detail, /sealed scorecard/);
    assert.equal(route("lesson_shell_prepare").enforcement, "record");
    assert.equal(route("k_lesson_session").serviceAssignmentHasProductionCaller, false);
  });

  test("it agrees with the hand-traced flags record on source, and on value where the value is explicit", () => {
    const tracedPath = join(ROOT, "docs/adaptive-learning/k12-7-runtime-flags.json");
    if (!existsSync(tracedPath)) return;
    const traced = JSON.parse(readFileSync(tracedPath, "utf8"));
    const differences = [];
    for (const entry of traced.flags) {
      const f = flag(entry.flag);
      if (!f) { differences.push(`${entry.flag}: traced but not in the policy`); continue; }
      const got = f[entry.environment];
      if (got.source !== entry.source) differences.push(`${entry.flag} ${entry.environment}: source ${got.source} vs traced ${entry.source}`);
      else if (got.source === "explicit" && got.value !== entry.value) differences.push(`${entry.flag} ${entry.environment}: value ${got.value} vs traced ${entry.value}`);
    }
    assert.deepEqual(differences, []);
  });
});
