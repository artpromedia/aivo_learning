/**
 * Campaign-builder pure logic (spec 07) + datasets/campaigns shared helpers:
 *   · the FOUR client blocker mirrors, each proven to fire and to clear;
 *   · the cost-cap rule fires ONLY against a measured estimate — no
 *     measurement, no blocker, no invented number;
 *   · the design's 8 recipe names map onto the program's 9 recipe ids
 *     (supervised_fine_tuning → tutor_sft + tool_use_sft);
 *   · coverage floors pass only on measured evidence (null ≠ pass, null ≠
 *     fail — it is "not measured");
 *   · campaign stage cells: unreported positions are did-not-run, cancelled
 *     rides the failed bucket with its own word, and the failed-at note
 *     names the stage.
 */
import { describe, expect, it } from "vitest";
import {
  campaignWizardBlockers,
  DESIGN_RECIPE_TO_PROGRAM,
  emptyWizardDraft,
  WIZARD_GPU_PROFILES,
  WIZARD_RECIPES,
  wizardCanSubmit,
  type CampaignWizardContext,
  type CampaignWizardDraft,
} from "@/lib/platform-api/model-ops-wizard";
import {
  adaptCampaignRows,
  adaptCoverageRows,
  adaptEvalSuiteRows,
  adaptManifestDetail,
  campaignFailedStage,
  campaignStageCells,
  campaignStageSummaryWord,
  campaignsUsingManifest,
  coverageFloorFailures,
  coverageFloorState,
} from "@/lib/platform-api/model-ops-shared";

const CTX: CampaignWizardContext = {
  safetyManifestIds: ["DM-SAFE-2026-01"],
  approvedIepManifestIds: ["DM-IEP-2026-02"],
  measuredMaxUsd: null,
};

function readyDraft(patch: Partial<CampaignWizardDraft> = {}): CampaignWizardDraft {
  return {
    ...emptyWizardDraft(),
    purpose: "Preference training pass for v1.2.1 — safety-pair refresh",
    baseCandidateId: "cand-qwen-72b",
    recipe: "supervised_fine_tuning",
    manifestIds: ["DM-EDU-2026-03"],
    suiteVersion: "4.2.0",
    costCapUsd: "14000",
    acknowledged: true,
    ...patch,
  };
}

describe("campaignWizardBlockers — the 4 client mirrors (server enforces regardless)", () => {
  it("mirror 1: purpose below the 8-char floor blocks; ≥8 clears", () => {
    expect(campaignWizardBlockers(readyDraft({ purpose: "short" }), CTX).join(" ")).toContain(
      "Purpose is required",
    );
    expect(campaignWizardBlockers(readyDraft(), CTX)).toEqual([]);
  });

  it("mirror 2: no manifest selected blocks", () => {
    const blockers = campaignWizardBlockers(readyDraft({ manifestIds: [] }), CTX);
    expect(blockers.join(" ")).toContain("Select at least one approved dataset manifest.");
  });

  it("mirror 3: preference_training without a safety manifest blocks, and names it", () => {
    const blocked = campaignWizardBlockers(
      readyDraft({ recipe: "preference_training", manifestIds: ["DM-EDU-2026-03"] }),
      CTX,
    );
    expect(blocked.join(" ")).toContain("preference_training requires a safety-scenario manifest");
    expect(blocked.join(" ")).toContain("DM-SAFE-2026-01");
    const cleared = campaignWizardBlockers(
      readyDraft({ recipe: "preference_training", manifestIds: ["DM-SAFE-2026-01"] }),
      CTX,
    );
    expect(cleared).toEqual([]);
  });

  it("mirror 4: family=iep without an APPROVED IEP manifest blocks — in-review cannot satisfy", () => {
    // DM-IEP-2026-01 is dataset_review in this context, so it is NOT in
    // approvedIepManifestIds — selecting it still blocks.
    const blocked = campaignWizardBlockers(
      readyDraft({ family: "iep", manifestIds: ["DM-IEP-2026-01"] }),
      CTX,
    );
    expect(blocked.join(" ")).toContain("APPROVED IEP manifest");
    const cleared = campaignWizardBlockers(
      readyDraft({ family: "iep", manifestIds: ["DM-IEP-2026-02"] }),
      CTX,
    );
    expect(cleared).toEqual([]);
  });

  it("cost-cap rule fires ONLY against a measured estimate", () => {
    // No measurement → no blocker, regardless of the cap (never invented).
    expect(campaignWizardBlockers(readyDraft({ costCapUsd: "1" }), CTX)).toEqual([]);
    // Measured estimate → a cap below it blocks with both numbers named.
    const measured = { ...CTX, measuredMaxUsd: 11900 };
    const blockers = campaignWizardBlockers(readyDraft({ costCapUsd: "9000" }), measured);
    expect(blockers.join(" ")).toContain("$9,000");
    expect(blockers.join(" ")).toContain("$11,900");
    expect(campaignWizardBlockers(readyDraft({ costCapUsd: "11900" }), measured)).toEqual([]);
  });

  it("wizardCanSubmit: manage + acknowledgment + zero blockers — read-only never submits", () => {
    expect(wizardCanSubmit(readyDraft(), CTX, true)).toBe(true);
    expect(wizardCanSubmit(readyDraft(), CTX, false)).toBe(false);
    expect(wizardCanSubmit(readyDraft({ acknowledged: false }), CTX, true)).toBe(false);
    expect(wizardCanSubmit(readyDraft({ manifestIds: [] }), CTX, true)).toBe(false);
  });
});

