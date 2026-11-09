import { describe, expect, it } from "vitest";
import { getTeachingDomain } from "../../src/teaching/domains/index.js";

describe("pixel teaching domain", () => {
  it("is registered", () => {
    expect(getTeachingDomain("pixel")?.tutor).toBe("pixel");
  });
});
