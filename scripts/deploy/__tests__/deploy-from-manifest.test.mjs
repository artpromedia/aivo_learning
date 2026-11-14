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
//   SHIM_ROLLOUT_FAIL deployments whose `kubectl rollout status` fails
//   SHIM_SECRET_READ_FAILS=1 / SHIM_SECRET_TRUNCATED=1   `kubectl get secret`
//                     is refused by the API / answers with a cut-off object
//   SHIM_ES_NAME / SHIM_ES_TARGET   names the chart renders for the
//                     ExternalSecret and its Secret (default <rel> / <rel>-external)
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
  template)
    # helm template <rel> <chart> ... --show-only templates/externalsecret.yaml
    case " $* " in
      *" --show-only templates/externalsecret.yaml "*)
        has "$rel" "\${SHIM_EXTERNAL_SECRET:-}" || { echo "Error: could not find template templates/externalsecret.yaml in chart" >&2; exit 1; }
        printf '%s\n' '---' '# Source: aivo-service/templates/externalsecret.yaml' 'apiVersion: external-secrets.io/v1beta1' 'kind: ExternalSecret' 'metadata:' "  name: \${SHIM_ES_NAME:-$rel}" '  labels:' '    app.kubernetes.io/managed-by: Helm' 'spec:' '  refreshInterval: "5m"' '  secretStoreRef:' '    kind: ClusterSecretStore' '    name: k8s-secret-store' '  target:' "    name: \${SHIM_ES_TARGET:-$rel-external}" '    creationPolicy: Owner' '  data:'
        for k in \${SHIM_ES_KEYS:-DATABASE_URL API_TOKEN}; do printf '%s\n' "    - secretKey: $k" '      remoteRef:' '        key: ns/doc' "        property: $k"; done
        exit 0 ;;
    esac
    exit 0 ;;
  rollback|uninstall) exit 0 ;;
  *) exit 0 ;;
