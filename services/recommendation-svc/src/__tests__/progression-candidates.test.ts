/**
 * Fire / don't-fire matrices for the Sprint 4 progression rules: upward
 * delivery_level_change and rebaseline_request, plus PENDING dedup.
 */
import { BASELINE_EVIDENCE_MAX_AGE_DAYS } from "@aivo/scoring";
import { describe, expect, it, vi } from "vitest";
import type { LearnerSignal } from "../services/recommendation-evidence-builder.js";
import type { GenerateCandidatesInput } from "../services/recommendation-generator.js";
import type { ProfileRecommendation } from "../services/types.js";
import {
  REBASELINE_MAX_AGE_DAYS,
  buildRebaselineCandidate,
  buildUpwardDeliveryCandidates as evaluateUpwardDeliveryCandidates,
  dedupeAgainstPending,
} from "../services/progression-candidates.js";

const DAY_MS = 86_400_000;

function masterySignal(opts: {
  skillId: string;
  subjectId?: string;
  after?: number;
  before?: number;
  levelBefore?: string;
  levelAfter?: string;
  confidence?: number;
}): LearnerSignal {
  return {
    source: "lesson",
    metric: "mastery_signal",
    value: opts.after ?? 0.7,
    summary: `mastery ${opts.skillId}`,
    metadata: {
      skillId: opts.skillId,
      subjectId: opts.subjectId ?? "sub-math",
      before: opts.before ?? 0.5,
      after: opts.after ?? 0.7,
      levelBefore: opts.levelBefore ?? "approaching",
      levelAfter: opts.levelAfter ?? "on_grade_level",
      confidence: opts.confidence ?? 0.7,
    },
  };
}

function input(
  signals: LearnerSignal[],
  profile: GenerateCandidatesInput["currentProfile"] = {},
): GenerateCandidatesInput {
  return { learnerId: "lrn-1", signals, currentProfile: profile };
}

function completedEvidenceFor(input: GenerateCandidatesInput) {
  return input.signals.flatMap(({ metadata: m }, index) =>
    typeof m?.skillId === "string" && m.kind !== "snapshot"
      ? [{ subjectKey: String(m.subjectKey ?? m.subjectId), skillId: m.skillId, sessionId: `session-${index}` }]
      : [],
  );
}

function buildUpwardDeliveryCandidates(input: GenerateCandidatesInput) {
  return evaluateUpwardDeliveryCandidates(input, completedEvidenceFor(input));
}

