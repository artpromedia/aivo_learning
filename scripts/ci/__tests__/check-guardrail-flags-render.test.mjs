// =============================================================================
// check-guardrail-flags-render.test.mjs
// -----------------------------------------------------------------------------
// Unit tests (node:test) for the IX03 "flags reach the pods" render gate.
// Pure fixtures prove the analyzers without helm: a render that mounts the
// flags map + full base set passes; the pre-fix render (no flags map, refs
// without optional: false) and a trimmed override (base entry dropped) are
// caught; the ConfigMap flag must be valid AND on; the deploy bootstrap must
// apply the map before the helm loop. The live gate runs as
// `pnpm audit:guardrail-flags-render` (GATES in scripts/run-all-audits.mjs).
//
// Run: node --test scripts/ci/__tests__/check-guardrail-flags-render.test.mjs
// =============================================================================
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  analyzeAgenticTutorParity,
  analyzeDeployBootstrap,
  analyzeFlagsMap,
  analyzeServiceRender,
  extractValuesEnvFrom,
  FLAGS_MAP_NAME,
  GUARDRAIL_FLAG,
  SERVICES,
} from "../check-guardrail-flags-render.mjs";

const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "..",
);

const BASE_VALUES = `
image:
  tag: ""
# comment between keys
envFrom:
  - secretRef:
      name: aivo-common-env
  - configMapRef:
      name: aivo-svc-urls

replicaCount: 3
externalSecrets:
  data:
    - secretRef:
        name: not-envfrom
`;

const ref = (kind, name, optional = "false") =>
  `            - ${kind}:\n                name: ${name}\n` +
  (optional === null ? "" : `                optional: ${optional}\n`);

function render(refs, nodeEnv = "production") {
  return `apiVersion: apps/v1
kind: Deployment
spec:
  template:
    spec:
      containers:
        - name: svc
          env:
            - name: NODE_ENV
              value: "${nodeEnv}"
          envFrom:
${refs.join("")}`;
}

const BASE = extractValuesEnvFrom(BASE_VALUES);
const opts = (service, env = "production") => ({
  service,
  env,
  baseRefs: BASE,
  extras: SERVICES[service],
  source: service,
});

test("extractValuesEnvFrom reads ONLY the top-level envFrom list", () => {
  assert.deepEqual(
    BASE.map((e) => `${e.kind}:${e.name}`),
    ["secretRef:aivo-common-env", "configMapRef:aivo-svc-urls"],
  );
  assert.equal(extractValuesEnvFrom("image: {}\n"), null);
});

test("the real shared values files declare the base set the gate enforces", () => {
  for (const env of ["production", "staging"]) {
    const text = fs.readFileSync(
      path.join(ROOT, `infra/helm/aivo-service/values-${env}.yaml`),
      "utf8",
    );
    const names = extractValuesEnvFrom(text).map((e) => e.name);
    assert.ok(
      names.includes("aivo-common-env") && names.includes("aivo-svc-urls"),
      `${env}: ${names}`,
    );
  }
});

test("SERVICES pins ai-svc and tutor-svc, both requiring the flags map", () => {
  assert.deepEqual(Object.keys(SERVICES).sort(), ["ai-svc", "tutor-svc"]);
  for (const extras of Object.values(SERVICES)) {
    assert.ok(
      extras.some(
        (e) => e.kind === "configMapRef" && e.name === FLAGS_MAP_NAME,
      ),
    );
  }
  assert.ok(SERVICES["ai-svc"].some((e) => e.name === "ai-common-secrets"));
});

test("a fixed tutor-svc render (base + flags map, all optional: false) passes", () => {
  const out = analyzeServiceRender(
    render([
      ref("secretRef", "tutor-svc-external"),
      ref("secretRef", "aivo-common-env"),
      ref("configMapRef", "aivo-svc-urls"),
      ref("configMapRef", FLAGS_MAP_NAME),
    ]),
    opts("tutor-svc"),
  );
  assert.deepEqual(out, []);
});

test("a fixed ai-svc staging render passes", () => {
  const out = analyzeServiceRender(
    render(
      [
        ref("secretRef", "aivo-common-env"),
        ref("secretRef", "ai-common-secrets"),
        ref("configMapRef", "aivo-svc-urls"),
        ref("configMapRef", FLAGS_MAP_NAME),
      ],
      "staging",
    ),
    opts("ai-svc", "staging"),
  );
  assert.deepEqual(out, []);
});

test("the pre-fix render (no flags map, refs without optional) is caught", () => {
  const out = analyzeServiceRender(
    render([
      ref("secretRef", "aivo-common-env", null),
      ref("secretRef", "ai-common-secrets", null),
      ref("configMapRef", "aivo-svc-urls", null),
    ]),
    opts("ai-svc"),
  );
  const rules = out.map((f) => f.rule).sort();
  assert.deepEqual(rules, [
    "ENVFROM-OPTIONAL",
    "ENVFROM-OPTIONAL",
    "ENVFROM-OPTIONAL",
    "FLAGS-MAP-NOT-MOUNTED",
  ]);
  assert.ok(out.every((f) => f.severity === "P0"));
});

