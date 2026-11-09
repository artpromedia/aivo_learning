import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { SEED_GRAPHS } from "@aivo/skill-graphs";
import {
  DOMAIN_TASK_GALLERY_FIXTURES,
  GALLERY_CARD_PATTERN_IDS,
  GALLERY_CARD_SKILL_IDS,
  P4_PATTERN_GALLERY_FIXTURES,
  SCIENCE_GALLERY_FIXTURES,
  LITERACY_GALLERY_FIXTURES,
} from "../pattern-gallery-fixtures.js";
import { LITERACY_SCENE_INPUTS } from "../scenes/literacy.js";
import { PATTERN_COVERAGE } from "../pattern-coverage.js";
import { sceneKeyPaths } from "../scene-client.js";

const generatedCatalogue = JSON.parse(
  readFileSync(new URL("../../../skill-graphs/data/catalogue.generated.json", import.meta.url), "utf8"),
) as { skills: Array<{ id: string }> };

describe("subject screen pattern coverage", () => {
  it("defines unique P-* records with the required coverage contract", () => {
    expect(PATTERN_COVERAGE.length).toBe(131);
    expect(new Set(PATTERN_COVERAGE.map(({ id }) => id)).size).toBe(131);
    for (const pattern of PATTERN_COVERAGE) {
      expect(pattern.id).toMatch(/^P(?:[23])?-[A-Z0-9]+(?:-[A-Z0-9]+)*$/);
      expect(pattern.name.length).toBeGreaterThan(0);
      expect(pattern.subjects.length).toBeGreaterThan(0);
      expect(pattern.subDomains.length).toBeGreaterThan(0);
      expect(pattern.bands.length).toBeGreaterThan(0);
      expect([
        "kit",
        "band-activity",
        "domain-task",
        "implemented",
        "planned",
      ]).toContain(pattern.status);
      expect(pattern.answerRule.length).toBeGreaterThan(0);
      expect(pattern.owningSession.length).toBeGreaterThan(0);
      for (const paths of [pattern.web, pattern.native]) {
        expect(paths === null || paths.every((path) => path.length > 0)).toBe(
          true,
        );
      }
      expect(pattern.tests.every((path) => path.length > 0)).toBe(true);
      expect(pattern.exemplars.every((id) => id.length > 0)).toBe(true);
    }
    const sciencePatterns = PATTERN_COVERAGE.filter(
      ({ owningSession }) => owningSession === "P5",
    );
    expect(sciencePatterns).toHaveLength(9);
    expect(
      sciencePatterns.every(
        (pattern) =>
          pattern.status === "implemented" &&
          pattern.web?.length &&
          pattern.native?.length &&
          pattern.tests.length,
      ),
    ).toBe(true);
  });

  it("uses only skill IDs in the skill-graph catalogue for coverage records", () => {
    const catalogueIds = new Set([
      ...SEED_GRAPHS.flatMap((graph) => graph.skills.map((skill) => skill.id)),
      ...generatedCatalogue.skills.map(({ id }) => id),
    ]);
    const exemplarIds = PATTERN_COVERAGE.flatMap((pattern) => pattern.exemplars);
    const galleryIds = Object.values(GALLERY_CARD_SKILL_IDS).flat();
    const unknownIds = [
      ...new Set(
        [...exemplarIds, ...galleryIds].filter((id) => !catalogueIds.has(id)),
      ),
    ];

    expect(unknownIds).toEqual([]);
  });

  it("maps every non-planned pattern to a registered gallery card", () => {
    const registered = new Set(PATTERN_COVERAGE.map(({ id }) => id));
    const mapped = new Set(
      Object.values(GALLERY_CARD_PATTERN_IDS).flatMap((ids) => ids),
    );
    expect([...mapped].filter((id) => !registered.has(id))).toEqual([]);
    expect(
      PATTERN_COVERAGE.filter(
        (pattern) =>
          pattern.status !== "planned" && pattern.status !== "domain-task",
      )
        .filter((pattern) => !mapped.has(pattern.id))
        .map(({ id }) => id),
    ).toEqual([]);
    expect(
      PATTERN_COVERAGE.filter((pattern) =>
        ["P2", "P3"].includes(pattern.owningSession),
      )
        .filter((pattern) => !mapped.has(pattern.id))
        .map(({ id }) => id),
    ).toEqual([]);
  });

  it("uses catalogue.generated.json skill IDs for every literacy exemplar", () => {
    const catalogueIds = new Set(generatedCatalogue.skills.map(({ id }) => id));
    const gallerySkills = Object.entries(GALLERY_CARD_SKILL_IDS)
      .filter(([cardId]) => cardId.startsWith("literacy-"))
      .flatMap(([, skills]) => skills);
    const exemplarIds = [...LITERACY_SCENE_INPUTS.map(({ skill }) => skill), ...gallerySkills];
    const unknownIds = [...new Set(exemplarIds.filter((id) => !catalogueIds.has(id)))];
    expect(unknownIds).toEqual([]);
  });

  it("provides one synthetic domain-task fixture for every schema", () => {
    expect(DOMAIN_TASK_GALLERY_FIXTURES).toHaveLength(26);
    expect(
      new Set(DOMAIN_TASK_GALLERY_FIXTURES.map(({ schema }) => schema)).size,
    ).toBe(26);
    expect(
      DOMAIN_TASK_GALLERY_FIXTURES.every(
        ({ step }) => step.domainTask.schema.length > 0,
      ),
    ).toBe(true);
  });

  it("provides discoverable P4 gallery fixtures for their band-activity cards", () => {
    expect(P4_PATTERN_GALLERY_FIXTURES.length).toBeGreaterThan(0);
    expect(
      new Set(P4_PATTERN_GALLERY_FIXTURES.map(({ cardId }) => cardId)).size,
    ).toBe(P4_PATTERN_GALLERY_FIXTURES.length);
    for (const { cardId, kind, scenes } of P4_PATTERN_GALLERY_FIXTURES) {
      expect(cardId).toBe(`p4-${kind}`);
      expect(scenes.length).toBeGreaterThan(0);
      expect(scenes.every(({ scene }) => scene.bandActivity?.kind === kind)).toBe(
        true,
      );
    }
  });

  it("provides safe science gallery fixtures for every pattern and its authored variants", () => {
    expect(SCIENCE_GALLERY_FIXTURES).toHaveLength(16);
    expect(
      new Set(SCIENCE_GALLERY_FIXTURES.map(({ cardId }) => cardId)).size,
    ).toBe(16);
    for (const { cardId, scene } of SCIENCE_GALLERY_FIXTURES) {
      expect(cardId).toMatch(/^sci-/);
      expect(scene.band, cardId).toBe("9-12");
      expect(scene.tutor, cardId).toBe("spark");
      expect(scene.scienceActivity, cardId).toBeDefined();
      expect(sceneKeyPaths({ scene }), cardId).toEqual([]);
    }
    expect(
      SCIENCE_GALLERY_FIXTURES.filter(({ cardId }) =>
        cardId.startsWith("sci-scilab-"),
      ),
    ).toHaveLength(3);
    expect(
      SCIENCE_GALLERY_FIXTURES.filter(({ cardId }) =>
        cardId.startsWith("sci-genetics-"),
      ),
    ).toHaveLength(4);
  });
});
