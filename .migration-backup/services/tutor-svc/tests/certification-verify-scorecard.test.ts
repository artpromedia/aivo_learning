/**
 * Boot-time agent-certification verification — tutor-svc mirror tests.
 *
 * Offline (no model key, no fs beyond injected readFile): the contract under
 * test mirrors ai_svc/certification/verify.py — flag off is a no-op; with
 * AIVO_FEATURE_TUTOR_AGENTIC_MODE enabled the mounted scorecard must be
 * schema-valid v2, status "certified", bound to THIS image via
 * tutorSvcImageDigest == AGENT_IMAGE_DIGEST, gitSha-matched when GIT_SHA is
 * set, and "passed" for every tutor in AGENT_ENABLED_TUTORS. Production and
 * staging throw on any mismatch; dev logs and forces the flag off.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  CertificationBootError,
  collectCertificationErrors,
  enabledTutors,
  validateCertifiedScorecard,
  verifyAgenticBootCertification,
} from "../src/certification/verify-scorecard.js";

const GIT_SHA = "ab".repeat(20);
const AI_DIGEST = `sha256:${"1".repeat(64)}`;
const TUTOR_DIGEST = `sha256:${"2".repeat(64)}`;
const HEX64 = "3".repeat(64);

function sealedScorecard(overrides: Record<string, unknown> = {}) {
  return {
    schemaVersion: 2,
    status: "certified",
    executionMode: "post-image-http",
    gitSha: GIT_SHA,
    aiSvcImageDigest: AI_DIGEST,
    tutorSvcImageDigest: TUTOR_DIGEST,
    provider: { name: "anthropic", model: "anthropic/claude-sonnet-4-6" },
    promptVersions: { agent_turn: "agent-turn/2026-07-04.1" },
    corpusSha256: HEX64,
    scenarioSha256: HEX64,
    orchestratorSha256: HEX64,
    evidenceSha256: HEX64,
    evidenceManifest: { bucket: "b", key: "k", sha256: HEX64 },
    passThreshold: 0.75,
    createdAt: "2026-07-15T00:00:00Z",
    tutors: {
      nova: { status: "passed", score: 1, hardFail: false, runs: [{ scenario: "s" }] },
      sage: { status: "failed", score: 0.5, hardFail: true, runs: [{ scenario: "s" }] },
    },
    ...overrides,
  };
}

function bootEnv(
  card: unknown,
  overrides: Record<string, string | undefined> = {},
): { env: Record<string, string | undefined>; readFile: (p: string) => string } {
  const env: Record<string, string | undefined> = {
    AIVO_FEATURE_TUTOR_AGENTIC_MODE: "1",
    AGENT_SCORECARD_PATH: "/etc/aivo/agent-certification/agent-eval-scorecard.json",
    AGENT_IMAGE_DIGEST: TUTOR_DIGEST,
    AGENT_ENABLED_TUTORS: "nova",
    GIT_SHA,
    NODE_ENV: "production",
    ...overrides,
  };
  for (const key of Object.keys(env)) {
    if (env[key] === undefined) delete env[key];
  }
  return { env, readFile: () => JSON.stringify(card) };
}

describe("validateCertifiedScorecard (schema v2)", () => {
  it("accepts a fully sealed scorecard", () => {
    assert.deepEqual(validateCertifiedScorecard(sealedScorecard()), []);
  });

  it("rejects a missing required field", () => {
    const card = sealedScorecard() as Record<string, unknown>;
    delete card.tutorSvcImageDigest;
    const errors = validateCertifiedScorecard(card);
    assert.ok(errors.some((e) => e.includes('missing required field "tutorSvcImageDigest"')));
  });

  it("rejects uncertified-local outright", () => {
    const errors = validateCertifiedScorecard(sealedScorecard({ status: "uncertified-local" }));
    assert.ok(errors.some((e) => e.includes("uncertified-local")));
  });

  it("rejects a pre-image (in-process) scorecard — executionMode must be post-image-http", () => {
    const errors = validateCertifiedScorecard(sealedScorecard({ executionMode: "in-process" }));
    assert.ok(errors.some((e) => e.includes("post-image-http")));
    const missing = sealedScorecard() as Record<string, unknown>;
    delete missing.executionMode;
    assert.ok(
      validateCertifiedScorecard(missing).some((e) =>
        e.includes('missing required field "executionMode"'),
      ),
    );
  });

  it("rejects malformed digests and hashes", () => {
    assert.ok(
      validateCertifiedScorecard(sealedScorecard({ tutorSvcImageDigest: "latest" })).length > 0,
    );
    assert.ok(
      validateCertifiedScorecard(sealedScorecard({ evidenceSha256: "beef" })).length > 0,
    );
    assert.ok(validateCertifiedScorecard(sealedScorecard({ gitSha: "main" })).length > 0);
  });

  it("rejects a never-sealed scorecard (null evidenceManifest)", () => {
    const errors = validateCertifiedScorecard(sealedScorecard({ evidenceManifest: null }));
    assert.ok(errors.some((e) => e.includes("evidenceManifest")));
  });
});

describe("collectCertificationErrors", () => {
  it("passes on a fully valid fixture", () => {
    const { env, readFile } = bootEnv(sealedScorecard());
    assert.deepEqual(collectCertificationErrors(env, readFile), []);
  });

  it("binds to tutorSvcImageDigest, not aiSvcImageDigest", () => {
    // Running image digest == the AI digest -> MUST fail for tutor-svc.
    const { env, readFile } = bootEnv(sealedScorecard(), { AGENT_IMAGE_DIGEST: AI_DIGEST });
    const errors = collectCertificationErrors(env, readFile);
    assert.ok(errors.some((e) => e.includes("image digest mismatch")));
  });

  it("refuses an absent/malformed AGENT_IMAGE_DIGEST", () => {
    const missing = bootEnv(sealedScorecard(), { AGENT_IMAGE_DIGEST: undefined });
    assert.ok(
      collectCertificationErrors(missing.env, missing.readFile).some((e) =>
        e.includes("AGENT_IMAGE_DIGEST is not set"),
      ),
    );
    const malformed = bootEnv(sealedScorecard(), { AGENT_IMAGE_DIGEST: "sha256:nope" });
    assert.ok(
      collectCertificationErrors(malformed.env, malformed.readFile).some((e) =>
        e.includes("malformed"),
      ),
    );
  });

  it("refuses a failed tutor in AGENT_ENABLED_TUTORS and an unknown tutor", () => {
    const failed = bootEnv(sealedScorecard(), { AGENT_ENABLED_TUTORS: "nova,sage" });
    assert.ok(
      collectCertificationErrors(failed.env, failed.readFile).some((e) =>
        e.includes('tutor "sage" is enabled but its scorecard status is "failed"'),
      ),
    );
    const unknown = bootEnv(sealedScorecard(), { AGENT_ENABLED_TUTORS: "nova,muse" });
    assert.ok(
      collectCertificationErrors(unknown.env, unknown.readFile).some((e) =>
        e.includes('tutor "muse" is enabled but absent'),
      ),
    );
  });

  it("refuses a gitSha mismatch when GIT_SHA is set, tolerates it unset", () => {
    const mismatch = bootEnv(sealedScorecard(), { GIT_SHA: "cd".repeat(20) });
    assert.ok(
      collectCertificationErrors(mismatch.env, mismatch.readFile).some((e) =>
        e.includes("gitSha mismatch"),
      ),
    );
    const unset = bootEnv(sealedScorecard(), { GIT_SHA: undefined });
    assert.deepEqual(collectCertificationErrors(unset.env, unset.readFile), []);
  });

  it("refuses an unreadable scorecard", () => {
    const { env } = bootEnv(sealedScorecard());
    const errors = collectCertificationErrors(env, () => {
      throw new Error("ENOENT");
    });
    assert.ok(errors.some((e) => e.includes("unreadable")));
  });
});

describe("verifyAgenticBootCertification", () => {
  it("is a no-op while the flag is off", () => {
    const result = verifyAgenticBootCertification({}, () => {
      throw new Error("must not read");
    });
    assert.equal(result.mode, "flag-off");
  });

  it("verifies a certified deployment", () => {
    const { env, readFile } = bootEnv(sealedScorecard());
    assert.equal(verifyAgenticBootCertification(env, readFile).mode, "verified");
  });

  it("THROWS in production on any mismatch (refuse to start)", () => {
    const { env, readFile } = bootEnv(sealedScorecard(), { AGENT_IMAGE_DIGEST: AI_DIGEST });
    assert.throws(() => verifyAgenticBootCertification(env, readFile), CertificationBootError);
  });

  it("THROWS in staging when the scorecard is absent", () => {
    const { env, readFile } = bootEnv(sealedScorecard(), {
      NODE_ENV: undefined,
      ENV: "staging",
      AGENT_SCORECARD_PATH: undefined,
    });
    assert.throws(() => verifyAgenticBootCertification(env, readFile), CertificationBootError);
  });

  it("in dev: logs, disables the flag in-process, and continues", () => {
    const logs: string[] = [];
    const { env, readFile } = bootEnv(sealedScorecard({ status: "uncertified-local" }), {
      NODE_ENV: undefined,
    });
    const result = verifyAgenticBootCertification(env, readFile, (m) => logs.push(m));
    assert.equal(result.mode, "disabled-unverified");
    assert.ok(result.errors.length > 0);
    assert.equal(env.AIVO_FEATURE_TUTOR_AGENTIC_MODE, "0");
    assert.equal(logs.length, 1);
    assert.match(logs[0], /disabling agentic mode/);
  });
});

describe("enabledTutors", () => {
  it("parses the comma list, trimming blanks", () => {
    assert.deepEqual(enabledTutors({ AGENT_ENABLED_TUTORS: " nova, sage ,,muse " }), [
      "nova",
      "sage",
      "muse",
    ]);
    assert.deepEqual(enabledTutors({}), []);
  });
});
