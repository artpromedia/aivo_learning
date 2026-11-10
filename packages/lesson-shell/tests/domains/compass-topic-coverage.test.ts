import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { COMPASS_TOPIC_MAP, resolveCompassTopic } from "../../src/teaching/domains/compass-topic-map.js";
import { COMPASS_FAMILIES, compassFamiliesForKind } from "../../src/teaching/domains/compass-schema.js";
import { compassTeachingDomain, generateCompassSegment } from "../../src/teaching/domains/compass.js";
import { chooseCompassWorkedExample } from "../../src/teaching/domains/compass-spec-policy.js";
import { withoutPreKObservationSkills } from "../helpers/prek-observation-skills.js";

interface Skill { id: string; skillCode?: string; subject: string; gradeBand: string; subDomain: string; label: string; summary: string; universeRefs?: string[] }
function source(path: string): unknown { return JSON.parse(readFileSync(new URL(`../../../skill-graphs/data/${path}`, import.meta.url), "utf8")); }
describe("compass catalogue coverage", () => {
  it("binds legacy IDs and safety/transport skills from their meaning, not ID spelling", () => {
    const cases = [
      ["cec.ls.il.healthcare.12", "COM-L06"], ["cec.ls.il.housing.12", "COM-L03"],
      ["prek.life-skills.make-choice", "COM-L11"], ["aivo.life.12.home-maintenance-log", "COM-L03"],
      ["aivo.life.11.attend-appointment-solo", "COM-L08"], ["aivo.life.k.stop-at-signal", "COM-L07"],
      ["aivo.life.2.cross-with-signal", "COM-L07"], ["aivo.life.8.rideshare-safety-check", "COM-L07"],
      ["aivo.life.7.use-cleaners-safely", "COM-L07"],
    ];
    for (const [id, family] of cases) expect(resolveCompassTopic([id!])).toMatchObject({ status: "mapped", family });
  });
  it("preserves every identity, exact universe references and separate adult scope", () => {
    const skills = withoutPreKObservationSkills(source("catalogue.generated.json") as { skills: Skill[] }).skills.filter(s => ["life", "executive-function"].includes(s.subject));
    expect(skills).toHaveLength(504);
    expect(COMPASS_TOPIC_MAP).toHaveLength(504);
    expect(COMPASS_TOPIC_MAP.filter(r => r.scope === "prek12")).toHaveLength(502);
    expect(COMPASS_TOPIC_MAP.filter(r => r.scope === "adult_transition")).toHaveLength(2);
    expect(new Set(COMPASS_TOPIC_MAP.map(r => r.skillId)).size).toBe(skills.length);
    const universe = new Set(["life", "executive-function"].flatMap(subject => (source(`k12-universe/${subject}.json`) as { entries: { id: string }[] }).entries.map(e => e.id)));
    for (const skill of skills) {
      const row = COMPASS_TOPIC_MAP.find(r => r.skillId === skill.id)!;
      expect(row, skill.id).toBeDefined();
      expect(row.gradeBand).toBe(skill.gradeBand);
      expect(row.skillCode).toBe(skill.skillCode ?? null);
      expect(row.subject).toBe(skill.subject);
      expect(row.label).toBe(skill.label);
      expect(row.summary).toBe(skill.summary);
      expect(row.subDomain).toBe(skill.subDomain);
      expect(row.universeRefs).toEqual(skill.universeRefs ?? []);
      expect(row.universeIds).toEqual(skill.universeRefs ?? []);
      expect(row.adultTransition).toBe(skill.gradeBand === "ADULT");
      for (const id of row.universeRefs) expect(universe.has(id), id).toBe(true);
      expect(row.status, row.status === "unresolved" ? row.reason : skill.id).toBe("mapped");
      expect(resolveCompassTopic([skill.id.toUpperCase()])).toBe(row);
      for (const id of row.universeRefs) expect(resolveCompassTopic([id.toUpperCase()])).toBe(row);
    }
    expect(resolveCompassTopic(["not-a-skill"])).toBeNull();
  });
  it("varies scenarios and constructs without forcing canonical rows into E03", () => {
    for (const family of COMPASS_FAMILIES) {
      const rows = COMPASS_TOPIC_MAP.filter(row => row.status === "mapped" && row.family === family);
      const specs = rows.flatMap(row => row.status === "mapped" ? [row.spec] : []);
      if (rows.length > 5) expect(new Set(specs.map(s => s.scenario)).size, family).toBeGreaterThanOrEqual(3);
      if (rows.length > 10) expect(new Set(specs.map(s => s.focus)).size, family).toBeGreaterThanOrEqual(2);
    }
    expect(COMPASS_TOPIC_MAP.filter(row => row.status === "mapped" && row.family === "COM-E03")).toHaveLength(0);
    const admin = COMPASS_TOPIC_MAP.filter(row => row.status === "mapped" && row.family === "COM-L05");
    for (const row of admin) if (row.status === "mapped") {
      expect(row.kind).not.toBe("compass_money_ledger");
      expect(["library-card-form", "field-trip-form", "appointment-details"]).toContain(row.spec.scenario);
    }
    const transition = COMPASS_TOPIC_MAP.filter(row => row.status === "mapped" && row.family === "COM-L12");
    expect(transition.some(row => row.status === "mapped" && row.kind === "compass_check_revise")).toBe(true);
    expect(transition.some(row => row.status === "mapped" && row.kind === "compass_plan_timeline")).toBe(true);
    for (const scenario of ["work-visit", "pathway-visit", "application-schedule", "job-application", "course-application"]) expect(transition.some(row => row.status === "mapped" && row.spec.scenario === scenario)).toBe(true);
  });
  for (const row of COMPASS_TOPIC_MAP) it(`generates ${row.skillId}`, () => {
    if (row.status !== "mapped") throw new Error(row.reason);
    expect(COMPASS_FAMILIES).toContain(row.family);
    expect(compassFamiliesForKind(row.kind)).toContain(row.family);
    const selected = chooseCompassWorkedExample({ skillId: row.skillId, label: row.label, summary: row.summary, family: row.family, gradeBand: row.spec.gradeBand });
    expect(row.spec).toEqual(selected.spec);
    expect(row.kind).toBe(selected.kind);
    expect(row.binding.focusBasis).toEqual(selected.focusBasis);
    expect(row.binding.scenarioBasis).toEqual(selected.scenarioBasis);
    const segment = generateCompassSegment(row, { segmentId: `coverage/${row.skillId}`.slice(0, 80) });
    expect(segment).not.toBeNull();
    expect(segment!.domain).toBe(row.subject === "life" ? "life_skills" : "executive_function");
    expect(segment!.model.kind).toBe(row.kind);
    expect(segment!.model.family).toBe(row.family);
    expect(compassTeachingDomain.modelSchemas.some(schema => schema.safeParse(segment!.model).success)).toBe(true);
    expect(segment!.model.beats.length).toBeGreaterThanOrEqual(3);
    expect(segment!.model.guided).toBeDefined();
    expect(segment!.model.misconception.reteach.length).toBeGreaterThan(0);
    expect(segment!.model.misconception.fresh).toBeDefined();
  });
});
