import { describe, expect, it } from "vitest";
import { getTeachingDomain } from "../../src/teaching/domains/index.js";

describe("nova teaching domain", () => {
  it("registers its existing math schemas and attachment", () => {
    const domain = getTeachingDomain("nova");
    expect(domain?.modelSchemas.length).toBeGreaterThan(1);
    expect(domain?.attach).toBeTypeOf("function");
  });
});
