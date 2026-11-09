import { describe, expect, it } from "vitest";
import { getTeachingDomain } from "../../src/teaching/domains/index.js";
import { ATLAS_MODEL_KINDS, ATLAS_TOPIC_MAP, atlasAnswer, atlasExample, atlasSceneSchemaForKind, atlasStateSchemas, attachAtlasTeachingSegments, compassDirection, downhillPath, generateAtlasTeachingSegment, mapDistance, pathValid, projectionStretch, routePath, watershedCells, weightedTotals, type AtlasTopicSpec } from "../../src/teaching/domains/atlas.js";
import { isRenderableTeachingSegment, teachingSegmentSchema } from "../../src/teaching-segment.js";
import type { Lesson } from "../../src/types.js";

const specs: AtlasTopicSpec[] = ATLAS_MODEL_KINDS.map(kind => {
  const state = atlasExample(kind, kind === "atlas_place_sort" ? "familiar_place" : kind === "atlas_grid_map" ? "scale_distance" : kind === "atlas_route" ? "shortest_by_distance" : kind === "atlas_lat_long" ? "lat_difference" : kind === "atlas_climate_chart" ? "annual_range" : kind === "atlas_elevation" ? "total_climb" : kind === "atlas_data_layers" ? "overlay_all_pass" : kind === "atlas_population" ? "growth_rate" : kind === "atlas_flow_chain" ? "disruption_effects" : kind === "atlas_region_compare" ? "claim_uniform" : "weighted_total");
  return { kind, focus: state.focus, family: "ATL-01", title: "Explore this place", context: "Use a fictional example." } as AtlasTopicSpec;
});

