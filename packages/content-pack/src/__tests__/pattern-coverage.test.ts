import { describe, expect, it } from "vitest";
import { SEED_GRAPHS } from "@aivo/skill-graphs";
import { DOMAIN_TASK_GALLERY_FIXTURES, GALLERY_CARD_SKILL_IDS } from "../pattern-gallery-fixtures.js";
import { PATTERN_COVERAGE } from "../pattern-coverage.js";

describe("subject screen pattern coverage", () => {
  it("defines unique P-* records with the required coverage contract", () => {
    expect(PATTERN_COVERAGE.length).toBe(63);
    expect(new Set(PATTERN_COVERAGE.map(({ id }) => id)).size).toBe(63);
    for (const pattern of PATTERN_COVERAGE) {
      expect(pattern.id).toMatch(/^P-[A-Z]+$/);
      expect(pattern.name.length).toBeGreaterThan(0);
      expect(pattern.subjects.length).toBeGreaterThan(0);
      expect(pattern.subDomains.length).toBeGreaterThan(0);
      expect(pattern.bands.length).toBeGreaterThan(0);
      expect(["kit", "band-activity", "domain-task", "planned"]).toContain(pattern.status);
      expect(pattern.answerRule.length).toBeGreaterThan(0);
      expect(pattern.owningSession.length).toBeGreaterThan(0);
      for (const paths of [pattern.web, pattern.native]) {
        expect(paths === null || paths.every((path) => path.length > 0)).toBe(true);
      }
      expect(pattern.tests.every((path) => path.length > 0)).toBe(true);
      expect(pattern.exemplars.every((id) => id.length > 0)).toBe(true);
    }
  });

  it("uses only skill IDs in the skill-graph catalogue", () => {
    const catalogueIds = new Set(SEED_GRAPHS.flatMap((graph) => graph.skills.map((skill) => skill.id)));
    const exemplarIds = PATTERN_COVERAGE.flatMap((pattern) => pattern.exemplars);
    const galleryIds = Object.values(GALLERY_CARD_SKILL_IDS).flat();
    const unknownIds = [...new Set([...exemplarIds, ...galleryIds].filter((id) => !catalogueIds.has(id)))];

    expect(unknownIds).toEqual([]);
  });

  it("provides one synthetic domain-task fixture for every schema", () => {
    expect(DOMAIN_TASK_GALLERY_FIXTURES).toHaveLength(26);
    expect(new Set(DOMAIN_TASK_GALLERY_FIXTURES.map(({ schema }) => schema)).size).toBe(26);
    expect(DOMAIN_TASK_GALLERY_FIXTURES.every(({ step }) => step.domainTask.schema.length > 0)).toBe(true);
  });
});
