import { describe, expect, it } from "vitest";
import { getTeachingDomain } from "../../src/teaching/domains/index.js";

describe("lingua teaching domain", () => {
  it("is registered", () => {
    expect(getTeachingDomain("lingua")?.tutor).toBe("lingua");
  });
});
