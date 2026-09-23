// =============================================================================
// deploy-from-manifest.test.mjs
// -----------------------------------------------------------------------------
// Behavioural coverage for scripts/deploy/deploy-from-manifest.sh against SHIM
// helm / kubectl / kustomize binaries (no cluster, no network). Every shim
// appends its argv to a log so the assertions are about what the deploy WOULD
// have done to a cluster.
//
// Covered (Deploy — Staging #717 class of failure):
//   - a component whose declared deployPrerequisites object is absent from the
//     namespace is HELD: no `helm upgrade --install`, a ::warning naming the
//     object + runbook, listed under `held:`, exit 0 — the other components
//     still deploy
//   - a hold also uninstalls the never-deployed release a previous failed
//     first install left behind (failed-only history), never a deployed one
//   - the same component installs normally once the object exists
//   - a failed FIRST install is uninstalled (install --atomic semantics), not
//     rolled back into "release has no 0 version"; a failed UPGRADE of a
//     release with a deployed revision is still rolled back
//   - --dry-run prints the declared prerequisites and never reads the cluster
//   - contract seam: the real ci/components.json entry that motivated this
//     (model-serving-svc) declares its trust ConfigMap with a runbook that
//     exists in the repo
//
// Run: node --test scripts/deploy/__tests__/deploy-from-manifest.test.mjs
// =============================================================================

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync, chmodSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..", "..", "..");
const SCRIPT = join(ROOT, "scripts", "deploy", "deploy-from-manifest.sh");

const DIGEST = "sha256:" + "a".repeat(64);

// A components.json that exercises both paths: `held-svc` declares an
// operator-provisioned ConfigMap; `plain-svc` declares nothing.
const COMPONENTS = {
  registry: "ghcr.io",
  owner: "example",
  imagePrefix: "ghcr.io/example",
  environments: { staging: { namespace: "ns-staging" }, production: { namespace: "ns-prod" } },
  hostRouting: {},
  components: [
    {
      name: "held-svc",
      kind: "python-service",
      required: false,
      image: "held-svc",
      source: "services/held-svc",
      workspace: null,
      dockerfile: "docker/Dockerfile.python-service",
      port: 3000,
      health: "/health",
      deploy: "helm",
      helmChart: "infra/helm/aivo-service",
      k8sDeployment: "held-svc",
      ingressHost: null,
      deployPrerequisites: [
        {
          kind: "configmap",
          name: "held-svc-trust",
          reason: "operator-generated trust document",
          runbook: "docs/example/RUNBOOK.md §6.2",
        },
      ],
    },
    {
      name: "plain-svc",
      kind: "node-service",
      required: true,
      image: "plain-svc",
      source: "services/plain-svc",
      workspace: "@example/plain-svc",
      dockerfile: "docker/Dockerfile.service",
      port: 3000,
      health: "/health",
      deploy: "helm",
      helmChart: "infra/helm/aivo-service",
      k8sDeployment: "plain-svc",
      ingressHost: null,
    },
  ],
};

const MANIFEST = {
  schemaVersion: 1,
  commit: "0".repeat(40),
  images: {
    "held-svc": { digest: DIGEST },
    "plain-svc": { digest: DIGEST },
  },
};

