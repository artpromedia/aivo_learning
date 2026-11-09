import { describe, expect, it } from "vitest";
import { getTeachingDomain } from "../../src/teaching/domains/index.js";

describe("echo teaching domain", () => {
  it("is registered", () => {
    expect(getTeachingDomain("echo")?.tutor).toBe("echo");
  });
});
