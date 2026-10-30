/**
 * C2C-003 — the model-readiness adapter's honesty rules.
 *
 * Unknown stays distinct from zero (null observations survive adaptation),
 * and a wire document that is not the readiness matrix THROWS so the
 * source resolves to unavailable instead of an empty-but-plausible table.
 */
import { describe, expect, it } from "vitest";
import { adaptModelReadiness } from "@/lib/platform-api/model-readiness";

const WIRE = {
  observedAt: "2026-08-10T12:00:00Z",
  source: "model-serving-svc.model_deployment_bindings",
  models: [
    {
      modelId: "aivo-educore",
      observed: null,
      observedAt: "2026-08-10T12:00:00Z",
      reasonCodes: ["never-deployed"],
      servable: false,
      ceiling: null,
    },
    {
      modelId: "aivo-rerank",
      observed: {
        stagesPresent: ["offline", "shadow", "staging", "canary", "production"],
        totalBindings: 5,
        activeTraffic: {
          deploymentId: "dep_1",
          modelVersion: "1.2.0",
          stage: "production",
          artifactDigest: "sha256:abc",
          activatedAt: "2027-01-01T04:00:00Z",
          rollbackDeploymentId: "dep_0",
        },
        latestScorecard: { dataOrigin: "real", evaluatedAt: "2026-07-01T00:00:00Z", modelVersion: "1.2.0" },
      },
      observedAt: "2026-08-10T12:00:00Z",
      reasonCodes: [],
      servable: true,
      ceiling: { name: "production-hold", maxStage: "canary" },
    },
  ],
};

describe("adaptModelReadiness", () => {
  it("keeps a never-deployed model's null observation null — not a zero", () => {
    const rows = adaptModelReadiness(WIRE);
    const educore = rows.find((r) => r.modelId === "aivo-educore")!;
    expect(educore.observed).toBeNull();
    expect(educore.reasonCodes).toEqual(["never-deployed"]);
    expect(educore.servable).toBe(false);
  });

  it("adapts a servable model with its rollback target and evidence origin", () => {
    const rows = adaptModelReadiness(WIRE);
    const rerank = rows.find((r) => r.modelId === "aivo-rerank")!;
    expect(rerank.servable).toBe(true);
    expect(rerank.observed?.activeTraffic?.rollbackDeploymentId).toBe("dep_0");
    expect(rerank.observed?.latestScorecard?.dataOrigin).toBe("real");
    expect(rerank.observed?.stagesPresent).toContain("production");
    expect(rerank.ceiling).toEqual({ name: "production-hold", maxStage: "canary" });
    expect(rows.find((r) => r.modelId === "aivo-educore")?.ceiling).toBeNull();
  });

  it("maps absent or malformed ceilings to null", () => {
    const absent = adaptModelReadiness({
      models: [{ modelId: "absent-ceiling", servable: true }],
    });
    const malformed = adaptModelReadiness({
      models: [{ modelId: "malformed-ceiling", servable: false, ceiling: { name: "hold", maxStage: 3 } }],
    });
    expect(absent[0]?.ceiling).toBeNull();
    expect(malformed[0]?.ceiling).toBeNull();
  });

  it("throws on an unrecognized wire document so the source reads unavailable", () => {
    // An empty-but-plausible table would render as "no models, all fine".
    expect(() => adaptModelReadiness(null)).toThrow();
    expect(() => adaptModelReadiness({})).toThrow();
    expect(() => adaptModelReadiness({ models: [{ nonsense: true }] })).toThrow();
  });
});
