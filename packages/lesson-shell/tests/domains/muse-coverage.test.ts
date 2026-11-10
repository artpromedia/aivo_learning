import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { MUSE_TOPIC_MAP, resolveMuseTopic } from "../../src/teaching/domains/muse-topic-map.js";
import { MUSE_FAMILIES, MUSE_KINDS } from "../../src/teaching/domains/muse-schema.js";
import { generateMuseSegment } from "../../src/teaching/domains/muse.js";
import { withoutPreKObservationSkills } from "../helpers/prek-observation-skills.js";

describe("MUSE curriculum crosswalk", () => {
  it("accounts for all 245 canonical skills and preserves universe references", () => {
    const catalogue = withoutPreKObservationSkills(JSON.parse(readFileSync(new URL("../../../skill-graphs/data/catalogue.generated.json", import.meta.url), "utf8")));
    const universe = JSON.parse(readFileSync(new URL("../../../skill-graphs/data/k12-universe/art.json", import.meta.url), "utf8"));
    const skills = catalogue.skills.filter((s: { subject: string }) => s.subject === "art");
    expect(skills).toHaveLength(245); expect(MUSE_TOPIC_MAP).toHaveLength(245);
    expect(new Set(MUSE_TOPIC_MAP.map(r => r.skillId)).size).toBe(245);
    const universeText = JSON.stringify(universe);
    for (const s of skills) {
      const row = MUSE_TOPIC_MAP.find(r => r.skillId === s.id)!;
      expect(row).toBeDefined(); expect(row.universeIds).toEqual(s.universeRefs ?? []);
      row.universeIds.forEach(id => expect(universeText).toContain(`"${id}"`));
      expect(row.label).toBe(s.label); expect(row.status).toBe("mapped");
      if (s.gradeBand === "PRE_K") expect(row.spec.gradeBand).toBe("prek2");
      expect(MUSE_KINDS[MUSE_FAMILIES.indexOf(row.family)]).toBe(row.kind);
      expect(resolveMuseTopic([s.id.toUpperCase()])).toBe(row);
      for (const id of row.universeIds) expect(resolveMuseTopic([id.toUpperCase()])).toBe(row);
    }
    expect(new Set(MUSE_TOPIC_MAP.map(r => r.family)).size).toBe(14);
    expect(resolveMuseTopic([])).toBeNull(); expect(resolveMuseTopic(["not-a-skill"])).toBeNull();
  });
  it("generates implemented kinds and explicitly leaves the other three PENDING", () => {
    const pending = new Set(MUSE_KINDS.filter(k => !["composition_canvas", "color_lab", "drawing_stages", "paint_layers", "collage_board", "print_matrix", "form_builder", "weave_loom", "frame_sequence", "layout_hierarchy", "plan_model"].includes(k)));
    for (const row of MUSE_TOPIC_MAP) {
      const segment = generateMuseSegment(row, { segmentId: "coverage" });
      if (pending.has(row.kind)) expect(segment).toBeNull();
      else expect(segment, row.skillId).not.toBeNull();
    }
  });
});
