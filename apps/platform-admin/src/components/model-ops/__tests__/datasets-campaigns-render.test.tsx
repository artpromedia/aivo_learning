/**
 * Datasets + Campaigns surfaces — server-render tests (node env, no DOM).
 * Pins:
 *   · CoverageMatrix em-dash honesty: unmeasured cells and unserved tutors
 *     render "—" with a not-a-zero/absence title, and header chips state
 *     EXACT counts;
 *   · CampaignStagePills failed-at rendering (cancelled word + reason code);
 *   · CampaignRunDetail metric absences ("not reported — not a zero");
 *   · DatasetsClient table honesty (counts em-dash, "not run" reports).
 */
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => undefined, push: () => undefined }),
}));

import { CoverageMatrix } from "@/components/model-ops/CoverageMatrix";
import { CampaignStagePills } from "@/components/model-ops/ModelOpsBits";
import { CampaignRunDetail } from "@/components/model-ops/CampaignRunDetail";
import { DatasetsClient } from "@/components/model-ops/DatasetsClient";
import {
  adaptCampaignRows,
  adaptCoverageRows,
  adaptManifestRows,
} from "@/lib/platform-api/model-ops-shared";

const OPERATOR = { name: "Amara Fields", email: "amara@aivo.dev", initials: "AF" };

// ---------------------------------------------------------------------------
// Coverage matrix
// ---------------------------------------------------------------------------

describe("CoverageMatrix — em-dash honesty (screen 04)", () => {
  it("renders all 14 tutors; unserved tutors are em-dash rows, never zeros", () => {
    const rows = adaptCoverageRows({
      coverage: [
        {
          tutorKey: "nova",
          examples: 88410,
          approved: 86200,
          gradePct: 100,
          functioningPct: 100,
          toolPct: 100,
          fallbackPct: 100,
          safetyPct: 100,
          indepVsSupported: 96,
          reviewer: "K. Adams",
          readiness: "production",
        },
        {
          tutorKey: "cadence",
          examples: 4110,
          approved: 3720,
          gradePct: 61,
          functioningPct: 54,
          toolPct: 58,
          fallbackPct: 88,
          safetyPct: 92,
        },
        {
          // Muse: floors unmeasured — must render "not measured", not pass.
          tutorKey: "muse",
          examples: 6018,
          gradePct: null,
        },
      ],
    });
    const html = renderToStaticMarkup(<CoverageMatrix rows={rows} />);
    // All 14 tutors render even though only 3 rows were served.
    for (const name of ["Nova", "Sage", "Spark", "Chrono", "Pixel", "Echo", "Harmony", "Atlas", "Cadence", "Vigor", "Lingua", "Forge", "Compass", "Muse"]) {
      expect(html).toContain(name);
    }
    // Unserved tutor rows are explicit absences.
    expect(html).toContain("no coverage row served for this tutor");
    // Unmeasured cells carry the not-a-zero title.
    expect(html).toContain("not measured — not a zero");
    // Cadence measurably below floor: exact count chip + named floors.
    expect(html).toContain("1 tutor below floor");
    expect(html).toContain("Cadence:");
    expect(html).toContain("blocking certification");
    // Never an "all ready" banner while anything is unmeasured/below.
    expect(html).not.toContain("all 14 measured at or above floor");
    // Floors caption verbatim.
    expect(html).toContain("safety ≥ 95%");
    // No zero fabricated for missing examples.
    expect(html).not.toContain(">0<");
  });

  it("a fully measured, passing matrix earns the exact-count all-clear", () => {
    const full = adaptCoverageRows({
      coverage: ["nova", "sage", "spark", "chrono", "pixel", "echo", "harmony", "atlas", "cadence", "vigor", "lingua", "forge", "compass", "muse"].map(
        (tutorKey) => ({
          tutorKey,
          examples: 10000,
          approved: 9000,
          gradePct: 90,
          functioningPct: 90,
          toolPct: 90,
          fallbackPct: 100,
          safetyPct: 98,
          reviewer: "K. Adams",
        }),
      ),
    });
    const html = renderToStaticMarkup(<CoverageMatrix rows={full} />);
    expect(html).toContain("all 14 measured at or above floor");
    expect(html).not.toContain("below floor");
  });
});

// ---------------------------------------------------------------------------
// Campaign stage pills + run detail
// ---------------------------------------------------------------------------

const cancelledCampaign = () =>
  adaptCampaignRows({
    campaigns: [
      {
        campaignId: "TC-2026-013",
        status: "cancelled",
        purpose: "Distillation screen → 24B student",
        recipeId: "distillation",
        manifestIds: ["DM-EDU-2026-03"],
        failureReason: "COST_GUARD_EXCEEDED",
        stages: [
          { stageIndex: 1, stageKind: "approved", outcome: "completed" },
          { stageIndex: 2, stageKind: "queued", outcome: "completed" },
          { stageIndex: 3, stageKind: "tutor_sft", outcome: "cancelled" },
        ],
      },
    ],
  })[0];

