import { describe, it, expect } from "vitest";
import { highRiskOperation } from "@aivo/security/platform";

/**
 * Regression guard for the PRIMARY pilot-provisioning failure: the wizard and
 * PilotsClient call `run("pilot.create", …)`. When the BFF returns
 * step_up_required, StepUpDialog POSTs `{ action: "pilot.create" }` to
 * /api/auth/step-up, which calls highRiskOperation(action). If that operation
 * is not registered the exchange returns 400 unknown_operation, no grant is
 * minted, and provisioning can NEVER complete once step-up is enforced.
 *
 * identity-svc's POST /api/admin/pilots enforces requireStepUp("pilot:create"),
 * so the registered operation's scope MUST be exactly "pilot:create".
 */
describe("pilot provisioning step-up registration", () => {
  it("registers pilot.create scoped to pilot:create", () => {
    const op = highRiskOperation("pilot.create");
    expect(op).not.toBeNull();
    expect(op?.scope).toBe("pilot:create");
    // Must hold tenant write to provision an org/pilot.
    expect(op?.permission).toBe("tenant:write");
  });

  it("does not resolve the colon-cased scope string as an operation key", () => {
    // "pilot:create" is a step-up SCOPE, not an operation KEY — the old caller
    // passed it as the action and the exchange 400'd. Keep the two distinct.
    expect(highRiskOperation("pilot:create")).toBeNull();
  });
});
