import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { prekObservationSkillIds, withoutPreKObservationSkills } from "./helpers/prek-observation-skills.js";

const catalogue = JSON.parse(readFileSync(new URL("../../skill-graphs/data/catalogue.generated.json", import.meta.url), "utf8")) as {
  skills: { id: string; gradeBand: string }[];
};

it("crosswalk scope excludes only PRE_K catalogue skills served by the PreK observation bank", () => {
  const excluded = prekObservationSkillIds();
  expect(excluded.size).toBeGreaterThan(0);
  const byId = new Map(catalogue.skills.map((skill) => [skill.id, skill]));
  for (const id of excluded) {
    expect(byId.get(id)?.gradeBand, id).toBe("PRE_K");
  }
  expect(withoutPreKObservationSkills(catalogue).skills).toHaveLength(catalogue.skills.length - excluded.size);
});
