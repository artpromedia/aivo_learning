/**
 * Subject screens P4 / P6 / P7: the client admission mirror accepts every
 * registered scene AS PROJECTED (keyless), so web production does not reject
 * the new band activities and answer kinds the server serves.
 */
import { describe, expect, it } from "vitest";
import * as scenes from "@aivo/content-pack/scenes";
import { P5_SCIENCE_SCENES } from "@aivo/content-pack/scenes";
import { sceneBandActivitySchema, type SceneSpec } from "@aivo/content-pack/scene-spec";
import { projectSceneForClient } from "@aivo/lesson-shell";
import { clientStepSchema } from "../clientStepSchema";

function registeredScenes(): SceneSpec[] {
  const byId = new Map<string, SceneSpec>();
  for (const value of Object.values(scenes)) {
    if (!Array.isArray(value)) continue;
    for (const scene of value as unknown[]) {
      const s = scene as Partial<SceneSpec> | null;
      if (s && typeof s === "object" && typeof s.sceneId === "string" && typeof s.primitive === "string") byId.set(s.sceneId, s as SceneSpec);
    }
  }
  return [...byId.values()];
}

describe("clientStepSchema admits the subject-screen scenes as projected", () => {
  const all = registeredScenes();

  it("covers the P6 / P7 answer kinds and every canonical band activity kind", () => {
    const kinds = new Set(all.map((s) => s.answer.kind));
    for (const kind of ["sequence", "assignments", "assign", "path", "program"]) expect(kinds.has(kind as SceneSpec["answer"]["kind"]), kind).toBe(true);
    const bandKinds = new Set<string>(all.flatMap((s) => (s.bandActivity ? [s.bandActivity.kind] : [])));
    const canonical = new Set<string>(sceneBandActivitySchema.options.map((o) => o.shape.kind.value as string));
    const SUBJECT_SCREEN_BAND_KINDS = [
      // P4 science / engineering
      "fairtest", "particles", "atoms", "forces", "wave", "circuit", "linkdiagram", "labeldiagram", "design", "lever", "orbit", "punnett", "observe",
      // P6 literacy
      "compose", "organizer", "trace", "soundbox", "reader", "annotate", "listen", "rehearse", "converse",
      // P7 history / social studies / CS
      "timeline", "casefile", "classify", "mapgrid", "datachart", "flow", "program", "algoviz",
    ];
    expect(SUBJECT_SCREEN_BAND_KINDS.filter((k) => !canonical.has(k)), "canonical band kinds").toEqual([]);
    expect(SUBJECT_SCREEN_BAND_KINDS.filter((k) => !bandKinds.has(k)), "registered scenes per kind").toEqual([]);
  });

  it("parses every projected scene", () => {
    const sceneSchema = clientStepSchema.shape.scene;
    const failures = all.flatMap((scene) => {
      const parsed = sceneSchema.safeParse(projectSceneForClient(scene));
      return parsed.success ? [] : [`${scene.sceneId}: ${parsed.error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; ")}`];
    });
    expect(failures).toEqual([]);
  });

  it("accepts and preserves all 41 client-projected P5 science scenes", () => {
    expect(P5_SCIENCE_SCENES).toHaveLength(41);
    for (const scene of P5_SCIENCE_SCENES) {
      const parsed = clientStepSchema.shape.scene.safeParse(projectSceneForClient(scene));
      expect(parsed.success, `${scene.sceneId}: ${parsed.success ? "" : parsed.error.issues.map((i) => i.message).join("; ")}`).toBe(true);
      if (parsed.success) expect(parsed.data?.scienceActivity, scene.sceneId).toEqual(scene.scienceActivity);
    }
  });

  it("still refuses a scene that carries a server-held key", () => {
    const keyed = all.find((s) => s.answer.kind === "program");
    expect(keyed).toBeDefined();
    const leaked = { ...projectSceneForClient(keyed!), answer: { kind: "program", solution: [] } };
    expect(clientStepSchema.shape.scene.safeParse(leaked).success).toBe(false);
  });
});
