import { describe, expect, it } from "vitest";
import { getTeachingDomain } from "../../src/teaching/domains/index.js";

describe("atlas teaching domain", () => {
  it("is registered", () => {
    expect(getTeachingDomain("atlas")?.tutor).toBe("atlas");
  });
});
