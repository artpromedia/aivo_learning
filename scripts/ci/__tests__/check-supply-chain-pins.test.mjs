// Self-test for scripts/ci/check-supply-chain-pins.mjs (SEC-3 supply chain).
// Every rule is proven to FAIL on a planted violation and to PASS on the
// pinned form; the committed tree must pass the real gate.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  DEPLOY_RELEASE_WORKFLOWS,
  checkDockerfileText,
  checkManifestText,
  checkPythonDockerfile,
  checkPythonLock,
  checkWorkflowText,
  scanRepo,
} from "../check-supply-chain-pins.mjs";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const SCRIPT = fileURLToPath(new URL("../check-supply-chain-pins.mjs", import.meta.url));
const SHA = "11d5960a326750d5838078e36cf38b85af677262";
const DIGEST = `sha256:${"a".repeat(64)}`;
const rules = (findings) => findings.map((f) => f.rule);

test("a deploy/release workflow using an action by tag fails; the SHA + version comment form passes", () => {
  const file = ".github/workflows/deploy-production.yml";
  assert.deepEqual(rules(checkWorkflowText("    steps:\n      - uses: actions/checkout@v4\n", file, { strict: true })), ["ACTION-NOT-SHA"]);
  assert.deepEqual(rules(checkWorkflowText("      - uses: actions/checkout@main\n", file, { strict: true })), ["ACTION-NOT-SHA"]);
  assert.deepEqual(rules(checkWorkflowText("      - uses: actions/checkout\n", file, { strict: true })), ["ACTION-NOT-SHA"]);
  // job-level reusable workflow from another repository
  assert.deepEqual(
    rules(checkWorkflowText("  call:\n    uses: octo/repo/.github/workflows/x.yml@v1\n", file, { strict: true })),
    ["ACTION-NOT-SHA"],
  );
  assert.deepEqual(rules(checkWorkflowText(`      - uses: actions/checkout@${SHA}\n`, file, { strict: true })), ["ACTION-NO-VERSION"]);
  assert.deepEqual(checkWorkflowText(`      - uses: actions/checkout@${SHA} # v4.4.0\n`, file, { strict: true }), []);
  assert.deepEqual(checkWorkflowText(`      - uses: "actions/checkout@${SHA}" # v4.4.0 # zizmor: ignore[artipacked]\n`, file, { strict: true }), []);
  // local actions / reusable workflows and docker:// refs are not remote action refs
  assert.deepEqual(checkWorkflowText("      - uses: ./.github/actions/setup-node-pnpm\n    uses: ./.github/workflows/reusable-deploy.yml\n", file, { strict: true }), []);
});

test("exceptions never apply to deploy/release workflows and only match their own file", () => {
  const exceptions = [{ file: ".github/workflows/security.yml", action: "actions/dependency-review-action", reason: "x" }];
  const line = "      - uses: actions/dependency-review-action@v4\n";
  assert.deepEqual(checkWorkflowText(line, ".github/workflows/security.yml", { exceptions }), []);
  assert.deepEqual(rules(checkWorkflowText(line, ".github/workflows/ci.yml", { exceptions })), ["ACTION-NOT-SHA"]);
  assert.deepEqual(rules(checkWorkflowText(line, ".github/workflows/security.yml", { exceptions, strict: true })), ["ACTION-NOT-SHA"]);
});

test("Dockerfile FROM without a digest fails; tag@digest, stage refs and scratch pass", () => {
  assert.deepEqual(rules(checkDockerfileText("FROM node:22-alpine AS builder\n", "Dockerfile")), ["FROM-NO-DIGEST"]);
  assert.deepEqual(rules(checkDockerfileText("FROM --platform=linux/amd64 python:3.12-slim\n", "Dockerfile")), ["FROM-NO-DIGEST"]);
  assert.deepEqual(
    checkDockerfileText(`FROM node:22-alpine@${DIGEST} AS base\nFROM base AS builder\nFROM scratch\nFROM python:3.12-slim@${DIGEST}\n`, "Dockerfile"),
    [],
  );
  // a later stage name that was never declared is an image, not a stage
  assert.deepEqual(rules(checkDockerfileText(`FROM node:22@${DIGEST} AS base\nFROM builder\n`, "Dockerfile")), ["FROM-NO-DIGEST"]);
  // continuation lines and comments
  assert.deepEqual(rules(checkDockerfileText("# FROM ignored:latest\nFROM \\\n  ubuntu:24.04\n", "Dockerfile")), ["FROM-NO-DIGEST"]);
});