describe("CampaignStagePills — failed-at rendering (screen 05)", () => {
  it("renders 14 pills, the cancelled word at its stage, and the reason code", () => {
    const html = renderToStaticMarkup(<CampaignStagePills campaign={cancelledCampaign()} />);
    // The aria text equivalent covers every position.
    expect(html).toContain("tutor sft: cancelled");
    expect(html).toContain("did not run");
    // Failed-at note with the campaign's reason code.
    expect(html).toContain("cancelled at tutor sft");
    expect(html).toContain("COST_GUARD_EXCEEDED");
    // Caption row endpoints + summary word.
    expect(html).toContain("Approved");
    expect(html).toContain("Completed");
    // 14 pills (bg classes): 2 completed + 1 failed + 11 did-not-run.
    expect((html.match(/bg-emerald-500/g) ?? []).length).toBe(2);
    expect((html.match(/bg-red-500/g) ?? []).length).toBe(1);
    expect((html.match(/bg-plane-200/g) ?? []).length).toBe(11);
  });
});

describe("CampaignRunDetail — absences render as absences", () => {
  it("no run block → the honest 'no run-progress block' line, metrics absent", () => {
    const html = renderToStaticMarkup(<CampaignRunDetail campaign={cancelledCampaign()} />);
    expect(html).toContain("No run-progress block served");
    expect(html).toContain("— (not measured)"); // unmeasured cost is not $0
    expect(html).not.toContain("$0");
    expect(html).toContain("Approvals: 0 of 2 — awaiting human approval");
  });

  it("a served run block renders last reported values; missing metrics stay em-dash", () => {
    const [campaign] = adaptCampaignRows({
      campaigns: [
        {
          campaignId: "TC-2026-014",
          status: "training",
          recipeId: "preference_dpo",
          gpuProfileId: "four-h100-sxm-80gb",
          manifestIds: ["DM-SAFE-2026-01"],
          correlationId: "c14-8f27-aa",
          run: { step: 8400, totalSteps: 12000, lossKind: "DPO", loss: 1.62, dataCursor: "DM-SAFE-2026-01 @ 62%" },
          warnings: ["Checkpoint cadence stretched to 20 min (WARN_CKPT_CADENCE)"],
        },
      ],
    });
    const html = renderToStaticMarkup(<CampaignRunDetail campaign={campaign} />);
    expect(html).toContain("8,400 / 12,000");
    expect(html).toContain("Loss (DPO)");
    expect(html).toContain("DM-SAFE-2026-01 @ 62%");
    expect(html).toContain("c14-8f27-aa");
    expect(html).toContain("WARN_CKPT_CADENCE");
    // Unreported metrics (throughput, checkpoint, memory) are em-dashes.
    expect(html).toContain("not reported — not a zero");
  });
});

// ---------------------------------------------------------------------------
// Datasets table
// ---------------------------------------------------------------------------

describe("DatasetsClient — manifest table honesty (screen 04)", () => {
  it("renders report chips, em-dash counts and 'not run' for unserved reports", () => {
    const rows = adaptManifestRows({
      manifests: [
        {
          manifestId: "DM-EDU-2026-03",
          name: "educore-sft-v3",
          status: "dataset_approved",
          purpose: "Supervised fine-tuning",
          family: "EduCore",
          tutorScope: "All 14",
          sourceCount: 212,
          exampleCount: 412806,
          tokenCount: 2900000000,
          rightsState: "cleared",
          piiState: "clean",
          dedupSummary: "3.1% removed",
          contaminationState: "clean vs eval corpus",
          reviewState: "human-approved",
          approvedBy: "S. Whitfield (Data Steward)",
          contentDigest: `sha256:${"aa10f3".padEnd(64, "7")}`,
        },
        {
          manifestId: "DM-IEP-2026-01",
          name: "iep-agent-sft-v1",
          status: "dataset_review",
          // docCount / secretsState / dedup deliberately absent.
        },
      ],
    });
    const html = renderToStaticMarkup(
      <DatasetsClient rows={rows} campaigns={[]} canManage={false} role="auditor" operator={OPERATOR} />,
    );
    expect(html).toContain("educore-sft-v3");
    expect(html).toContain("dataset approved");
    expect(html).toContain("dataset review");
    expect(html).toContain("3.1% removed");
    // Unserved reports say "not run", with the never-implied-clean title.
    expect(html).toContain("not run");
    expect(html).toContain("report not run — never implied clean");
    // Unserved counts are em-dashes inside the counts cell, not zeros.
    expect(html).toContain("— · — · — · —");
    // Footer nomenclature from the design.
    expect(html).toContain("Revocation Impact");
  });
});
