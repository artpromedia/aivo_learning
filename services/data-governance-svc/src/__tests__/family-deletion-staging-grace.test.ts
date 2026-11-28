import { describe, expect, it } from "vitest";
import { resolveStagingDeletionFastPath } from "../services/family-deletion-queue.js";

const P5_TENANT = "a1b00000-0005-4000-8000-000000000001";

describe("S15 resolveStagingDeletionFastPath", () => {
  it("always returns null in production regardless of env overrides", () => {
    expect(
      resolveStagingDeletionFastPath({
        NODE_ENV: "production",
        AIVO_DEPLOY_ENV: "staging",
        AIVO_STAGING_DELETION_GRACE_SECONDS: "0",
        AIVO_STAGING_DELETION_FAST_PATH_TENANTS: P5_TENANT,
      }),
    ).toBeNull();

    expect(
      resolveStagingDeletionFastPath({
        NODE_ENV: "test",
        AIVO_DEPLOY_ENV: "production",
        AIVO_STAGING_DELETION_GRACE_SECONDS: "0",
        AIVO_TEST_BRIDGE_TENANTS: P5_TENANT,
      }),
    ).toBeNull();
  });

  it("returns null when grace seconds are missing, negative, non-integer, or tenants are non-UUID", () => {
    expect(
      resolveStagingDeletionFastPath({
        NODE_ENV: "staging",
        AIVO_STAGING_DELETION_FAST_PATH_TENANTS: P5_TENANT,
      }),
    ).toBeNull();

    expect(
      resolveStagingDeletionFastPath({
        NODE_ENV: "staging",
        AIVO_STAGING_DELETION_GRACE_SECONDS: "-1",
        AIVO_STAGING_DELETION_FAST_PATH_TENANTS: P5_TENANT,
      }),
    ).toBeNull();

    expect(
      resolveStagingDeletionFastPath({
        NODE_ENV: "staging",
        AIVO_STAGING_DELETION_GRACE_SECONDS: "0",
        AIVO_STAGING_DELETION_FAST_PATH_TENANTS: "not-a-uuid",
      }),
    ).toBeNull();
  });

  it("allows synthetic staging tenants with explicit non-negative grace seconds", () => {
    expect(
      resolveStagingDeletionFastPath({
        NODE_ENV: "staging",
        AIVO_DEPLOY_ENV: "staging",
        AIVO_STAGING_DELETION_GRACE_SECONDS: "0",
        AIVO_TEST_BRIDGE_TENANTS: `${P5_TENANT}, invalid-id, ${P5_TENANT}`,
      }),
    ).toEqual({
      graceSeconds: 0,
      tenantIds: [P5_TENANT],
    });
  });
});