// --- shims -------------------------------------------------------------------
// Behaviour is steered with env vars so each scenario is one spawn:
//   SHIM_CONFIGMAPS   space-separated ConfigMap names that "exist"
//   SHIM_RELEASES     releases that exist (helm status succeeds)
//   SHIM_DEPLOYED     releases whose history carries a "deployed" revision
//   SHIM_HELM_FAIL    releases whose `helm upgrade --install` fails
const HELM_SHIM = `#!/usr/bin/env bash
set -u
printf 'helm %s\\n' "$*" >> "$SHIM_LOG"
has() { local n="$1"; shift; for x in $*; do [ "$x" = "$n" ] && return 0; done; return 1; }
sub="$1"; rel="\${2:-}"
case "$sub" in
  status)
    has "$rel" "\${SHIM_RELEASES:-}" || exit 1
    echo '{"info":{"status":"failed"}}'; exit 0 ;;
  history)
    if has "$rel" "\${SHIM_DEPLOYED:-}"; then echo '[{"revision":1,"status":"deployed"}]'; exit 0; fi
    if has "$rel" "\${SHIM_RELEASES:-}"; then echo '[{"revision":1,"status":"failed"}]'; exit 0; fi
    exit 1 ;;
  upgrade)
    rel="\${3:-}"   # helm upgrade --install <rel> ...
    has "$rel" "\${SHIM_HELM_FAIL:-}" && { echo "Error: context deadline exceeded" >&2; exit 1; }
    exit 0 ;;
  rollback|uninstall|template) exit 0 ;;
  *) exit 0 ;;
esac
`;

const KUBECTL_SHIM = `#!/usr/bin/env bash
set -u
printf 'kubectl %s\\n' "$*" >> "$SHIM_LOG"
has() { local n="$1"; shift; for x in $*; do [ "$x" = "$n" ] && return 0; done; return 1; }
# strip the -n <ns> prefix
if [ "\${1:-}" = "-n" ]; then shift 2; fi
case "\${1:-}" in
  get)
    kind="\${2:-}"; name="\${3:-}"
    case "$kind" in
      configmap|configmaps|cm) has "$name" "\${SHIM_CONFIGMAPS:-}" && exit 0; exit 1 ;;
      secret|secrets)          has "$name" "\${SHIM_SECRETS:-}"    && exit 0; exit 1 ;;
      pods) exit 0 ;;
      *) exit 1 ;;
    esac ;;
  apply|rollout|describe|logs|label|annotate|patch|delete) exit 0 ;;
  *) exit 0 ;;
esac
`;

const KUSTOMIZE_SHIM = `#!/usr/bin/env bash
printf 'kustomize %s\\n' "$*" >> "$SHIM_LOG"
exit 0
`;

function setup() {
  const dir = mkdtempSync(join(tmpdir(), "deploy-from-manifest-"));
  const bin = join(dir, "bin");
  mkdirSync(bin);
  for (const [name, body] of [
    ["helm", HELM_SHIM],
    ["kubectl", KUBECTL_SHIM],
    ["kustomize", KUSTOMIZE_SHIM],
  ]) {
    writeFileSync(join(bin, name), body);
    chmodSync(join(bin, name), 0o755);
  }
  writeFileSync(join(dir, "components.json"), JSON.stringify(COMPONENTS, null, 2));
  writeFileSync(join(dir, "manifest.json"), JSON.stringify(MANIFEST, null, 2));
  writeFileSync(join(dir, "shim.log"), "");
  return dir;
}

function run(dir, args, env = {}) {
  const res = spawnSync("bash", [SCRIPT, "--manifest", join(dir, "manifest.json"), "--env", "staging", ...args], {
    cwd: ROOT,
    encoding: "utf8",
    env: {
      ...process.env,
      PATH: `${join(dir, "bin")}:${process.env.PATH}`,
      COMPONENTS_JSON: join(dir, "components.json"),
      SHIM_LOG: join(dir, "shim.log"),
      HELM_TIMEOUT: "1s",
      ROLLOUT_TIMEOUT: "1s",
      SHIM_CONFIGMAPS: "",
      SHIM_SECRETS: "",
      SHIM_RELEASES: "",
      SHIM_DEPLOYED: "",
      SHIM_HELM_FAIL: "",
      ...env,
    },
  });
  const log = readFileSync(join(dir, "shim.log"), "utf8");
  return { status: res.status, out: res.stdout + res.stderr, log };
}

