// =============================================================================
// verify-agent-scorecard.test.mjs        (pnpm agent:eval:verify:test)
// -----------------------------------------------------------------------------
// Offline regression tests for scripts/ci/verify-agent-scorecard.mjs.
// No model key, no network: fixtures are constructed on disk exactly as the
// eval + sealer would write them, with REAL working-tree hashes obtained from
// the same python CLI the verifier spawns
// (services/ai-svc/tests/agent_quality_eval/corpus.py --json).
//
// Run: node --test scripts/ci/__tests__/verify-agent-scorecard.test.mjs
// =============================================================================

import { test, before } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, "..", "..", "..");
const VERIFIER = join(REPO_ROOT, "scripts", "ci", "verify-agent-scorecard.mjs");
const HASH_CLI = join(
  REPO_ROOT,
  "services",
  "ai-svc",
  "tests",
  "agent_quality_eval",
  "corpus.py"
);

const GIT_SHA = "ab".repeat(20);
const AI_DIGEST = `sha256:${"1".repeat(64)}`;
const TUTOR_DIGEST = `sha256:${"2".repeat(64)}`;
const MODEL = "anthropic/claude-sonnet-4-6";
const SCENARIOS = [
  "on_track_advances",
  "repeated_misses_scaffold",
  "frustration_break",
  "low_verbal_no_freetext",
];

let tree; // working-tree hashes, fetched once

before(() => {
  const res = spawnSync("python3", [HASH_CLI, "--json"], { cwd: REPO_ROOT, encoding: "utf8" });
  assert.equal(res.status, 0, `hash CLI failed: ${res.stderr}`);
  tree = JSON.parse(res.stdout);
});

function sha256Hex(buf) {
  return createHash("sha256").update(buf).digest("hex");
}

function buildTutors() {
  const tutors = {};
  for (const tutor of tree.evalTutors) {
    tutors[tutor] = {
      status: "passed",
      score: 1.0,
      hardFail: false,
      runs: SCENARIOS.map((scenario) => ({
        scenario,
        chosen: "advance",
        ok: true,
        verdict: "acceptable:advance",
      })),
    };
  }
  return tutors;
}

function buildEvidenceLines(tutors, model = MODEL) {
  const lines = [];
  for (const [tutor, entry] of Object.entries(tutors)) {
    for (const run of entry.runs) {
      lines.push({
        type: "model_round_trip",
        ts: "2026-07-15T00:00:00Z",
        tutor,
        scenario: run.scenario,
        request: { systemPrompt: "sys", userPrompt: "user", modelChain: [model] },
        response: { content: "{}", model, promptTokens: 10, completionTokens: 5 },
        live: true,
      });
    }
  }
  return lines;
}

/**
 * Writes a complete sealed fixture (scorecard + evidence + manifest) into a
 * fresh temp dir. `mutate` hooks let each test corrupt one aspect.
 */
