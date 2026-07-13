import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import test from "node:test";

const SEAL = fileURLToPath(new URL("./seal-agent-scorecard.mjs", import.meta.url));
const VERIFY = fileURLToPath(new URL("./verify-agent-scorecard.mjs", import.meta.url));
const commit = "a".repeat(40);
const imageDigest = `sha256:${"b".repeat(64)}`;
const hash = (value) => createHash("sha256").update(value).digest("hex");

function fixture(scorecardCommit = commit) {
  const dir = mkdtempSync(join(tmpdir(), "aivo-agent-scorecard-"));
  const scorecardPath = join(dir, "unsealed.json");
  const manifestPath = join(dir, "release-manifest.json");
  const sealedPath = join(dir, "sealed.json");
  const body = {
    schema: "aivo.agent-eval-scorecard.v3-unsealed",
    harness: "live-model(real ai-svc, real AgentOrchestrator)",
    model: "model",
    provider: "provider",
    modelVersion: "version",
    codeSha: scorecardCommit,
    verdict: "pass",
    results: { tests: 1, passed: 1, failed: 0, unacceptableActions: 0 },
  };
  writeFileSync(scorecardPath, JSON.stringify({ ...body, sha256: hash(JSON.stringify(body)) }, null, 2) + "\n");
  writeFileSync(
    manifestPath,
    JSON.stringify({
      schemaVersion: 1,
      commit,
      images: { "tutor-svc": { digest: imageDigest } },
    }, null, 2) + "\n",
  );
  return { scorecardPath, manifestPath, sealedPath };
}

test("seals and verifies behavioral evidence against the immutable tutor image", () => {
  const f = fixture();
  const seal = spawnSync(process.execPath, [
    SEAL, "--scorecard", f.scorecardPath, "--manifest", f.manifestPath, "--out", f.sealedPath,
  ], { encoding: "utf8" });
  assert.equal(seal.status, 0, seal.stdout + seal.stderr);
  const verify = spawnSync(process.execPath, [
    VERIFY, "--scorecard", f.sealedPath, "--manifest", f.manifestPath,
  ], { encoding: "utf8" });
  assert.equal(verify.status, 0, verify.stdout + verify.stderr);
});

test("refuses to seal evidence from a different commit", () => {
  const f = fixture("c".repeat(40));
  const result = spawnSync(process.execPath, [
    SEAL, "--scorecard", f.scorecardPath, "--manifest", f.manifestPath, "--out", f.sealedPath,
  ], { encoding: "utf8" });
  assert.notEqual(result.status, 0);
});

test("verification fails after sealed evidence is tampered", () => {
  const f = fixture();
  const seal = spawnSync(process.execPath, [
    SEAL, "--scorecard", f.scorecardPath, "--manifest", f.manifestPath, "--out", f.sealedPath,
  ], { encoding: "utf8" });
  assert.equal(seal.status, 0);
  const value = JSON.parse(readFileSync(f.sealedPath, "utf8"));
  value.imageDigest = `sha256:${"d".repeat(64)}`;
  writeFileSync(f.sealedPath, JSON.stringify(value));
  const verify = spawnSync(process.execPath, [
    VERIFY, "--scorecard", f.sealedPath, "--manifest", f.manifestPath,
  ], { encoding: "utf8" });
  assert.notEqual(verify.status, 0);
});