test("FROM via build args: a digest-pinned default passes, a tag default fails, no default fails unless excepted", () => {
  assert.deepEqual(checkDockerfileText(`ARG BASE=python:3.11-slim@${DIGEST}\nFROM \${BASE}\n`, "Dockerfile"), []);
  assert.deepEqual(rules(checkDockerfileText("ARG BASE=python:3.11-slim\nFROM ${BASE}\n", "Dockerfile")), ["FROM-NO-DIGEST"]);
  assert.deepEqual(rules(checkDockerfileText("ARG BASE\nFROM ${BASE}\n", "Dockerfile")), ["FROM-ARG-NO-DEFAULT"]);
  const argExceptions = [{ file: "infra/x/Dockerfile", arg: "BASE", reason: "lane passes a digest" }];
  assert.deepEqual(checkDockerfileText("ARG BASE\nFROM ${BASE}\n", "infra/x/Dockerfile", { argExceptions }), []);
  assert.deepEqual(rules(checkDockerfileText("ARG BASE\nFROM ${BASE}\n", "infra/y/Dockerfile", { argExceptions })), ["FROM-ARG-NO-DEFAULT"]);
});

test("a vLLM image on latest (direct, via ARG tag, or in a manifest) fails; a version tag + digest passes", () => {
  const was = "ARG VLLM_TAG=latest\nFROM vllm/vllm-openai:${VLLM_TAG}\n";
  assert.ok(rules(checkDockerfileText(was, "infra/runpod/serving/Dockerfile")).includes("VLLM-LATEST"));
  assert.ok(rules(checkDockerfileText(`FROM vllm/vllm-openai:latest@${DIGEST}\n`, "Dockerfile")).includes("VLLM-LATEST"));
  assert.ok(rules(checkDockerfileText("FROM vllm/vllm-openai\n", "Dockerfile")).includes("VLLM-LATEST"));
  assert.deepEqual(checkDockerfileText(`ARG VLLM_IMAGE=vllm/vllm-openai:v0.32.0@${DIGEST}\nFROM \${VLLM_IMAGE}\n`, "Dockerfile"), []);
  assert.deepEqual(rules(checkManifestText("    image: vllm/vllm-openai:latest\n", "infra/k8s/x.yaml")), ["VLLM-LATEST"]);
  assert.deepEqual(checkManifestText(`    image: vllm/vllm-openai:v0.32.0@${DIGEST}\n`, "infra/k8s/x.yaml"), []);
});

const LOCK = [
  "# compiled",
  "fastapi==0.141.1 \\",
  `    --hash=sha256:${"1".repeat(64)} \\`,
  `    --hash=sha256:${"2".repeat(64)}`,
  "    # via -r requirements.txt",
  `numpy==2.4.6 ; python_full_version < '3.12' \\`,
  `    --hash=sha256:${"3".repeat(64)}`,
  `numpy==2.5.4 ; python_full_version >= '3.12' \\`,
  `    --hash=sha256:${"4".repeat(64)}`,
  "uvicorn==0.34.3 \\",
  `    --hash=sha256:${"5".repeat(64)}`,
  "",
].join("\n");

