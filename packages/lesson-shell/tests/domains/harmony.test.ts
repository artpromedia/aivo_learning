import { describe, expect, it } from "vitest";
import { getTeachingDomain } from "../../src/teaching/domains/index.js";

describe("harmony teaching domain", () => {
  it("is registered", () => {
    expect(getTeachingDomain("harmony")?.tutor).toBe("harmony");
  });
});