test("a trimmed override that drops a base entry is caught (Helm lists REPLACE)", () => {
  const out = analyzeServiceRender(
    render([
      ref("secretRef", "aivo-common-env"),
      ref("configMapRef", FLAGS_MAP_NAME),
    ]),
    opts("tutor-svc"),
  );
  assert.deepEqual(
    out.map((f) => f.rule),
    ["ENVFROM-BASE-DROPPED"],
  );
  assert.match(out[0].message, /aivo-svc-urls/);
});

test("the flags map mounted optional: true is caught", () => {
  const out = analyzeServiceRender(
    render([
      ref("secretRef", "aivo-common-env"),
      ref("configMapRef", "aivo-svc-urls"),
      ref("configMapRef", FLAGS_MAP_NAME, "true"),
    ]),
    opts("tutor-svc"),
  );
  assert.deepEqual(
    out.map((f) => f.rule),
    ["ENVFROM-OPTIONAL"],
  );
});

test("a render whose NODE_ENV is not prod-like leaves the boot guard unbound", () => {
  const out = analyzeServiceRender(
    render(
      [
        ref("secretRef", "aivo-common-env"),
        ref("configMapRef", "aivo-svc-urls"),
        ref("configMapRef", FLAGS_MAP_NAME),
      ],
      "development",
    ),
    opts("tutor-svc"),
  );
  assert.deepEqual(
    out.map((f) => f.rule),
    ["BOOT-GUARD-UNBOUND"],
  );
});

const MAP = (value) => `apiVersion: v1
kind: ConfigMap
metadata:
  name: ${FLAGS_MAP_NAME}
  labels:
    app.kubernetes.io/part-of: aivo-enterprise
data:
  AIVO_FEATURE_SIS_SYNC: "true"
${value === undefined ? "" : `  ${GUARDRAIL_FLAG}: "${value}"\n`}`;

test("analyzeFlagsMap: truthy passes; off / invalid / missing are each caught", () => {
  assert.deepEqual(analyzeFlagsMap(MAP("true")), []);
  assert.deepEqual(analyzeFlagsMap(MAP("1")), []);
  assert.deepEqual(
    analyzeFlagsMap(MAP("false")).map((f) => f.rule),
    ["GUARDRAIL-FLAG-OFF"],
  );
  assert.deepEqual(
    analyzeFlagsMap(MAP("maybe")).map((f) => f.rule),
    ["GUARDRAIL-FLAG-INVALID"],
  );
  assert.deepEqual(
    analyzeFlagsMap(MAP(undefined)).map((f) => f.rule),
    ["GUARDRAIL-FLAG-MISSING"],
  );
  assert.deepEqual(
    analyzeFlagsMap(
      MAP("true").replace(`name: ${FLAGS_MAP_NAME}`, "name: other-map"),
    ).map((f) => f.rule),
    ["GUARDRAIL-FLAG-MISSING"],
  );
});

test("the real enterprise flags map passes (guardrails ON)", () => {
  const text = fs.readFileSync(
    path.join(ROOT, "infra/k8s/base/enterprise/feature-flags-configmap.yaml"),
    "utf8",
  );
  assert.deepEqual(analyzeFlagsMap(text), []);
});

test("analyzeDeployBootstrap: the real deploy applies the map before the helm loop; removal is caught", () => {
  const text = fs.readFileSync(
    path.join(ROOT, "scripts/deploy/deploy-from-manifest.sh"),
    "utf8",
  );
  assert.deepEqual(analyzeDeployBootstrap(text), []);
  const stripped = text.replace(
    /kubectl apply -n "\$\{NAMESPACE\}" -f "\$\{ENTERPRISE_FLAGS_CM\}"/,
    "true",
  );
  assert.deepEqual(
    analyzeDeployBootstrap(stripped).map((f) => f.rule),
    ["FLAGS-BOOTSTRAP-MISSING"],
  );
});

test("analyzeAgenticTutorParity: tutor-svc and ai-svc match in staging/production and drift is caught", () => {
  for (const env of ["production", "staging"]) {
    const res = analyzeAgenticTutorParity(env);
    assert.deepEqual(res.findings, [], `${env}: ${JSON.stringify(res.findings)}`);
  }
  const drift = analyzeAgenticTutorParity("production", {
    flagsMapText: 'metadata:\n  name: aivo-enterprise-flags\ndata:\n  AIVO_FEATURE_TUTOR_AGENTIC_MODE: "true"\n',
    layersByService: {
      "tutor-svc": [{ file: "tutor.yaml", text: 'env:\n  TUTOR_AGENTIC_ENABLED: "1"\n  AGENT_ENABLED_TUTORS: "nova,sage"\n' }],
      "ai-svc": [{ file: "ai.yaml", text: 'env:\n  TUTOR_AGENTIC_ENABLED: "1"\n  AGENT_ENABLED_TUTORS: "nova"\n' }],
    },
  });
  assert.deepEqual(
    drift.findings.map((f) => f.rule),
    ["AGENT-ENABLED-TUTORS-DRIFT"],
  );
});

