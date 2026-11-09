import { describe, expect, it } from "vitest";
import { MATH_TOPIC_MAP, normalizeMathSkillId, resolveMathTopic } from "../src/math-topic-map.js";

describe("math topic map resolver", () => {
  it("includes the supplied 549 topic rows and the extra PreK resolver row", () => {
    expect(MATH_TOPIC_MAP).toHaveLength(550);
    expect(MATH_TOPIC_MAP.some((row) => row.key === "prek.math.notice-quantity")).toBe(true);
  });

  it("normalizes supported CCSS spellings", () => {
    expect(normalizeMathSkillId("ccss-math.3.NF.A.1")).toBe("3.NF.A.1");
    expect(normalizeMathSkillId("ccss.math.3.nf.a.1")).toBe("3.NF.A.1");
    expect(normalizeMathSkillId("CCSS.Math.Content.3.NF.A.1")).toBe("3.NF.A.1");
    expect(normalizeMathSkillId("3.NF.A.1")).toBe("3.NF.A.1");
    expect(normalizeMathSkillId("4.MD.C.5 — Angle measure")).toBe("4.MD.C.5");
    expect(normalizeMathSkillId("ccss-math.HSA.REI.D.11")).toBe("HSA-REI.D.11");
    expect(normalizeMathSkillId("ccss.math.hsa.rei.d.11")).toBe("HSA-REI.D.11");
  });

  it("matches keys and universe ids case-insensitively", () => {
    const row = MATH_TOPIC_MAP.find((candidate) => candidate.universeId.startsWith("u.math."));
    expect(row).toBeDefined();
    expect(normalizeMathSkillId(row!.key.toLowerCase())).toBe(row!.key);
    expect(normalizeMathSkillId(row!.universeId.toUpperCase())).toBe(row!.key);
    expect(resolveMathTopic([row!.universeId.toUpperCase()])).toBe(row);
  });

  it("falls back from a missing trailing-letter standard to its parent", () => {
    const parent = MATH_TOPIC_MAP.find((row) => /^(?:K|[1-8])\.[A-Z]+\.[A-Z]\.\d+$/.test(row.key));
    expect(parent).toBeDefined();
    expect(resolveMathTopic([`${parent!.key}z`])).toBe(parent);
  });

  it("falls back to the first row in a standard cluster", () => {
    const first = MATH_TOPIC_MAP.find((row) => row.key.startsWith("3.NF.A."));
    expect(first).toBeDefined();
    expect(resolveMathTopic(["3.NF.A.999"])).toBe(first);
  });

  it("rejects malformed legacy codes and continues to later IDs", () => {
    expect(normalizeMathSkillId("3.NF.d")).toBeNull();
    expect(resolveMathTopic(["3.NF.d"])).toBeNull();
    const row = MATH_TOPIC_MAP.find((candidate) => candidate.key === "3.NF.A.1");
    expect(resolveMathTopic(["3.NF.d", "ccss-math.3.NF.A.1"])).toBe(row);
  });
});
