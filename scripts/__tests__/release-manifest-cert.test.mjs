/**
 * Tests for the release-manifest certification-evidence binding
 * (verify-release-manifest.mjs). Proves the manifest is bound to the exact
 * ai-svc/tutor-svc image digests + provider/model + sealed scorecard and
 * evidence-manifest hashes. Certification is mandatory for every manifest.
 *
 * Also pins the MOBILE store-release evidence binding
 * (--require-mobile-evidence): missing block, evidence-hash mismatch, wrong
 * bundle id, wrong profile, --latest-style submission, stale evidence, commit
 * mismatch and empty build/submission ids must all reject.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadStoreContract } from "../check-mobile-store-identity.mjs";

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

function runVerify(m, { extraArgs = [], files = {} } = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), "manifest-cert-"));
  const mf = path.join(dir, "manifest.json");
  const cf = path.join(dir, "components.json");
  writeFileSync(mf, JSON.stringify(m, null, 2));
  writeFileSync(cf, JSON.stringify(COMPONENTS, null, 2));
  const resolvedExtra = [...extraArgs];
  for (const [name, contents] of Object.entries(files)) {
    const p = path.join(dir, name);
    writeFileSync(p, contents);
    // Any "@<name>" placeholder in extraArgs becomes the written file's path.
    for (let i = 0; i < resolvedExtra.length; i += 1) {
      if (resolvedExtra[i] === `@${name}`) resolvedExtra[i] = p;
    }
  }
  const argv = [VERIFY, "--manifest", mf, "--components-json", cf, ...resolvedExtra];
  try {
    const out = execFileSync("node", argv, { encoding: "utf8" });
    return { code: 0, out };
  } catch (err) {
    return { code: err.status ?? 1, out: `${err.stdout ?? ""}${err.stderr ?? ""}` };
  }
}

/* ---------------------------------------------------------------------------
 * Mobile store-release evidence binding (--require-mobile-evidence).
 * Identity values come from the real store contract — never restated.
 * ------------------------------------------------------------------------- */

const CONTRACT = loadStoreContract();
const IOS_BUILD = "11111111-2222-3333-4444-555555555555";
const ANDROID_BUILD = "66666666-7777-8888-9999-000000000000";
const IOS_SUBMISSION = "aaaa1111-0000-0000-0000-000000000001";
const ANDROID_SUBMISSION = "bbbb2222-0000-0000-0000-000000000002";

function mobileEvidence(overrides = {}) {
  return {
    track: "production",
    version: "1.0.0",
    profile: "production",
    generatedAt: new Date().toISOString(),
    gitSha: COMMIT,
    treeSha: "f".repeat(40),
    iosBundleId: CONTRACT.iosBundleId,
    androidPackage: CONTRACT.androidPackage,
    submitMode: "exact-id",
    usedLatestFlag: false,
    builds: [
      { platform: "ios", buildId: IOS_BUILD, status: "FINISHED" },
      { platform: "android", buildId: ANDROID_BUILD, status: "FINISHED" },
    ],
    iosSubmissionId: IOS_SUBMISSION,
    androidSubmissionId: ANDROID_SUBMISSION,
    submissions: [
      { platform: "ios", id: IOS_SUBMISSION, status: "FINISHED" },
      { platform: "android", id: ANDROID_SUBMISSION, status: "FINISHED" },
    ],
    result: "PASS",
    problems: [],
    ...overrides,
  };
}