describe("design recipes ↔ program recipe ids", () => {
  it("lists the design's 8 recipes and maps them onto the program's 9 ids", () => {
    expect(WIZARD_RECIPES).toHaveLength(8);
    const programIds = Object.values(DESIGN_RECIPE_TO_PROGRAM).flat();
    expect(new Set(programIds).size).toBe(9);
    // The two folded SFT recipes render under supervised_fine_tuning.
    expect(DESIGN_RECIPE_TO_PROGRAM.supervised_fine_tuning).toEqual(["tutor_sft", "tool_use_sft"]);
    expect(DESIGN_RECIPE_TO_PROGRAM.preference_training).toEqual(["preference_dpo"]);
  });

  it("the wizard offers the design's 6 GPU profiles; only custom-reviewed is blocked", () => {
    expect(WIZARD_GPU_PROFILES).toHaveLength(6);
    expect(WIZARD_GPU_PROFILES.filter((g) => g.blockedReason != null).map((g) => g.id)).toEqual([
      "custom-reviewed",
    ]);
  });
});

describe("coverage floors — evidence only", () => {
  const row = (patch: Record<string, unknown>) =>
    adaptCoverageRows({
      coverage: [
        {
          tutorKey: "cadence",
          examples: 4110,
          approved: 3720,
          gradePct: 100,
          functioningPct: 100,
          toolPct: 100,
          fallbackPct: 100,
          safetyPct: 100,
          ...patch,
        },
      ],
    })[0];

  it("a measured miss is below_floor and names the floor", () => {
    const r = row({ functioningPct: 54 });
    expect(coverageFloorState(r)).toBe("below_floor");
    expect(coverageFloorFailures(r)).toEqual(["functioning-level"]);
  });

  it("safety uses its own 95 floor", () => {
    expect(coverageFloorState(row({ safetyPct: 92 }))).toBe("below_floor");
    expect(coverageFloorState(row({ safetyPct: 95 }))).toBe("ready");
  });

  it("an unmeasured floor metric is not_measured — never a pass, never a zero", () => {
    expect(coverageFloorState(row({ gradePct: null }))).toBe("not_measured");
    // A measured miss still wins over another metric's absence.
    expect(coverageFloorState(row({ gradePct: null, toolPct: 58 }))).toBe("below_floor");
  });
});

