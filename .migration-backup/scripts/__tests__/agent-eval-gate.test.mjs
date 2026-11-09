/**
 * Tests for the agent:eval gate (scripts/ci/agent-eval-gate.mjs).
 *
 * Builds a sealed, evidence-bound scorecard (mirroring how the Python eval
 * seals it — compact separators, sorted keys) and asserts the gate passes it;
 * then mutates each invariant and asserts the gate fails closed.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { writeFileSync, mkdtempSync } from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const GATE = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "ci",
  "agent-eval-gate.mjs",
);

function stableStringify(obj) {
  if (obj === null || typeof obj !== "object") return JSON.stringify(obj);
  if (Array.isArray(obj)) return "[" + obj.map(stableStringify).join(",") + "]";
  const keys = Object.keys(obj).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + stableStringify(obj[k])).join(",") + "}";
}

const SHA64 = "a".repeat(64);

function sealedScorecard(overrides = {}) {
  const card = {
    passThreshold: 0.75,
    evidence: {
      gitSha: "0123456789abcdef0123456789abcdef01234567",
      aiSvcImageDigest: "sha256:" + SHA64,
      tutorSvcImageDigest: "sha256:" + "b".repeat(64),
      provider: "anthropic",
      corpusHash: "sha256:" + "c".repeat(64),
      scenarioCount: 3,
      models: ["anthropic/claude-sonnet-4-6"],
    },
    tutors: {
      nova: { status: "passed", score: 0.9, hardFail: false, runs: [] },
      sage: { status: "passed", score: 0.8, hardFail: false, runs: [] },
    },
    ...overrides,
  };
  if (overrides.evidence) card.evidence = { ...card.evidence, ...overrides.evidence };
  if (overrides.tutors) card.tutors = overrides.tutors;
  const body = stableStringify(card);
  card.evidence.evidenceDigest = "sha256:" + createHash("sha256").update(body).digest("hex");
  return card;
}

function runGate(card, env = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), "agent-eval-"));
  const file = path.join(dir, "scorecard.json");
  writeFileSync(file, JSON.stringify(card, null, 2));
  try {
    execFileSync("node", [GATE, "--scorecard", file], {
      encoding: "utf8",
      env: { ...process.env, ...env },
    });
    return { code: 0 };
  } catch (err) {
    return { code: err.status ?? 1, out: `${err.stdout ?? ""}${err.stderr ?? ""}` };
  }
}

test("passes a valid sealed scorecard", () => {
  assert.equal(runGate(sealedScorecard()).code, 0);
});

test("fails when a tutor did not pass", () => {
  const card = sealedScorecard({
    tutors: { nova: { status: "failed", score: 0.4, hardFail: true, runs: [] } },
  });
  assert.equal(runGate(card).code, 1);
});

test("fails when the evidence digest is tampered (broken seal)", () => {
  const card = sealedScorecard();
  card.evidence.evidenceDigest = "sha256:" + "0".repeat(64);
  assert.equal(runGate(card).code, 1);
});

test("fails when an image digest is missing", () => {
  const card = sealedScorecard();
  delete card.evidence.aiSvcImageDigest;
  assert.equal(runGate(card).code, 1);
});

test("fails when models is empty (no live provider)", () => {
  const card = sealedScorecard({ evidence: { models: [] } });
  assert.equal(runGate(card).code, 1);
});

test("fails when a tampered body no longer matches the seal", () => {
  const card = sealedScorecard();
  // Change a bound value AFTER sealing — digest no longer matches.
  card.evidence.gitSha = "ffffffffffffffffffffffffffffffffffffffff";
  assert.equal(runGate(card).code, 1);
});

test("strict binding: EXPECT_GIT_SHA mismatch fails", () => {
  const card = sealedScorecard();
  assert.equal(runGate(card, { EXPECT_GIT_SHA: "deadbeef" }).code, 1);
});

test("strict binding: matching EXPECT_GIT_SHA passes", () => {
  const card = sealedScorecard();
  assert.equal(runGate(card, { EXPECT_GIT_SHA: card.evidence.gitSha }).code, 0);
});
