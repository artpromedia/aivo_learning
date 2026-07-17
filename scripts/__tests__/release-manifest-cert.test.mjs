/**
 * Tests for the release-manifest certification-evidence binding
 * (verify-release-manifest.mjs). Proves the manifest is bound to the exact
 * git sha + ai-svc/tutor-svc image digests + provider/models/corpus/evidence
 * digest, and that --require-certification fails closed without it.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const VERIFY = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "ci",
  "verify-release-manifest.mjs",
);

const COMMIT = "0123456789abcdef0123456789abcdef01234567";
const AI_DIGEST = "sha256:" + "a".repeat(64);
const TUTOR_DIGEST = "sha256:" + "b".repeat(64);

const COMPONENTS = {
  registry: "ghcr.io/artpromedia",
  components: [
    { name: "ai-svc", image: "aivo-ai-svc", kind: "python-service", required: true },
    { name: "tutor-svc", image: "aivo-tutor-svc", kind: "node-service", required: true },
  ],
};

function manifest(overrides = {}) {
  const m = {
    schemaVersion: 1,
    commit: COMMIT,
    ref: "refs/heads/main",
    runId: "1",
    registry: "ghcr.io",
    builtAt: "2026-07-17T00:00:00.000Z",
    images: {
      "ai-svc": { repository: "ghcr.io/artpromedia/aivo-ai-svc", tag: `sha-${COMMIT}`, digest: AI_DIGEST, kind: "python-service" },
      "tutor-svc": { repository: "ghcr.io/artpromedia/aivo-tutor-svc", tag: `sha-${COMMIT}`, digest: TUTOR_DIGEST, kind: "node-service" },
    },
    certification: {
      gitSha: COMMIT,
      aiSvcImageDigest: AI_DIGEST,
      tutorSvcImageDigest: TUTOR_DIGEST,
      provider: "anthropic",
      models: ["anthropic/claude-sonnet-4-6"],
      corpusHash: "sha256:" + "c".repeat(64),
      evidenceDigest: "sha256:" + "d".repeat(64),
    },
  };
  return { ...m, ...overrides };
}

function runVerify(m, { requireCert = true } = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), "manifest-cert-"));
  const mf = path.join(dir, "manifest.json");
  const cf = path.join(dir, "components.json");
  writeFileSync(mf, JSON.stringify(m, null, 2));
  writeFileSync(cf, JSON.stringify(COMPONENTS, null, 2));
  const argv = [VERIFY, "--manifest", mf, "--components-json", cf];
  if (requireCert) argv.push("--require-certification");
  try {
    execFileSync("node", argv, { encoding: "utf8" });
    return { code: 0 };
  } catch (err) {
    return { code: err.status ?? 1, out: `${err.stdout ?? ""}${err.stderr ?? ""}` };
  }
}

test("passes a fully bound certified manifest", () => {
  assert.equal(runVerify(manifest()).code, 0);
});

test("fails when certification is absent and --require-certification is set", () => {
  const m = manifest();
  delete m.certification;
  assert.equal(runVerify(m).code, 1);
});

test("fails when certification.gitSha != manifest commit", () => {
  const m = manifest();
  m.certification.gitSha = "f".repeat(40);
  assert.equal(runVerify(m).code, 1);
});

test("fails when certification ai-svc digest != manifest image digest", () => {
  const m = manifest();
  m.certification.aiSvcImageDigest = "sha256:" + "9".repeat(64);
  assert.equal(runVerify(m).code, 1);
});

test("fails when models is empty under --require-certification", () => {
  const m = manifest();
  m.certification.models = [];
  assert.equal(runVerify(m).code, 1);
});

test("without --require-certification a missing cert block is tolerated", () => {
  const m = manifest();
  delete m.certification;
  assert.equal(runVerify(m, { requireCert: false }).code, 0);
});
