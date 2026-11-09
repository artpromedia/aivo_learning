import { describe, expect, it } from "vitest";
import { getTeachingDomain } from "../../src/teaching/domains/index.js";

describe("spark teaching domain", () => {
  it("is registered", () => {
    expect(getTeachingDomain("spark")?.tutor).toBe("spark");
  });
});