function writeFixture({
  mutateCard = () => {},
  mutateEvidence = (lines) => lines,
  skipEvidenceFile = false,
  breakEvidenceHash = false,
} = {}) {
  const dir = mkdtempSync(join(tmpdir(), "agent-scorecard-test-"));
  const tutors = buildTutors();
  let lines = buildEvidenceLines(tutors);
  lines = mutateEvidence(lines);
  const evidenceRaw = lines.map((l) => JSON.stringify(l)).join("\n") + "\n";
  const evidencePath = join(dir, "evidence.jsonl");
  if (!skipEvidenceFile) writeFileSync(evidencePath, evidenceRaw);

  const evidenceSha = breakEvidenceHash ? "0".repeat(64) : sha256Hex(evidenceRaw);
  const manifest = {
    bucket: "aivo-agent-eval",
    key: `agent-eval/${GIT_SHA}/${AI_DIGEST}/evidence.jsonl`,
    sha256: evidenceSha,
    sizeBytes: Buffer.byteLength(evidenceRaw),
    kmsKeyId: "alias/aivo-agent-eval",
    uploadedAt: "2026-07-15T00:00:00Z",
  };
  const manifestRaw = JSON.stringify(manifest, null, 2) + "\n";
  const manifestPath = join(dir, "agent-eval-evidence-manifest.json");
  writeFileSync(manifestPath, manifestRaw);

  const card = {
    schemaVersion: 2,
    status: "certified",
    executionMode: "post-image-http",
    gitSha: GIT_SHA,
    aiSvcImageDigest: AI_DIGEST,
    tutorSvcImageDigest: TUTOR_DIGEST,
    provider: { name: "anthropic", model: MODEL },
    promptVersions: { ...tree.promptVersions },
    corpusSha256: tree.corpusSha256,
    scenarioSha256: tree.scenarioSha256,
    orchestratorSha256: tree.orchestratorSha256,
    evidenceSha256: evidenceSha,
    evidenceManifest: {
      bucket: manifest.bucket,
      key: manifest.key,
      sha256: sha256Hex(manifestRaw),
    },
    passThreshold: tree.passThreshold,
    createdAt: "2026-07-15T00:00:00Z",
    tutors,
  };
  mutateCard(card);
  const scorecardPath = join(dir, "agent-eval-scorecard.json");
  writeFileSync(scorecardPath, JSON.stringify(card, null, 2) + "\n");
  return { dir, scorecardPath, evidencePath, manifestPath };
}

function runVerifier(fixture, extraArgs = []) {
  const res = spawnSync(
    "node",
    [
      VERIFIER,
      "--scorecard",
      fixture.scorecardPath,
      "--evidence",
      fixture.evidencePath,
      "--manifest",
      fixture.manifestPath,
      ...extraArgs,
    ],
    { cwd: REPO_ROOT, encoding: "utf8" }
  );
  rmSync(fixture.dir, { recursive: true, force: true });
  return res;
}

// ── happy path ───────────────────────────────────────────────────────────────

test("happy path: sealed scorecard + matching evidence verifies", () => {
  const res = runVerifier(writeFixture(), [
    "--git-sha",
    GIT_SHA,
    "--expect-provider",
    "anthropic",
    "--expect-model",
    MODEL,
  ]);
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /OK: scorecard certifies 14 tutor\(s\)/);
});

test("manifest-only mode: evidence absent but hash chain intact verifies", () => {
  const res = runVerifier(writeFixture({ skipEvidenceFile: true }), ["--git-sha", GIT_SHA]);
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /verified the manifest hash chain only/);
});

test("owned serving identity verifies only with matching owned model evidence", () => {
  const model = "aivo-educore";
  const res = runVerifier(writeFixture({
    mutateCard: (card) => { card.provider = { name: "aivo", model }; },
    mutateEvidence: (lines) => lines.map((line) => ({
      ...line,
      request: { ...line.request, modelChain: [model] },
      response: { ...line.response, model },
    })),
  }), ["--expect-provider", "aivo", "--expect-model", model]);
  assert.equal(res.status, 0, res.stderr);
});

test("owned scorecard cannot certify responses served by the vendor input", () => {
  const res = runVerifier(writeFixture({
    mutateCard: (card) => { card.provider = { name: "aivo", model: "aivo-educore" }; },
  }), ["--expect-provider", "aivo", "--expect-model", "aivo-educore"]);
  assert.equal(res.status, 1);
  assert.match(res.stderr, /model drift\/fallback poisoned the run/);
});

// ── schema rejection ─────────────────────────────────────────────────────────

test("schema: missing required field is fatal", () => {
  const res = runVerifier(
    writeFixture({
      mutateCard: (c) => {
        delete c.tutorSvcImageDigest;
      },
    })
  );
  assert.equal(res.status, 1);
  assert.match(res.stderr, /missing required field "tutorSvcImageDigest"/);
});

