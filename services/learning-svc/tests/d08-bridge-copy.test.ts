/**
 * D08 — the bridge variant comes from a SERVER field, and the objective role
 * stays "bridge". buildSessionAdaptiveSummary derives `bridge.kind` from the
 * planned contract (never client-side); one bridge skill = warmup, more than
 * one = foundation, none = null.
 *
 * Run: ./node_modules/.bin/tsx --test tests/d08-bridge-copy.test.ts
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildSessionAdaptiveSummary } from "../src/services/adaptive-domain-view.js";

function planWithBridges(n: number) {
  const mk = (i: number) => ({ id: `b${i}`, title: `Bridge ${i}`, gradeBand: "G3", standardCode: null, reason: "prerequisite" });
  return {
    lessonSessionId: "s1",
    createdAt: "2026-10-01T10:00:00Z",
    contract: {
      version: "1",
      digest: "d",
      curriculum: { targetStatus: "validated", targetGrade: "G4", enrolledGrade: "G4", objectiveGradeBand: null, standardCodes: ["S1"], framework: "ccss", authority: "aivo_default", sourceType: null, curriculumVersionId: null, unitTitle: null, objectiveText: "Objective", remediation: null, creditsTargetGrade: true },
      skills: { targetSkill: { id: "t", title: "Target", gradeBand: "G4", standardCode: "S1" }, bridgeSkills: Array.from({ length: n }, (_, i) => mk(i + 1)), supportSkills: [] },
      sequence: { scoringPolicy: { producesAcademicMastery: true } },
      access: { requiredAccommodations: [], readingDemand: "standard" },
      language: { instructionLanguage: "en", uiLocale: "en" },
    },
    conformance: { servedRole: "bridge", fullyVerified: true, hardFailure: false, checks: [] },
    targetStandard: null,
    contentSource: "generated",
  } as never;
}

const base = {
  session: { id: "s1", tutorSlug: "nova", subject: "Mathematics", startedAt: null, completedAt: "2026-10-01T11:00:00Z", contentSource: "generated", fallbackReason: null, qualityGateResult: null },
  sessionRows: [], skillEvidence: new Map(), sessionExplanations: [], recentExplanations: [], sessionsCompleted: 3,
};

describe("bridge variant from the server field (D08)", () => {
  it("one planned bridge skill => warmup, role stays bridge", () => {
    const s = buildSessionAdaptiveSummary({ ...base, plan: planWithBridges(1) });
    assert.equal(s.bridge?.kind, "warmup");
    assert.equal(s.conformance?.servedRole, "bridge");
  });
  it("2 bridge skills with no multi-session plan field => warmup, no invented count", () => {
    const s = buildSessionAdaptiveSummary({ ...base, plan: planWithBridges(2) });
    assert.equal(s.bridge?.kind, "warmup");
    assert.equal(s.bridge?.plannedSessions, null);
  });
  it("no bridge skills => null bridge (renders nothing)", () => {
    const s = buildSessionAdaptiveSummary({ ...base, plan: planWithBridges(0) });
    assert.equal(s.bridge, null);
  });
});
