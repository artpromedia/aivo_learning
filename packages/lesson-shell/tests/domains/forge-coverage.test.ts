import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FORGE_TOPIC_MAP, FORGE_UNIVERSE_ONLY, resolveForgeTopic } from "../../src/teaching/domains/forge-topic-map.js";
import { FORGE_IMPLEMENTED_KINDS, generateForgeSegment } from "../../src/teaching/domains/forge.js";
import { isRenderableTeachingSegment, teachingSegmentSchema } from "../../src/teaching-segment.js";
import { withoutPreKObservationSkills } from "../helpers/prek-observation-skills.js";

const catalogue = withoutPreKObservationSkills(JSON.parse(readFileSync(new URL("../../../skill-graphs/data/catalogue.generated.json", import.meta.url), "utf8")));
const engineering = catalogue.skills.filter((s: { subject: string }) => s.subject === "engineering");
const universe = JSON.parse(readFileSync(new URL("../../../skill-graphs/data/k12-universe/engineering.json", import.meta.url), "utf8"));
describe("FORGE catalogue crosswalk", () => {
  it("maps all 124 engineering catalogue skills and their universe references exactly", () => {
    expect(engineering).toHaveLength(124);
    expect(FORGE_TOPIC_MAP).toHaveLength(124);
    expect(FORGE_TOPIC_MAP.map(r => r.skillId).sort()).toEqual(engineering.map((s: { id: string }) => s.id).sort());
    for (const skill of engineering) {
      const row = resolveForgeTopic([skill.id.toUpperCase()])!;
      expect(row.skillId).toBe(skill.id);
      expect(row.universeIds).toEqual(skill.universeRefs ?? []);
      expect(row.grade).toBe(skill.gradeBand);
      expect(row.subDomain).toBe(skill.subDomain);
      expect(row.label).toBe(skill.label);
      if (row.status === "mapped") expect(row.kind && row.spec).toBeTruthy();
      else expect(row.unresolvedReason).toMatch(/owner: /);
    }
    expect(resolveForgeTopic(["unknown"])).toBeNull();
    const refs = new Set(engineering.flatMap((s: { universeRefs?: string[] }) => s.universeRefs ?? []));
    expect(FORGE_UNIVERSE_ONLY.map(r => r.universeId).sort()).toEqual(universe.entries.map((e: { id: string }) => e.id).filter((id: string) => !refs.has(id)).sort());
    expect(FORGE_TOPIC_MAP.filter(r => r.status === "unresolved").map(r => r.skillId)).toEqual(["aivo.engineering.5.wind-electromagnet"]);
  });
  it("generates a schema-valid, renderable segment for every mapped row of an implemented kind", () => {
    const rows = [...FORGE_TOPIC_MAP, ...FORGE_UNIVERSE_ONLY.map(r => ({ ...r, skillId: r.universeId, universeIds: [], label: r.universeId }))];
    for (const row of rows) {
      if (row.status !== "mapped") continue;
      const segment = generateForgeSegment(row, { segmentId: `coverage:${row.skillId}`.slice(0, 80) });
      if (!FORGE_IMPLEMENTED_KINDS.includes(row.kind!)) { expect(segment, row.skillId).toBeNull(); continue; }
      expect(segment, row.skillId).not.toBeNull();
      const parsed = teachingSegmentSchema.safeParse(segment);
      expect(parsed.success, `${row.skillId} ${parsed.success ? "" : JSON.stringify(parsed.error.issues.slice(0, 2))}`).toBe(true);
      expect(isRenderableTeachingSegment(segment, [row.kind!])).toBe(true);
    }
  });
});