test("missing prerequisite HOLDS the component (no install, ::warning, exit 0) while the rest deploys", () => {
  const dir = setup();
  try {
    const r = run(dir, []);
    assert.equal(r.status, 0, r.out);
    assert.doesNotMatch(r.log, /helm upgrade --install held-svc/, "held component must not be installed");
    assert.match(r.log, /helm upgrade --install plain-svc/, "the other component still deploys");
    assert.match(r.out, /::warning title=Deploy held — held-svc::/);
    assert.match(r.out, /configmap\/held-svc-trust not found/);
    assert.match(r.out, /docs\/example\/RUNBOOK\.md §6\.2/, "the warning names the runbook");
    assert.match(r.out, /held:\s+held-svc \(missing configmap\/held-svc-trust\)/);
    assert.match(r.out, /deployed: plain-svc/);
    assert.match(r.out, /1 HELD on missing operator prerequisites/);
    assert.doesNotMatch(r.out, /FAILURES:/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a hold uninstalls the never-deployed release left by a failed first install, never a deployed one", () => {
  const dir = setup();
  try {
    // failed-only history → cleaned up
    let r = run(dir, [], { SHIM_RELEASES: "held-svc" });
    assert.equal(r.status, 0, r.out);
    assert.match(r.log, /helm uninstall held-svc/);
    assert.match(r.out, /uninstalling the never-deployed release/);

    // a release that once deployed is left alone while held
    writeFileSync(join(dir, "shim.log"), "");
    r = run(dir, [], { SHIM_RELEASES: "held-svc", SHIM_DEPLOYED: "held-svc" });
    assert.equal(r.status, 0, r.out);
    assert.doesNotMatch(r.log, /helm uninstall held-svc/);
    assert.doesNotMatch(r.log, /helm upgrade --install held-svc/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("once the prerequisite exists the component installs normally", () => {
  const dir = setup();
  try {
    const r = run(dir, [], { SHIM_CONFIGMAPS: "held-svc-trust" });
    assert.equal(r.status, 0, r.out);
    assert.match(r.log, /helm upgrade --install held-svc/);
    assert.match(r.log, /helm upgrade --install plain-svc/);
    assert.doesNotMatch(r.out, /::warning title=Deploy held/);
    assert.match(r.out, /held:\s+<none>/);
    assert.match(r.out, /OK: all requested components deployed and healthy\./);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a failed FIRST install is uninstalled (install --atomic semantics), not rolled back", () => {
  const dir = setup();
  try {
    const r = run(dir, [], { SHIM_CONFIGMAPS: "held-svc-trust", SHIM_HELM_FAIL: "plain-svc" });
    assert.equal(r.status, 1, r.out);
    assert.match(r.log, /helm uninstall plain-svc/);
    assert.doesNotMatch(r.log, /helm rollback plain-svc/);
    assert.match(r.out, /first install of plain-svc failed — no deployed revision to roll back to/);
    assert.match(r.out, /- plain-svc: helm upgrade failed/);
    assert.doesNotMatch(r.out, /release may need manual repair/);
    // the unaffected component still deployed
    assert.match(r.out, /deployed: held-svc/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a failed UPGRADE of a release with a deployed revision is still rolled back", () => {
  const dir = setup();
  try {
    const r = run(dir, [], {
      SHIM_CONFIGMAPS: "held-svc-trust",
      SHIM_RELEASES: "plain-svc",
      SHIM_DEPLOYED: "plain-svc",
      SHIM_HELM_FAIL: "plain-svc",
    });
    assert.equal(r.status, 1, r.out);
    assert.match(r.log, /helm rollback plain-svc/);
    assert.doesNotMatch(r.log, /helm uninstall plain-svc/);
    assert.match(r.out, /rolling back plain-svc after failed upgrade/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("--dry-run prints the declared prerequisites and never reads the cluster", () => {
  const dir = setup();
  try {
    const r = run(dir, ["--dry-run"]);
    assert.equal(r.status, 0, r.out);
    assert.match(r.out, /DRY-RUN \[prerequisites\] held-svc requires: configmap\/held-svc-trust/);
    assert.doesNotMatch(r.log, /kubectl/, "dry-run must not touch kubectl");
    assert.doesNotMatch(r.out, /::warning title=Deploy held/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("contract seam: model-serving-svc declares its trust ConfigMap with a runbook that exists", () => {
  const components = JSON.parse(readFileSync(join(ROOT, "ci", "components.json"), "utf8"));
  const c = components.components.find((x) => x.name === "model-serving-svc");
  assert.ok(c, "model-serving-svc is a component");
  assert.deepEqual(
    (c.deployPrerequisites ?? []).map((p) => `${p.kind}/${p.name}`),
    ["configmap/model-serving-workload-trust"],
    "the operator-generated trust ConfigMap is the declared hold",
  );
  for (const p of c.deployPrerequisites) {
    const file = p.runbook.split(" §")[0];
    assert.ok(existsSync(join(ROOT, file)), `runbook ${file} exists`);
  }
  // The values files must mount exactly that object (the hold and the mount
  // must never name different ConfigMaps).
  for (const env of ["staging", "production"]) {
    const values = readFileSync(join(ROOT, "infra", "helm", "aivo-service", `values-${env}-model-serving-svc.yaml`), "utf8");
    assert.match(values, /name:\s+model-serving-workload-trust/, `values-${env}-model-serving-svc.yaml mounts the declared ConfigMap`);
  }
  // Schema knows the field.
  const schema = JSON.parse(readFileSync(join(ROOT, "ci", "components.schema.json"), "utf8"));
  assert.ok(schema.$defs.component.properties.deployPrerequisites, "schema documents deployPrerequisites");
});

// ── P01: machine-readable deploy report ─────────────────────────────────────
// The production post-rollout verdict (scripts/ci/verify-candidate-evidence.mjs)
// reads DEPLOY_REPORT: a HELD component was not installed and must never be
// counted as released; failures and the manifest binding are recorded too.
test("DEPLOY_REPORT records deployed / HELD / failures bound to the manifest bytes and commit", () => {
  const dir = setup();
  try {
    const report = join(dir, "out", "deploy-report.json");
    let r = run(dir, [], { DEPLOY_REPORT: report });
    assert.equal(r.status, 0, r.out);
    let doc = JSON.parse(readFileSync(report, "utf8"));
    const manifestSha = createHash("sha256").update(readFileSync(join(dir, "manifest.json"))).digest("hex");
    assert.equal(doc.schema, "aivo.deploy-report/v1");
    assert.equal(doc.environment, "staging");
    assert.equal(doc.namespace, "ns-staging");
    assert.equal(doc.commit, MANIFEST.commit);
    assert.equal(doc.manifestSha256, manifestSha);
    assert.equal(doc.ok, true);
    assert.equal(doc.dryRun, false);
    assert.deepEqual(doc.deployed, ["plain-svc"]);
    assert.deepEqual(doc.held, [{ name: "held-svc", missing: "configmap/held-svc-trust" }]);
    assert.deepEqual(doc.failures, []);

    // Prerequisite present: nothing held.
    r = run(dir, [], { DEPLOY_REPORT: report, SHIM_CONFIGMAPS: "held-svc-trust" });
    assert.equal(r.status, 0, r.out);
    doc = JSON.parse(readFileSync(report, "utf8"));
    assert.deepEqual(doc.held, []);
    assert.deepEqual([...doc.deployed].sort(), ["held-svc", "plain-svc"]);

    // A failed rollout is written too (ok=false) and the script still fails.
    r = run(dir, [], { DEPLOY_REPORT: report, SHIM_CONFIGMAPS: "held-svc-trust", SHIM_HELM_FAIL: "plain-svc" });
    assert.equal(r.status, 1, r.out);
    doc = JSON.parse(readFileSync(report, "utf8"));
    assert.equal(doc.ok, false);
    assert.ok(doc.failures.some((f) => /plain-svc: helm upgrade failed/.test(f)), JSON.stringify(doc.failures));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("no DEPLOY_REPORT env => no report written (local runs unaffected)", () => {
  const dir = setup();
  try {
    const r = run(dir, []);
    assert.equal(r.status, 0, r.out);
    assert.doesNotMatch(r.out, /deploy report:/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
