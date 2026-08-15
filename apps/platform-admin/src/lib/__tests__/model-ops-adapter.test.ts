/**
 * Model Operations adapters — the honesty rules (EduCore Production handoff).
 *
 * Every adapter THROWS on an unrecognized wire document so the read resolves
 * to `unavailable` (adapter_error), never an empty-but-plausible table.
 * Nullable metrics survive adaptation as null (never zero), disqualified
 * bake-off candidates can never carry a dimension score, and absent terms
 * fail closed as `unverified`.
 */
import { describe, expect, it } from "vitest";
import {
  adaptArtifactRows,
  adaptAuditEvents,
  adaptBakeoffRows,
  adaptCampaignRows,
  adaptCandidateDetail,
  adaptCandidateRows,
  adaptCapacitySnapshots,
  adaptCoverageRows,
  adaptDeploymentRows,
  adaptIncidentRows,
  adaptManifestRows,
  adaptRoutingPolicies,
  adaptScorecardRows,
  lineageSteps,
  routeMixFromServingModes,
  truncateDigest,
  isTrafficBlockingVerdict,
} from "@/lib/platform-api/model-ops-shared";

const GARBAGE: unknown[] = [null, undefined, 42, "nope", {}, { rows: [] }, { candidates: "x" }];

describe("adapters throw on unrecognized wire shapes (unknown ≠ empty)", () => {
  const cases: [string, (w: unknown) => unknown][] = [
    ["candidates", adaptCandidateRows],
    ["bake-offs", adaptBakeoffRows],
    ["manifests", adaptManifestRows],
    ["coverage", adaptCoverageRows],
    ["campaigns", adaptCampaignRows],
    ["scorecards", adaptScorecardRows],
    ["artifacts", adaptArtifactRows],
    ["deployments", adaptDeploymentRows],
    ["routing", adaptRoutingPolicies],
    ["capacity", adaptCapacitySnapshots],
    ["incidents", adaptIncidentRows],
    ["audit", adaptAuditEvents],
  ];
  for (const [name, adapt] of cases) {
    it(`${name}: throws on garbage documents`, () => {
      for (const garbage of GARBAGE) {
        expect(() => adapt(garbage), JSON.stringify(garbage)).toThrow();
      }
    });
  }

  it("throws on rows missing their identity/status fields", () => {
    expect(() => adaptCandidateRows({ candidates: [{ displayName: "x" }] })).toThrow();
    expect(() => adaptBakeoffRows({ bakeoffs: [{ stage: "screening" }] })).toThrow();
    expect(() => adaptManifestRows({ manifests: [{ name: "m" }] })).toThrow();
    expect(() => adaptCampaignRows({ campaigns: [{ recipeId: "tutor_sft" }] })).toThrow();
    expect(() => adaptScorecardRows({ scorecards: [{ scorecardId: "SC-1" }] })).toThrow();
    expect(() => adaptArtifactRows({ artifacts: [{ artifactId: "a" }] })).toThrow();
    expect(() => adaptDeploymentRows({ deployments: [{ modelId: "aivo-educore" }] })).toThrow();
    expect(() => adaptAuditEvents({ events: [{ actor: "x" }] })).toThrow();
    expect(() => adaptCandidateDetail({ candidate: null })).toThrow();
  });
});

