/**
 * Pure transition-engine tests for the learner misconception hypothesis
 * lifecycle (Day-One Workstream 4). No I/O, no Fastify boot — matches
 * `contract.test.ts`'s existing convention.
 */
import { describe, expect, it } from "vitest";
import {
  applyDelayedVerification,
  countIndependentPoints,
  ingestEvidence,
  refreshFromTopicMatch,
  startRemediation,
} from "../services/misconception-lifecycle.js";
import type { EvidencePoint } from "../services/misconception-types.js";
import { freshHypothesis } from "../services/misconception-types.js";

const T0 = new Date("2026-08-01T00:00:00Z");

function evidence(overrides: Partial<EvidencePoint> = {}): EvidencePoint {
  return {
    evidenceId: "ev-1",
    sessionId: "session-1",
    sourceService: "science-solver-svc",
    reasonCode: "inference_without_observation",
    detectorVersion: "science-reasoning-analyzer/1",
    specificity: "low",
    isContradiction: false,
    isAccessBarrier: false,
    observedAt: T0,
    ...overrides,
  };
}

describe("refreshFromTopicMatch", () => {
  it("planted-pattern: a bare topic match creates `considered`, never a confirmation", () => {
    const result = refreshFromTopicMatch(null, T0);
    expect(result.created).toBe(true);
    expect(result.snapshot.status).toBe("considered");
    expect(result.snapshot.supportingEvidenceIds).toEqual([]);
    expect(result.snapshot.confidence).toBeNull();
    expect(result.transition).toEqual({
      fromStatus: null,
      toStatus: "considered",
      reasonCodes: ["topic_match"],
      evidenceIds: [],
      detectorVersion: null,
      occurredAt: T0,
    });
  });

  it("never moves status/evidence on an already-evidenced hypothesis — only bumps lastObservedAt", () => {
    const evidenced = ingestEvidence(freshHypothesis(T0, "considered"), [], evidence()).snapshot!;
    expect(evidenced.status).toBe("suspected");

    const laterMatch = new Date(T0.getTime() + 60_000);
    const refreshed = refreshFromTopicMatch(evidenced, laterMatch);
    expect(refreshed.created).toBe(false);
    expect(refreshed.snapshot.status).toBe("suspected"); // unchanged
    expect(refreshed.snapshot.supportingEvidenceIds).toEqual(evidenced.supportingEvidenceIds); // unchanged
    expect(refreshed.snapshot.lastObservedAt).toEqual(laterMatch); // bumped
    expect(refreshed.transition).toBeNull(); // topic-match refresh is never an audited transition
  });
});

describe("ingestEvidence — single low/medium-specificity evidence", () => {
  it("never confirms from one hit: first real evidence point moves considered -> suspected, not supported-by-evidence", () => {
    const result = ingestEvidence(freshHypothesis(T0, "considered"), [], evidence());
    expect(result.accepted).toBe(true);
    expect(result.snapshot!.status).toBe("suspected");
    expect(result.snapshot!.supportingEvidenceIds).toEqual(["ev-1"]);
    expect(result.transition).toEqual({
      fromStatus: "considered",
      toStatus: "suspected",
      reasonCodes: ["inference_without_observation"],
      evidenceIds: ["ev-1"],
      detectorVersion: "science-reasoning-analyzer/1",
      occurredAt: T0,
    });
  });

  it("first evidence against no prior hypothesis at all also lands on `suspected`, not `supported-by-evidence`", () => {
    const result = ingestEvidence(null, [], evidence());
    expect(result.created).toBe(true);
    expect(result.snapshot!.status).toBe("suspected");
  });
});

describe("ingestEvidence — repeated same-session evidence never promotes", () => {
  it("repeated same-session low-specificity evidence stays `suspected` no matter how many times", () => {
    let snapshot = ingestEvidence(freshHypothesis(T0, "considered"), [], evidence({ evidenceId: "ev-1" })).snapshot!;
    let prior: EvidencePoint[] = [evidence({ evidenceId: "ev-1" })];

    for (let i = 2; i <= 6; i++) {
      const next = evidence({ evidenceId: `ev-${i}`, observedAt: new Date(T0.getTime() + i * 1000) });
      const result = ingestEvidence(snapshot, prior, next);
      expect(result.snapshot!.status).toBe("suspected");
      snapshot = result.snapshot!;
      prior = [...prior, next];
    }
    expect(countIndependentPoints(prior)).toBe(1); // one session, however many evidence ids
    expect(snapshot.status).toBe("suspected");
    expect(snapshot.supportingEvidenceIds).toHaveLength(6);
  });
});

