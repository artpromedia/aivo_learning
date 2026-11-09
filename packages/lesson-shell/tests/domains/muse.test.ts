import { describe, expect, it } from "vitest";
import { getTeachingDomain } from "../../src/teaching/domains/index.js";

describe("muse teaching domain", () => {
  it("is registered", () => {
    expect(getTeachingDomain("muse")?.tutor).toBe("muse");
  });
});
