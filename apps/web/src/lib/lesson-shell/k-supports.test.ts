import { describe, expect, it } from "vitest";
import { resolveKSupports } from "./k-supports";

describe("K step support projection", () => {
  it("does not let preferences disable an adult floor or claim that an available feature was used", () => {
    expect(resolveKSupports(["extra thinking time", "unknown clinical detail"], ["large_text", "switch_scan"], { large_text: false }))
      .toEqual({
        requested: ["large_text", "switch_scan", "extra_time"],
        applied: ["large_text", "extra_time"],
        used: [],
        unavailable: ["switch_scan"],
        unresolvedCount: 1,
      });
  });
});