describe("buildUpwardDeliveryCandidates", () => {
  const belowGrade = { deliveryLevel: "3", gradeBand: "5" };

  it("fires with >=3 distinct on-grade skills in one subject below grade band", () => {
    const recs = buildUpwardDeliveryCandidates(
      input(
        [masterySignal({ skillId: "a" }), masterySignal({ skillId: "b" }), masterySignal({ skillId: "c" })],
        belowGrade,
      ),
    );
    expect(recs).toHaveLength(1);
    expect(recs[0]!.type).toBe("delivery_level_change");
    expect(recs[0]!.proposedValue).toEqual({ subjectId: "sub-math", from: "3", to: "4" });
    expect(recs[0]!.safety.requiresParentApproval).toBe(true);
    expect(recs[0]!.safety.reversible).toBe(true);
    expect(recs[0]!.status).toBe("PENDING");
  });

  it("BX01: three bound lessons on three GRAPH skills at >=0.65 raise the subject's own band", () => {
    // The learning-svc completion fold now keys movements on skill-graph ids
    // (graph-evidence keying); this pins that the upward rule consumes them.
    const graphSignals = ["ccss-math.1.G.A.2", "ccss-math.1.NBT.B.2", "ccss-math.1.OA.A.1"].map((skillId) =>
      masterySignal({ skillId, after: 0.68 }),
    );
    for (const s of graphSignals) (s.metadata as Record<string, unknown>).subjectKey = "math";
    const recs = buildUpwardDeliveryCandidates(
      input(graphSignals, { deliveryLevel: "4", gradeBand: "3", deliveryLevels: { math: "1" } }),
    );
    expect(recs).toHaveLength(1);
    expect(recs[0]!.title).toBe("Raise delivery level — sustained mastery");
    expect(recs[0]!.proposedValue).toMatchObject({ subjectKey: "math", from: "1", to: "2" });
  });

  it("does not fire with only 2 distinct skills (3rd is a repeat)", () => {
    const recs = buildUpwardDeliveryCandidates(
      input(
        [masterySignal({ skillId: "a" }), masterySignal({ skillId: "b" }), masterySignal({ skillId: "a" })],
        belowGrade,
      ),
    );
    expect(recs).toHaveLength(0);
  });

  it("does not fire below the score threshold", () => {
    const recs = buildUpwardDeliveryCandidates(
      input(
        [
          masterySignal({ skillId: "a", after: 0.64, levelAfter: "approaching" }),
          masterySignal({ skillId: "b" }),
          masterySignal({ skillId: "c" }),
        ],
        belowGrade,
      ),
    );
    expect(recs).toHaveLength(0);
  });

  it("does not fire below the confidence threshold", () => {
    const recs = buildUpwardDeliveryCandidates(
      input(
        [
          masterySignal({ skillId: "a", confidence: 0.59 }),
          masterySignal({ skillId: "b" }),
          masterySignal({ skillId: "c" }),
        ],
        belowGrade,
      ),
    );
    expect(recs).toHaveLength(0);
  });

  it("does not fire when delivery level is already at the grade band", () => {
    const recs = buildUpwardDeliveryCandidates(
      input(
        [masterySignal({ skillId: "a" }), masterySignal({ skillId: "b" }), masterySignal({ skillId: "c" })],
        { deliveryLevel: "5", gradeBand: "5" },
      ),
    );
    expect(recs).toHaveLength(0);
  });

  it("never proposes a band above the enrolled grade", () => {
    const recs = buildUpwardDeliveryCandidates(
      input(
        [masterySignal({ skillId: "a" }), masterySignal({ skillId: "b" }), masterySignal({ skillId: "c" })],
        { deliveryLevel: "4", gradeBand: "5" },
      ),
    );
    expect(recs[0]!.proposedValue).toEqual({ subjectId: "sub-math", from: "4", to: "5" });
  });

  it("emits one candidate per qualifying subject", () => {
    const recs = buildUpwardDeliveryCandidates(
      input(
        [
          masterySignal({ skillId: "a", subjectId: "sub-math" }),
          masterySignal({ skillId: "b", subjectId: "sub-math" }),
          masterySignal({ skillId: "c", subjectId: "sub-math" }),
          masterySignal({ skillId: "x", subjectId: "sub-ela" }),
          masterySignal({ skillId: "y", subjectId: "sub-ela" }),
          masterySignal({ skillId: "z", subjectId: "sub-ela" }),
        ],
        belowGrade,
      ),
    );
    expect(recs).toHaveLength(2);
  });

  describe("above-grade stretch (Phase 1, G4)", () => {
    const atGrade = { deliveryLevel: "5", gradeBand: "5" };
    const stretchSignal = (skillId: string) =>
      masterySignal({ skillId, after: 0.9, levelAfter: "stretching" });

    it("fires one band ABOVE the enrolled grade on sustained stretching-level mastery", () => {
      const recs = buildUpwardDeliveryCandidates(
        input([stretchSignal("a"), stretchSignal("b"), stretchSignal("c")], atGrade),
      );
      expect(recs).toHaveLength(1);
      expect(recs[0]!.proposedValue).toMatchObject({ from: "5", to: "6" });
      expect(recs[0]!.safety.requiresParentApproval).toBe(true);
    });

    it("does not fire at-grade on merely on_grade_level signals (the old no-fire case)", () => {
      const recs = buildUpwardDeliveryCandidates(
        input(
          [masterySignal({ skillId: "a" }), masterySignal({ skillId: "b" }), masterySignal({ skillId: "c" })],
          atGrade,
        ),
      );
      expect(recs).toHaveLength(0);
    });

    it("does not fire below the stretch score bar", () => {
      const weak = (skillId: string) =>
        masterySignal({ skillId, after: 0.8, levelAfter: "stretching" });
      const recs = buildUpwardDeliveryCandidates(input([weak("a"), weak("b"), weak("c")], atGrade));
      expect(recs).toHaveLength(0);
    });

    it("never stretches past grade 12 and never from an already-above-grade band", () => {
      const atTwelve = buildUpwardDeliveryCandidates(
        input([stretchSignal("a"), stretchSignal("b"), stretchSignal("c")], {
          deliveryLevel: "12",
          gradeBand: "12",
        }),
      );
      expect(atTwelve).toHaveLength(0);
      const aboveGrade = buildUpwardDeliveryCandidates(
        input([stretchSignal("a"), stretchSignal("b"), stretchSignal("c")], {
          deliveryLevel: "6",
          gradeBand: "5",
        }),
      );
      expect(aboveGrade).toHaveLength(0);
    });
  });
});