esac
`;

const KUBECTL_SHIM = `#!/usr/bin/env bash
set -u
printf 'kubectl %s\\n' "$*" >> "$SHIM_LOG"
has() { local n="$1"; shift; for x in $*; do [ "$x" = "$n" ] && return 0; done; return 1; }
# strip the -n <ns> prefix
if [ "\${1:-}" = "-n" ]; then shift 2; fi
# "after the upgrade started" = the helm upgrade --install of the release
# named by SHIM_AFTER_UPGRADE_OF is in the log.
upgraded() { [ -n "\${SHIM_AFTER_UPGRADE_OF:-}" ] && grep -q "^helm upgrade --install \${SHIM_AFTER_UPGRADE_OF} " "$SHIM_LOG"; }
case "\${1:-}" in
  get)
    kind="\${2:-}"; name="\${3:-}"
    # SHIM_GETS_FAIL_AFTER_UPGRADE=1: the API stops answering reads once the
    # upgrade has started (diagnostics must stay fail-soft).
    if [ "\${SHIM_GETS_FAIL_AFTER_UPGRADE:-0}" = "1" ] && upgraded; then echo "Unable to connect to the server: dial tcp 10.0.0.1:443: i/o timeout" >&2; exit 1; fi
    case "$kind" in
      configmap|configmaps|cm) has "$name" "\${SHIM_CONFIGMAPS:-}" && exit 0; exit 1 ;;
      secret|secrets)
        # SHIM_SECRET_READ_FAILS=1: the API cannot be asked about Secrets at
        # all (unreachable / access denied) — that says nothing about whether
        # the Secret exists.
        if [ "\${SHIM_SECRET_READ_FAILS:-0}" = "1" ]; then echo "Error from server (Forbidden): secrets \"$name\" is forbidden: User cannot get resource \"secrets\"" >&2; exit 1; fi
        # A Secret that is not there is reported the way the API reports it.
        notfound() { echo "Error from server (NotFound): secrets \"$name\" not found" >&2; exit 1; }
        has "$name" "\${SHIM_SECRETS:-}" || notfound
        # SHIM_SECRET_GONE_AFTER_UPGRADE=1: present for the pre-start
        # reconcile, removed by the time the rollout is diagnosed.
        if [ "\${SHIM_SECRET_GONE_AFTER_UPGRADE:-0}" = "1" ] && upgraded; then notfound; fi
        # SHIM_SECRET_TRUNCATED=1: the answer is cut off mid-object.
        if [ "\${SHIM_SECRET_TRUNCATED:-0}" = "1" ]; then case " $* " in *" -o json "*) printf '{"data":{"DATABASE_URL":' ;; esac; exit 0; fi
        case " $* " in *" -o json "*) printf '{"data":%s}\n' "\${SHIM_SECRET_DATA:-{\\}}" ;; esac
        exit 0 ;;
      externalsecret)
        es_ready="\${SHIM_ES_READY:-True}"; es_reason="\${SHIM_ES_REASON:-SecretSynced}"; es_message="\${SHIM_ES_MESSAGE:-Secret was synced}"
        # SHIM_ES_RECOVERS_AFTER_FORCE=1: the reported condition is STALE — ESO
        # syncs fine as soon as it is asked to (a force-sync annotation on this
        # object has been logged).
        if [ "\${SHIM_ES_RECOVERS_AFTER_FORCE:-0}" = "1" ] && grep -q "annotate externalsecret $name force-sync=" "$SHIM_LOG"; then
          es_ready=True; es_reason=SecretSynced; es_message="Secret was synced"
        fi
        printf '{"metadata":{"generation":2},"status":{"syncedResourceVersion":"%s","conditions":[{"type":"Ready","status":"%s","reason":"%s","message":"%s"}]}}\n' "\${SHIM_ES_SYNCED:-2-abc}" "$es_ready" "$es_reason" "$es_message"
        exit 0 ;;
      ClusterSecretStore)
        printf '{"status":{"conditions":[{"type":"Ready","status":"%s","reason":"%s","message":"store validated"}]}}\n' "\${SHIM_STORE_READY:-True}" "\${SHIM_STORE_REASON:-Valid}"
        exit 0 ;;
      pods) exit 0 ;;
      events)
        printf '%s\n' "\${SHIM_ES_EVENTS:-{\\}}"
        exit 0 ;;
      *) exit 1 ;;
    esac ;;
  rollout)
    # kubectl rollout status deployment/<name>: fails for SHIM_ROLLOUT_FAIL
    d="\${3:-}"; has "\${d#deployment/}" "\${SHIM_ROLLOUT_FAIL:-}" && exit 1
    exit 0 ;;
  apply|describe|logs|label|annotate|patch|delete) exit 0 ;;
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
      EXTERNAL_SECRET_TIMEOUT: "1",
      EXTERNAL_SECRET_POLL_SECONDS: "1",
      SHIM_EXTERNAL_SECRET: "",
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

// --- ExternalSecret reconciliation before pods start -------------------------
// Deploy — Production run 42948332090: model-serving-svc's pods waited the whole
// helm timeout on `secret "model-serving-svc-external" not found`, and the
// first-install cleanup then removed the ExternalSecret whose status held the
// cause. The deploy now applies the release's rendered ExternalSecret, waits
// for ESO to report it Ready for THAT spec and for the Secret to carry every
// declared key, and only then lets the upgrade create pods.
const b64 = (v) => Buffer.from(v).toString("base64");
const SENTINEL = "VALUE-THAT-MUST-NEVER-BE-PRINTED";
const HEALTHY = {
  SHIM_CONFIGMAPS: "held-svc-trust",
  SHIM_EXTERNAL_SECRET: "plain-svc",
  SHIM_SECRETS: "plain-svc-external",
  SHIM_SECRET_DATA: JSON.stringify({ DATABASE_URL: b64(SENTINEL), API_TOKEN: b64(SENTINEL) }),
};
const withRequired = (dir, keys) => {
  const c = structuredClone(COMPONENTS);
  c.components.find((x) => x.name === "plain-svc").requiredSecretKeys = keys;
  writeFileSync(join(dir, "components.json"), JSON.stringify(c, null, 2));
};

