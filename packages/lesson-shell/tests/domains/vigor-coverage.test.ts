import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { VIGOR_TOPIC_MAP, VIGOR_UNBOUND_UNIVERSE_ENTRIES, resolveVigorTopic } from "../../src/teaching/domains/vigor-topic-map.js";
import { VIGOR_FAMILY_KINDS } from "../../src/teaching/domains/vigor-schema.js";
import { generateVigorSegment, vigorTeachingDomain } from "../../src/teaching/domains/vigor.js";
import { withoutPreKObservationSkills } from "../helpers/prek-observation-skills.js";
it("preserves all 227 skills, labels, universe bindings, and explicit unbound entries", () => {
  const catalogue = withoutPreKObservationSkills(JSON.parse(readFileSync(new URL("../../../skill-graphs/data/catalogue.generated.json", import.meta.url), "utf8")));
  const universe = JSON.parse(readFileSync(new URL("../../../skill-graphs/data/k12-universe/physical-education.json", import.meta.url), "utf8"));
  const skills = catalogue.skills.filter((s: { subject: string }) => s.subject === "physical-education");
  expect(skills).toHaveLength(227); expect(VIGOR_TOPIC_MAP).toHaveLength(227);
  expect(new Set(VIGOR_TOPIC_MAP.map(r => r.skillId)).size).toBe(227);
  for (const s of skills) {
    const row = VIGOR_TOPIC_MAP.find(r => r.skillId === s.id)!;
    expect(row.label).toBe(s.label); expect(row.grade).toBe(s.gradeBand); expect(row.subDomain).toBe(s.subDomain);
    expect(row.universeIds).toEqual(s.universeRefs ?? []);
    expect(row.universeStatus).toBe(row.universeIds.length ? "bound" : "unresolved");
    expect(VIGOR_FAMILY_KINDS[row.family]).toContain(row.kind);
    expect(resolveVigorTopic([s.id.toUpperCase()])).toBe(row);
    for (const id of row.universeIds) expect(resolveVigorTopic([id.toUpperCase()])).toBe(row);
    const segment = generateVigorSegment(row, { segmentId: "coverage" });
    expect(segment, row.skillId).not.toBeNull();
    expect(segment!.model.kind).toBe(row.kind);
    expect(vigorTeachingDomain.modelSchemas.some(schema => schema.safeParse(segment!.model).success)).toBe(true);
  }
  expect(VIGOR_TOPIC_MAP.filter(r => r.universeStatus === "unresolved")).toHaveLength(28);
  const referenced = new Set(VIGOR_TOPIC_MAP.flatMap(r => r.universeIds));
  expect(VIGOR_UNBOUND_UNIVERSE_ENTRIES).toEqual(universe.entries.filter((e: { id: string }) => !referenced.has(e.id)));
  expect(VIGOR_UNBOUND_UNIVERSE_ENTRIES).toHaveLength(9);
  expect(resolveVigorTopic([])).toBeNull(); expect(resolveVigorTopic(["unknown"])).toBeNull();
});
