// =============================================================================
// check-secret-scoping.test.mjs
// -----------------------------------------------------------------------------
// Unit tests (node:test) for the SEC-2 secret-scoping gate. Pure fixtures, no
// helm: the lexers and the reference trace (symbol-level through workspace
// packages, module-level through Python path dependencies), the delivery
// model (rendered ExternalSecret + namespace ExternalSecrets + Vault layout)
// and the rules. The live gate and its planted-violation self-test run in CI
// as `pnpm ci:secret-scoping:selftest && pnpm ci:secret-scoping`.
//
// Run: node --test scripts/ci/__tests__/check-secret-scoping.test.mjs
// =============================================================================
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  ReferenceTracer,
  ROOT,
  SIGNING_KEY,
  deliveriesOf,
  envPatternsOf,
  envRefsOf,
  evaluate,
  externalSecretTargets,
  lexPy,
  lexTs,
  loadSeededServiceKeys,
  loadVaultLayout,
  parseTsModule,
  secretUniverse,
  sharedDataKeys,
  traceHelmServices,
  unseededFindings,
  verifyOnlyKeyModeSupported,
} from "../check-secret-scoping.mjs";

const rules = (findings) => findings.map((f) => `${f.subject}:${f.rule}`).sort();

/* ------------------------------------------------------------------------ */
/* Lexing + per-file references                                              */
/* ------------------------------------------------------------------------ */

test("lexTs blanks comments, keeps strings, survives regex literals and templates", () => {
  const src = [
    'const a = process.env.REAL_ONE; // process.env.IN_LINE_COMMENT',
    "/* process.env.IN_BLOCK_COMMENT */",
    'const url = "http://x//y"; const re = /"[^"]*"/g;',
    "const t = `${process.env.IN_TEMPLATE_EXPR}`;",
    'const k = "KEY_FROM_CONST"; read(process.env[k]);',
  ].join("\n");
  const lexed = lexTs(src);
  const refs = envRefsOf(lexed, "ts");
  assert.ok(refs.has("REAL_ONE"));
  assert.ok(refs.has("IN_TEMPLATE_EXPR"), "template ${} expressions are code");
  assert.ok(refs.has("KEY_FROM_CONST"), "a literal that is exactly an env name counts");
  assert.ok(!refs.has("IN_LINE_COMMENT"));
  assert.ok(!refs.has("IN_BLOCK_COMMENT"));
  assert.ok(lexed.literals.includes("http://x//y"), "a // inside a string is not a comment");
});

test("envRefsOf (ts) reads env.X, bracket access and destructured process.env", () => {
  const refs = envRefsOf(
    lexTs('const { ALPHA_KEY, BETA_KEY: b = "d" } = process.env;\nconst c = env.GAMMA_KEY ?? process.env["DELTA_KEY"];'),
    "ts",
  );
  for (const k of ["ALPHA_KEY", "BETA_KEY", "GAMMA_KEY", "DELTA_KEY"]) assert.ok(refs.has(k), k);
});

test("lexPy: comments are blanked, docstrings are not names, os.environ / getenv literals are", () => {
  const src = [
    '"""Module mentions SHOULD_NOT_COUNT in prose."""',
    "import os  # os.environ['COMMENTED_OUT']",
    'A = os.environ["PY_REQUIRED"]',
    "B = os.getenv('PY_OPTIONAL', '')",
    'C = f"{os.environ.get(\'PY_IN_FSTRING\')}"',
  ].join("\n");
  const refs = envRefsOf(lexPy(src), "py");
  assert.ok(refs.has("PY_REQUIRED"));
  assert.ok(refs.has("PY_OPTIONAL"));
  assert.ok(!refs.has("SHOULD_NOT_COUNT"));
  assert.ok(!refs.has("COMMENTED_OUT"));
});

