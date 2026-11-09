import { describe, expect, it } from "vitest";
import { getTeachingDomain } from "../../src/teaching/domains/index.js";

describe("forge teaching domain", () => {
  it("is registered", () => {
    expect(getTeachingDomain("forge")?.tutor).toBe("forge");
  });
});
