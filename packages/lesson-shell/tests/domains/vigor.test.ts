import { describe, expect, it } from "vitest";
import { getTeachingDomain } from "../../src/teaching/domains/index.js";

describe("vigor teaching domain", () => {
  it("is registered", () => {
    expect(getTeachingDomain("vigor")?.tutor).toBe("vigor");
  });
});
