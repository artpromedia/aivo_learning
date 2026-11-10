import { describe, expect, it } from "vitest";
import type { ZodTypeAny } from "zod";
import type { MuseKind, MuseSpec } from "../../src/teaching/domains/muse-schema.js";
import { generateMuseSegment } from "../../src/teaching/domains/muse.js";

export function workshopCases(config: {
  kind: MuseKind; focuses: readonly string[]; schema: ZodTypeAny;
  generate: (spec: MuseSpec, id: string) => any;
  derive: (data: any) => unknown; answer: (data: any, focus: string) => string;
  render: (data: any, stage: number) => unknown;
  invalidateCreate: (data: any) => void;
}) {
  describe(config.kind, () => {
    for (const gradeBand of ["prek2", "35", "68", "912"] as const) for (const focus of config.focuses) for (const scenario of ["garden", "harbor", "market", "park", "street", "festival"]) {
      it(gradeBand + " " + focus + " " + scenario, () => {
        const spec = { focus, scenario, gradeBand }, m = config.generate(spec, "workshop");
        expect(m).toEqual(config.generate(spec, "workshop"));
        expect(config.schema.safeParse(m).success).toBe(true);
        for (const item of [...m.beats, ...m.misconception.reteach, m.guided, m.misconception.fresh, ...m.create.options]) {
          expect(item.state.derived).toEqual(config.derive(item.state.data));
          expect(item.state.visual).toEqual(config.render(item.state.data, item.state.stage));
        }
        for (const t of [m.guided, m.misconception.fresh]) {
          const answer = config.answer(t.state.data, focus);
          expect(t.choices[t.correct].label).toBe(answer);
          for (const text of [t.prompt, ...t.hints]) expect(text.toLowerCase()).not.toContain(answer.toLowerCase());
          const wrong = t.choices.filter((_: unknown, i: number) => i !== t.correct);
          expect(new Set(wrong.map((w: any) => w.feedback)).size).toBe(2);
          expect(new Set(wrong.map((w: any) => w.misconception)).size).toBe(2);
        }
        for (let i = 1; i < m.beats.length; i++) expect(m.beats[i].state.visual).not.toEqual(m.beats[i - 1].state.visual);
        expect(m.beats.some((b: any) => b.why)).toBe(true);
        expect(m.guided.state).not.toEqual(m.misconception.fresh.state);
        expect(m.guided.choices[m.guided.correct].label).not.toBe(m.misconception.fresh.choices[m.misconception.fresh.correct].label);
        expect(new Set(m.create.options.map((o: any) => o.label)).size).toBe(2);
        expect(JSON.stringify(m)).not.toMatch(/"(?:score|mastery|points|xp)"/i);
        expect(JSON.stringify(m.create)).not.toContain('"correct"');
      });
    }
    it("rejects tampered facts, pictures, answers, claims and creation; fails closed for empty or malformed sources", () => {
      const m = config.generate({ focus: config.focuses[0]!, scenario: "garden", gradeBand: "35" }, "tamper");
      const bad = (change: (copy: any) => void) => {
        const copy = structuredClone(m); change(copy);
        expect(() => config.schema.safeParse(copy)).not.toThrow();
        expect(config.schema.safeParse(copy).success).toBe(false);
      };
      bad(m => { m.beats[0].state.derived.extra = true; });
      bad(m => { m.guided.correct = (m.guided.correct + 1) % 3; });
      bad(m => { m.guided.state.visual[0].marks[0].fill = "#000000"; });
      bad(m => { m.misconception.claimHolds = true; });
      bad(m => { m.misconception.fresh = m.guided; });
      bad(m => { m.beats.forEach((b: any) => { delete b.why; }); });
      bad(m => { m.create.options[0].score = 1; });
      bad(m => { const wrong = m.guided.choices.filter((_: unknown, i: number) => i !== m.guided.correct); wrong[1].feedback = wrong[0].feedback; });
      bad(m => { m.guided.state.data = {}; });
      bad(m => { m.guided.state.data = null; });
      bad(m => { m.guided.state.visual = []; });
      bad(m => { m.beats = []; });
      bad(m => {
        const s = m.create.options[0].state; config.invalidateCreate(s.data);
        s.derived = config.derive(s.data); s.visual = config.render(s.data, s.stage);
      });
      expect(config.schema.safeParse({}).success).toBe(false);
      expect(generateMuseSegment({ kind: config.kind, focus: "unknown", scenario: "garden", gradeBand: "35" }, { segmentId: "unsupported" })).toBeNull();
      expect(() => config.generate({ focus: config.focuses[0]!, scenario: "unknown", gradeBand: "35" }, "unknown")).toThrow();
      const safe = generateMuseSegment({ kind: config.kind, focus: config.focuses[0]!, scenario: "garden", gradeBand: "35" }, { segmentId: "avoid", avoid: new Set([m.guided.choices[m.guided.correct].label]) });
      if (safe) {
        const generated = safe.model as any;
        expect([generated.guided, generated.misconception.fresh].map(t => t.choices[t.correct].label)).not.toContain(m.guided.choices[m.guided.correct].label);
      }
    });
  });
}
