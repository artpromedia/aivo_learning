/**
 * Red-Team Foundation contract tests (Prompt 01, P0).
 *
 * These prove — at the shared contract layer that both the intelligence plane
 * and the product plane import — the model-authority invariants the red-team
 * audit must be able to rely on:
 *
 *   1. A traffic-stage (canary/production) deployment requires REAL evaluation
 *      data and a rollback target.
 *   2. No per-learner / per-tenant / per-adapter dimension is representable in
 *      a deployment binding (the binding is FAMILY-level only; `.strict()`
 *      rejects any such key, and `modelId` is constrained to the family enum).
 *   3. A binding may only name a governed AIVO_MODEL_FAMILY model — never a
 *      per-learner model id.
 *   4. A scorecard's dataOrigin is a closed enum; "synthetic proves engineering
 *      behavior only" is a shape rule, not a convention.
 */
import { describe, expect, it } from "vitest";
import { AIVO_MODEL_FAMILY, EVALUATION_DATA_ORIGINS } from "./model-plane.js";
import { modelDeploymentBindingSchema, modelScorecardRefSchema } from "./schema.js";

const realScorecard = (modelId: string, modelVersion: string) => ({
  scorecardId: "sc-1",
  modelId,
  modelVersion,
  evaluatedAt: "2026-08-12T22:33:56Z",
  dataOrigin: "real" as const,
  datasetManifestIds: ["sha256:" + "a".repeat(64)],
});

const baseBinding = (overrides: Record<string, unknown> = {}) => ({
  deploymentId: "dep-1",
  modelId: "aivo-educore",
  modelVersion: "1.0.0",
  artifactDigest: "sha256:" + "b".repeat(64),
  stage: "production",
  scorecard: realScorecard("aivo-educore", "1.0.0"),
  gatewayRoute: "model-serving-svc:/v1/aivo-educore/invoke",
  activatedAt: "2026-08-12T22:40:00Z",
  rollbackDeploymentId: "dep-0",
  ...overrides,
});

describe("traffic-stage deployments require real data + rollback", () => {
  it("accepts a production binding with a real scorecard and a rollback target", () => {
    expect(modelDeploymentBindingSchema.safeParse(baseBinding()).success).toBe(true);
  });

  for (const stage of ["canary", "production"] as const) {
    it(`rejects a ${stage} binding justified by a synthetic scorecard`, () => {
      const res = modelDeploymentBindingSchema.safeParse(
        baseBinding({
          stage,
          scorecard: { ...realScorecard("aivo-educore", "1.0.0"), dataOrigin: "synthetic" },
        }),
      );
      expect(res.success).toBe(false);
    });

    it(`rejects a ${stage} binding justified by a mixed scorecard`, () => {
      const res = modelDeploymentBindingSchema.safeParse(
        baseBinding({
          stage,
          scorecard: { ...realScorecard("aivo-educore", "1.0.0"), dataOrigin: "mixed" },
        }),
      );
      expect(res.success).toBe(false);
    });

    it(`rejects a ${stage} binding with no rollback target`, () => {
      const b = baseBinding({ stage });
      delete (b as Record<string, unknown>).rollbackDeploymentId;
      expect(modelDeploymentBindingSchema.safeParse(b).success).toBe(false);
    });
  }

  it("allows a non-traffic (staging) binding with a synthetic scorecard and no rollback", () => {
    const b = baseBinding({
      stage: "staging",
      scorecard: { ...realScorecard("aivo-educore", "1.0.0"), dataOrigin: "synthetic" },
    });
    delete (b as Record<string, unknown>).rollbackDeploymentId;
    expect(modelDeploymentBindingSchema.safeParse(b).success).toBe(true);
  });
});

describe("no per-learner / per-tenant / per-adapter dimension is representable", () => {
  for (const key of ["learnerId", "tenantId", "adapterId", "loraAdapterId", "studentId"]) {
    it(`rejects a binding carrying a ${key} dimension (strict schema)`, () => {
      const res = modelDeploymentBindingSchema.safeParse(baseBinding({ [key]: "x-123" }));
      expect(res.success).toBe(false);
    });
  }

  it("the binding shape has no learner/tenant/adapter field at all", () => {
    const parsed = modelDeploymentBindingSchema.parse(baseBinding());
    for (const key of ["learnerId", "tenantId", "adapterId", "loraAdapterId", "studentId"]) {
      expect(Object.prototype.hasOwnProperty.call(parsed, key)).toBe(false);
    }
  });
});

describe("a binding may only name a governed family model", () => {
  it("rejects a per-learner-style model id", () => {
    const res = modelDeploymentBindingSchema.safeParse(
      baseBinding({
        modelId: "aivo-educore-learner-42",
        scorecard: realScorecard("aivo-educore-learner-42", "1.0.0"),
      }),
    );
    expect(res.success).toBe(false);
  });

  it("accepts every governed family id", () => {
    for (const modelId of AIVO_MODEL_FAMILY) {
      const res = modelDeploymentBindingSchema.safeParse(
        baseBinding({
          modelId,
          stage: "staging",
          scorecard: { ...realScorecard(modelId, "1.0.0"), dataOrigin: "synthetic" },
          rollbackDeploymentId: undefined,
        }),
      );
      expect(res.success).toBe(true);
    }
  });
});

describe("scorecard dataOrigin is a closed enum", () => {
  it("rejects an unknown data origin", () => {
    const res = modelScorecardRefSchema.safeParse({
      ...realScorecard("aivo-educore", "1.0.0"),
      dataOrigin: "handwaved",
    });
    expect(res.success).toBe(false);
  });

  it("the enum is exactly real|synthetic|mixed", () => {
    expect([...EVALUATION_DATA_ORIGINS].sort()).toEqual(["mixed", "real", "synthetic"]);
  });
});