describe("buildRebaselineCandidate", () => {
  const now = new Date("2026-06-10T00:00:00.000Z");

  it("fires on baseline age >= 90 days", () => {
    const completedAt = new Date(now.getTime() - (REBASELINE_MAX_AGE_DAYS + 1) * DAY_MS);
    const rec = buildRebaselineCandidate(
      input([], { baselineCompletedAt: completedAt.toISOString() }),
      now,
    );
    expect(rec?.type).toBe("rebaseline_request");
    expect((rec?.proposedValue as { reason: string }).reason).toBe("baseline_age");
  });

  it("uses the shared @aivo/scoring evidence-age window (contract §9 Q9)", () => {
    expect(BASELINE_EVIDENCE_MAX_AGE_DAYS).toBe(90);
    expect(REBASELINE_MAX_AGE_DAYS).toBe(BASELINE_EVIDENCE_MAX_AGE_DAYS);
    const at = (days: number) =>
      buildRebaselineCandidate(
        input([], { baselineCompletedAt: new Date(now.getTime() - days * DAY_MS).toISOString() }),
        now,
      );
    expect(at(BASELINE_EVIDENCE_MAX_AGE_DAYS)?.type).toBe("rebaseline_request");
    expect(at(BASELINE_EVIDENCE_MAX_AGE_DAYS - 1)).toBeNull();
  });

  it("follows the @aivo/scoring window — a local copy of 90 would not", async () => {
    // Both constants are 90 today, so equality alone cannot tell a re-export
    // from a copy: move the scoring value and the trigger must move with it.
    vi.resetModules();
    vi.doMock("@aivo/scoring", async (importOriginal) => ({
      ...(await importOriginal<typeof import("@aivo/scoring")>()),
      BASELINE_EVIDENCE_MAX_AGE_DAYS: 45,
    }));
    try {
      const moved = await import("../services/progression-candidates.js");
      expect(moved.REBASELINE_MAX_AGE_DAYS).toBe(45);
      const at = (days: number) =>
        moved.buildRebaselineCandidate(
          input([], { baselineCompletedAt: new Date(now.getTime() - days * DAY_MS).toISOString() }),
          now,
        );
      expect(at(45)?.type).toBe("rebaseline_request");
      expect(at(44)).toBeNull();
    } finally {
      vi.doUnmock("@aivo/scoring");
      vi.resetModules();
    }
  });

  it("does not fire on a fresh baseline with no signals", () => {
    const completedAt = new Date(now.getTime() - 10 * DAY_MS);
    const rec = buildRebaselineCandidate(
      input([], { baselineCompletedAt: completedAt.toISOString() }),
      now,
    );
    expect(rec).toBeNull();
  });

  it("fires when >=5 distinct skills changed level", () => {
    const signals = ["a", "b", "c", "d", "e"].map((skillId) =>
      masterySignal({ skillId, levelBefore: "emerging", levelAfter: "approaching" }),
    );
    const rec = buildRebaselineCandidate(input(signals), now);
    expect(rec?.type).toBe("rebaseline_request");
    expect((rec?.proposedValue as { reason: string }).reason).toBe("level_shift");
  });

  it("does not fire on 4 level shifts", () => {
    const signals = ["a", "b", "c", "d"].map((skillId) =>
      masterySignal({ skillId, levelBefore: "emerging", levelAfter: "approaching" }),
    );
    expect(buildRebaselineCandidate(input(signals), now)).toBeNull();
  });

  it("fires on a stall: >=10 signals in a subject with avg movement < 0.05", () => {
    const signals = Array.from({ length: 10 }, (_, i) =>
      masterySignal({
        skillId: `s${i}`,
        before: 0.5,
        after: 0.51,
        levelBefore: "approaching",
        levelAfter: "approaching",
      }),
    );
    const rec = buildRebaselineCandidate(input(signals), now);
    expect(rec?.type).toBe("rebaseline_request");
    expect((rec?.proposedValue as { reason: string }).reason).toBe("stall");
  });

  it("does not fire when movement is healthy", () => {
    const signals = Array.from({ length: 10 }, (_, i) =>
      masterySignal({
        skillId: `s${i}`,
        before: 0.5,
        after: 0.6,
        levelBefore: "approaching",
        levelAfter: "approaching",
      }),
    );
    expect(buildRebaselineCandidate(input(signals), now)).toBeNull();
  });
});

