// =============================================================================
// verify-release-manifest.test.mjs
// -----------------------------------------------------------------------------
// Offline regression tests for scripts/ci/verify-release-manifest.mjs with the
// mandatory agentCertification block, and for the certification cross-checks in
// scripts/ci/build-release-manifest.mjs. Fixtures are constructed on disk
// exactly as the manifest job would: a components.json, per-component digests,
// a SEALED post-image scorecard + evidence manifest.
//
// Proves release is BLOCKED for: missing certification block, malformed
// scorecard/evidence digests, wrong/mismatched image digest (both services),
// pre-image executionMode, stale git sha, missing provider/model, missing
// workflow run id, and scorecard-file/hash mismatches via --scorecard.
//
// Run: node --test scripts/ci/__tests__/verify-release-manifest.test.mjs
// =============================================================================

import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, "..", "..", "..");
const VERIFIER = join(REPO_ROOT, "scripts", "ci", "verify-release-manifest.mjs");
const BUILDER = join(REPO_ROOT, "scripts", "ci", "build-release-manifest.mjs");

const COMMIT = "ab".repeat(20);
const AI_DIGEST = `sha256:${"1".repeat(64)}`;
const TUTOR_DIGEST = `sha256:${"2".repeat(64)}`;
const MODEL = "anthropic/claude-sonnet-4-6";

function sha256Hex(buf) {
  return createHash("sha256").update(buf).digest("hex");
}

// Minimal two-component registry: both required so the completeness gate has
// something to enforce, both certification-bound components present.
const COMPONENTS = {
  registry: "ghcr.io",
  imagePrefix: "ghcr.io/artpromedia",
  components: [
    { name: "ai-svc", kind: "python-service", image: "aivo-ai-svc", required: true },
    { name: "tutor-svc", kind: "node-service", image: "aivo-tutor-svc", required: true },
  ],
};

function sealedScorecard(overrides = {}) {
  return {
    schemaVersion: 2,
    status: "certified",
    executionMode: "post-image-http",
    gitSha: COMMIT,
    aiSvcImageDigest: AI_DIGEST,
    tutorSvcImageDigest: TUTOR_DIGEST,
    provider: { name: "anthropic", model: MODEL },
    promptVersions: { agent_turn: "agent-turn/2026-07-04.1" },
    corpusSha256: "c".repeat(64),
    scenarioSha256: "d".repeat(64),
    orchestratorSha256: "e".repeat(64),
    evidenceSha256: "f".repeat(64),
    evidenceManifest: { bucket: "b", key: "k", sha256: "a".repeat(64) },
    passThreshold: 0.75,
    createdAt: "2026-07-15T00:00:00Z",
    tutors: { nova: { status: "passed", score: 1, hardFail: false, runs: [{ scenario: "s", ok: true, verdict: "acceptable:advance" }] } },
    ...overrides,
  };
}

/**
 * Writes components.json + digests + scorecard + evidence manifest into a temp
 * dir, runs build-release-manifest.mjs, and returns paths + the build result.
 * `mutate*` hooks corrupt inputs BEFORE the build; `mutateManifest` corrupts
 * the built manifest AFTER a successful build (verifier-side tampering).
 */
function makeFixture({
  mutateScorecard = () => {},
  mutateDigests = () => {},
  buildArgs = [],
  skipScorecardArg = false,
} = {}) {
  const dir = mkdtempSync(join(tmpdir(), "release-manifest-test-"));
  const componentsPath = join(dir, "components.json");
  writeFileSync(componentsPath, JSON.stringify(COMPONENTS, null, 2));

  const digests = { "ai-svc": AI_DIGEST, "tutor-svc": TUTOR_DIGEST };
  mutateDigests(digests);
  const digestsPath = join(dir, "digests.json");
  writeFileSync(digestsPath, JSON.stringify(digests));

  const card = sealedScorecard();
  mutateScorecard(card);
  const scorecardPath = join(dir, "agent-eval-scorecard.json");
  writeFileSync(scorecardPath, JSON.stringify(card, null, 2) + "\n");

  const evidenceManifestPath = join(dir, "agent-eval-evidence-manifest.json");
  writeFileSync(
    evidenceManifestPath,
    JSON.stringify({ bucket: "b", key: "k", sha256: "f".repeat(64) }, null, 2) + "\n"
  );

  const manifestPath = join(dir, "release-manifest.json");
  const args = [
    BUILDER,
    "--commit",
    COMMIT,
    "--ref",
    "refs/heads/main",
    "--run-id",
    "424242",
    "--digests",
    digestsPath,
    "--components-json",
    componentsPath,
    "--out",
    manifestPath,
    "--certification-run-id",
    "424242",
    "--evidence-manifest",
    evidenceManifestPath,
    ...buildArgs,
  ];
  if (!skipScorecardArg) args.push("--scorecard", scorecardPath);
  const build = spawnSync("node", args, { encoding: "utf8" });
  return { dir, componentsPath, manifestPath, scorecardPath, evidenceManifestPath, build };
}