describe("atlas teaching domain", () => {
  it("is registered", () => {
    expect(getTeachingDomain("atlas")?.tutor).toBe("atlas");
    expect(getTeachingDomain("atlas")?.modelSchemas).toHaveLength(11);
  });

  for (const spec of specs) describe(spec.kind, () => {
    const segment = () => generateAtlasTeachingSegment(spec, { segmentId: "example" })!;
    it("generates deterministic renderable, unscored data", () => {
      const s = segment();
      expect(s).not.toBeNull();
      expect(s).toEqual(segment());
      expect(teachingSegmentSchema.safeParse(s).success).toBe(true);
      expect(isRenderableTeachingSegment(s, ATLAS_MODEL_KINDS)).toBe(true);
      expect(isRenderableTeachingSegment(s, [])).toBe(false);
      expect(JSON.stringify(s)).not.toMatch(/"(?:score|mastery|credit|pointsEarned)"/);
      for (const g of [s.model.guided, s.model.misconception.fresh]) {
        expect(g.choices[g.correct]!.label).toBe(atlasAnswer(spec.kind, g.state));
        expect(g.right).toContain(atlasAnswer(spec.kind, g.state));
      }
      for (const b of s.model.beats.filter(b => ["key", "result"].includes(b.id))) expect(b.caption).toContain(atlasAnswer(spec.kind, b.state));
      expect(s.model.misconception.fresh.state).not.toEqual(s.model.guided.state);
      for (const b of s.model.beats) expect(s.model.misconception.fresh.state).not.toEqual(b.state);
    });
    it("rejects tampered claims, indices, duplicate choices, unknown fields, and reused fresh states", () => {
      const schema = atlasSceneSchemaForKind(spec.kind);
      const s = segment().model;
      expect(schema.safeParse({ ...s, misconception: { ...s.misconception, claimHolds: !s.misconception.claimHolds } }).success).toBe(false);
      expect(schema.safeParse({ ...s, guided: { ...s.guided, correct: 0 } }).success).toBe(false);
      expect(schema.safeParse({ ...s, guided: { ...s.guided, correct: 3 } }).success).toBe(false);
      expect(schema.safeParse({ ...s, guided: { ...s.guided, choices: [s.guided.choices[0], s.guided.choices[0], s.guided.choices[2]] } }).success).toBe(false);
      expect(schema.safeParse({ ...s, score: 1 }).success).toBe(false);
      expect(schema.safeParse({ ...s, beats: s.beats.map(b => ({ ...b, id: "same" })) }).success).toBe(false);
      expect(schema.safeParse({ ...s, misconception: { ...s.misconception, fresh: { ...s.misconception.fresh, state: s.guided.state } } }).success).toBe(false);
      expect(atlasStateSchemas[spec.kind].safeParse({ ...s.guided.state, hidden: "value" }).success).toBe(false);
    });
    it("never returns a demo or guided task containing forbidden tokens", () => {
      const s = segment();
      const token = s.model.guided.choices[s.model.guided.correct]!.label;
      const safe = generateAtlasTeachingSegment(spec, { segmentId: "safe", avoid: new Set([token]) });
      if (safe) expect(JSON.stringify({ beats: safe.model.beats, guided: safe.model.guided }).toLowerCase()).not.toContain(token.toLowerCase());
      expect(generateAtlasTeachingSegment(spec, { segmentId: "safe", avoid: new Set(["Look at"]) })).toBeNull();
    });
  });

  it("uses geometry, rotation, exact route sums, drainage, projection and weights", () => {
    expect(compassDirection({ col: 0, row: 0 }, { col: 1, row: 0 }, 90)).toBe("north");
    expect(compassDirection({ col: 0, row: 0 }, { col: 1, row: 1 })).toBe("southeast");
    expect(mapDistance({ col: 0, row: 0 }, { col: 3, row: 4 }, 2)).toBe(10);
    const r = atlasExample("atlas_route", "shortest_by_distance");
    expect(routePath(r)?.distance).toBe(5);
    expect(pathValid(r, ["a", "b", "c"])).toBe(true);
    expect(pathValid({ ...r, edges: [] }, ["a", "c"])).toBe(false);
    expect(routePath({ ...r, edges: [] })).toBeNull();
    expect(routePath({ ...r, focus: "fastest" })?.minutes).toBe(3);
    const e = atlasExample("atlas_elevation", "downhill_flow");
    expect(downhillPath(e).at(-1)).toEqual({ col: 0, row: 2 });
    expect(watershedCells(e)).toHaveLength(3);
    expect(projectionStretch(60)).toEqual({ scale: 2, area: 4 });
    expect(projectionStretch(90)).toBeNull();
    expect(weightedTotals(atlasExample("atlas_decision_matrix", "weighted_total"))).toEqual([15, 10, 11]);
  });

  for (const kind of ATLAS_MODEL_KINDS) for (const focus of atlasStateSchemas[kind].shape.focus.options) it(`supports ${kind}: ${focus}`, () => {
    const spec = { kind, focus, family: "ATL-01", title: "Explore a place", context: "Read the fictional example." } as AtlasTopicSpec;
    const segment = generateAtlasTeachingSegment(spec, { segmentId: "focus" });
    expect(segment, `${kind}: ${focus}`).not.toBeNull();
    expect(teachingSegmentSchema.safeParse(segment).success).toBe(true);
  });

  it("attaches only the first eligible Atlas teach step and leaves unknown topics unchanged", () => {
    const lesson = { steps: [{ id: "teach", stage: "learn", kind: "teach", prompt: "Explore" }, { id: "teach2", stage: "learn", kind: "teach", prompt: "Explore" }] } as Lesson;
    const row = ATLAS_TOPIC_MAP.find(r => r.spec)!;
    const ctx = { tutorSlug: "atlas", templateId: "atlas-test", graphSkillIds: [row.skillId] };
    const attached = attachAtlasTeachingSegments(lesson, ctx);
    expect(attached.steps[0]!.teaching).toBeDefined();
    expect(attached.steps[1]!.teaching).toBeUndefined();
    expect(lesson.steps[0]!.teaching).toBeUndefined();
    expect(attachAtlasTeachingSegments(lesson, { ...ctx, tutorSlug: "nova" })).toBe(lesson);
    expect(attachAtlasTeachingSegments(lesson, { ...ctx, graphSkillIds: [] })).toBe(lesson);
    expect(attachAtlasTeachingSegments({ ...lesson, steps: [] }, ctx).steps).toEqual([]);
    expect(attachAtlasTeachingSegments({ ...lesson, steps: lesson.steps.map(s => ({ ...s, id: "teach~reteach" })) }, ctx).steps[0]!.teaching).toBeUndefined();
  });
});
