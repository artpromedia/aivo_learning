import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ATLAS_MODEL_KINDS, ATLAS_TOPIC_MAP, atlasCopy, generateAtlasTeachingSegment, resolveAtlasTopic } from "../../src/teaching/domains/atlas.js";
import { isRenderableTeachingSegment } from "../../src/teaching-segment.js";

const catalogue = JSON.parse(readFileSync(new URL("../../../skill-graphs/data/catalogue.generated.json", import.meta.url), "utf8")) as { skills: { id: string; subject: string; universeRefs?: string[] }[] };
const universe = JSON.parse(readFileSync(new URL("../../../skill-graphs/data/k12-universe/geography.json", import.meta.url), "utf8")) as { entries: { id: string }[] };
const geography = catalogue.skills.filter(s => s.subject === "geography");

describe("Atlas geography catalogue", () => {
  it("accounts for every canonical skill and resolves its universe references", () => {
    expect(geography).toHaveLength(256);
    expect(ATLAS_TOPIC_MAP).toHaveLength(256);
    expect(new Set(ATLAS_TOPIC_MAP.map(r => r.skillId)).size).toBe(256);
    for (const skill of geography) {
      const row = ATLAS_TOPIC_MAP.find(r => r.skillId === skill.id)!;
      expect(row, skill.id).toBeDefined();
      expect(row.universeRefs).toEqual(skill.universeRefs ?? []);
      for (const ref of row.universeRefs) expect(universe.entries.some(e => e.id === ref), ref).toBe(true);
      if (row.status === "unresolved") expect(row.reason).toBeTruthy();
      else {
        expect(resolveAtlasTopic([skill.id])).toBe(row);
        for (const ref of row.universeRefs) expect(resolveAtlasTopic([ref])).toBeDefined();
      }
    }
  });

  it("has no unresolved or non-renderable curriculum rows", () => {
    const failures: string[] = [];
    for (const row of ATLAS_TOPIC_MAP) {
      if (!row.spec || row.status !== "mapped") { failures.push(`${row.skillId}: ${row.reason}`); continue; }
      const segment = generateAtlasTeachingSegment(row.spec, { segmentId: "coverage" });
      if (!isRenderableTeachingSegment(segment, ATLAS_MODEL_KINDS)) failures.push(`${row.skillId}: non-renderable`);
    }
    expect(failures, failures.join("\n")).toEqual([]);
  });

  for (const row of ATLAS_TOPIC_MAP.filter(r => r.spec)) it(`copy: ${row.skillId}`, () => {
    const segment = generateAtlasTeachingSegment(row.spec!, { segmentId: "copy" });
    expect(segment, row.skillId).not.toBeNull();
    for (const copy of atlasCopy(segment!)) {
      expect(copy.length).toBeLessThanOrEqual(280);
      expect(copy).not.toMatch(/\bundefined\b|\bNaN\b|[a-z]+_[a-z]+|aivo\.|ATL-\d|atlas_/);
    }
    for (const g of [segment!.model.guided, segment!.model.misconception.fresh]) for (const c of g.choices) expect(c.label).not.toMatch(/correct answer|the answer is|choose this|right choice/i);
    if (["PRE_K", "PreK", "K", "1", "2"].includes(row.grade)) for (const b of segment!.model.beats) for (const sentence of b.caption.split(/[.!?]/).filter(Boolean)) expect(sentence.trim().split(/\s+/).length).toBeLessThanOrEqual(20);
  });
});
