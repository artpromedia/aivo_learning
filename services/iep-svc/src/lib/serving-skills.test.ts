/**
 * DV2-11 (SE-03): Hermetic tests for the IEP serving lesson skill picker list,
 * reference resolver, and single-mapping parity with `@aivo/skill-graphs`'s
 * `SERVING_GRAPHS`.
 */
import { describe, expect, it } from "vitest";
import { SERVING_GRAPHS } from "@aivo/skill-graphs";
import {
  allServingSkillEntries,
  findInvalidNewSkillRefs,
  isServingSkillRef,
  listServingSkills,
  resolveServingSkillRefs,
} from "./serving-skills.js";

describe("DV2-11: IEP serving lesson skill list and resolver", () => {
  it("exposes every serving graph skill with exact (skillGraphId, skillId) accepted by the write check", () => {
    const entries = allServingSkillEntries();
    const expectedCount = SERVING_GRAPHS.reduce((acc, g) => acc + g.skills.length, 0);
    expect(entries.length).toBe(expectedCount);
    expect(entries.length).toBeGreaterThan(4000);

    for (const entry of entries) {
      expect(isServingSkillRef({ skillGraphId: entry.skillGraphId, skillId: entry.skillId })).toBe(true);
      expect(findInvalidNewSkillRefs([{ skillGraphId: entry.skillGraphId, skillId: entry.skillId }])).toEqual([]);
    }
  });

  it("supports filtering by subject, gradeBand, text query over title/id/standards, and bounded pagination", () => {
    const firstPage = listServingSkills({ limit: 10, offset: 0 });
    expect(firstPage.skills).toHaveLength(10);
    expect(firstPage.total).toBeGreaterThan(4000);
    expect(firstPage.subjects.length).toBeGreaterThan(0);
    expect(firstPage.gradeBands.length).toBeGreaterThan(0);

    const sample = firstPage.skills[0]!;
    const byId = listServingSkills({ q: sample.skillId, limit: 10 });
    expect(byId.skills.some((s) => s.skillId === sample.skillId && s.skillGraphId === sample.skillGraphId)).toBe(true);

    const bySubject = listServingSkills({ subject: sample.subject, gradeBand: sample.gradeBand, limit: 5 });
    expect(bySubject.skills.length).toBeGreaterThan(0);
    for (const s of bySubject.skills) {
      expect(s.subject).toBe(sample.subject);
      expect(s.gradeBand).toBe(sample.gradeBand);
    }

    // Limit is strictly bounded to 100.
    const clamped = listServingSkills({ limit: 9999 });
    expect(clamped.limit).toBe(100);
    expect(clamped.skills.length).toBeLessThanOrEqual(100);
  });

  it("resolves valid serving references to titles and marks legacy/unknown references invalid", () => {
    const validSample = allServingSkillEntries()[0]!;
    const resolved = resolveServingSkillRefs([
      { skillGraphId: validSample.skillGraphId, skillId: validSample.skillId },
      { skillGraphId: "aivo-core", skillId: "math.fractions.1" },
    ]);
    expect(resolved[0]).toEqual({
      skillGraphId: validSample.skillGraphId,
      skillId: validSample.skillId,
      valid: true,
      title: validSample.title,
      subject: validSample.subject,
      gradeBand: validSample.gradeBand,
      standardCodes: validSample.standardCodes,
    });
    expect(resolved[1]).toEqual({
      skillGraphId: "aivo-core",
      skillId: "math.fractions.1",
      valid: false,
      title: null,
      subject: null,
      gradeBand: null,
      standardCodes: [],
    });
  });

  it("rejects new unknown refs like aivo-core while allowing unchanged already-stored legacy refs", () => {
    const legacy = { skillGraphId: "aivo-core", skillId: "legacy.skill" };
    expect(findInvalidNewSkillRefs([legacy], [])).toEqual([legacy]);
    expect(findInvalidNewSkillRefs([legacy], [legacy])).toEqual([]);
  });
});
