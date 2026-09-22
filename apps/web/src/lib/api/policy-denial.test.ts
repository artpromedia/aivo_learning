/**
 * C01 fix round 4 — pins the D01 contract path for `isAuthoritativePolicyDenial`.
 *
 * The helper lives in `@/lib/api/policy-denial` (NOT `@/lib/api`): it is a pure
 * predicate over a `Result`, and `scripts/check-prod-surface-contract.mjs`
 * (a `release:gate` member) treats every function exported from
 * `apps/web/src/lib/api/index.ts` as a service call and flags one with no
 * fetch / viaService as a P0 "silent stub". Re-exporting it from the index
 * would re-open that P0, so this test pins BOTH halves of the contract:
 *   1. the documented path exports the predicate and it decides correctly;
 *   2. the `@/lib/api` namespace does not carry it (D01 must import the
 *      module path, and nobody "fixes" a stale import by re-exporting).
 */
import { describe, it, expect } from "vitest";
import { isAuthoritativePolicyDenial } from "@/lib/api/policy-denial";
import type { Result } from "@/lib/contracts/types";

const denied = (policy: string): Result<unknown> => ({
  status: "error",
  error: { code: "SVC_403", message: "Access denied", ref: "AIVO-403", details: { policy } },
});

describe("C01 — isAuthoritativePolicyDenial contract path", () => {
  it("is exported from @/lib/api/policy-denial and recognises the authoritative reasons", () => {
    for (const code of [
      "policy.denied_status_expired",
      "policy.denied_status_revoked",
      "policy.denied_status_suspended",
      "policy.denied_sensitivity",
      "authorization_unavailable",
    ]) {
      expect(isAuthoritativePolicyDenial(denied(code)), code).toBe(true);
    }
  });

  it("keeps the setup-tolerant states and successes out of the authoritative set", () => {
    expect(isAuthoritativePolicyDenial(denied("policy.denied_no_grant"))).toBe(false);
    expect(isAuthoritativePolicyDenial(denied("no_relationship"))).toBe(false);
    expect(
      isAuthoritativePolicyDenial({
        status: "error",
        error: { code: "SVC_403", message: "Access denied", ref: "AIVO-403" },
      }),
    ).toBe(false);
    expect(isAuthoritativePolicyDenial({ status: "success", data: [] })).toBe(false);
  });

  it("is NOT re-exported from the @/lib/api index (prod:surface-contract P0 guard)", async () => {
    const api = (await import("@/lib/api")) as Record<string, unknown>;
    expect("isAuthoritativePolicyDenial" in api).toBe(false);
    expect(api.isAuthoritativePolicyDenial).toBeUndefined();
  });
});
