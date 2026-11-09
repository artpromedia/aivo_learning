import { expect, it } from "vitest";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { ATLAS_MODEL_KINDS, ATLAS_TOPIC_MAP, atlasCopy, atlasMisconceptions, generateAtlasTeachingSegment } from "../../src/teaching/domains/atlas.js";
import { isRenderableTeachingSegment } from "../../src/teaching-segment.js";

it("audits every upper-grade card script and restricts surface beliefs to early grades", () => {
  let reviewed = 0;
  for (const row of ATLAS_TOPIC_MAP.filter(r => r.kind === "atlas_place_sort")) {
    const segment = generateAtlasTeachingSegment(row.spec!, { segmentId: row.skillId });
    expect(segment, row.skillId).not.toBeNull();
    if (!segment) continue;
    const s = segment.model.beats[0]!.state;
    if (!("cards" in s)) continue;
    const early = ["PRE_K", "K", "1", "2"].includes(row.grade);
    const errors = atlasMisconceptions("atlas_place_sort", s);
    for (const error of errors.filter(e => /^sorted_by_/.test(e.misconceptionId))) {
      expect(early).toBe(true);
      expect(new Set(s.cards.map(c => error.misconceptionId === "sorted_by_colour" ? c.colour : c.size)).size).toBeGreaterThan(1);
    }
    if (!early) {
      reviewed++;
      expect(segment.model.beats.map(b => b.caption).join(" ")).not.toMatch(/Look at |goes with /);
      expect(segment.model.misconception.prompt).not.toMatch(/colour decides|size decides|every card here/i);
      expect(atlasCopy(segment).join(" ")).not.toContain("Which group follows the rule?");
    }
  }
  expect(reviewed).toBeGreaterThan(80);
});

const fixtures = ATLAS_MODEL_KINDS.map(kind => {
  const row = ATLAS_TOPIC_MAP.find(r => kind === "atlas_place_sort" ? r.skillId === "aivo.geography.11.audit-sustainability-claims" : r.kind === kind)!;
  return generateAtlasTeachingSegment(row.spec!, { segmentId: `web-${kind}` })!;
});
for (const segment of fixtures) it(`validates and rejects tampered display facts: ${segment?.model.kind}`, () => {
  expect(segment).not.toBeNull();
  expect(isRenderableTeachingSegment(segment)).toBe(true);
  const tampered = structuredClone(segment);
  tampered.model.guided.state.presentation!.result = "tampered";
  expect(isRenderableTeachingSegment(tampered)).toBe(false);
  const geometry = structuredClone(segment);
  geometry.model.guided.state.presentation!.rows.push(["invented fact"]);
  expect(isRenderableTeachingSegment(geometry)).toBe(false);
  const labels = structuredClone(segment);
  labels.model.guided.state.inputLabels![0] = "invented input";
  expect(isRenderableTeachingSegment(labels)).toBe(false);
  const missing = structuredClone(segment);
  delete missing.model.guided.state.presentation;
  expect(isRenderableTeachingSegment(missing)).toBe(false);
  const mark = structuredClone(segment);
  mark.model.guided.state.presentation!.marks.push({ type: "circle", x: 10, y: 10, r: 10, colour: "red" });
  expect(isRenderableTeachingSegment(mark)).toBe(false);
});
it("writes package-generated web fixtures only on request", () => {
  if (process.env.ATLAS_WEB_FIXTURES === "1") writeFileSync(resolve(process.cwd(), "../../apps/web/src/components/learner/lesson-shell/teaching/domains/atlas/fixtures.json"), JSON.stringify(fixtures, null, 2) + "\n");
  if (process.env.ATLAS_NATIVE_FIXTURES === "1") writeFileSync(resolve(process.cwd(), "../../apps/mobile/src/components/teaching/domains/atlas/fixtures.json"), JSON.stringify(fixtures, null, 2) + "\n");
});

it("audits every PreK–2 route/grid display for age-appropriate units and matching references", () => {
  const rows = ATLAS_TOPIC_MAP.filter(r => ["PRE_K", "K", "1", "2"].includes(r.grade) && ["atlas_route", "atlas_grid_map"].includes(r.kind));
  expect(rows).toHaveLength(19);
  for (const row of rows) {
    const segment = generateAtlasTeachingSegment(row.spec!, { segmentId: row.skillId });
    expect(segment, row.skillId).not.toBeNull();
    const states = [...segment!.model.beats.map(b => b.state), segment!.model.guided.state, segment!.model.misconception.fresh.state];
    const displayed = [...atlasCopy(segment!), ...states.flatMap(s => [...s.inputLabels!, JSON.stringify(s.presentation)])].join(" ");
    expect(displayed, row.skillId).not.toMatch(/\bkm\b|kilometr|minutes|\bmin\b|step-free|clockwise|°/i);
    if (row.kind === "atlas_route") {
      for (const state of states) expect(state.inputLabels!.join(" ")).not.toMatch(/\b[A-Z]\d+\b/);
      for (const value of [undefined, 0]) {
        const bad = structuredClone(segment!);
        const state = bad.model.guided.state;
        if ("edges" in state) {
          state.edges[0]!.steps = value;
          expect(isRenderableTeachingSegment(bad)).toBe(false);
        }
      }
    }
  }
});
