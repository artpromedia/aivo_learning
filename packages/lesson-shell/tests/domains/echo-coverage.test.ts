import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ECHO_TOPIC_MAP, IMPLEMENTED_FAMILIES, ECHO_MODEL_KINDS, generateEchoTeachingSegment } from "../../src/teaching/domains/echo.js";
import { teachingSegmentSchema, isRenderableTeachingSegment } from "../../src/teaching-segment.js";
import { withoutPreKObservationSkills } from "../helpers/prek-observation-skills.js";

const catalogue = withoutPreKObservationSkills(JSON.parse(readFileSync(new URL("../../../skill-graphs/data/catalogue.generated.json", import.meta.url), "utf8")) as { skills: { id: string; subject: string; universeRefs?: string[] }[] });
const universe = JSON.parse(readFileSync(new URL("../../../skill-graphs/data/k12-universe/speech.json", import.meta.url), "utf8")) as { entries: { id: string }[] };
describe("Echo full speech crosswalk", () => {
  it("preserves every canonical skill and its actual universe refs", () => {
    const skills = catalogue.skills.filter(s => s.subject === "speech");
    expect(ECHO_TOPIC_MAP).toHaveLength(261);
    expect(IMPLEMENTED_FAMILIES).toHaveLength(10);
    expect(ECHO_TOPIC_MAP.filter(r => r.binding === "pending_studio")).toHaveLength(0);
    expect(ECHO_TOPIC_MAP.every(r => r.binding === "mapped")).toBe(true);
    expect(new Set(ECHO_TOPIC_MAP.map(r => r.skillId)).size).toBe(261);
    expect(ECHO_TOPIC_MAP.map(r => r.skillId).sort()).toEqual(skills.map(s => s.id).sort());
    for (const skill of skills) {
      const row = ECHO_TOPIC_MAP.find(r => r.skillId === skill.id)!;
      expect(row.universeRefs).toEqual(skill.universeRefs ?? []);
      row.universeRefs.forEach(ref => expect(universe.entries.some(e => e.id === ref), ref).toBe(true));
      if (!row.universeRefs.length) {
        expect(row.universeStatus).toBe("unresolved");
        expect(row.universeReason).toBe("catalogue skill has no universeRefs");
      }
      if (row.binding === "pending_studio") {
        expect(IMPLEMENTED_FAMILIES as readonly string[]).not.toContain(row.family);
        expect(row.spec).toBeNull();
        expect(row.kind).not.toBeNull();
      }
      if (row.binding === "unresolved") expect(row.unresolvedReason).toBeTruthy();
    }
    expect(ECHO_TOPIC_MAP.filter(r => r.universeStatus === "unresolved")).toHaveLength(33);
  });
  it.each(ECHO_TOPIC_MAP.filter(r => r.binding === "mapped"))("generates $skillId", row => {
    expect(row.spec).toBeTruthy();
    const segment = generateEchoTeachingSegment(row.kind!, row.spec!, { segmentId: row.skillId });
    expect(segment, row.skillId).not.toBeNull();
    expect(teachingSegmentSchema.safeParse(segment).success, row.skillId).toBe(true);
    expect(isRenderableTeachingSegment(segment, ECHO_MODEL_KINDS)).toBe(true);
  });
});
