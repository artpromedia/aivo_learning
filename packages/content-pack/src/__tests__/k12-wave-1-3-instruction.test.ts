import { describe, expect, it } from "vitest";
import { SEEDED_PACKS } from "../index.js";

const packIds = [
  "math-3-fall-2026",
  "math-4-fall-2026",
  "math-5-fall-2026",
  "ela-3-5-fall-2026",
  "writing-3-5-fall-2026",
  "science-3-5-fall-2026",
  "coding-3-5-fall-2026",
  "sel-3-5-fall-2026",
  "geography-3-5-fall-2026",
  "music-3-5-fall-2026",
  "pe-health-3-5-fall-2026",
  "creative-arts-3-5-fall-2026",
  "world-languages-3-5-fall-2026",
  "life-skills-3-5-fall-2026",
  "executive-function-3-5-fall-2026",
] as const;

describe("K12-4 Waves 1–3 instruction precedes assessment for each skill", () => {
  for (const id of packIds) {
    it(id, () => {
      const pack = SEEDED_PACKS[id];
      expect(pack, `${id} must be registered`).toBeDefined();
      const skills = new Set(pack!.activities.map((activity) => activity.skillId));
      expect(skills.size).toBeGreaterThan(0);
      for (const skill of skills) {
        const activities = pack!.activities.filter((activity) => activity.skillId === skill);
        const instruction = activities.findIndex((activity) => activity.phase === "instruction");
        const assessment = activities.findIndex((activity) =>
          activity.phase === "independent_practice" || activity.phase === "formative_check" ||
          activity.phase === "transfer" || activity.phase === "summative",
        );
        expect(instruction, `${id}/${skill} needs instruction`).toBeGreaterThanOrEqual(0);
        expect(assessment, `${id}/${skill} needs assessment`).toBeGreaterThan(instruction);
      }
    });
  }
});