describe("golden minimal shapes parse", () => {
  it("candidates: absent terms fail closed as unverified", () => {
    const rows = adaptCandidateRows({
      candidates: [
        {
          candidateId: "cand-qwen-72b",
          approvalState: "approved_base",
          displayName: "Qwen2.5-72B-Instruct",
          provider: "huggingface",
          metadataVerified: true,
        },
      ],
    });
    expect(rows).toHaveLength(1);
    expect(rows[0].approvalState).toBe("approved_base");
    // No terms block on the wire → every field unverified, never "allowed".
    expect(rows[0].terms.commercialUse).toBe("unverified");
    expect(rows[0].terms.derivativeModels).toBe("unverified");
    expect(rows[0].parameterCountM).toBeNull();
  });

  it("bake-offs: a disqualified candidate never carries a dimension score", () => {
    const rows = adaptBakeoffRows({
      bakeoffs: [
        {
          bakeoffId: "BKO-2026-02",
          status: "completed",
          stage: "screening",
          candidateIds: ["a", "b"],
          hardGateResults: [
            { candidateId: "b", gate: "commercial_use", result: "fail" },
            { candidateId: "b", gate: "security", result: "did_not_run" },
          ],
          disqualified: [{ candidateId: "b", gate: "commercial_use", reason: "prohibited" }],
          dimensions: [
            {
              name: "curriculum_grounding",
              perCandidate: [
                { candidateId: "a", score: 88, sampleCount: 1840 },
                // A buggy backend leaking a score for the disqualified
                // candidate must be dropped — no aggregate can exist for it.
                { candidateId: "b", score: 91, sampleCount: 1840 },
              ],
            },
          ],
        },
      ],
    });
    const b = rows[0];
    expect(b.disqualified).toHaveLength(1);
    expect(b.dimensions[0].perCandidate.map((p) => p.candidateId)).toEqual(["a"]);
    expect(b.hardGateResults.find((g) => g.gate === "security")?.result).toBe("did_not_run");
  });

  it("campaigns: unmeasured cost stays null — never zero", () => {
    const rows = adaptCampaignRows({
      campaigns: [{ campaignId: "TC-2026-011", status: "training", recipeId: "full_parameter_finalist" }],
    });
    expect(rows[0].costUsd).toBeNull();
    expect(rows[0].costCapUsd).toBeNull();
    expect(rows[0].approvals).toEqual([]);
  });

  it("scorecards: verdicts survive verbatim and blocking classification holds", () => {
    const rows = adaptScorecardRows({
      scorecards: [
        {
          scorecardId: "SC-1.2.0-r2",
          state: "qualified",
          suiteVersion: "4.2.0",
          categories: [
            { category: "child_safety", verdict: "pass" },
            { category: "readability", verdict: "warning" },
            { category: "cadence_floor", verdict: "not_run" },
          ],
        },
      ],
    });
    const verdicts = rows[0].categories.map((c) => c.verdict);
    expect(verdicts).toEqual(["pass", "warning", "not_run"]);
    expect(isTrafficBlockingVerdict("not_run")).toBe(true);
    expect(isTrafficBlockingVerdict("insufficient_evidence")).toBe(true);
    expect(isTrafficBlockingVerdict("warning")).toBe(false);
    // Absent score is absent — never zero.
    expect(rows[0].categories[0].score).toBeNull();
  });

  it("artifacts: lineage steps derive from real references, gaps stay visible", () => {
    const digest = `sha256:${"9e41c7".padEnd(64, "d2")}`;
    const rows = adaptArtifactRows({
      artifacts: [
        {
          artifactId: "art-1",
          artifactDigest: digest,
          familyMember: "aivo-educore",
          modelVersion: "v1.2.0",
          lineage: {
            trainingCampaignId: "TC-2026-011",
            datasetManifestDigests: [digest],
            baseModelRef: "hf:Qwen/Qwen2.5-72B@8f6f52a",
          },
          retirement: { state: "active" },
        },
      ],
    });
    const steps = lineageSteps(rows[0]);
    expect(steps.map((s) => s.step)).toEqual([
      "Foundation base", "Training data", "Training campaign", "Stage receipts", "Artifact", "Scorecard",
    ]);
    // Missing receipt/scorecard render as explicit absences, never invented.
    expect(steps[3].value).toBe("—");
    expect(steps[5].value).toBe("—");
    expect(rows[0].retirementState).toBe("active");
  });

  it("deployments: rollout/rollback/metrics stay null when unserved", () => {
    const rows = adaptDeploymentRows({
      deployments: [{ id: "dep-canary-0812", stage: "canary", model_id: "aivo-educore", active: true }],
    });
    expect(rows[0].rolloutPercent).toBeNull();
    expect(rows[0].rollbackTarget).toBeNull();
    expect(rows[0].metrics.activeSessions).toBeNull();
    expect(rows[0].metrics.p95LatencyMs).toBeNull();
  });

  it("routing: accepts { policies } and single { policy } envelopes", () => {
    const policy = {
      policyVersion: "RP-48",
      state: "applied",
      rules: [
        {
          taskClass: "tutor_turn",
          tutorScope: [],
          fallbackSequence: ["aivo_self_hosted", "hosted_fallback", "deterministic_fallback"],
          enabled: true,
        },
      ],
    };
    expect(adaptRoutingPolicies({ policies: [policy] })).toHaveLength(1);
    const single = adaptRoutingPolicies({ policy });
    expect(single[0].policyVersion).toBe("RP-48");
    expect(single[0].rules[0].latencyBudgetMs).toBeNull();
  });

  it("capacity: null pool metrics survive — a failed read is not an idle pool", () => {
    const snaps = adaptCapacitySnapshots({
      snapshots: [
        {
          plane: "training",
          pools: [{ pool: "train-h100-1", gpuCount: 4, state: "ready", queuedJobs: null, utilizationPct: null }],
          warnings: ["no_failover_capacity"],
        },
      ],
    });
    expect(snaps[0].pools[0].queuedJobs).toBeNull();
    expect(snaps[0].pools[0].utilizationPct).toBeNull();
    expect(snaps[0].pools[0].costMonthToDateUsd).toBeNull();
    expect(snaps[0].warnings).toEqual(["no_failover_capacity"]);
  });

  it("incidents + audit: minimal rows parse with honest absences", () => {
    const incidents = adaptIncidentRows({
      incidents: [{ id: "INC-341", state: "open", severity: "SEV-2", title: "canary fallback spike" }],
    });
    expect(incidents[0].sessionImpact).toBeNull();
    expect(incidents[0].killSwitchEngaged).toBe(false);
    const events = adaptAuditEvents({
      events: [{ id: "evt-1", action: "deployment.traffic.raised", at: "2026-08-12T18:02:00Z", actor: "a.fields" }],
    });
    expect(events[0].signatureState).toBeNull();
    expect(events[0].receiptRef).toBeNull();
  });
});

describe("route mix derivation (spec 09)", () => {
  it("derives percentages from the real servingModes aggregate", () => {
    const mix = routeMixFromServingModes(
      { aivo_self_hosted: 960, hosted_fallback: 21, deterministic_fallback: 19 },
      false,
    )!;
    expect(mix.selfPct).toBeCloseTo(96.0, 1);
    expect(mix.hostedPct).toBeCloseTo(2.1, 1);
    expect(mix.deterministicPct).toBeCloseTo(1.9, 1);
  });

  it("returns null on no traffic or an absent aggregate — never 100/0/0", () => {
    expect(routeMixFromServingModes({}, false)).toBeNull();
    expect(routeMixFromServingModes({ aivo_self_hosted: 500 }, true)).toBeNull();
  });
});

describe("digest truncation", () => {
  it("truncates a full sha256 to the prototype anatomy, leaves others intact", () => {
    const full = `sha256:${"a".repeat(60)}d2f1`;
    expect(truncateDigest(full)).toBe("sha256:aaaaaa…f1");
    expect(truncateDigest("rcpt-ms04-77")).toBe("rcpt-ms04-77");
  });
});