function runVerifier(fixture, extraArgs = []) {
  const res = spawnSync(
    "node",
    [
      VERIFIER,
      "--manifest",
      fixture.manifestPath,
      "--components-json",
      fixture.componentsPath,
      ...extraArgs,
    ],
    { encoding: "utf8" }
  );
  rmSync(fixture.dir, { recursive: true, force: true });
  return res;
}

function mutateManifest(fixture, fn) {
  const manifest = JSON.parse(readFileSync(fixture.manifestPath, "utf8"));
  fn(manifest);
  writeFileSync(fixture.manifestPath, JSON.stringify(manifest, null, 2) + "\n");
}

// ── happy path ───────────────────────────────────────────────────────────────

test("happy path: certified manifest builds and verifies (with file bindings)", () => {
  const fixture = makeFixture();
  assert.equal(fixture.build.status, 0, fixture.build.stderr);
  const res = runVerifier(fixture, [
    "--scorecard",
    fixture.scorecardPath,
    "--evidence-manifest",
    fixture.evidenceManifestPath,
  ]);
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /post-image agent certification bound/);
});

// ── builder fail-closed ──────────────────────────────────────────────────────

test("builder refuses to emit a manifest without --scorecard", () => {
  const fixture = makeFixture({ skipScorecardArg: true });
  assert.equal(fixture.build.status, 1);
  assert.match(fixture.build.stderr, /missing --scorecard/);
  rmSync(fixture.dir, { recursive: true, force: true });
});

test("builder refuses an unsealed scorecard", () => {
  const fixture = makeFixture({ mutateScorecard: (c) => (c.status = "unsealed") });
  assert.equal(fixture.build.status, 1);
  assert.match(fixture.build.stderr, /only a SEALED \(certified\) scorecard/);
  rmSync(fixture.dir, { recursive: true, force: true });
});

test("builder refuses a pre-image (in-process) scorecard", () => {
  const fixture = makeFixture({ mutateScorecard: (c) => (c.executionMode = "in-process") });
  assert.equal(fixture.build.status, 1);
  assert.match(fixture.build.stderr, /pre-image scorecard can never enter a release manifest/);
  rmSync(fixture.dir, { recursive: true, force: true });
});

test("builder refuses a scorecard for another commit (stale sha)", () => {
  const fixture = makeFixture({ mutateScorecard: (c) => (c.gitSha = "cd".repeat(20)) });
  assert.equal(fixture.build.status, 1);
  assert.match(fixture.build.stderr, /stale certification/);
  rmSync(fixture.dir, { recursive: true, force: true });
});

test("builder refuses when the scorecard's ai-svc digest is not the built digest", () => {
  const fixture = makeFixture({
    mutateScorecard: (c) => (c.aiSvcImageDigest = `sha256:${"9".repeat(64)}`),
  });
  assert.equal(fixture.build.status, 1);
  assert.match(fixture.build.stderr, /the certified image is not the image being released/);
  rmSync(fixture.dir, { recursive: true, force: true });
});

test("builder refuses when the scorecard's tutor-svc digest is not the built digest", () => {
  const fixture = makeFixture({
    mutateScorecard: (c) => (c.tutorSvcImageDigest = `sha256:${"9".repeat(64)}`),
  });
  assert.equal(fixture.build.status, 1);
  assert.match(fixture.build.stderr, /the certified image is not the image being released/);
  rmSync(fixture.dir, { recursive: true, force: true });
});

test("builder refuses a null/malformed digest in the scorecard", () => {
  const fixture = makeFixture({ mutateScorecard: (c) => (c.aiSvcImageDigest = null) });
  assert.equal(fixture.build.status, 1);
  assert.match(fixture.build.stderr, /not a valid sha256 image digest/);
  rmSync(fixture.dir, { recursive: true, force: true });
});

test("builder refuses a scorecard with empty provider/model", () => {
  const fixture = makeFixture({ mutateScorecard: (c) => (c.provider = { name: "anthropic", model: "" }) });
  assert.equal(fixture.build.status, 1);
  assert.match(fixture.build.stderr, /provider\.model missing\/empty/);
  rmSync(fixture.dir, { recursive: true, force: true });
});

// ── verifier fail-closed (manifest-side tampering) ───────────────────────────

test("verifier rejects a manifest with NO agentCertification block", () => {
  const fixture = makeFixture();
  assert.equal(fixture.build.status, 0, fixture.build.stderr);
  mutateManifest(fixture, (m) => {
    delete m.agentCertification;
  });
  const res = runVerifier(fixture);
  assert.equal(res.status, 1);
  assert.match(res.stderr, /agentCertification block is missing/);
});

test("verifier rejects malformed scorecardSha256 / evidenceManifestSha256", () => {
  for (const field of ["scorecardSha256", "evidenceManifestSha256"]) {
    const fixture = makeFixture();
    assert.equal(fixture.build.status, 0, fixture.build.stderr);
    mutateManifest(fixture, (m) => {
      m.agentCertification[field] = "not-a-hash";
    });
    const res = runVerifier(fixture);
    assert.equal(res.status, 1, `expected failure for ${field}`);
    assert.match(res.stderr, new RegExp(`agentCertification\\.${field} is not a 64-hex sha256`));
  }
});