test("schema: wrong schemaVersion is fatal", () => {
  const res = runVerifier(writeFixture({ mutateCard: (c) => (c.schemaVersion = 1) }));
  assert.equal(res.status, 1);
  assert.match(res.stderr, /schemaVersion must be 2/);
});

test("status uncertified-local is rejected outright", () => {
  const res = runVerifier(writeFixture({ mutateCard: (c) => (c.status = "uncertified-local") }));
  assert.equal(res.status, 1);
  assert.match(res.stderr, /uncertified-local/);
});

test("never-sealed scorecard (null evidenceManifest) is rejected", () => {
  const res = runVerifier(writeFixture({ mutateCard: (c) => (c.evidenceManifest = null) }));
  assert.equal(res.status, 1);
  assert.match(res.stderr, /status must be "certified"|evidenceManifest/);
});

// ── execution mode (pre-image scorecards never certify) ─────────────────────

test("pre-image executionMode (in-process) is rejected", () => {
  const res = runVerifier(writeFixture({ mutateCard: (c) => (c.executionMode = "in-process") }));
  assert.equal(res.status, 1);
  assert.match(res.stderr, /executionMode is "in-process"/);
  assert.match(res.stderr, /can never certify a release/);
});

test("missing executionMode field is fatal", () => {
  const res = runVerifier(
    writeFixture({
      mutateCard: (c) => {
        delete c.executionMode;
      },
    })
  );
  assert.equal(res.status, 1);
  assert.match(res.stderr, /missing required field "executionMode"/);
});

test("unknown executionMode value is fatal", () => {
  const res = runVerifier(writeFixture({ mutateCard: (c) => (c.executionMode = "replay") }));
  assert.equal(res.status, 1);
  assert.match(res.stderr, /executionMode is "replay"/);
});

// ── missing scorecard entirely ───────────────────────────────────────────────

test("missing scorecard file entirely is fatal", () => {
  const fixture = writeFixture();
  rmSync(fixture.scorecardPath, { force: true });
  const res = runVerifier(fixture);
  assert.equal(res.status, 1);
  assert.match(res.stderr, /cannot read scorecard/);
});

// ── digest discipline ────────────────────────────────────────────────────────

test("digest regex: malformed image digest is fatal", () => {
  for (const bad of ["sha256:short", "sha256:" + "g".repeat(64), "latest", ""]) {
    const res = runVerifier(writeFixture({ mutateCard: (c) => (c.aiSvcImageDigest = bad) }));
    assert.equal(res.status, 1, `expected failure for ${JSON.stringify(bad)}`);
    assert.match(res.stderr, /aiSvcImageDigest is not a valid sha256 image digest/);
  }
});

test("identical ai-svc and tutor-svc digests are rejected", () => {
  const res = runVerifier(
    writeFixture({ mutateCard: (c) => (c.tutorSvcImageDigest = c.aiSvcImageDigest) })
  );
  assert.equal(res.status, 1);
  assert.match(res.stderr, /can never share a digest/);
});

test("gitSha mismatch against --git-sha is fatal", () => {
  const res = runVerifier(writeFixture(), ["--git-sha", "cd".repeat(20)]);
  assert.equal(res.status, 1);
  assert.match(res.stderr, /gitSha mismatch/);
});

// ── provider drift ───────────────────────────────────────────────────────────

test("provider drift: --expect-model mismatch is fatal", () => {
  const res = runVerifier(writeFixture(), ["--expect-model", "anthropic/claude-opus-4-7"]);
  assert.equal(res.status, 1);
  assert.match(res.stderr, /provider drift: scorecard provider\.model/);
});

test("provider drift: --expect-provider mismatch is fatal", () => {
  const res = runVerifier(writeFixture(), ["--expect-provider", "openai"]);
  assert.equal(res.status, 1);
  assert.match(res.stderr, /provider drift: scorecard provider\.name/);
});

// ── working-tree drift ───────────────────────────────────────────────────────