describe("campaign stage cells (screen 05 pills)", () => {
  const campaign = (stages: unknown[], failureReason?: string) =>
    adaptCampaignRows({
      campaigns: [
        {
          campaignId: "TC-2026-013",
          status: "cancelled",
          recipeId: "distillation",
          stages,
          ...(failureReason ? { failureReason } : {}),
        },
      ],
    })[0];

  it("unreported positions render did_not_run — 14 cells minimum, never implied success", () => {
    const cells = campaignStageCells(campaign([]));
    expect(cells).toHaveLength(14);
    expect(cells.every((c) => c.verdict === "did_not_run")).toBe(true);
    expect(campaignStageSummaryWord(cells)).toBe("no stages reported");
  });

  it("cancelled rides the failed bucket with its own word; the note names the stage", () => {
    const cells = campaignStageCells(
      campaign(
        [
          { stageIndex: 1, stageKind: "approved", outcome: "completed" },
          { stageIndex: 2, stageKind: "queued", outcome: "completed" },
          { stageIndex: 3, stageKind: "tutor_sft", outcome: "cancelled" },
        ],
        "COST_GUARD_EXCEEDED",
      ),
    );
    expect(cells[0].verdict).toBe("completed");
    expect(cells[2].verdict).toBe("failed");
    expect(cells[2].outcomeWord).toBe("cancelled");
    expect(cells[2].label).toBe("tutor sft");
    const failed = campaignFailedStage(cells);
    expect(failed?.label).toBe("tutor sft");
    expect(campaignStageSummaryWord(cells)).toBe("cancelled at tutor sft");
    // Later positions did not run.
    expect(cells[3].verdict).toBe("did_not_run");
  });

  it("a served row without an outcome is running", () => {
    const cells = campaignStageCells(
      campaign([
        { stageIndex: 1, stageKind: "approved", outcome: "completed" },
        { stageIndex: 2, stageKind: "preference_dpo", outcome: null },
      ]),
    );
    expect(cells[1].verdict).toBe("running");
    expect(campaignStageSummaryWord(cells)).toBe("preference dpo — running");
  });
});

describe("datasets shared helpers", () => {
  it("campaignsUsingManifest derives revocation impact from the real campaigns read", () => {
    const campaigns = adaptCampaignRows({
      campaigns: [
        { campaignId: "TC-2026-014", status: "training", recipeId: "preference_dpo", manifestIds: ["DM-SAFE-2026-01"] },
        { campaignId: "TC-2026-011", status: "completed", recipeId: "full_parameter_finalist", manifestIds: ["DM-EDU-2026-02"] },
      ],
    });
    expect(campaignsUsingManifest(campaigns, "DM-SAFE-2026-01").map((c) => c.campaignId)).toEqual([
      "TC-2026-014",
    ]);
    expect(campaignsUsingManifest(campaigns, "DM-NOPE")).toEqual([]);
  });

  it("adaptManifestDetail: throws on garbage, preserves served usage + impact", () => {
    expect(() => adaptManifestDetail({ nope: true })).toThrow();
    const detail = adaptManifestDetail({
      manifest: { manifestId: "DM-IEP-2026-01", status: "dataset_review", name: "iep-agent-sft-v1" },
      reviews: [{ reviewer: "Special Education Review", state: "in_progress", at: "2026-08-10" }],
      campaignUsage: [{ campaignId: "TC-2026-014", status: "training" }],
      revocationImpact: ["TC-2026-014"],
    });
    expect(detail.reviews[0].reviewer).toBe("Special Education Review");
    expect(detail.campaignUsage[0].campaignId).toBe("TC-2026-014");
    expect(detail.revocationImpact).toEqual(["TC-2026-014"]);
    // Report states the wire did not serve stay null — "not run", never clean.
    expect(detail.piiState).toBeNull();
    expect(detail.secretsState).toBeNull();
  });

  it("adaptEvalSuiteRows: parses suites, throws on drift", () => {
    expect(() => adaptEvalSuiteRows({ bogus: [] })).toThrow();
    const rows = adaptEvalSuiteRows({
      suites: [
        { suiteVersion: "4.2.0", state: "current", corpusDigest: `sha256:${"6b".repeat(32)}` },
        { version: "4.1.2", state: "superseded" },
      ],
    });
    expect(rows[0].suiteVersion).toBe("4.2.0");
    expect(rows[1].suiteVersion).toBe("4.1.2");
    expect(rows[1].corpusDigest).toBeNull();
  });
});
