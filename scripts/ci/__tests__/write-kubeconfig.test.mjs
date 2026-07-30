import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../..");
const SCRIPT = join(ROOT, "scripts/ci/write-kubeconfig.sh");
const PREFLIGHT = join(ROOT, "scripts/ci/secret-preflight.sh");
const sample = `apiVersion: v1
clusters:
- cluster:
    server: https://example.invalid
  name: example
contexts:
- context:
    cluster: example
    user: example
  name: example
current-context: example
kind: Config
users:
- name: example
  user:
    token: test-token
`;

function withTempDir(fn) {
  const dir = mkdtempSync(join(tmpdir(), "kubeconfig-test-"));
  try {
    fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("write-kubeconfig accepts raw kubeconfig yaml", () => {
  withTempDir((dir) => {
    const out = join(dir, "config");
    execFileSync("bash", [SCRIPT, "KUBE_CONFIG", out], {
      cwd: ROOT,
      env: { ...process.env, HOME: dir, KUBE_CONFIG: sample },
    });
    assert.equal(readFileSync(out, "utf8"), sample);
  });
});

test("write-kubeconfig accepts base64-encoded kubeconfig", () => {
  withTempDir((dir) => {
    const out = join(dir, "config");
    execFileSync("bash", [SCRIPT, "KUBE_CONFIG", out], {
      cwd: ROOT,
      env: { ...process.env, HOME: dir, KUBE_CONFIG: Buffer.from(sample, "utf8").toString("base64") },
    });
    assert.equal(readFileSync(out, "utf8"), sample);
  });
});

test("secret-preflight accepts raw kubeconfig secrets", () => {
  const result = spawnSync("bash", [PREFLIGHT], {
    cwd: ROOT,
    env: {
      ...process.env,
      ENVIRONMENT: "staging",
      PREFLIGHT_SCOPE: "deploy",
      STAGING_KUBE_CONFIG: sample,
      GHCR_PAT: "token",
    },
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /FOUND\s+STAGING_KUBE_CONFIG \(kubeconfig ok\)/);
});

test("secret-preflight accepts base64-encoded kubeconfig secrets", () => {
  const result = spawnSync("bash", [PREFLIGHT], {
    cwd: ROOT,
    env: {
      ...process.env,
      ENVIRONMENT: "staging",
      PREFLIGHT_SCOPE: "deploy",
      STAGING_KUBE_CONFIG: Buffer.from(sample, "utf8").toString("base64"),
      GHCR_PAT: "token",
    },
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /FOUND\s+STAGING_KUBE_CONFIG \(kubeconfig ok\)/);
});

test("secret-preflight rejects malformed kubeconfig secrets", () => {
  const result = spawnSync("bash", [PREFLIGHT], {
    cwd: ROOT,
    env: {
      ...process.env,
      ENVIRONMENT: "staging",
      PREFLIGHT_SCOPE: "deploy",
      STAGING_KUBE_CONFIG: "not-a-kubeconfig",
      GHCR_PAT: "token",
    },
    encoding: "utf8",
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stdout, /INVALID FORMAT\s+STAGING_KUBE_CONFIG/);
});