describe("ingestEvidence — two independent evidence points confirm", () => {
  it("two evidence points from DISTINCT sessions promote to supported-by-evidence", () => {
    const first = ingestEvidence(freshHypothesis(T0, "considered"), [], evidence({ evidenceId: "ev-1", sessionId: "session-1" }));
    expect(first.snapshot!.status).toBe("suspected");

    const second = ingestEvidence(
      first.snapshot,
      [evidence({ evidenceId: "ev-1", sessionId: "session-1" })],
      evidence({ evidenceId: "ev-2", sessionId: "session-2", observedAt: new Date(T0.getTime() + 3600_000) }),
    );
    expect(second.snapshot!.status).toBe("supported-by-evidence");
    expect(second.transition?.toStatus).toBe("supported-by-evidence");
  });

  it("two evidence points with the same sessionId but distinct sourceService also count as independent", () => {
    const first = ingestEvidence(
      freshHypothesis(T0, "considered"),
      [],
      evidence({ evidenceId: "ev-1", sessionId: null, sourceService: "math-recognizer-svc" }),
    );
    const second = ingestEvidence(
      first.snapshot,
      [evidence({ evidenceId: "ev-1", sessionId: null, sourceService: "math-recognizer-svc" })],
      evidence({ evidenceId: "ev-2", sessionId: null, sourceService: "science-solver-svc", observedAt: new Date(T0.getTime() + 1000) }),
    );
    expect(second.snapshot!.status).toBe("supported-by-evidence");
  });
});

describe("ingestEvidence — one high-specificity deterministic reason code confirms immediately", () => {
  it("a single high-specificity allowlisted evidence point confirms without waiting for a second point", () => {
    const result = ingestEvidence(
      freshHypothesis(T0, "considered"),
      [],
      evidence({ evidenceId: "ev-1", specificity: "high", reasonCode: "perimeter_instead_of_area", detectorVersion: "geometry-work-analyzer/1" }),
    );
    expect(result.snapshot!.status).toBe("supported-by-evidence");
  });

  it("a high-specificity reason code NOT on the closed allowlist does NOT single-shot confirm", () => {
    const result = ingestEvidence(
      freshHypothesis(T0, "considered"),
      [],
      evidence({ evidenceId: "ev-1", specificity: "high", reasonCode: "unknown_item:frog" }),
    );
    expect(result.snapshot!.status).toBe("suspected");
  });
});

describe("ingestEvidence — access barriers are rejected structurally", () => {
  it("barrier evidence against an existing hypothesis is rejected and never touches status/evidence", () => {
    const base = freshHypothesis(T0, "suspected");
    const barrier = evidence({ evidenceId: "ev-barrier", isAccessBarrier: true, specificity: "high", reasonCode: "perimeter_instead_of_area" });
    const result = ingestEvidence(base, [], barrier);
    expect(result.accepted).toBe(false);
    expect(result.rejectionReason).toBe("access_barrier_excluded");
    expect(result.snapshot).toBe(base); // unchanged, same reference
    expect(result.transition).toBeNull();
  });

  it("barrier evidence with NO prior hypothesis never spawns one", () => {
    const result = ingestEvidence(null, [], evidence({ isAccessBarrier: true }));
    expect(result.accepted).toBe(false);
    expect(result.snapshot).toBeNull();
    expect(result.created).toBe(false);
  });

  it("barrier evidence is excluded from the independence count even if it slipped into prior evidence", () => {
    const prior = [evidence({ evidenceId: "ev-b1", isAccessBarrier: true, sessionId: "s1" }), evidence({ evidenceId: "ev-b2", isAccessBarrier: true, sessionId: "s2" })];
    expect(countIndependentPoints(prior)).toBe(0);
  });
});

