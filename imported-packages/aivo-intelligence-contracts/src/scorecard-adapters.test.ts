/**
 * GL-A8-6 — scorecard reconciliation into the canonical ModelScorecardRef.
 *
 * A clean model-plane scorecard projects; the KT-calibration and
 * agent-behavioral systems report exactly what they cannot express instead
 * of faking a model-plane ref. Projected refs validate against the frozen
 * contract schema.
 */
import { describe, expect, it } from "vitest";
import {
  projectAgentCertScorecard,
  projectMasteryScorecard,
  reconcileScorecards,
  type MasteryScorecardRow,
} from "./scorecard-adapters.js";
import { CONTRACT_SCHEMAS } from "./schema.js";

function masteryRow(over: Partial<MasteryScorecardRow> = {}): MasteryScorecardRow {
  return {
    id: "sc-1",
    modelId: "aivo-kt",
    modelVersion: "1.0.0",
    datasetVersion: "dsm-2026-08",
    dataOrigin: "real",
    evaluatedAt: "2026-08-01T00:00:00Z",
    passed: true,
    ...over,
  };
}

describe("projectMasteryScorecard", () => {
  it("projects a family-id scorecard to a contract-valid ref", () => {
    const { ref, unmappable } = projectMasteryScorecard(masteryRow());
    expect(unmappable).toEqual([]);
    expect(ref).not.toBeNull();
    expect(ref!.datasetManifestIds).toEqual(["dsm-2026-08"]);
    expect(CONTRACT_SCHEMAS.ModelScorecardRef.safeParse(ref).success).toBe(true);
  });

  it("refuses to fake a family id for internal KT model names", () => {
    const { ref, unmappable } = projectMasteryScorecard(masteryRow({ modelId: "mastery-bkt" }));
    expect(ref).toBeNull();
    expect(unmappable.some((u) => u.includes("mastery-bkt"))).toBe(true);
  });

  it("reports honest gaps for missing origin/dataset instead of guessing", () => {
    const { ref, unmappable } = projectMasteryScorecard(
      masteryRow({ dataOrigin: null, datasetVersion: null }),
    );
    expect(ref).toBeNull();
    expect(unmappable).toContain("dataOrigin:not recorded");
    expect(unmappable.some((u) => u.startsWith("datasetManifestIds:"))).toBe(true);
  });
});

describe("projectAgentCertScorecard", () => {
  it("never projects — a behavioral cert is a different plane, and says so", () => {
    const { ref, unmappable, source } = projectAgentCertScorecard({
      schemaVersion: 2,
      status: "certified",
      provider: { name: "anthropic", model: "claude-x" },
      gitSha: "abc123",
    });
    expect(ref).toBeNull();
    expect(source).toBe("agent-cert");
    expect(unmappable.some((u) => u.includes("not a family id"))).toBe(true);
    expect(unmappable.some((u) => u.startsWith("dataOrigin:"))).toBe(true);
  });
});

describe("reconcileScorecards", () => {
  it("summarizes projectability across both systems under one shape", () => {
    const report = reconcileScorecards(
      [masteryRow(), masteryRow({ id: "sc-2", modelId: "mastery-dkt" })],
      [{ schemaVersion: 2, status: "certified", provider: { model: "claude-x" }, gitSha: "s" }],
    );
    expect(report.canonicalShape).toBe("ModelScorecardRef");
    expect(report.mastery).toEqual({ total: 2, projected: 1 });
    expect(report.agentCert).toEqual({ total: 1, projected: 0 });
    expect(report.projections).toHaveLength(3);
  });
});