test("python lock: missing, unhashed, stale or exact-pin drift fails; a covering hash-pinned lock passes", () => {
  const reqs = "fastapi>=0.121.0,<0.142\nuvicorn[standard]==0.34.3\nnumpy>=1.26\n# comment\n./ml\n";
  assert.deepEqual(checkPythonLock(reqs, LOCK, "services/x/requirements.lock.txt"), []);
  assert.deepEqual(rules(checkPythonLock(reqs, null, "f")), ["PY-LOCK-MISSING"]);
  assert.ok(rules(checkPythonLock(reqs, "fastapi==0.141.1\nuvicorn==0.34.3\nnumpy==2.5.4\n", "f")).includes("PY-LOCK-UNHASHED"));
  assert.ok(rules(checkPythonLock(reqs, LOCK.replace("fastapi==0.141.1", "fastapi>=0.141"), "f")).includes("PY-LOCK-UNHASHED"));
  assert.ok(rules(checkPythonLock(`${reqs}httpx>=0.28\n`, LOCK, "f")).includes("PY-LOCK-STALE"));
  assert.ok(rules(checkPythonLock(reqs.replace("==0.34.3", "==0.35.0"), LOCK, "f")).includes("PY-LOCK-STALE"));
});

test("python-service Dockerfile must install the lock with --require-hashes", () => {
  assert.deepEqual(rules(checkPythonDockerfile("RUN pip install --no-cache-dir -r requirements.txt\n", "d")), ["PY-LOCK-NOT-ENFORCED"]);
  assert.deepEqual(rules(checkPythonDockerfile("RUN pip install -r requirements.lock.txt\n", "d")), ["PY-LOCK-NOT-ENFORCED"]);
  assert.deepEqual(checkPythonDockerfile("RUN pip install --no-cache-dir --prefix=/install --require-hashes -r requirements.lock.txt \\\n    && echo ok\n", "d"), []);
});

test("a planted repository fails the CLI before pinning and passes after", () => {
  const dir = mkdtempSync(join(tmpdir(), "supply-chain-pins-"));
  try {
    mkdirSync(join(dir, ".github", "workflows"), { recursive: true });
    mkdirSync(join(dir, "docker"), { recursive: true });
    for (const name of DEPLOY_RELEASE_WORKFLOWS) {
      writeFileSync(join(dir, ".github", "workflows", name), "jobs:\n  a:\n    steps:\n      - uses: actions/checkout@v4\n");
    }
    writeFileSync(join(dir, "docker", "Dockerfile.service"), "FROM node:22-alpine AS builder\n");
    const before = spawnSync(process.execPath, [SCRIPT, "--root", dir, "--json"], { encoding: "utf8" });
    assert.equal(before.status, 1, before.stderr);
    const found = JSON.parse(before.stdout).findings.map((f) => f.rule);
    assert.equal(found.filter((r) => r === "ACTION-NOT-SHA").length, DEPLOY_RELEASE_WORKFLOWS.length);
    assert.ok(found.includes("FROM-NO-DIGEST"));

    for (const name of DEPLOY_RELEASE_WORKFLOWS) {
      writeFileSync(join(dir, ".github", "workflows", name), `jobs:\n  a:\n    steps:\n      - uses: actions/checkout@${SHA} # v4.4.0\n`);
    }
    writeFileSync(join(dir, "docker", "Dockerfile.service"), `FROM node:22-alpine@${DIGEST} AS builder\n`);
    const after = spawnSync(process.execPath, [SCRIPT, "--root", dir], { encoding: "utf8" });
    assert.equal(after.status, 0, after.stderr + after.stdout);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the committed tree passes the gate", () => {
  assert.deepEqual(scanRepo(ROOT), []);
});

test("the gate is wired: package.json script and a CI verify-static step", () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
  assert.equal(pkg.scripts["ci:supply-chain-pins"], "node scripts/ci/check-supply-chain-pins.mjs");
  assert.equal(pkg.scripts["ci:supply-chain-pins:selftest"], "node --test scripts/ci/__tests__/check-supply-chain-pins.test.mjs");
  const ci = readFileSync(join(ROOT, ".github", "workflows", "ci.yml"), "utf8");
  const job = /\n  verify-static:\n([\s\S]*?)\n  [a-z][a-z0-9-]*:\n/.exec(ci)?.[1] ?? "";
  assert.match(job, /node --test scripts\/ci\/__tests__\/check-supply-chain-pins\.test\.mjs/);
  assert.match(job, /node scripts\/ci\/check-supply-chain-pins\.mjs/);
});
