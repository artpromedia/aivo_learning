import { describe, expect, it } from "vitest";
import { getTeachingDomain } from "../../src/teaching/domains/index.js";

describe("cadence teaching domain", () => {
  it("is registered", () => {
    expect(getTeachingDomain("cadence")?.tutor).toBe("cadence");
  });
});