test("envPatternsOf recognises runtime-built env names but not over-broad prefixes", () => {
  const py = envPatternsOf(lexPy('t = os.environ.get("AIVO_MODEL_RUNTIME_" + _id(m) + "_TOKEN")\nu = f"AIVO_MODEL_RUNTIME_{x}_URL"\nv = "AIVO_" + x'), "py");
  assert.ok([...py].some((p) => new RegExp(p).test("AIVO_MODEL_RUNTIME_AIVO_TUTOR_TOKEN")));
  assert.ok([...py].some((p) => new RegExp(p).test("AIVO_MODEL_RUNTIME_AIVO_TUTOR_URL")));
  assert.ok(![...py].some((p) => new RegExp(p).test("AIVO_ANYTHING")), '"AIVO_" + x is not evidence');
  const ts = envPatternsOf(lexTs("const k = process.env[`SERVICE_TOKEN_KEY_${svc}_V1`];"), "ts");
  assert.ok([...ts].some((p) => new RegExp(p).test("SERVICE_TOKEN_KEY_TUTOR_V1")));
});

test("parseTsModule: named, namespace-by-member, dynamic destructure, typeof import, type-only exports", () => {
  const code = lexTs(
    [
      'import { a, b as c } from "@x/p";',
      'import type { T } from "@x/types";',
      'import * as ns from "@x/ns"; ns.one(); ns.two;',
      'const { dyn } = await import("@x/dyn");',
      'type Db = ReturnType<typeof import("@x/typeonly").createDb>;',
      'export * from "./star.js";',
      'export { r1, r2 as r3 } from "./named.js";',
      "export interface Shape { x: number }",
      "export function f() {}",
    ].join("\n"),
  ).code;
  const m = parseTsModule(code);
  const bySpec = Object.fromEntries(m.imports.map((i) => [i.spec, i]));
  assert.deepEqual(bySpec["@x/p"].names.sort(), ["a", "b"]);
  assert.equal(bySpec["@x/types"], undefined, "type-only imports run nothing");
  assert.deepEqual(bySpec["@x/ns"].names.sort(), ["one", "two"]);
  assert.equal(bySpec["@x/ns"].star, false);
  assert.deepEqual(bySpec["@x/dyn"].names, ["dyn"]);
  assert.equal(bySpec["@x/typeonly"], undefined, "typeof import() is a type position");
  assert.ok(m.reExports.some((r) => r.spec === "./star.js" && r.star));
  assert.equal(m.reExports.find((r) => r.spec === "./named.js").names.get("r3"), "r2");
  assert.ok(m.localExports.has("f"));
  assert.ok(m.localTypes.has("Shape"));
});

/* ------------------------------------------------------------------------ */
/* Reference trace on a fixture workspace                                    */
/* ------------------------------------------------------------------------ */

function fixtureWorkspace() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "secret-scoping-ws-"));
  const w = (rel, text) => {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), text);
  };
  w("packages/sec/package.json", JSON.stringify({ name: "@fx/sec", exports: { ".": "./dist/index.js" } }));
  w("packages/sec/src/index.ts", 'export * from "./mfa.js";\nexport * from "./jwt.js";\nexport { getSecrets } from "./vault.js";\n');
  w("packages/sec/src/mfa.ts", 'const ENV_KEY = "FX_MFA_KEY";\nexport function encryptSecret() { return process.env[ENV_KEY]; }\n');
  w("packages/sec/src/jwt.ts", 'import { helper } from "./helper.js";\nexport interface Claims { sub: string }\nexport function verify() { return helper() ?? process.env.FX_JWT_PUBLIC; }\n');
  w("packages/sec/src/helper.ts", "export function helper() { return process.env.FX_HELPER_SECRET; }\n");
  w("packages/sec/src/vault.ts", 'import { SecretsManager } from "@aws-sdk/client-secrets-manager";\nexport function getSecrets() { return new SecretsManager(); }\n');
  w("services/svc-one/package.json", JSON.stringify({ name: "@fx/svc-one", dependencies: { "@fx/sec": "workspace:*" } }));
  w("services/svc-one/src/index.ts", 'import { verify, Claims } from "@fx/sec";\nconst db = process.env.FX_DB_URL;\n');
  w("services/svc-two/package.json", JSON.stringify({ name: "@fx/svc-two", dependencies: { "@fx/sec": "workspace:*" } }));
  w("services/svc-two/src/index.ts", 'import * as sec from "@fx/sec";\nsec.encryptSecret();\n');
  w("services/svc-three/package.json", JSON.stringify({ name: "@fx/svc-three", dependencies: { "@fx/sec": "workspace:*" } }));
  w("services/svc-three/src/index.ts", 'export async function go() { const { getSecrets } = await import("@fx/sec"); return getSecrets(); }\n');
  w("services/svc-three/src/index.test.ts", "process.env.FX_ONLY_IN_TESTS;\n");
  w("services/py-svc/requirements.txt", "fastapi\n./lib\n");
  w("services/py-svc/src/py_svc/main.py", 'import os\nimport boto3\nfrom localpkg.used import thing\nX = os.environ["FX_PY_OWN"]\n');
  w("lib/src/localpkg/__init__.py", "");
  w("lib/src/localpkg/used.py", 'import os\nthing = os.getenv("FX_LIB_USED")\n');
  w("lib/src/localpkg/unused.py", 'import os\nother = os.getenv("FX_LIB_UNUSED")\n');
  return dir;
}

