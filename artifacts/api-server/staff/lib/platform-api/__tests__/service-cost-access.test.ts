import { describe, expect, it } from "vitest";
import { canAccessServiceCost } from "../service-cost-access";

describe("service-cost role gate", () => {
  it("admits finance and super only", () => {
    expect(canAccessServiceCost("finance")).toBe(true);
    expect(canAccessServiceCost("super")).toBe(true);
    expect(canAccessServiceCost("sales")).toBe(false);
    expect(canAccessServiceCost("support")).toBe(false);
  });
});
