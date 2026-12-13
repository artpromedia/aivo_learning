import { describe, expect, it } from "vitest";
import { ENTERPRISE_FLAG_ENV_VARS, ENTERPRISE_FLAG_META, resolveEnterpriseFlags } from "../enterprise-flags.js";
import { createTenantFlagResolver } from "../tenant-flags.js";

describe("handwritingTurnInV1", () => {
  it("declares the reviewed UX rollout metadata", () => {
    expect(ENTERPRISE_FLAG_ENV_VARS.handwritingTurnInV1).toBe("AIVO_FEATURE_HANDWRITING_TURN_IN_V1");
    expect(ENTERPRISE_FLAG_META.handwritingTurnInV1).toMatchObject({
      key: "handwritingTurnInV1",
      label: "Handwriting turn-in v1",
      description:
        "Offer Turn in on show_work steps. The learner always states the answer through the step's normal input; off keeps today's scratch-only pad.",
      surface: "ux",
      riskBand: "medium",
      defaultValue: false,
    });
  });

  it("defaults off and can be enabled from the environment", () => {
    expect(resolveEnterpriseFlags({}).handwritingTurnInV1).toBe(false);
    expect(resolveEnterpriseFlags({ AIVO_FEATURE_HANDWRITING_TURN_IN_V1: "true" }).handwritingTurnInV1).toBe(true);
  });

  it("kill switch disables the environment and tenant override", async () => {
    const resolver = createTenantFlagResolver({
      env: {
        AIVO_FEATURE_HANDWRITING_TURN_IN_V1: "true",
        AIVO_KILL_HANDWRITING_TURN_IN_V1: "true",
      },
      loadOverrides: async () => ({ handwritingTurnInV1: true }),
    });

    expect((await resolver.resolveForTenant("tenant")).handwritingTurnInV1).toBe(false);
  });
});
