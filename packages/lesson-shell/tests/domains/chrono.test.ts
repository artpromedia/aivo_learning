import { describe, expect, it } from "vitest";
import { getTeachingDomain } from "../../src/teaching/domains/index.js";

describe("chrono teaching domain", () => {
  it("is registered", () => {
    expect(getTeachingDomain("chrono")?.tutor).toBe("chrono");
  });
});