describe("snapshot evidence (single-skill web lessons)", () => {
  const belowGrade = { deliveryLevel: "3", gradeBand: "5" };
  const snapshot = (skillId: string): LearnerSignal => ({
    source: "lesson",
    metric: "mastery_signal",
    value: 0.8,
    summary: `Currently 80% on ${skillId} (snapshot)`,
    metadata: {
      skillId,
      subjectId: "sub-math",
      before: 0.8,
      after: 0.8,
      levelBefore: "on_grade_level",
      levelAfter: "on_grade_level",
      confidence: 0.7,
      kind: "snapshot",
    },
  });

  it("one completed session plus snapshot peers cannot trigger an upgrade", () => {
    const recs = buildUpwardDeliveryCandidates(
      input([masterySignal({ skillId: "a" }), snapshot("b"), snapshot("c")], belowGrade),
    );
    expect(recs).toHaveLength(0);
  });

  it("requires explicit confidence and two distinct completed sessions", () => {
    const signals = [masterySignal({ skillId: "a" }), masterySignal({ skillId: "b" }), snapshot("c")];
    const data = input(signals, belowGrade);
    const completed = completedEvidenceFor(data);
    expect(evaluateUpwardDeliveryCandidates(data, completed)).toHaveLength(1);
    expect(evaluateUpwardDeliveryCandidates(data, completed.map((row) => ({ ...row, sessionId: "same" })))).toHaveLength(0);
    expect(evaluateUpwardDeliveryCandidates(input(["a", "b", "c"].map(snapshot), belowGrade), completed)).toHaveLength(0);
    delete signals[0]!.metadata!.confidence;
    expect(evaluateUpwardDeliveryCandidates(data, completed)).toHaveLength(0);
  });

  it("snapshots never count toward the rebaseline level-shift rule", () => {
    // Five snapshots with equal levels (no shift) + nothing else.
    const rec = buildRebaselineCandidate(
      input(["a", "b", "c", "d", "e"].map(snapshot)),
      new Date("2026-06-10T00:00:00.000Z"),
    );
    expect(rec).toBeNull();
  });

  it("snapshots never fake a stall", () => {
    const signals = Array.from({ length: 12 }, (_, i) => snapshot(`s${i}`));
    expect(
      buildRebaselineCandidate(input(signals), new Date("2026-06-10T00:00:00.000Z")),
    ).toBeNull();
  });
});

describe("dedupeAgainstPending", () => {
  it("drops a duplicate PENDING upward change for the same subject, keeps other subjects", () => {
    const candidates = buildUpwardDeliveryCandidates(
      input(
        [
          masterySignal({ skillId: "a", subjectId: "sub-math" }),
          masterySignal({ skillId: "b", subjectId: "sub-math" }),
          masterySignal({ skillId: "c", subjectId: "sub-math" }),
          masterySignal({ skillId: "x", subjectId: "sub-ela" }),
          masterySignal({ skillId: "y", subjectId: "sub-ela" }),
          masterySignal({ skillId: "z", subjectId: "sub-ela" }),
        ],
        { deliveryLevel: "3", gradeBand: "5" },
      ),
    );
    const pendingMath = {
      ...candidates.find(
        (c) => (c.proposedValue as { subjectId: string }).subjectId === "sub-math",
      )!,
      id: "existing-1",
    } as ProfileRecommendation;
    const out = dedupeAgainstPending(candidates, [pendingMath]);
    expect(out).toHaveLength(1);
    expect((out[0]!.proposedValue as { subjectId: string }).subjectId).toBe("sub-ela");
  });

  it.each(["APPLIED", "DECLINED", "EXPIRED"] as const)("blocks an upgrade after a recent %s downgrade until the cooldown ends", (status) => {
    const candidates = buildUpwardDeliveryCandidates(
      input(
        [masterySignal({ skillId: "a" }), masterySignal({ skillId: "b" }), masterySignal({ skillId: "c" })],
        { deliveryLevel: "3", gradeBand: "5" },
      ),
    );
    const closed = "2026-06-01T12:00:00.000Z";
    const prior = {
      ...candidates[0]!, id: "old-1", status,
      proposedValue: { subjectKey: "sub-math", direction: "lower", from: "4", to: "3" },
      dedupKey: null,
      appliedAt: status === "APPLIED" ? closed : undefined,
      decidedAt: status === "DECLINED" ? closed : null,
      expiresAt: status === "EXPIRED" ? closed : null,
    } satisfies ProfileRecommendation;
    expect(dedupeAgainstPending(candidates, [prior], new Date("2026-06-15T11:59:59.999Z"))).toHaveLength(0);
    expect(dedupeAgainstPending(candidates, [prior], new Date("2026-06-15T12:00:00.000Z"))).toHaveLength(1);
  });

  it("an open or recently decided placement-consent card does not block a delivery-level raise", () => {
    const candidates = buildUpwardDeliveryCandidates(
      input(
        [masterySignal({ skillId: "a" }), masterySignal({ skillId: "b" }), masterySignal({ skillId: "c" })],
        { deliveryLevel: "3", gradeBand: "5" },
      ),
    );
    expect(candidates).toHaveLength(1);
    const now = new Date("2026-06-15T12:00:00.000Z");
    for (const status of ["PENDING", "DECLINED", "APPLIED"] as const) {
      const placementCard = {
        ...candidates[0]!, id: `placement-${status}`, status,
        policyVersion: "delivery-policy/2",
        proposedValue: { subjectKey: "sub-math", from: "3", to: "3" },
        dedupKey: null,
        appliedAt: status === "APPLIED" ? "2026-06-14T12:00:00.000Z" : undefined,
        decidedAt: status === "DECLINED" ? "2026-06-14T12:00:00.000Z" : null,
      } satisfies ProfileRecommendation;
      expect(dedupeAgainstPending(candidates, [placementCard], now)).toHaveLength(1);
    }
  });

  it("an open delivery-level change still blocks a second raise for the same subject", () => {
    const candidates = buildUpwardDeliveryCandidates(
      input(
        [masterySignal({ skillId: "a" }), masterySignal({ skillId: "b" }), masterySignal({ skillId: "c" })],
        { deliveryLevel: "3", gradeBand: "5" },
      ),
    );
    const openChange = {
      ...candidates[0]!, id: "open-1", status: "PENDING",
      proposedValue: { subjectKey: "sub-math", direction: "lower", from: "4", to: "3" },
      dedupKey: null,
    } satisfies ProfileRecommendation;
    expect(dedupeAgainstPending(candidates, [openChange])).toHaveLength(0);
  });
});