test("ReferenceTracer follows named imports to their defining file only", () => {
  const dir = fixtureWorkspace();
  try {
    const tr = new ReferenceTracer(dir);
    const one = tr.traceService(path.join(dir, "services/svc-one"));
    assert.equal(one.lang, "ts");
    assert.ok(one.refs.has("FX_DB_URL"));
    assert.ok(one.refs.has("FX_JWT_PUBLIC"), "verify() lives in jwt.ts");
    assert.ok(one.refs.has("FX_HELPER_SECRET"), "jwt.ts imports helper.ts");
    assert.ok(!one.refs.has("FX_MFA_KEY"), "importing verify() must not make svc-one an MFA reader");
    assert.ok(!one.refs.has("AWS_ACCESS_KEY_ID"), "vault.ts is not used by svc-one");
    assert.ok(one.workspaceDeps.has("@fx/sec"));
    const two = tr.traceService(path.join(dir, "services/svc-two"));
    assert.ok(two.refs.has("FX_MFA_KEY"), "namespace import resolved by member: sec.encryptSecret");
    assert.ok(!two.refs.has("FX_JWT_PUBLIC"));
    const three = tr.traceService(path.join(dir, "services/svc-three"));
    assert.ok(three.refs.has("AWS_ACCESS_KEY_ID"), "@aws-sdk import = SDK default credential chain");
    assert.ok(!three.refs.has("FX_ONLY_IN_TESTS"), "test files are not runtime code");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("ReferenceTracer traces Python path dependencies module by module", () => {
  const dir = fixtureWorkspace();
  try {
    const py = new ReferenceTracer(dir).traceService(path.join(dir, "services/py-svc"));
    assert.equal(py.lang, "py");
    assert.ok(py.refs.has("FX_PY_OWN"));
    assert.ok(py.refs.has("FX_LIB_USED"));
    assert.ok(!py.refs.has("FX_LIB_UNUSED"), "a module the service never imports does not count");
    assert.ok(py.refs.has("AWS_SECRET_ACCESS_KEY"), "boto3 = default credential chain");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

/* ------------------------------------------------------------------------ */
/* Delivery model                                                            */
/* ------------------------------------------------------------------------ */

const LAYOUT = new Map([
  ["platform", new Set(["DATABASE_URL", "REDIS_URL"])],
  ["identity", new Set(["JWT_PRIVATE_KEY", "JWT_PUBLIC_KEY", "COOKIE_SECRET"])],
  ["comms", new Set(["POSTMARK_API_TOKEN", "TWILIO_AUTH_TOKEN"])],
  ["service-keys/*", new Set(["SERVICE_SIGNING_KEY", "SERVICE_PUBLIC_KEY"])],
]);

const externalSecret = (target, data, dataFrom = []) => ({
  kind: "ExternalSecret",
  metadata: { name: target },
  spec: {
    target: { name: target },
    data: data.map(([secretKey, key, property = secretKey]) => ({ secretKey, remoteRef: { key, property } })),
    dataFrom: dataFrom.map((key) => ({ extract: { key } })),
  },
});
const deployment = (name, envFrom, env = []) => ({
  kind: "Deployment",
  metadata: { name },
  spec: { template: { spec: { containers: [{ name, envFrom, env }] } } },
});

test("deliveriesOf resolves envFrom + secretKeyRef through rendered and namespace ExternalSecrets and the layout", () => {
  const docs = [
    externalSecret("svc-external", [["DATABASE_URL", "aivo-prod/platform"]], ["aivo-prod/comms"]),
    deployment(
      "svc",
      [{ secretRef: { name: "svc-external" } }, { secretRef: { name: "ns-shared" } }, { configMapRef: { name: "urls" } }],
      [{ name: "PINNED", valueFrom: { secretKeyRef: { name: "ns-shared", key: "COOKIE_SECRET" } } }],
    ),
  ];
  const namespaceTargets = externalSecretTargets([externalSecret("ns-shared", [["COOKIE_SECRET", "aivo-prod/identity"]])], "ns");
  const [pod] = deliveriesOf(docs, { namespaceTargets, layout: LAYOUT, env: "production", origin: "t" });
  assert.deepEqual([...pod.keys.keys()].sort(), ["COOKIE_SECRET", "DATABASE_URL", "PINNED", "POSTMARK_API_TOKEN", "TWILIO_AUTH_TOKEN"]);
  assert.deepEqual(pod.findings, []);
});

test("deliveriesOf fails closed on unknown Secrets, unknown Vault docs and the other env's prefix", () => {
  const docs = [
    externalSecret("svc-external", [["DATABASE_URL", "aivo-staging/platform"]], ["aivo-prod/not-in-layout"]),
    deployment("svc", [{ secretRef: { name: "svc-external" } }, { secretRef: { name: "hand-made" } }]),
  ];
  const [pod] = deliveriesOf(docs, { namespaceTargets: new Map(), layout: LAYOUT, env: "production", origin: "t" });
  assert.deepEqual(pod.findings.map((f) => f.rule).sort(), ["SCOPE-ENV-PREFIX", "SCOPE-UNKNOWN-VAULT-DOC", "SCOPE-UNMODELLED-SOURCE"]);
});

/* ------------------------------------------------------------------------ */
/* Rules                                                                      */
/* ------------------------------------------------------------------------ */

const svc = (name, refs, delivered, deps = []) => ({
  name,
  refs: new Map(refs.map((r) => [r, new Set(["fixture"])])),
  patterns: new Map(),
  workspaceDeps: new Set(deps),
  delivered: new Map(delivered.map((d) => [d, ["fixture source"]])),
});
const UNIVERSE = secretUniverse(LAYOUT);
const NO_POLICY = { withheld: {}, temporaryExceptions: [], pendingReferences: [] };

test("FAILS when a service receives a secret its code never references (the pre-split shape)", () => {
  const fleetWide = ["DATABASE_URL", "REDIS_URL", "COOKIE_SECRET", "POSTMARK_API_TOKEN"];
  const findings = evaluate({
    env: "production",
    services: [svc("i18n-svc", ["DATABASE_URL"], fleetWide), svc("comms-svc", ["DATABASE_URL", "POSTMARK_API_TOKEN"], fleetWide)],
    universe: UNIVERSE,
    policy: NO_POLICY,
  });
  assert.deepEqual(rules(findings), [
    "comms-svc:SCOPE-UNREFERENCED",
    "comms-svc:SCOPE-UNREFERENCED",
    "i18n-svc:SCOPE-UNREFERENCED",
    "i18n-svc:SCOPE-UNREFERENCED",
    "i18n-svc:SCOPE-UNREFERENCED",
  ]);
});

test("PASSES on split values: every service receives exactly what it references", () => {
  const findings = evaluate({
    env: "production",
    services: [
      svc("i18n-svc", ["DATABASE_URL"], ["DATABASE_URL"]),
      svc("comms-svc", ["DATABASE_URL", "POSTMARK_API_TOKEN"], ["DATABASE_URL", "POSTMARK_API_TOKEN"]),
      svc("identity-svc", [SIGNING_KEY, "JWT_PUBLIC_KEY"], [SIGNING_KEY, "JWT_PUBLIC_KEY"]),
    ],
    universe: UNIVERSE,
    policy: NO_POLICY,
  });
  assert.deepEqual(findings, []);
});

test("JWT_PRIVATE_KEY reaching a verifier fails even though the shared package references it", () => {
  const findings = evaluate({
    env: "production",
    services: [svc("tutor-svc", [SIGNING_KEY, "JWT_PUBLIC_KEY"], [SIGNING_KEY, "JWT_PUBLIC_KEY"])],
    universe: UNIVERSE,
    policy: NO_POLICY,
  });
  assert.deepEqual(rules(findings), ["tutor-svc:SCOPE-SIGNING-KEY"]);
  // ...and a verifier that references it but does not receive it is fine (no WITHHELD entry needed).
  assert.deepEqual(
    evaluate({ env: "production", services: [svc("tutor-svc", [SIGNING_KEY, "JWT_PUBLIC_KEY"], ["JWT_PUBLIC_KEY"])], universe: UNIVERSE, policy: NO_POLICY }),
    [],
  );
});

test("web workloads: listed temporary exceptions pass, any other workload with the signing key fails, stale entries fail", () => {
  const workload = (name, keys) => ({ kind: "Deployment", name, delivered: new Map(keys.map((k) => [k, ["x"]])) });
  const policy = { ...NO_POLICY, temporaryExceptions: [{ workload: "web-learner", reason: "t" }, { workload: "web-gone", reason: "t" }] };
  const findings = evaluate({
    env: "production",
    services: [],
    workloads: [workload("web-learner", [SIGNING_KEY]), workload("web-shop", [SIGNING_KEY]), workload("web-help-center", ["COOKIE_SECRET"])],
    universe: UNIVERSE,
    policy,
  });
  assert.deepEqual(rules(findings), ["web-gone:SCOPE-STALE-EXCEPTION", "web-shop:SCOPE-SIGNING-KEY"]);
});

test("a referenced secret that is not delivered fails unless WITHHELD says why; stale WITHHELD entries fail", () => {
  const base = { env: "production", universe: UNIVERSE };
  assert.deepEqual(
    rules(evaluate({ ...base, services: [svc("identity-svc", ["COOKIE_SECRET"], [])], policy: NO_POLICY })),
    ["identity-svc:SCOPE-NOT-DELIVERED"],
  );
  const withheld = { production: { "identity-svc": { COOKIE_SECRET: "reviewed" }, "*": { REDIS_URL: "stale" } } };
  assert.deepEqual(
    rules(evaluate({ ...base, services: [svc("identity-svc", ["COOKIE_SECRET"], [])], policy: { ...NO_POLICY, withheld } })),
    ["*:SCOPE-STALE-EXCEPTION"],
  );
});

test("PENDING_REFERENCES: SERVICE_SIGNING_KEY is expected exactly for @aivo/security dependents", () => {
  const pendingReferences = [{ secret: "SERVICE_SIGNING_KEY", appliesTo: (s) => s.workspaceDeps.has("@aivo/security") }];
  const findings = evaluate({
    env: "production",
    services: [
      svc("tenant-svc", [], ["SERVICE_SIGNING_KEY"], ["@aivo/security"]),
      svc("brain-svc", [], ["SERVICE_SIGNING_KEY"]),
      svc("i18n-svc", [], [], ["@aivo/security"]),
    ],
    universe: secretUniverse(LAYOUT),
    policy: { ...NO_POLICY, pendingReferences },
  });
  assert.deepEqual(rules(findings), ["brain-svc:SCOPE-UNREFERENCED", "i18n-svc:SCOPE-NOT-DELIVERED"]);
});

test("a runtime-built env-name pattern justifies a delivery but never demands one", () => {
  const s = svc("model-serving-svc", [], ["AIVO_MODEL_RUNTIME_AIVO_TUTOR_TOKEN"]);
  s.patterns = new Map([["^AIVO_MODEL_RUNTIME_[A-Z0-9_]+_TOKEN$", new Set(["runtime_identity.py"])]]);
  assert.deepEqual(evaluate({ env: "staging", services: [s], universe: UNIVERSE, policy: NO_POLICY }), []);
});

test("unseededFindings: a remoteRef must name a documented field, and service-keys must be seeded", () => {
  const targets = externalSecretTargets(
    [
      externalSecret("x-external", [
        ["DATABASE_URL", "aivo-prod/platform"],
        ["TYPO_KEY", "aivo-prod/platform"],
        ["SERVICE_SIGNING_KEY", "aivo-prod/service-keys/x-svc"],
        ["SERVICE_SIGNING_KEY_2", "aivo-prod/service-keys/y-svc", "SERVICE_SIGNING_KEY"],
        ["BALANCER", "aivo-prod/model-plane", "SOMETHING"],
      ]),
    ],
    "t",
  );
  const findings = unseededFindings(targets, { layout: LAYOUT, seededServiceKeys: new Set(["x-svc"]), env: "production", subject: "x-svc" });
  assert.equal(findings.length, 2);
  assert.ok(findings[0].message.includes("TYPO_KEY"));
  assert.ok(findings[1].message.includes("y-svc"));
});

/* ------------------------------------------------------------------------ */
/* The committed repo                                                        */
/* ------------------------------------------------------------------------ */

test("the committed Vault layout documents every per-service key, and the seed list covers SEC-2 services", () => {
  const layout = loadVaultLayout(ROOT);
  assert.ok(layout.get("service-keys/*")?.has("SERVICE_SIGNING_KEY"), "README row service-keys/<service>");
  for (const doc of ["platform", "internal-auth", "identity", "ai", "billing", "comms", "integration"]) assert.ok(layout.has(doc), doc);
  const seeded = loadSeededServiceKeys(ROOT);
  assert.ok(seeded.has("identity-svc") && seeded.has("tutor-svc"));
  assert.ok(!seeded.has("ai-svc"), "Python services do not sign with @aivo/security");
});

test("the committed shared values deliver only what every service reads", () => {
  // "Every service reads" is traced from the code, not asserted: the secrets
  // (Vault layout fields) that EVERY Helm service references. SENTRY_DSN
  // joined INTERNAL_SERVICE_TOKEN when the shared Sentry init (SEC-3) went
  // into every Node and Python service; a service that stops reading either
  // makes this fail until the key moves to per-service values.
  const universe = secretUniverse(loadVaultLayout(ROOT));
  let everyServiceReads = null;
  for (const trace of traceHelmServices(ROOT).traces.values()) {
    const reads = new Set([...trace.refs.keys()].filter((k) => universe.has(k)));
    everyServiceReads = everyServiceReads ? new Set([...everyServiceReads].filter((k) => reads.has(k))) : reads;
  }
  assert.deepEqual([...everyServiceReads].sort(), ["INTERNAL_SERVICE_TOKEN", "SENTRY_DSN"]);
  for (const env of ["production", "staging"]) {
    const shared = sharedDataKeys(path.join(ROOT, "infra/helm/aivo-service"), env);
    assert.deepEqual([...shared].sort(), [...everyServiceReads].sort(), env);
    const text = fs.readFileSync(path.join(ROOT, `infra/helm/aivo-service/values-${env}.yaml`), "utf8");
    assert.ok(!/^\s+name:\s*aivo-common-env\s*$/m.test(text), `${env}: the shared envFrom must not mount aivo-common-env`);
    assert.ok(!/secretKey:\s*JWT_PRIVATE_KEY/.test(text), `${env}: the signing key is not a shared secret`);
  }
});

test("verifyOnlyKeyModeSupported tells a pair-only initKeys from one with a public-key-only path", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "secret-scoping-keys-"));
  try {
    const file = path.join(dir, "packages/security/src/index.ts");
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const head = "export async function initKeys() {\n  const privPem = process.env.JWT_PRIVATE_KEY;\n  const pubPem = process.env.JWT_PUBLIC_KEY;\n  if (privPem && pubPem) { return; }\n";
    fs.writeFileSync(file, head + "  throw new Error('x');\n}\n");
    assert.equal(verifyOnlyKeyModeSupported(dir), false);
    fs.writeFileSync(file, head + "  if (pubPem && !privPem) { return; }\n}\n");
    assert.equal(verifyOnlyKeyModeSupported(dir), true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
