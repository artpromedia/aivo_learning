/**
 * Tests for the release-manifest certification-evidence binding
 * (verify-release-manifest.mjs). Proves the manifest is bound to the exact
 * ai-svc/tutor-svc image digests + provider/model + sealed scorecard and
 * evidence-manifest hashes. Certification is mandatory for every manifest.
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
    agentCertification: {
      scorecardSha256: "c".repeat(64),
      evidenceManifestSha256: "d".repeat(64),
      executionMode: "post-image-http",
      provider: {
        name: "anthropic",
        model: "anthropic/claude-sonnet-4-6",
      },
      workflowRunId: "1",
      aiSvcImageDigest: AI_DIGEST,
      tutorSvcImageDigest: TUTOR_DIGEST,
    },
  };
  return { ...m, ...overrides };
}

function runVerify(m) {
  const dir = mkdtempSync(path.join(tmpdir(), "manifest-cert-"));
  const mf = path.join(dir, "manifest.json");
  const cf = path.join(dir, "components.json");
  writeFileSync(mf, JSON.stringify(m, null, 2));
  writeFileSync(cf, JSON.stringify(COMPONENTS, null, 2));
  const argv = [VERIFY, "--manifest", mf, "--components-json", cf];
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

test("fails when agentCertification is absent", () => {
  const m = manifest();
  delete m.agentCertification;
  assert.equal(runVerify(m).code, 1);
});

test("fails when execution mode is not post-image HTTP", () => {
  const m = manifest();
  m.agentCertification.executionMode = "in-process";
  assert.equal(runVerify(m).code, 1);
});

test("fails when certified ai-svc digest != manifest image digest", () => {
  const m = manifest();
  m.agentCertification.aiSvcImageDigest = "sha256:" + "9".repeat(64);
  assert.equal(runVerify(m).code, 1);
});

test("fails when provider model is empty", () => {
  const m = manifest();
  m.agentCertification.provider.model = "";
  assert.equal(runVerify(m).code, 1);
});

test("missing certification is never tolerated", () => {
  const m = manifest();
  delete m.agentCertification;
  assert.equal(runVerify(m).code, 1);
});