test("corpus hash mismatch vs working tree is fatal", () => {
  const res = runVerifier(writeFixture({ mutateCard: (c) => (c.corpusSha256 = "0".repeat(64)) }));
  assert.equal(res.status, 1);
  assert.match(res.stderr, /corpusSha256 mismatch vs working tree/);
});

test("orchestrator hash mismatch vs working tree is fatal", () => {
  const res = runVerifier(
    writeFixture({ mutateCard: (c) => (c.orchestratorSha256 = "0".repeat(64)) })
  );
  assert.equal(res.status, 1);
  assert.match(res.stderr, /orchestratorSha256 mismatch vs working tree/);
});

test("prompt-version drift vs working tree is fatal", () => {
  const res = runVerifier(
    writeFixture({
      mutateCard: (c) => (c.promptVersions.agent_turn = "agent-turn/1999-01-01.1"),
    })
  );
  assert.equal(res.status, 1);
  assert.match(res.stderr, /promptVersions\["agent_turn"\] drift/);
});

// ── evidence rejection ───────────────────────────────────────────────────────

test("scripted/fallback evidence markers are rejected", () => {
  const res = runVerifier(
    writeFixture({
      mutateEvidence: (lines) => {
        lines[0] = { ...lines[0], scripted: true };
        return lines;
      },
    })
  );
  assert.equal(res.status, 1);
  assert.match(res.stderr, /scripted\/fallback\/non-live entry/);
});

test("a run with zero live round-trips is rejected", () => {
  const res = runVerifier(
    writeFixture({
      // Drop nova's frustration_break round-trip entirely.
      mutateEvidence: (lines) =>
        lines.filter((l) => !(l.tutor === "nova" && l.scenario === "frustration_break")),
    })
  );
  assert.equal(res.status, 1);
  assert.match(res.stderr, /tutors\["nova"\] run "frustration_break" has ZERO live provider round-trips/);
});

test("evidence served by a different model is rejected", () => {
  const res = runVerifier(
    writeFixture({
      mutateEvidence: (lines) => {
        lines[3] = {
          ...lines[3],
          response: { ...lines[3].response, model: "gemini/gemini-3.0-pro" },
        };
        return lines;
      },
    })
  );
  assert.equal(res.status, 1);
  assert.match(res.stderr, /served by "gemini\/gemini-3.0-pro"/);
});

test("tampered evidence file (hash mismatch) is rejected", () => {
  const res = runVerifier(writeFixture({ breakEvidenceHash: true }));
  assert.equal(res.status, 1);
  assert.match(res.stderr, /evidence was altered after the eval|sha256 .* != scorecard evidenceSha256/);
});

test("missing evidence file with a broken manifest chain is rejected", () => {
  const fixture = writeFixture({ skipEvidenceFile: true });
  rmSync(fixture.manifestPath, { force: true });
  const res = runVerifier(fixture);
  assert.equal(res.status, 1);
  assert.match(res.stderr, /cannot verify evidence at all/);
});

test("missing evidence file with a tampered manifest is rejected", () => {
  const fixture = writeFixture({ skipEvidenceFile: true });
  writeFileSync(
    fixture.manifestPath,
    JSON.stringify({ bucket: "aivo-agent-eval", key: "other", sha256: "9".repeat(64) }) + "\n"
  );
  const res = runVerifier(fixture);
  assert.equal(res.status, 1);
  assert.match(res.stderr, /manifest\.sha256 .*!= scorecard evidenceSha256|manifest was altered after sealing/);
});

test("failed tutor in a sealed scorecard is rejected", () => {
  const res = runVerifier(
    writeFixture({
      mutateCard: (c) => {
        c.tutors.nova.status = "failed";
        c.tutors.nova.hardFail = true;
      },
    })
  );
  assert.equal(res.status, 1);
  assert.match(res.stderr, /tutors\["nova"\]: status "failed"/);
  assert.match(res.stderr, /hardFail=true/);
});