describe("ingestEvidence — contradiction refutes from ANY status", () => {
  const statuses = ["considered", "suspected", "supported-by-evidence", "remediation-active", "resolved", "recurring"] as const;
  for (const status of statuses) {
    it(`contradiction moves ${status} -> refuted`, () => {
      const base = freshHypothesis(T0, status);
      const result = ingestEvidence(base, [], evidence({ evidenceId: "ev-c", isContradiction: true, reasonCode: "clean_solve" }));
      expect(result.snapshot!.status).toBe("refuted");
      expect(result.snapshot!.contradictingEvidenceIds).toEqual(["ev-c"]);
      expect(result.transition?.toStatus).toBe("refuted");
    });
  }
});

describe("startRemediation", () => {
  it("requires an evidence-backed status — refuses from `considered`", () => {
    const result = startRemediation(freshHypothesis(T0, "considered"), {
      remediationRecipeId: "recipe-1",
      remediationVersion: "1",
      verificationDueAt: new Date(T0.getTime() + 7 * 86_400_000),
      now: T0,
    });
    expect(result.ok).toBe(false);
  });

  it("succeeds from supported-by-evidence and structurally requires a non-empty recipe id", () => {
    const base = freshHypothesis(T0, "supported-by-evidence");
    const missingRecipe = startRemediation(base, {
      remediationRecipeId: "  ",
      remediationVersion: "1",
      verificationDueAt: new Date(T0.getTime() + 86_400_000),
      now: T0,
    });
    expect(missingRecipe.ok).toBe(false);

    const ok = startRemediation(base, {
      remediationRecipeId: "recipe-1",
      remediationVersion: "1",
      verificationDueAt: new Date(T0.getTime() + 86_400_000),
      now: T0,
    });
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.snapshot.status).toBe("remediation-active");
      expect(ok.snapshot.remediationRecipeId).toBe("recipe-1");
    }
  });

  it("succeeds from `recurring` too (re-remediation)", () => {
    const result = startRemediation(freshHypothesis(T0, "recurring"), {
      remediationRecipeId: "recipe-2",
      remediationVersion: "2",
      verificationDueAt: new Date(T0.getTime() + 86_400_000),
      now: T0,
    });
    expect(result.ok).toBe(true);
  });
});

describe("applyDelayedVerification — resolved only via delayed verification after the due date", () => {
  it("refuses when not yet due", () => {
    const remediating = { ...freshHypothesis(T0, "remediation-active"), verificationDueAt: new Date(T0.getTime() + 7 * 86_400_000) };
    const tooEarly = applyDelayedVerification(remediating, "ev-verify", new Date(T0.getTime() + 3 * 86_400_000));
    expect(tooEarly.ok).toBe(false);
  });

  it("refuses from a status other than remediation-active", () => {
    const result = applyDelayedVerification(freshHypothesis(T0, "supported-by-evidence"), "ev-verify", T0);
    expect(result.ok).toBe(false);
  });

  it("resolves at/after the due date", () => {
    const dueAt = new Date(T0.getTime() + 7 * 86_400_000);
    const remediating = { ...freshHypothesis(T0, "remediation-active"), verificationDueAt: dueAt };
    const result = applyDelayedVerification(remediating, "ev-verify", dueAt);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.snapshot.status).toBe("resolved");
      expect(result.snapshot.resolutionEvidenceIds).toEqual(["ev-verify"]);
      expect(result.snapshot.resolvedAt).toEqual(dueAt);
    }
  });
});

describe("recurrence — re-observation after resolved", () => {
  it("new supporting evidence after `resolved` moves straight to `recurring`, not back to suspected", () => {
    const resolved = freshHypothesis(T0, "resolved");
    const result = ingestEvidence(resolved, [], evidence({ evidenceId: "ev-again", specificity: "low" }));
    expect(result.snapshot!.status).toBe("recurring");
  });

  it("further evidence on a recurring hypothesis stays recurring", () => {
    const recurring = freshHypothesis(T0, "recurring");
    const result = ingestEvidence(recurring, [], evidence({ evidenceId: "ev-again-2" }));
    expect(result.snapshot!.status).toBe("recurring");
  });
});