/** Manifest + serialized evidence + mobileRelease block, all consistent. */
function mobileFixture({ evidenceOverrides = {}, blockOverrides = {}, tamperBytes = false } = {}) {
  const ev = mobileEvidence(evidenceOverrides);
  const bytes = `${JSON.stringify(ev, null, 2)}\n`;
  const block = {
    evidenceSha256: createHash("sha256").update(bytes).digest("hex"),
    gitSha: ev.gitSha,
    iosBuildId: ev.builds.find((b) => b.platform === "ios")?.buildId ?? null,
    androidBuildId: ev.builds.find((b) => b.platform === "android")?.buildId ?? null,
    iosBundleId: ev.iosBundleId,
    androidPackage: ev.androidPackage,
    iosSubmissionId: ev.iosSubmissionId,
    androidSubmissionId: ev.androidSubmissionId,
    profile: ev.profile,
    track: ev.track,
    submitMode: ev.submitMode,
    evidenceGeneratedAt: ev.generatedAt,
    ...blockOverrides,
  };
  const m = manifest({ mobileRelease: block });
  const fileBytes = tamperBytes ? bytes.replace(IOS_BUILD, ANDROID_BUILD) : bytes;
  return { m, fileBytes };
}

function runMobileVerify(fixture, extraArgs = []) {
  return runVerify(fixture.m, {
    extraArgs: [
      "--require-mobile-evidence",
      "--mobile-evidence",
      "@mobile-release-evidence.json",
      ...extraArgs,
    ],
    files: { "mobile-release-evidence.json": fixture.fileBytes },
  });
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

/* ---------------------------------------------------------------------------
 * --require-mobile-evidence
 * ------------------------------------------------------------------------- */

test("mobile: fully bound evidence passes with --require-mobile-evidence", () => {
  const res = runMobileVerify(mobileFixture());
  assert.equal(res.code, 0, res.out);
  assert.match(res.out ?? "", /mobile store-release evidence bound/);
});

test("mobile: a manifest WITHOUT mobileRelease still passes when the flag is off (regression)", () => {
  assert.equal(runVerify(manifest()).code, 0);
});

test("mobile: --require-mobile-evidence fails when manifest.mobileRelease is missing", () => {
  const res = runVerify(manifest(), { extraArgs: ["--require-mobile-evidence"] });
  assert.equal(res.code, 1);
  assert.match(res.out, /mobileRelease is missing/);
});

test("mobile: tampered evidence bytes (sha mismatch) reject", () => {
  const res = runMobileVerify(mobileFixture({ tamperBytes: true }));
  assert.equal(res.code, 1);
  assert.match(res.out, /evidenceSha256/);
});

test("mobile: wrong iOS bundle id rejects (android package smuggled in)", () => {
  const res = runMobileVerify(
    mobileFixture({
      evidenceOverrides: { iosBundleId: CONTRACT.androidPackage },
    }),
  );
  assert.equal(res.code, 1);
  assert.match(res.out, /iosBundleId/);
});

test("mobile: non-production profile rejects", () => {
  const res = runMobileVerify(mobileFixture({ evidenceOverrides: { profile: "preview" } }));
  assert.equal(res.code, 1);
  assert.match(res.out, /profile/);
});

test("mobile: --latest-style submission evidence rejects (submitMode)", () => {
  const res = runMobileVerify(
    mobileFixture({ evidenceOverrides: { submitMode: "latest", usedLatestFlag: true } }),
  );
  assert.equal(res.code, 1);
  assert.match(res.out, /exact-build-id|exact-id/);
});

test("mobile: stale evidence rejects under --max-age-hours; fresh passes", () => {
  const stale = mobileFixture({
    evidenceOverrides: { generatedAt: new Date(Date.now() - 200 * 3_600_000).toISOString() },
  });
  const resStale = runMobileVerify(stale, ["--max-age-hours", "168"]);
  assert.equal(resStale.code, 1);
  assert.match(resStale.out, /stale/);
  const resFresh = runMobileVerify(mobileFixture(), ["--max-age-hours", "168"]);
  assert.equal(resFresh.code, 0, resFresh.out);
});

test("mobile: evidence for another commit rejects (gitSha mismatch)", () => {
  const other = "fedcba9876543210fedcba9876543210fedcba98";
  const res = runMobileVerify(
    mobileFixture({ evidenceOverrides: { gitSha: other }, blockOverrides: { gitSha: other } }),
  );
  assert.equal(res.code, 1);
  assert.match(res.out, /gitSha/);
});

test("mobile: empty build/submission ids reject", () => {
  const noSubmission = runMobileVerify(
    mobileFixture({
      evidenceOverrides: { iosSubmissionId: "" },
      blockOverrides: { iosSubmissionId: "" },
    }),
  );
  assert.equal(noSubmission.code, 1);
  assert.match(noSubmission.out, /iosSubmissionId/);

  const noBuild = runMobileVerify(
    mobileFixture({
      evidenceOverrides: {
        builds: [
          { platform: "ios", buildId: "", status: "FINISHED" },
          { platform: "android", buildId: ANDROID_BUILD, status: "FINISHED" },
        ],
      },
      blockOverrides: { iosBuildId: "" },
    }),
  );
  assert.equal(noBuild.code, 1);
  assert.match(noBuild.out, /iosBuildId/);
});

test("mobile: a FAIL-result evidence file never verifies", () => {
  const res = runMobileVerify(mobileFixture({ evidenceOverrides: { result: "FAIL" } }));
  assert.equal(res.code, 1);
  assert.match(res.out, /PASS evidence/);
});

/* ---------------------------------------------------------------------------
 * Evidence-only binding: the manifest predates the Mobile Release for its
 * commit, so the evidence on hand is held to the same checks directly.
 * ------------------------------------------------------------------------- */

function evidenceOnly(evidenceOverrides = {}) {
  const f = mobileFixture({ evidenceOverrides });
  delete f.m.mobileRelease;
  return f;
}

const FP_IOS = "081a4f74b8382c9bdf923beb049396205f0d04e6";
const FP_ANDROID = "c6b0758113715f09643a47d77446f1b54d6f6eb8";
const carryForward = (overrides = {}) => ({
  releaseMode: "carry-forward",
  builds: [
    { platform: "ios", buildId: IOS_BUILD, status: "FINISHED", runtimeVersion: FP_IOS },
    { platform: "android", buildId: ANDROID_BUILD, status: "FINISHED", runtimeVersion: FP_ANDROID },
  ],
  nativeFingerprints: { ios: FP_IOS, android: FP_ANDROID },
  nativeBaseline: { gitSha: "d".repeat(40), runId: "36711489703", evidenceSha256: "e".repeat(64) },
  ...overrides,
});

test("evidence-only binding: exact evidence for the manifest commit passes", () => {
  assert.equal(runMobileVerify(evidenceOnly()).code, 0);
});

test("evidence-only binding: another commit's evidence is refused", () => {
  const r = runMobileVerify(evidenceOnly({ gitSha: "9".repeat(40) }));
  assert.equal(r.code, 1);
  assert.match(r.out, /gitSha/);
});

test("evidence-only binding: an internal-track release is refused", () => {
  assert.equal(runMobileVerify(evidenceOnly({ track: "internal" })).code, 1);
});

test("evidence-only binding: no manifest block and no evidence file is refused", () => {
  const m = manifest();
  delete m.mobileRelease;
  const r = runVerify(m, { extraArgs: ["--require-mobile-evidence"] });
  assert.equal(r.code, 1);
  assert.match(r.out, /mobileRelease is missing/);
});

test("carry-forward evidence passes only with matching fingerprints and a well-formed native baseline", () => {
  assert.equal(runMobileVerify(evidenceOnly(carryForward())).code, 0);
  assert.equal(runMobileVerify(mobileFixture({ evidenceOverrides: carryForward() })).code, 0, "bound in the manifest too");
  assert.equal(runMobileVerify(evidenceOnly(carryForward({ nativeFingerprints: { ios: "0".repeat(40), android: FP_ANDROID } }))).code, 1);
  assert.equal(runMobileVerify(evidenceOnly(carryForward({ nativeBaseline: { gitSha: "d".repeat(40), runId: "x", evidenceSha256: "e".repeat(64) } }))).code, 1);
  assert.equal(runMobileVerify(evidenceOnly(carryForward({ nativeBaseline: undefined }))).code, 1);
  assert.equal(runMobileVerify(evidenceOnly({ releaseMode: "mystery" })).code, 1);
});
