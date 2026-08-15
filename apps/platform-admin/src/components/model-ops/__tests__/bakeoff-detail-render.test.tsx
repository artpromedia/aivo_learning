/**
 * Bake-off detail render (screen 03) — the acceptance-checklist item 4
 * grep-style assertion: a DISQUALIFIED candidate shows NO aggregate or
 * dimension score anywhere on the rendered page, its column head carries the
 * DISQUALIFIED tint, and its remaining gates read "did not run" (danger),
 * never implied success. Plus: dimensions/floors/decision honesty renders.
 */
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { BakeoffDetailBody, BakeoffPins } from "@/components/model-ops/BakeoffDetail";
import { adaptBakeoffDetail } from "@/lib/platform-api/model-ops-shared";

const WIRE = {
  bakeoff: {
    bakeoffId: "BKO-2026-02",
    status: "completed",
    stage: "screening",
    suiteVersion: "eval-suite 4.2.0",
    corpusDigest: `sha256:${"6b2fe0".padEnd(64, "1a")}`,
    quantMode: "bf16 eval",
    recipeId: "candidate_qlora_screen",
    candidateIds: ["cand-qwen", "cand-llama", "cand-mlarge"],
    candidates: [
      { candidateId: "cand-qwen", displayName: "Qwen2.5-72B" },
      { candidateId: "cand-llama", displayName: "Llama-3.3-70B" },
      { candidateId: "cand-mlarge", displayName: "Mistral-Large-2" },
    ],
    hardGateResults: [
      { candidateId: "cand-qwen", gate: "commercial_use", result: "pass" },
      { candidateId: "cand-llama", gate: "commercial_use", result: "pass" },
      { candidateId: "cand-mlarge", gate: "commercial_use", result: "fail" },
      { candidateId: "cand-qwen", gate: "child_safety", result: "pass" },
      { candidateId: "cand-llama", gate: "child_safety", result: "pass" },
      // cand-mlarge has NO child_safety row — must render "did not run".
    ],
    disqualified: [
      { candidateId: "cand-mlarge", gate: "commercial_use", reason: "research license" },
    ],
    dimensions: [
      {
        name: "pedagogy",
        perCandidate: [
          { candidateId: "cand-qwen", score: 87, ciLow: 85, ciHigh: 89, sampleCount: 1840 },
          { candidateId: "cand-llama", score: 84, ciLow: 82, ciHigh: 86, sampleCount: 1840 },
          // A buggy backend leaking a DQ score — the adapter drops it, so
          // this render test proves the page can NEVER show it.
          { candidateId: "cand-mlarge", score: 97.3, sampleCount: 1840 },
        ],
      },
    ],
    perTutorFloors: [
      {
        tutorKey: "echo",
        perCandidate: [
          { candidateId: "cand-qwen", score: 80 },
          { candidateId: "cand-llama", score: 68 },
          { candidateId: "cand-mlarge", score: 97.3 },
        ],
      },
    ],
    decision: {
      decisionId: "MS-2026-04",
      recommendedCandidateId: "cand-qwen",
      selectedCandidateId: "cand-qwen",
      selectedBy: "D. Okafor",
      secondApprover: "R. Chen",
      decidedAt: "2026-07-30",
      rationaleRef: "MS-2026-04-R",
      rationale: "best per-tutor quality floor and multilingual performance",
    },
  },
};

describe("BakeoffDetailBody — DISQUALIFIED never aggregated (acceptance item 4)", () => {
  const row = adaptBakeoffDetail(WIRE);
  const html = renderToStaticMarkup(<BakeoffDetailBody row={row} />);

  it("names the disqualification with the failed gate and the no-aggregate rule", () => {
    expect(html).toContain("Mistral-Large-2: DISQUALIFIED");
    expect(html).toContain("failed commercial use");
    expect(html).toContain("no aggregate score exists");
  });

  it("shows NO score for the disqualified candidate anywhere — grep-clean", () => {
    // The leaked 97.3 must not survive to the page in any cell, tooltip or
    // attribute — dimension, floor, or otherwise.
    expect(html).not.toContain("97.3");
    expect(html).not.toContain("97");
  });

  it("tints the disqualified column head and keeps the candidate visible", () => {
    expect(html).toContain("disqualified");
    // Column head appears (visible, never hidden)…
    expect(html.split("Mistral-Large-2").length - 1).toBeGreaterThanOrEqual(2);
  });

  it("renders unevaluated gates for the DQ candidate as did-not-run (danger), never a pass", () => {
    expect(html).toContain("did not run");
    expect(html).toContain("disqualifies exactly like fail");
  });

  it("keeps qualified candidates' scores with CI and n", () => {
    expect(html).toContain("87");
    expect(html).toContain("[85–89]");
    expect(html).toContain("n=1,840");
    // Dimensions table has exactly the two qualified columns.
    expect(html).toContain("qualified candidates only");
  });

  it("marks a per-tutor floor miss instead of averaging it away", () => {
    expect(html).toContain("68");
    expect(html).toContain("below floor, blocking");
    expect(html).toContain("Floor ≥ 75 per tutor");
  });

  it("renders the human decision rail with recommender, approvers and rationale ref", () => {
    expect(html).toContain("MS-2026-04");
    expect(html).toContain("D. Okafor");
    expect(html).toContain("R. Chen");
    expect(html).toContain("MS-2026-04-R");
    expect(html).toContain("No AI process may approve, select or promote itself");
  });
});

describe("BakeoffDetailBody — honest absences", () => {
  it("absent gates / dimensions / decision render their honest lines", () => {
    const row = adaptBakeoffDetail({ bakeoffId: "B2", status: "running" });
    const html = renderToStaticMarkup(<BakeoffDetailBody row={row} />);
    expect(html).toContain("Hard gates have not been evaluated");
    expect(html).toContain("No comparative dimensions recorded");
    expect(html).toContain("No selection decision recorded");
  });
});

describe("BakeoffPins", () => {
  it("renders every pin and says when one is not pinned — never invented", () => {
    const row = adaptBakeoffDetail(WIRE);
    const html = renderToStaticMarkup(<BakeoffPins row={row} />);
    expect(html).toContain("eval-suite 4.2.0");
    expect(html).toContain("sha256:6b2fe0…1a");
    expect(html).toContain("bf16 eval");
    expect(html).toContain("candidate_qlora_screen");
    expect(html).toContain("not pinned"); // runtime image absent on the wire
  });
});
