/**
 * Residual follow-ups (ADR 0009):
 *   - dual-read placement parity (migration doc §5) — the pure comparator
 *     behind GET /profile/dual-read;
 *   - exit-ticket → learner-voice + break-telemetry evidence extraction;
 *   - synthesizer surfaces learner voice with citations.
 * Pure — no DB, no Fastify.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { comparePlacements } from "../src/routes/learner-adaptive-profile.js";
import { extractBaselineEvidence } from "../src/services/evidence-extractor.js";
import {
  synthesizeProfileRevision,
  type PersistedEvidence,
} from "../src/services/profile-synthesizer.js";

const PLACEMENT = {
  targetGrade: "4",
  currentInstructionalLevel: "3",
  currentIndependentLevel: "3",
  currentSupportedLevel: "4",
  confidence: 0.8,
};

test("comparePlacements: identical placements are consistent", () => {
  const out = comparePlacements({ math: PLACEMENT }, { math: { ...PLACEMENT } });
  assert.equal(out.consistent, true);
  assert.deepEqual(out.diffs, []);
});

test("comparePlacements: a moved independent level is a rule-A violation diff", () => {
  const out = comparePlacements(
    { math: PLACEMENT },
    { math: { ...PLACEMENT, currentIndependentLevel: "4" } },
  );
  assert.equal(out.consistent, false);
  assert.deepEqual(out.diffs, [
    { subject: "math", field: "currentIndependentLevel", baseline: "3", synthesized: "4" },
  ]);
});

test("comparePlacements: a subject missing on one side is reported, not ignored", () => {
  const out = comparePlacements({ math: PLACEMENT }, {});
  assert.equal(out.consistent, false);
  assert.deepEqual(out.diffs, [{ subject: "math", missingIn: "synthesized" }]);
});

test("exit ticket extracts as learner self-report + neutral break telemetry", () => {
  const out = extractBaselineEvidence({
    adaptiveProfileRow: null,
    learnerProfileRow: null,
    baselineSessionRow: {
      id: "sess-1",
      state: { exitTicket: { feeling: "okay", workedBest: ["Together", "Breaks"], breaksTaken: 2 } },
    },
  });
  const voice = out.find((e) => e.constructId === "VOICE-EXIT");
  assert.ok(voice, "exit ticket becomes learner-voice evidence");
  assert.equal(voice!.contributorRole, "learner");
  assert.equal(voice!.evidenceKind, "self_report");
  assert.equal(voice!.domain, "learner_voice");

  const breaks = out.find((e) => e.constructId === "REG-BREAKS");
  assert.ok(breaks, "breaks become regulation telemetry");
  assert.equal(breaks!.contributorRole, "system");
  assert.deepEqual(breaks!.value, { breaksTaken: 2 });
});

test("an empty exit ticket produces no fabricated evidence", () => {
  const out = extractBaselineEvidence({
    adaptiveProfileRow: null,
    learnerProfileRow: null,
    baselineSessionRow: { id: "sess-2", state: { exitTicket: { breaksTaken: 0 } } },
  });
  assert.equal(out.length, 0);
});

test("synthesizer publishes learner voice with evidence citations", () => {
  const voiceEvidence: PersistedEvidence = {
    id: "ev-voice-1",
    sourceAssessmentId: "sess-1:exit-ticket",
    sourceKind: "baseline_exit_ticket",
    contributorId: null,
    contributorRole: "learner",
    evidenceKind: "self_report",
    constructId: "VOICE-EXIT",
    domain: "learner_voice",
    value: { feeling: "great", workedBest: ["Together"] },
  } as PersistedEvidence;

  const out = synthesizeProfileRevision({
    tenantId: "t1",
    learnerId: "l1",
    evidence: [voiceEvidence],
    baselineRevision: null,
    enrolledGradeFallback: "4",
    now: "2026-07-24T00:00:00.000Z",
  });
  const voice = (out.synthesisProfile as any).learnerVoice as Array<Record<string, unknown>>;
  assert.equal(voice.length, 2); // one feeling + one worked-best choice
  for (const entry of voice) {
    assert.deepEqual(entry.evidenceIds, ["ev-voice-1"], "every voice entry cites its evidence");
  }
  assert.ok(out.fieldProvenance["synthesisProfile.learnerVoice"]);
});
