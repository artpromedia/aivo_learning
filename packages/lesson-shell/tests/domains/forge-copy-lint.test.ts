import { describe, expect, it } from "vitest";
import { FORGE_TOPIC_MAP, FORGE_UNIVERSE_ONLY } from "../../src/teaching/domains/forge-topic-map.js";
import { generateForgeModel } from "../../src/teaching/domains/forge.js";
import type { ForgeModel, ForgeState } from "../../src/teaching/domains/forge-schema.js";

export function forgeScript(m: ForgeModel): string[] {
  const state = (s: ForgeState) => [s.title, s.derived.verdict ?? "", s.derived.figure.alt, ...s.derived.rows.flatMap(r => [r.label, r.value]), ...s.derived.figure.shapes.flatMap(x => "s" in x ? [x.s] : [])];
  const tasks = [m.guided, m.misconception.fresh];
  return [m.construct, m.misconception.prompt, m.misconception.feedbackYes, m.misconception.feedbackNo, ...state(m.misconception.state),
    ...[...m.beats, ...m.misconception.reteach].flatMap(b => [b.caption, b.why ?? "", ...state(b.state)]),
    ...tasks.flatMap(t => [t.prompt, t.right, ...t.hints, ...t.choices.flatMap(c => [c.label, c.feedback ?? ""]), ...state(t.state)]),
    ...(m.themes ?? []).flatMap(t => [t.label, ...Object.values(t.nouns)])].filter(Boolean);
}
const rows = [...FORGE_TOPIC_MAP, ...FORGE_UNIVERSE_ONLY.map(r => ({ ...r, skillId: r.universeId }))];

describe("FORGE learner copy", () => {
  it("keeps internal ids, enums and broken grammar out of every topic's script", () => {
    for (const row of rows) {
      if (!row.spec) continue;
      const m = generateForgeModel(row as never, { segmentId: `lint:${row.skillId}`.slice(0, 80) })!;
      for (const line of forgeScript(m)) {
        expect(line, row.skillId).not.toMatch(/\b(?:E\d\d|aivo\.|ngss\.|u\.engineering|forge_|undefined|NaN|Infinity|null)\b|[a-z]_[a-z]|\.\.|\s[,.]|\(\s|\s\)/);
        expect(line, row.skillId).not.toMatch(/\b1 (?:sticks|teeth|turns|sections|squares|blocks)\b/i);
        expect(line, row.skillId).not.toMatch(/(?:^|\s)a [aeiou]\w+/);
        expect(line.length, row.skillId).toBeLessThanOrEqual(320);
      }
    }
  });
  it("grounds every distractor in example-specific feedback and keeps misconception checks honest", () => {
    for (const row of rows) {
      if (!row.spec) continue;
      const m = generateForgeModel(row as never, { segmentId: `lint:${row.skillId}`.slice(0, 80) })!;
      for (const t of [m.guided, m.misconception.fresh]) {
        const labels = t.choices.map(c => c.label);
        expect(new Set(labels).size).toBe(3);
        const fb = t.choices.flatMap(c => c.feedback ? [c.feedback] : []);
        expect(fb).toHaveLength(2);
        expect(new Set(fb).size, row.skillId).toBe(2);
        for (const f of fb) expect(f.length, row.skillId).toBeGreaterThanOrEqual(30);
        expect(t.hints.length).toBeGreaterThanOrEqual(2);
      }
      expect(m.misconception.claimHolds, row.skillId).toBe(false);
      expect(m.misconception.feedbackYes, row.skillId).not.toMatch(/^(?:Right|Yes)\b/);
      expect(m.misconception.feedbackYes.length, row.skillId).toBeGreaterThanOrEqual(30);
      expect(m.misconception.feedbackYes).not.toBe(m.misconception.feedbackNo);
    }
  });
  it("keeps prek-2 copy plain", () => {
    for (const row of rows) {
      if (row.spec?.gradeBand !== "prek2") continue;
      const m = generateForgeModel(row as never, { segmentId: `lint:${row.skillId}`.slice(0, 80) })!;
      for (const line of [m.construct, ...m.beats.map(b => b.caption), m.guided.prompt, ...m.guided.hints]) expect(line, row.skillId).not.toMatch(/\b(?:criterion|criteria|constraint|variable|ratio|efficiency|weighted|matrix|N·)\b/i);
    }
  });
});
