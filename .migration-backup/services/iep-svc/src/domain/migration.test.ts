import { describe, expect, it } from "vitest";
import { evaluateApplyGate, isDistrictAdminActor } from "./migration.js";

describe("evaluateApplyGate", () => {
  it("refuses apply with open conflicts even after a dry run", () => {
    const result = evaluateApplyGate(2, "ready_to_apply");
    expect(result.ready).toBe(false);
    expect(result.reasons[0]).toMatch(/2 open conflict/);
  });

  it("refuses apply before any dry run has completed", () => {
    const result = evaluateApplyGate(0, "created");
    expect(result.ready).toBe(false);
    expect(result.reasons[0]).toMatch(/dry run has not completed/);
  });

  it("is ready with zero open conflicts and a completed dry run", () => {
    expect(evaluateApplyGate(0, "dry_run").ready).toBe(true);
    expect(evaluateApplyGate(0, "ready_to_apply").ready).toBe(true);
  });

  it("collects every blocking reason at once", () => {
    const result = evaluateApplyGate(3, "inventory");
    expect(result.reasons).toHaveLength(2);
  });
});

describe("isDistrictAdminActor", () => {
  it("accepts a human DISTRICT_ADMIN", () => {
    expect(isDistrictAdminActor("user-1", "DISTRICT_ADMIN")).toBe(true);
    expect(isDistrictAdminActor("user-1", "district_admin")).toBe(true);
  });

  it("rejects a service account regardless of role", () => {
    expect(isDistrictAdminActor("service", "DISTRICT_ADMIN")).toBe(false);
  });

  it("rejects a missing subject or non-admin role", () => {
    expect(isDistrictAdminActor(undefined, "DISTRICT_ADMIN")).toBe(false);
    expect(isDistrictAdminActor("user-1", "SCHOOL_ADMIN")).toBe(false);
  });
});
