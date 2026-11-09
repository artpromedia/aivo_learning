/**
 * GL-A7-4 — every policy identity this service stamps into persisted
 * records must exist in the frozen contracts registry. An unregistered
 * literal in a policy_version column is a contract violation; this parity
 * gate fails CI before it ships.
 */
import { describe, expect, it } from "vitest";
import { isRegisteredPolicyVersion } from "@aivo/aivo-intelligence-contracts";
import {
  CANDIDATE_POLICY_VERSION,
  DOWNWARD_DELIVERY_POLICY_VERSION,
} from "../services/progression-candidates.js";
import { MONITOR_POLICY_VERSION } from "../services/monitor-rules.js";

describe("policy-version registry parity", () => {
  it("registers every literal this service stamps", () => {
    expect(isRegisteredPolicyVersion(CANDIDATE_POLICY_VERSION)).toBe(true);
    expect(isRegisteredPolicyVersion(MONITOR_POLICY_VERSION)).toBe(true);
    // E2: the downward delivery-level rule stamps its own policy id.
    expect(isRegisteredPolicyVersion(DOWNWARD_DELIVERY_POLICY_VERSION)).toBe(true);
    // routes/propose.ts stamps this literal inline.
    expect(isRegisteredPolicyVersion("tutor-propose-v1")).toBe(true);
  });
});
