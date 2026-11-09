import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { WHOLE_LEARNER_EXEMPLARS, WHOLE_LEARNER_EXAMPLE_DEFINITIONS, WHOLE_LEARNER_GALLERY_FIXTURES } from "../whole-learner-exemplars.js";
import { WHOLE_LEARNER_PATTERN_COVERAGE } from "../whole-learner-coverage.js";
import { DOMAIN_TASK_GALLERY_FIXTURES, GALLERY_CARD_SKILL_IDS } from "../pattern-gallery-fixtures.js";

describe("P8 synthetic exemplar catalogue", () => {
  const catalogue = JSON.parse(readFileSync(new URL("../../../skill-graphs/data/catalogue.generated.json", import.meta.url), "utf8")) as { skills: { id: string }[] };
  const ids = new Set(catalogue.skills.map(s => s.id));
  it("covers all 23 schemas, every declared band, and only existing catalogue skills", () => {
    expect(WHOLE_LEARNER_EXAMPLE_DEFINITIONS).toHaveLength(23);
    expect(new Set(WHOLE_LEARNER_EXEMPLARS.map(e => e.id)).size).toBe(WHOLE_LEARNER_EXEMPLARS.length);
    for (const d of WHOLE_LEARNER_EXAMPLE_DEFINITIONS) {
      for (const band of d.bands) {
        const exemplar = WHOLE_LEARNER_EXEMPLARS.find(e => e.domainTask.schema === d.schema && e.band === band)!;
        expect(exemplar, `${d.schema}/${band}`).toBeDefined();
        expect(exemplar.synthetic).toBe(true);
        expect(exemplar.response.schema).toBe(d.schema);
        expect(exemplar.skillIds.length).toBeGreaterThan(0);
        for (const id of exemplar.skillIds) expect(ids.has(id), id).toBe(true);
      }
    }
  });
  it("registers each gallery fixture and its catalogue references", () => {
    expect(DOMAIN_TASK_GALLERY_FIXTURES).toHaveLength(26);
    expect(WHOLE_LEARNER_GALLERY_FIXTURES).toHaveLength(23);
    for (const fixture of WHOLE_LEARNER_GALLERY_FIXTURES) {
      expect(DOMAIN_TASK_GALLERY_FIXTURES).not.toContain(fixture);
      const skills = GALLERY_CARD_SKILL_IDS[fixture.cardId as keyof typeof GALLERY_CARD_SKILL_IDS];
      expect(skills.length).toBeGreaterThan(0);
      for (const id of skills) expect(ids.has(id), id).toBe(true);
    }
  });
  it("records implemented web and native renderers with their tests", () => {
    expect(WHOLE_LEARNER_PATTERN_COVERAGE).toHaveLength(23);
    for (const entry of WHOLE_LEARNER_PATTERN_COVERAGE) {
      expect(entry.status).toBe("domain-task");
      expect(entry.web).toEqual(["apps/web/src/components/learner/lesson-shell/domain/wholeLearner/index.tsx"]);
      expect(entry.native).toEqual(["apps/mobile/src/components/lessonShellWholeLearner.tsx"]);
      expect(entry.tests).toHaveLength(4);
      expect(entry.owningSession).toBe("P8");
    }
  });
});