// ── Wave C (G1): per-subject placement ─────────────────────────────────────

function subjectKeyedSignal(opts: {
  skillId: string;
  subjectKey: string;
  subjectId?: string;
}): LearnerSignal {
  const s = masterySignal({ skillId: opts.skillId, subjectId: opts.subjectId });
  (s.metadata as Record<string, unknown>).subjectKey = opts.subjectKey;
  return s;
}

describe("buildUpwardDeliveryCandidates — per-subject bands (Wave C)", () => {
  it("uses the subject's OWN band from deliveryLevels and carries subjectKey on the proposal", () => {
    const recs = buildUpwardDeliveryCandidates(
      input(
        [
          subjectKeyedSignal({ skillId: "sk-1", subjectKey: "math" }),
          subjectKeyedSignal({ skillId: "sk-2", subjectKey: "math" }),
          subjectKeyedSignal({ skillId: "sk-3", subjectKey: "math" }),
        ],
        {
          deliveryLevel: "5", // global says on grade…
          deliveryLevels: { math: "2", reading: "5" }, // …but math is at band 2
          gradeBand: "5",
        },
      ),
    );
    expect(recs).toHaveLength(1);
    const proposed = recs[0]!.proposedValue as Record<string, unknown>;
    expect(proposed.subjectKey).toBe("math");
    expect(proposed.from).toBe("2");
    expect(proposed.to).toBe("3");
    expect(recs[0]!.currentValue).toBe("2");
  });

  it("does not fire for a subject already at grade even when the global band is below", () => {
    const recs = buildUpwardDeliveryCandidates(
      input(
        [
          subjectKeyedSignal({ skillId: "sk-1", subjectKey: "reading" }),
          subjectKeyedSignal({ skillId: "sk-2", subjectKey: "reading" }),
          subjectKeyedSignal({ skillId: "sk-3", subjectKey: "reading" }),
        ],
        { deliveryLevel: "3", deliveryLevels: { reading: "5" }, gradeBand: "5" },
      ),
    );
    expect(recs).toHaveLength(0);
  });

  it("falls back to the global band for legacy signals without a subjectKey", () => {
    const recs = buildUpwardDeliveryCandidates(
      input(
        [
          masterySignal({ skillId: "sk-1" }),
          masterySignal({ skillId: "sk-2" }),
          masterySignal({ skillId: "sk-3" }),
        ],
        { deliveryLevel: "3", gradeBand: "5" },
      ),
    );
    expect(recs).toHaveLength(1);
    const proposed = recs[0]!.proposedValue as Record<string, unknown>;
    expect(proposed.subjectKey).toBeUndefined();
    expect(proposed.from).toBe("3");
    expect(proposed.to).toBe("4");
  });
});
