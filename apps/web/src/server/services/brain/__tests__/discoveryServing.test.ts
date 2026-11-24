import { describe, expect, it } from "vitest";
import { parseDiscoveryServing } from "../discoveryServing";
const id = "11111111-2222-4333-8444-555555555555";
describe("web admission for a generated learner profile", () => {
  it("recognizes a previously approved profile only with run and version provenance", () => {
    const active = {kind:"active",revision:id,session:id,approvedAt:"2026-01-02T00:00:00Z",snapshot:{version:1}};
    expect(parseDiscoveryServing(active)).toEqual(active);
    for (const input of [{...active,session:null},{...active,approvedAt:"yesterday"},{...active,snapshot:{}}]) {
      expect(parseDiscoveryServing(input).kind).toBe("unavailable");
    }
  });
  it("never treats an unavailable, malformed or held profile as legacy or ready",()=>{
    expect(parseDiscoveryServing(null)).toEqual({kind:"unavailable"});
    expect(parseDiscoveryServing({kind:"other"})).toEqual({kind:"unavailable"});
    expect(parseDiscoveryServing({kind:"held",stage:"review",session:id})).toEqual({kind:"held",stage:"review",session:id});
    expect(parseDiscoveryServing({kind:"legacy"})).toEqual({kind:"legacy"});
  });
});
