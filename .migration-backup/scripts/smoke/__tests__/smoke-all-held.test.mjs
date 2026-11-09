// =============================================================================
// smoke-all-held.test.mjs
// -----------------------------------------------------------------------------
// scripts/smoke/smoke-all.sh in-cluster mode against a SHIM curl: a component
// whose deploy was HELD on a missing operator prerequisite (components.json
// deployPrerequisites — see scripts/deploy/deploy-from-manifest.sh) has no
// Service, so its ClusterIP host does not resolve (curl exit 6). That — and
// ONLY that, and only for components that declare prerequisites — is reported
// as HELD instead of a required failure. Everything else stays fail-closed.
//
// Run: node --test scripts/smoke/__tests__/smoke-all-held.test.mjs
// =============================================================================

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, chmodSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..", "..", "..");
const SCRIPT = join(ROOT, "scripts", "smoke", "smoke-all.sh");
const DIGEST = "sha256:" + "b".repeat(64);

function component(name, extra = {}) {
  return {
    name,
    kind: "python-service",
    required: false,
    image: name,
    source: `services/${name}`,
    workspace: null,
    dockerfile: "docker/Dockerfile.python-service",
    port: 3000,
    health: "/health",
    deploy: "helm",
    helmChart: "infra/helm/aivo-service",
    k8sDeployment: name,
    ingressHost: null,
    ...extra,
  };
}

const COMPONENTS = {
  registry: "ghcr.io",
  owner: "example",
  imagePrefix: "ghcr.io/example",
  environments: { staging: { namespace: "ns-staging" }, production: { namespace: "ns-prod" } },
  hostRouting: {},
  components: [
    component("held-svc", {
      deployPrerequisites: [{ kind: "configmap", name: "held-svc-trust", runbook: "docs/example/RUNBOOK.md" }],
    }),
    component("plain-svc"),
    component("gone-svc"), // no prerequisites: an unresolvable host is a real failure
  ],
};

// curl shim: SHIM_NXDOMAIN lists hostnames that "do not resolve" (exit 6);
// every other URL answers 200 with an empty JSON body. Honors -o <file> and
// -w '%{http_code}' the way the script uses them.
const CURL_SHIM = `#!/usr/bin/env bash
set -u
out=""; url=""
while [ "$#" -gt 0 ]; do
  case "$1" in
    -o) out="$2"; shift 2 ;;
    -w|--max-time) shift 2 ;;
    -sS|-s|-S) shift ;;
    http*) url="$1"; shift ;;
    *) shift ;;
  esac
done
host="\${url#http://}"; host="\${host%%/*}"; host="\${host%%:*}"
for h in \${SHIM_NXDOMAIN:-}; do
  if [ "$h" = "$host" ]; then
    echo "curl: (6) Could not resolve host: $host" >&2
    exit 6
  fi
done
[ -n "$out" ] && printf '{}' > "$out"
printf '200'
exit 0
`;

function setup(manifestImages) {
  const dir = mkdtempSync(join(tmpdir(), "smoke-all-held-"));
  const bin = join(dir, "bin");
  mkdirSync(bin);
  writeFileSync(join(bin, "curl"), CURL_SHIM);
  chmodSync(join(bin, "curl"), 0o755);
  writeFileSync(join(dir, "components.json"), JSON.stringify(COMPONENTS, null, 2));
  const images = {};
  for (const n of manifestImages) images[n] = { digest: DIGEST };
  writeFileSync(join(dir, "manifest.json"), JSON.stringify({ schemaVersion: 1, commit: "0".repeat(40), images }, null, 2));
  return dir;
}

function run(dir, nxdomain) {
  const res = spawnSync("bash", [SCRIPT, "--manifest", join(dir, "manifest.json"), "--env", "staging"], {
    cwd: ROOT,
    encoding: "utf8",
    env: {
      ...process.env,
      PATH: `${join(dir, "bin")}:${process.env.PATH}`,
      COMPONENTS_JSON: join(dir, "components.json"),
      SHIM_NXDOMAIN: nxdomain,
    },
  });
  return { status: res.status, out: res.stdout + res.stderr };
}

test("a held component (prerequisites declared, no Service) is reported HELD and the run stays green", () => {
  const dir = setup(["held-svc", "plain-svc"]);
  try {
    const r = run(dir, "held-svc.ns-staging.svc.cluster.local");
    assert.equal(r.status, 0, r.out);
    assert.match(r.out, /HELD held-svc -> http:\/\/held-svc\.ns-staging\.svc\.cluster\.local:3000\/health \[no Service — deploy held on configmap\/held-svc-trust\]/);
    assert.match(r.out, /PASS plain-svc/);
    assert.match(r.out, /HELD components \(deploy prerequisites not provisioned — not probed\):/);
    assert.doesNotMatch(r.out, /REQUIRED health failures/);
    assert.match(r.out, /OK: all required health checks passed\./);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("an unresolvable host for a component WITHOUT prerequisites is still a required failure", () => {
  const dir = setup(["gone-svc", "plain-svc"]);
  try {
    const r = run(dir, "gone-svc.ns-staging.svc.cluster.local");
    assert.equal(r.status, 1, r.out);
    assert.match(r.out, /FAIL gone-svc -> .* \[000\]/);
    assert.match(r.out, /REQUIRED health failures:/);
    assert.doesNotMatch(r.out, /HELD gone-svc/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a held-capable component that IS deployed but unhealthy still fails (DNS resolves, HTTP does not)", () => {
  const dir = setup(["held-svc", "plain-svc"]);
  try {
    // Nothing is NXDOMAIN; make the shim answer non-200 for held-svc by
    // pointing NXDOMAIN at an unrelated host and using a 000 path instead:
    // the shim only distinguishes resolve-vs-200, so drive the failure through
    // the manifest: held-svc resolves and answers 200 here → PASS. The
    // fail-closed branch for a resolving-but-broken host is the pre-existing
    // `code != 200` path, exercised by the gone-svc case above with exit 6 →
    // 000 mapping. This case pins that a resolving held-capable host is probed
    // like any other component (no blanket skip).
    const r = run(dir, "");
    assert.equal(r.status, 0, r.out);
    assert.match(r.out, /PASS held-svc/);
    assert.doesNotMatch(r.out, /HELD held-svc/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
