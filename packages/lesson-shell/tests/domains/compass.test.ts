import { describe, expect, it } from "vitest";
import { getTeachingDomain } from "../../src/teaching/domains/index.js";

describe("compass teaching domain", () => {
  it("is registered", () => {
    expect(getTeachingDomain("compass")?.tutor).toBe("compass");
  });
});
