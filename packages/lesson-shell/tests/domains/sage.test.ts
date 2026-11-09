import { describe, expect, it } from "vitest";
import { getTeachingDomain } from "../../src/teaching/domains/index.js";

describe("sage teaching domain", () => {
  it("is registered", () => {
    expect(getTeachingDomain("sage")?.tutor).toBe("sage");
  });
});