test("the release's ExternalSecret is applied, adopted by Helm and verified BEFORE the upgrade creates pods", () => {
  const dir = setup();
  try {
    const r = run(dir, [], HEALTHY);
    assert.equal(r.status, 0, r.out);
    const lines = r.log.split("\n");
    const apply = lines.findIndex((l) => /^kubectl -n ns-staging apply -f /.test(l));
    const upgrade = lines.findIndex((l) => /^helm upgrade --install plain-svc/.test(l));
    assert.ok(apply >= 0 && upgrade > apply, `ExternalSecret must be applied before the upgrade:\n${r.log}`);
    // Helm's ownership metadata, so the upgrade adopts the object (one lifecycle owner).
    assert.match(r.log, /kubectl -n ns-staging annotate externalsecret plain-svc meta\.helm\.sh\/release-name=plain-svc meta\.helm\.sh\/release-namespace=ns-staging --overwrite/);
    assert.match(r.out, /externalsecret\/plain-svc Ready for the applied spec; secret\/plain-svc-external carries every declared key/);
    // A component whose chart renders no ExternalSecret is untouched.
    assert.doesNotMatch(r.log, /externalsecret held-svc/);
    assert.match(r.out, /deployed: .*plain-svc/);
    assert.ok(!r.out.includes(SENTINEL) && !r.out.includes(b64(SENTINEL)), "secret values must never be printed");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("an ExternalSecret ESO cannot sync fails the component BEFORE any pod starts, with ESO's own reason and the store state", () => {
  const dir = setup();
  try {
    const r = run(dir, [], {
      ...HEALTHY,
      SHIM_SECRETS: "",
      SHIM_ES_READY: "False",
      SHIM_ES_REASON: "SecretSyncedError",
      SHIM_ES_MESSAGE: "could not get secret data from provider: key ns/doc property API_TOKEN not found",
    });
    assert.equal(r.status, 1, r.out);
    assert.doesNotMatch(r.log, /helm upgrade --install plain-svc/, "no pod may be started on an unsynced secret");
    // Nothing was installed, so there is nothing to uninstall or roll back —
    // and the ExternalSecret that explains the failure is left in place.
    assert.doesNotMatch(r.log, /helm (uninstall|rollback) plain-svc/);
    assert.doesNotMatch(r.log, /kubectl .*delete externalsecret/);
    assert.match(r.out, /Ready=False reason=SecretSyncedError/);
    assert.match(r.out, /message: could not get secret data from provider: key ns\/doc property API_TOKEN not found/);
    assert.match(r.out, /secret\/plain-svc-external does not exist/);
    assert.match(r.out, /store ClusterSecretStore\/k8s-secret-store conditions:\n\s+Ready=True Valid/);
    assert.match(r.out, /- plain-svc: externalsecret\/plain-svc not synced \(Ready=False, SecretSyncedError\) — secret\/plain-svc-external incomplete; pods not started/);
    // The other component still deploys.
    assert.match(r.out, /deployed: held-svc/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a Ready condition left over from an OLDER spec does not count: readiness is for the applied generation", () => {
  const dir = setup();
  try {
    // Object generation is 2; ESO last synced generation 1.
    const r = run(dir, [], { ...HEALTHY, SHIM_ES_SYNCED: "1-abc" });
    assert.equal(r.status, 1, r.out);
    assert.doesNotMatch(r.log, /helm upgrade --install plain-svc/);
    assert.match(r.out, /externalsecret\/plain-svc not synced/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a declared key the Secret does not carry blocks the upgrade and asks ESO for one refresh", () => {
  const dir = setup();
  try {
    const r = run(dir, [], { ...HEALTHY, SHIM_SECRET_DATA: JSON.stringify({ DATABASE_URL: b64(SENTINEL) }) });
    assert.equal(r.status, 1, r.out);
    assert.doesNotMatch(r.log, /helm upgrade --install plain-svc/);
    assert.equal(r.log.split("\n").filter((l) => /annotate externalsecret plain-svc force-sync=/.test(l)).length, 1, "exactly one forced refresh");
    assert.match(r.out, /keys absent, or required and empty \(names only\): API_TOKEN/);
    assert.ok(!r.out.includes(SENTINEL) && !r.out.includes(b64(SENTINEL)), "secret values must never be printed");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("an EMPTY value blocks only for a key the component declares required; otherwise it is a named warning", () => {
  const dir = setup();
  try {
    const empty = { ...HEALTHY, SHIM_SECRET_DATA: JSON.stringify({ DATABASE_URL: b64(SENTINEL), API_TOKEN: "" }) };
    const optional = run(dir, [], empty);
    assert.equal(optional.status, 0, optional.out);
    assert.match(optional.out, /::warning title=Empty secret keys — plain-svc::secret\/plain-svc-external carries EMPTY values for: API_TOKEN/);
    assert.match(optional.log, /helm upgrade --install plain-svc/);

    writeFileSync(join(dir, "shim.log"), "");
    withRequired(dir, ["API_TOKEN"]);
    const required = run(dir, [], empty);
    assert.equal(required.status, 1, required.out);
    assert.doesNotMatch(required.log, /helm upgrade --install plain-svc/);
    assert.match(required.out, /keys absent, or required and empty \(names only\): API_TOKEN/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a required key the environment's ExternalSecret does not even project is a values defect: refused at once, nothing applied", () => {
  const dir = setup();
  try {
    withRequired(dir, ["DATABASE_URL", "POOL_HOP_TOKEN"]);
    const r = run(dir, [], HEALTHY);
    assert.equal(r.status, 1, r.out);
    assert.doesNotMatch(r.log, /kubectl -n ns-staging apply -f /);
    assert.doesNotMatch(r.log, /helm upgrade --install plain-svc/);
    assert.match(r.out, /- plain-svc: required secret key\(s\) not projected by this environment's ExternalSecret: POOL_HOP_TOKEN — fix values-staging-plain-svc\.yaml; pods not started/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("--dry-run never reconciles an ExternalSecret (no cluster access)", () => {
  const dir = setup();
  try {
    const r = run(dir, ["--dry-run"], HEALTHY);
    assert.equal(r.status, 0, r.out);
    assert.doesNotMatch(r.log, /kubectl/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("Ready=False (SecretSyncedError) on an existing Secret reports real missing keys, prints UpdateFailed events, and fails fast", () => {
  const dir = setup();
  try {
    const t0 = Date.now();
    const r = run(dir, [], {
      ...HEALTHY,
      SHIM_SECRET_DATA: JSON.stringify({ DATABASE_URL: b64(SENTINEL) }),
      SHIM_ES_READY: "False",
      SHIM_ES_REASON: "SecretSyncedError",
      SHIM_ES_MESSAGE: "could not get secret data from provider",
      SHIM_ES_EVENTS: JSON.stringify({
        items: [
          { type: "Normal", reason: "Updated", message: "earlier sync" },
          {
            type: "Warning",
            reason: "UpdateFailed",
            message: 'error retrieving secret at .data[35], key: aivo-prod/comms, err: cannot find secret data for key: "SENDGRID_WEBHOOK_PUBLIC_KEY"',
          },
        ],
      }),
      EXTERNAL_SECRET_TIMEOUT: "20",
      EXTERNAL_SECRET_ERROR_TIMEOUT: "1",
      EXTERNAL_SECRET_POLL_SECONDS: "1",
    });
    const elapsedMs = Date.now() - t0;
    assert.equal(r.status, 1, r.out);
    assert.ok(elapsedMs < 10_000, `expected fail-fast well under 20s timeout, took ${elapsedMs}ms`);
    assert.match(r.out, /keys absent, or required and empty \(names only\): API_TOKEN\b/);
    assert.doesNotMatch(r.out, /keys absent, or required and empty \(names only\): <none>/);
    assert.match(r.out, /recent ExternalSecret events:/);
    assert.match(r.out, /UpdateFailed: error retrieving secret at \.data\[35\], key: aivo-prod\/comms, err: cannot find secret data for key: "SENDGRID_WEBHOOK_PUBLIC_KEY"/);
    assert.ok(!r.out.includes(SENTINEL) && !r.out.includes(b64(SENTINEL)), "secret values must never be printed");
    // Giving up fast is only honest after ESO was asked to try again: exactly
    // one forced re-sync, and the failure says the state is post-re-sync.
    assert.equal(r.log.split("\n").filter((l) => /annotate externalsecret plain-svc force-sync=/.test(l)).length, 1, "exactly one forced re-sync before giving up");
    assert.match(r.out, /externalsecret\/plain-svc reports SecretSyncedError — forcing one re-sync before giving up \(errorTimeout=1s\)/);
    assert.match(r.out, /one re-sync was forced during this wait; the state above is what ESO reported after it/);
    assert.doesNotMatch(r.log, /helm upgrade --install plain-svc/, "no pod may be started on an unsynced secret");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a STALE SecretSyncedError is not fatal: one forced re-sync lets ESO pick up a key the operator has just added, and the deploy proceeds", () => {
  const dir = setup();
  try {
    // The operator fixed the store and re-ran the deploy with an unchanged
    // ExternalSecret spec. ESO still shows the old error until it is asked to
    // sync again; without the forced re-sync the fail-fast would give up on
    // the stale condition long before ESO's own retry.
    const r = run(dir, [], {
      ...HEALTHY,
      SHIM_ES_READY: "False",
      SHIM_ES_REASON: "SecretSyncedError",
      SHIM_ES_MESSAGE: "could not get secret data from provider: key ns/doc property API_TOKEN not found",
      SHIM_ES_RECOVERS_AFTER_FORCE: "1",
      EXTERNAL_SECRET_TIMEOUT: "20",
      EXTERNAL_SECRET_ERROR_TIMEOUT: "5",
      EXTERNAL_SECRET_POLL_SECONDS: "1",
    });
    assert.equal(r.status, 0, r.out);
    assert.equal(r.log.split("\n").filter((l) => /annotate externalsecret plain-svc force-sync=/.test(l)).length, 1, "exactly one forced re-sync");
    assert.match(r.out, /externalsecret\/plain-svc reports SecretSyncedError — forcing one re-sync before giving up/);
    assert.match(r.out, /externalsecret\/plain-svc Ready for the applied spec; secret\/plain-svc-external carries every declared key/);
    const lines = r.log.split("\n");
    const force = lines.findIndex((l) => /annotate externalsecret plain-svc force-sync=/.test(l));
    const upgrade = lines.findIndex((l) => /^helm upgrade --install plain-svc/.test(l));
    assert.ok(force >= 0 && upgrade > force, `the upgrade must follow the re-sync:\n${r.log}`);
    assert.doesNotMatch(r.out, /did not produce secret/);
    assert.match(r.out, /deployed: .*plain-svc/);
    assert.ok(!r.out.includes(SENTINEL) && !r.out.includes(b64(SENTINEL)), "secret values must never be printed");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the forced re-sync is spent once per reconcile: a recovered ExternalSecret whose Secret still lacks a key is not re-synced a second time", () => {
  const dir = setup();
  try {
    const r = run(dir, [], {
      ...HEALTHY,
      SHIM_SECRET_DATA: JSON.stringify({ DATABASE_URL: b64(SENTINEL) }),
      SHIM_ES_READY: "False",
      SHIM_ES_REASON: "SecretSyncedError",
      SHIM_ES_RECOVERS_AFTER_FORCE: "1",
      EXTERNAL_SECRET_TIMEOUT: "3",
      EXTERNAL_SECRET_ERROR_TIMEOUT: "20",
      EXTERNAL_SECRET_POLL_SECONDS: "1",
    });
    assert.equal(r.status, 1, r.out);
    assert.equal(r.log.split("\n").filter((l) => /annotate externalsecret plain-svc force-sync=/.test(l)).length, 1, "never more than one forced re-sync per reconcile");
    assert.doesNotMatch(r.log, /helm upgrade --install plain-svc/);
    assert.match(r.out, /keys absent, or required and empty \(names only\): API_TOKEN/);
    assert.ok(!r.out.includes(SENTINEL) && !r.out.includes(b64(SENTINEL)), "secret values must never be printed");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a Secret answer that is cut off is never taken for 'every key present': the reconcile refuses to start pods", () => {
  const dir = setup();
  try {
    // ESO reports Ready and the Secret exists, but the read comes back
    // truncated. Key names cannot be established from it.
    const r = run(dir, [], { ...HEALTHY, SHIM_SECRET_TRUNCATED: "1" });
    assert.equal(r.status, 1, r.out);
    assert.doesNotMatch(r.log, /helm upgrade --install plain-svc/, "no pod may be started on a Secret whose keys could not be read");
    assert.doesNotMatch(r.out, /carries every declared key/);
    assert.match(r.out, /secret\/plain-svc-external could not be read \(the API did not answer, or access was denied\) — whether it exists is unknown/);
    assert.match(r.out, /- plain-svc: externalsecret\/plain-svc not synced .* pods not started/);
    assert.match(r.out, /deployed: held-svc/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a Secret the API will not let the deploy read is reported as unreadable — not as absent — and pods are not started", () => {
  const dir = setup();
  try {
    const r = run(dir, [], { ...HEALTHY, SHIM_SECRET_READ_FAILS: "1" });
    assert.equal(r.status, 1, r.out);
    assert.doesNotMatch(r.log, /helm upgrade --install plain-svc/);
    assert.match(r.out, /secret\/plain-svc-external could not be read \(the API did not answer, or access was denied\) — whether it exists is unknown/);
    assert.doesNotMatch(r.out, /secret\/plain-svc-external does not exist/);
    assert.ok(!r.out.includes(SENTINEL) && !r.out.includes(b64(SENTINEL)), "secret values must never be printed");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// --- ExternalSecret status when a rollout fails AFTER the reconcile passed ---
// Reconciles commit 5ba3815d (Production Deploy 117: pods stuck on
// `secret "<release>-external" not found` with the cause nowhere in the log).
// The pre-start reconcile now refuses to start pods on an unsynced secret, so
// that incident is caught earlier; what remained missing was the same status
// when an upgrade or rollout fails LATER. Names are the rendered objects' own.
const ES_WARNING = JSON.stringify({
  items: [
    { type: "Normal", reason: "Updated", message: "Updated Secret" },
    { type: "Warning", reason: "UpdateFailed", message: 'error retrieving secret at .data[2], key: ns/doc, err: cannot find secret data for key: "API_TOKEN"' },
  ],
});

test("a failed upgrade after a healthy reconcile prints the ExternalSecret's conditions, events and the target Secret's state — names only", () => {
  const dir = setup();
  try {
    const r = run(dir, [], { ...HEALTHY, SHIM_HELM_FAIL: "plain-svc", SHIM_DEPLOYED: "plain-svc", SHIM_ES_EVENTS: ES_WARNING });
    assert.equal(r.status, 1, r.out);
    assert.match(r.out, /externalsecret\/plain-svc Ready for the applied spec/, "the reconcile passed first");
    const diag = r.out.slice(r.out.indexOf("--- diagnostics: plain-svc"), r.out.indexOf("--- end diagnostics: plain-svc ---"));
    assert.match(diag, /--- externalsecret\/plain-svc -> secret\/plain-svc-external \(sync status; names and reasons only\) ---/);
    assert.match(diag, /Ready=True reason=SecretSynced message=Secret was synced/);
    assert.match(diag, /recent ExternalSecret events:\n\s+UpdateFailed: error retrieving secret at \.data\[2\], key: ns\/doc, err: cannot find secret data for key: "API_TOKEN"/);
    assert.match(diag, /secret\/plain-svc-external exists; keys absent, or required and empty \(names only\): <none>/);
    assert.doesNotMatch(diag, /does NOT exist/);
    assert.ok(!r.out.includes(SENTINEL) && !r.out.includes(b64(SENTINEL)), "secret values must never be printed");
    // diagnostics first, then the rollback — and the rest of the fleet still deploys
    assert.match(r.log, /helm rollback plain-svc/);
    assert.match(r.out, /deployed: held-svc/);
    assert.match(r.out, /- plain-svc: helm upgrade failed/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a failed rollout whose target Secret has gone says so plainly and names the remedy; a declared key gone missing is named", () => {
  const dir = setup();
  try {
    // the Secret existed for the reconcile and is gone when the rollout is diagnosed
    let r = run(dir, [], { ...HEALTHY, SHIM_ROLLOUT_FAIL: "plain-svc", SHIM_SECRET_GONE_AFTER_UPGRADE: "1", SHIM_AFTER_UPGRADE_OF: "plain-svc" });
    assert.equal(r.status, 1, r.out);
    assert.match(r.log, /helm upgrade --install plain-svc/, "the upgrade itself succeeded");
    assert.match(r.out, /- plain-svc: rollout status failed for deployment\/plain-svc/);
    assert.match(r.out, /--- externalsecret\/plain-svc -> secret\/plain-svc-external \(sync status; names and reasons only\) ---/);
    assert.match(r.out, /secret\/plain-svc-external does NOT exist — externalsecret\/plain-svc has not materialised it; add the missing key\(s\) to the secret store, then re-run the deploy\./);
    assert.ok(!r.out.includes(SENTINEL) && !r.out.includes(b64(SENTINEL)), "secret values must never be printed");

    // an ExternalSecret that has since gone unhealthy is reported with ESO's own reason
    writeFileSync(join(dir, "shim.log"), "");
    r = run(dir, [], { ...HEALTHY, SHIM_ROLLOUT_FAIL: "plain-svc", SHIM_ES_MESSAGE: `provider said ${"x".repeat(700)}` });
    assert.equal(r.status, 1, r.out);
    const line = r.out.split("\n").find((l) => /Ready=True reason=SecretSynced message=provider said x+$/.test(l));
    assert.ok(line, r.out);
    assert.ok(line.length < 600, "a long condition message is truncated");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("rollout diagnostics read the ExternalSecret and Secret names from the RENDERED objects, never from a <release>-external convention", () => {
  const dir = setup();
  try {
    // The chart renders differently named objects for this release.
    let r = run(dir, [], {
      ...HEALTHY,
      SHIM_ES_NAME: "plain-svc-credentials",
      SHIM_ES_TARGET: "plain-svc-runtime-env",
      SHIM_SECRETS: "plain-svc-runtime-env",
      SHIM_ROLLOUT_FAIL: "plain-svc",
    });
    assert.equal(r.status, 1, r.out);
    assert.match(r.out, /--- externalsecret\/plain-svc-credentials -> secret\/plain-svc-runtime-env \(sync status; names and reasons only\) ---/);
    assert.match(r.out, /secret\/plain-svc-runtime-env exists; keys absent, or required and empty \(names only\): <none>/);
    assert.doesNotMatch(r.log, /get externalsecret plain-svc( |$)/m, "the conventional ExternalSecret name was never queried");
    assert.doesNotMatch(r.log, /get secret plain-svc-external/, "the conventional Secret name was never queried");
    assert.doesNotMatch(r.out, /plain-svc-external/);

    // A release whose chart renders NO ExternalSecret gets no ExternalSecret
    // diagnostics at all — nothing is guessed from its name.
    writeFileSync(join(dir, "shim.log"), "");
    r = run(dir, [], { SHIM_CONFIGMAPS: "held-svc-trust", SHIM_HELM_FAIL: "held-svc", SHIM_DEPLOYED: "held-svc" });
    assert.equal(r.status, 1, r.out);
    assert.match(r.out, /--- diagnostics: held-svc \(deployment\/held-svc\) ---/);
    assert.doesNotMatch(r.out, /externalsecret\/held-svc/);
    assert.doesNotMatch(r.log, /^kubectl .*externalsecret/m, "no ExternalSecret was queried for a release that renders none");
    assert.doesNotMatch(r.log, /get secret held-svc/);
    assert.doesNotMatch(r.log, /get events/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("ExternalSecret diagnostics are fail-soft: an API that stops answering does not abort the deploy loop", () => {
  const dir = setup();
  try {
    const r = run(dir, [], { ...HEALTHY, SHIM_HELM_FAIL: "plain-svc", SHIM_DEPLOYED: "plain-svc", SHIM_GETS_FAIL_AFTER_UPGRADE: "1", SHIM_AFTER_UPGRADE_OF: "plain-svc" });
    assert.equal(r.status, 1, r.out);
    assert.match(r.out, /<externalsecret\/plain-svc not readable, or it reports no conditions>/);
    // An API that does not answer is not evidence that the Secret is gone:
    // the diagnostics say it could not be read, and do not send the operator
    // to the secret store.
    assert.match(r.out, /secret\/plain-svc-external could not be read \(the API did not answer, or access was denied\) — whether it exists is unknown/);
    assert.doesNotMatch(r.out, /does NOT exist/);
    assert.doesNotMatch(r.out, /add the missing key\(s\) to the secret store/);
    assert.match(r.out, /--- end diagnostics: plain-svc ---/);
    // the failed release is still rolled back and the only failure reported is the upgrade
    assert.match(r.log, /helm rollback plain-svc/);
    const failures = r.out.slice(r.out.indexOf("FAILURES:"));
    assert.match(failures, /- plain-svc: helm upgrade failed/);
    assert.equal((failures.match(/^\s+- /gm) ?? []).length, 1, failures);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
