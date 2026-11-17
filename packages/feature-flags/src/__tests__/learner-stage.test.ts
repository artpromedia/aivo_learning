import { describe, expect, it } from "vitest";
import { resolveEnterpriseFlags } from "../enterprise-flags.js";
import { createTenantFlagResolver } from "../tenant-flags.js";

describe("learnerStageV1", () => {
  it("defaults off", () => expect(resolveEnterpriseFlags({}).learnerStageV1).toBe(false));
  it("allows the tenant pilot", async () => {
    const resolver = createTenantFlagResolver({ env: {}, loadOverrides: async () => ({ learnerStageV1: true }) });
    expect((await resolver.resolveForTenant("tenant")).learnerStageV1).toBe(true);
  });
  it("kill switch wins over tenant and environment", async () => {
    const resolver = createTenantFlagResolver({ env: { AIVO_FEATURE_LEARNER_STAGE_V1: "true", AIVO_KILL_LEARNER_STAGE_V1: "true" }, loadOverrides: async () => ({ learnerStageV1: true }) });
    expect((await resolver.resolveForTenant("tenant")).learnerStageV1).toBe(false);
  });
  it("loader failure preserves the disabled default", async () => {
    const resolver = createTenantFlagResolver({ env: {}, loadOverrides: async () => { throw new Error("offline"); } });
    expect((await resolver.resolveForTenant("tenant")).learnerStageV1).toBe(false);
  });
});