test("verifier rejects pre-image executionMode in the manifest block", () => {
  const fixture = makeFixture();
  assert.equal(fixture.build.status, 0, fixture.build.stderr);
  mutateManifest(fixture, (m) => {
    m.agentCertification.executionMode = "in-process";
  });
  const res = runVerifier(fixture);
  assert.equal(res.status, 1);
  assert.match(res.stderr, /executionMode is "in-process"/);
});

test("verifier rejects missing provider/model and workflowRunId", () => {
  const fixture = makeFixture();
  assert.equal(fixture.build.status, 0, fixture.build.stderr);
  mutateManifest(fixture, (m) => {
    m.agentCertification.provider = { name: "", model: "" };
    m.agentCertification.workflowRunId = "";
  });
  const res = runVerifier(fixture);
  assert.equal(res.status, 1);
  assert.match(res.stderr, /provider\.name missing\/empty/);
  assert.match(res.stderr, /provider\.model missing\/empty/);
  assert.match(res.stderr, /workflowRunId missing\/empty/);
});

test("verifier rejects certification digest mismatch vs manifest images (both services)", () => {
  for (const field of ["aiSvcImageDigest", "tutorSvcImageDigest"]) {
    const fixture = makeFixture();
    assert.equal(fixture.build.status, 0, fixture.build.stderr);
    mutateManifest(fixture, (m) => {
      m.agentCertification[field] = `sha256:${"9".repeat(64)}`;
    });
    const res = runVerifier(fixture);
    assert.equal(res.status, 1, `expected failure for ${field}`);
    assert.match(res.stderr, /the certified image is not the image being released/);
  }
});

// ── verifier file bindings (--scorecard / --evidence-manifest) ───────────────

test("verifier rejects a scorecard file whose hash does not match the manifest", () => {
  const fixture = makeFixture();
  assert.equal(fixture.build.status, 0, fixture.build.stderr);
  // Tamper the scorecard AFTER the manifest embedded its hash.
  writeFileSync(fixture.scorecardPath, JSON.stringify(sealedScorecard({ passThreshold: 0.5 })));
  const res = runVerifier(fixture, ["--scorecard", fixture.scorecardPath]);
  assert.equal(res.status, 1);
  assert.match(res.stderr, /!= agentCertification\.scorecardSha256/);
});

test("verifier rejects a MISSING scorecard file passed via --scorecard", () => {
  const fixture = makeFixture();
  assert.equal(fixture.build.status, 0, fixture.build.stderr);
  rmSync(fixture.scorecardPath, { force: true });
  const res = runVerifier(fixture, ["--scorecard", fixture.scorecardPath]);
  assert.equal(res.status, 1);
  assert.match(res.stderr, /cannot read --scorecard/);
});

test("verifier rejects a re-pointed manifest (genuine scorecard, edited image digests)", () => {
  const fixture = makeFixture();
  assert.equal(fixture.build.status, 0, fixture.build.stderr);
  // The attacker edits BOTH the images map and the certification block to a
  // different digest; the scorecard file (hash-bound) still certifies the
  // original digest, so the scorecard-vs-manifest binding must trip.
  mutateManifest(fixture, (m) => {
    m.images["ai-svc"].digest = `sha256:${"9".repeat(64)}`;
    m.agentCertification.aiSvcImageDigest = `sha256:${"9".repeat(64)}`;
  });
  const res = runVerifier(fixture, ["--scorecard", fixture.scorecardPath]);
  assert.equal(res.status, 1);
  assert.match(res.stderr, /the scorecard does not certify the image being released/);
});

test("verifier rejects a tampered evidence-manifest file", () => {
  const fixture = makeFixture();
  assert.equal(fixture.build.status, 0, fixture.build.stderr);
  writeFileSync(fixture.evidenceManifestPath, "{}\n");
  const res = runVerifier(fixture, ["--evidence-manifest", fixture.evidenceManifestPath]);
  assert.equal(res.status, 1);
  assert.match(res.stderr, /!= agentCertification\.evidenceManifestSha256/);
});

test("verifier rejects a stale scorecard (gitSha != manifest commit) via --scorecard", () => {
  const fixture = makeFixture();
  assert.equal(fixture.build.status, 0, fixture.build.stderr);
  // Replace scorecard with one for another commit AND update the embedded
  // hash so ONLY the sha check can catch it.
  const stale = JSON.stringify(sealedScorecard({ gitSha: "cd".repeat(20) }), null, 2) + "\n";
  writeFileSync(fixture.scorecardPath, stale);
  mutateManifest(fixture, (m) => {
    m.agentCertification.scorecardSha256 = sha256Hex(stale);
  });
  const res = runVerifier(fixture, ["--scorecard", fixture.scorecardPath]);
  assert.equal(res.status, 1);
  assert.match(res.stderr, /stale certification/);
});
