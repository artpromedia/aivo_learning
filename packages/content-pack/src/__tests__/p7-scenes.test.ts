import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { P7_SCENES, SEED_SCENES, getSeedScene } from "../scenes/index.js";
import { projectSceneForClient, sceneKeyPaths } from "../scene-client.js";
import { pixelProgramPasses } from "../p7-activities.js";

describe("registered synthetic P7 scenes", () => {
  it("registers all 37 exemplars with catalogue skill IDs and unique scene IDs", () => {
    const catalogue = JSON.parse(readFileSync(new URL("../../../skill-graphs/data/catalogue.generated.json", import.meta.url), "utf8")) as { skills: { id: string }[] };
    const skills = new Set(catalogue.skills.map(s => s.id));
    expect(P7_SCENES).toHaveLength(37);
    expect(new Set(SEED_SCENES.map(s => s.sceneId)).size).toBe(SEED_SCENES.length);
    for (const s of P7_SCENES) { expect(skills.has(s.skill), s.sceneId).toBe(true); expect(getSeedScene(s.sceneId)).toBe(s); }
  });
  it("covers all requested activity/band combinations", () => {
    const counts: Record<string, number> = {};
    for (const s of P7_SCENES) { const key = `${s.bandActivity!.kind}/${s.band}`; counts[key] = (counts[key] ?? 0) + 1; }
    expect(counts).toEqual({ "timeline/k5": 2, "timeline/6-8": 2, "timeline/9-12": 1, "casefile/k5": 1, "casefile/6-8": 1, "casefile/9-12": 4, "classify/k5": 3, "classify/6-8": 1, "mapgrid/k5": 2, "mapgrid/6-8": 2, "mapgrid/9-12": 2, "datachart/6-8": 2, "datachart/9-12": 1, "flow/6-8": 4, "program/k5": 3, "program/6-8": 2, "program/9-12": 2, "algoviz/9-12": 2 });
  });
  it("discloses dated synthetic sources and strips every held key", () => {
    for (const s of P7_SCENES) {
      const a = s.bandActivity;
      if (a?.kind === "casefile") for (const c of a.cards) { expect(c.origin).toMatch(/Fictional/); if (["source", "document", "case", "article"].includes(c.kind)) expect(c.sourceDate).toBeTruthy(); }
      if (s.answer.kind === "program" && a?.kind === "program") expect(pixelProgramPasses(a, s.answer.solution!, s.answer.hiddenTests)).toBe(true);
      expect(sceneKeyPaths({ scene: projectSceneForClient(s) })).toEqual([]);
    }
  });
});
