import { describe, expect, it } from "vitest";
import { getTeachingDomain } from "../../src/teaching/domains/index.js";
import { FORGE_ENGINES, FORGE_IMPLEMENTED_KINDS, forgeScoredAnswerTokens, forgeTeachingDomain, generateForgeModel, generateForgeSegment } from "../../src/teaching/domains/forge.js";
import { FORGE_KINDS, type ForgeModel } from "../../src/teaching/domains/forge-schema.js";
import { teachingSegmentSchema } from "../../src/teaching-segment.js";
import type { Lesson } from "../../src/types.js";

const specs = FORGE_IMPLEMENTED_KINDS.flatMap(kind => Object.entries(FORGE_ENGINES[kind]!.table).flatMap(([focus, f]) => Object.keys(f.scenarios).map(scenario => ({ kind, focus, scenario }))));
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
const valid = (segment: unknown) => teachingSegmentSchema.safeParse(segment).success;

describe("forge teaching domain", () => {
  it("is registered with one schema per kind", () => {
    expect(getTeachingDomain("forge")?.tutor).toBe("forge");
    expect(FORGE_IMPLEMENTED_KINDS.sort()).toEqual([...FORGE_KINDS].sort());
    expect(forgeTeachingDomain.modelSchemas).toHaveLength(FORGE_KINDS.length);
  });

  for (const kind of FORGE_KINDS) describe(kind, () => {
    const mine = specs.filter(s => s.kind === kind);
    it("generates schema-valid, deterministic segments for every focus and scenario in every grade band", () => {
      expect(mine.length).toBeGreaterThan(0);
      for (const s of mine) for (const gradeBand of ["prek2", "35", "68", "912"] as const) {
        const a = generateForgeSegment({ focus: s.focus, scenario: s.scenario, gradeBand }, { segmentId: `t:${s.focus}:${s.scenario}` });
        expect(a, `${s.focus}/${s.scenario}`).not.toBeNull();
        expect(valid(a), `${s.focus}/${s.scenario}/${gradeBand}`).toBe(true);
        expect(generateForgeSegment({ focus: s.focus, scenario: s.scenario, gradeBand }, { segmentId: `t:${s.focus}:${s.scenario}` })).toEqual(a);
      }
    });
    it("rejects states and answers that disagree with the engine", () => {
      for (const s of mine) {
        const seg = generateForgeSegment({ focus: s.focus, scenario: s.scenario, gradeBand: "68" }, { segmentId: "tamper" })!;
        const m = (x: unknown) => (x as { model: ForgeModel }).model;
        const a = clone(seg); m(a).guided.correct = (m(a).guided.correct + 1) % 3; expect(valid(a)).toBe(false);
        const b = clone(seg); m(b).beats[0]!.state.derived.verdict = "Something else"; expect(valid(b)).toBe(false);
        const c = clone(seg); m(c).misconception.claimHolds = !m(c).misconception.claimHolds; expect(valid(c)).toBe(false);
        const d = clone(seg); m(d).misconception.fresh = clone(m(d).guided); expect(valid(d)).toBe(false);
        const e = clone(seg); (m(e) as unknown as Record<string, unknown>).score = 1; expect(valid(e)).toBe(false);
      }
    });
    it("never leaks the answer in choice states and stays unscored", () => {
      for (const s of mine) {
        const model = generateForgeModel({ focus: s.focus, scenario: s.scenario, gradeBand: "35" }, { segmentId: "leak" })!;
        for (const task of [model.guided, model.misconception.fresh]) {
          const d = task.state.derived;
          expect(task.state.reveal).toBe(false);
          expect(d.verdict).toBeNull();
          expect(d.rows.some(r => r.result)).toBe(false);
          expect(d.figure.shapes.some(x => "tone" in x && (x.tone === "good" || x.tone === "bad"))).toBe(false);
          expect(task.choices[task.correct]!.feedback).toBeUndefined();
        }
        expect(model.misconception.fresh.prompt).not.toBe(model.guided.prompt);
        expect(model.beats.some(b => b.why)).toBe(true);
        expect(JSON.stringify(model)).not.toMatch(/"(?:score|mastery|scored|correctCount)"/);
      }
    });
  });

  it("avoids the scored task's answers and attaches only to an eligible teach step", () => {
    const row = { skillId: "aivo.engineering.3.record-lever-force" };
    const first = generateForgeModel({ focus: "lever", scenario: "ruler-pivot", gradeBand: "35" }, { segmentId: "x" })!;
    const answer = first.guided.choices[first.guided.correct]!.label;
    const lesson = { steps: [{ id: "learn", stage: "learn", kind: "teach" }, { id: "q1", stage: "practice", kind: "mcq", choices: [{ t: ` ${answer} `, correct: true }, { t: "other" }] }] } as unknown as Lesson;
    expect([...forgeScoredAnswerTokens(lesson)]).toEqual([answer.toLowerCase().replace(/\s+/g, "")]);
    const ctx = { tutorSlug: "forge", templateId: "tpl", graphSkillIds: [row.skillId] } as never;
    const attached = forgeTeachingDomain.attach!(lesson, ctx)!;
    const m = attached.steps[0]!.teaching!.model as unknown as ForgeModel;
    expect(valid(attached.steps[0]!.teaching)).toBe(true);
    for (const t of [m.guided, m.misconception.fresh]) expect(t.choices[t.correct]!.label).not.toBe(answer);
    expect(attached.steps[1]).toBe(lesson.steps[1]);
    expect(forgeTeachingDomain.attach!(lesson, { ...(ctx as object), tutorSlug: "nova" } as never)).toBe(lesson);
    expect(forgeTeachingDomain.attach!(lesson, { ...(ctx as object), graphSkillIds: ["unknown"] } as never)).toBe(lesson);
    expect(forgeTeachingDomain.attach!(lesson, { ...(ctx as object), graphSkillIds: ["aivo.engineering.5.wind-electromagnet"] } as never)).toBe(lesson);
    for (const id of ["learn~reteach", "learn~a1"]) { const alt = { steps: [{ ...lesson.steps[0], id }] } as unknown as Lesson; expect(forgeTeachingDomain.attach!(alt, ctx)).toBe(alt); }
    expect(forgeTeachingDomain.attach!(attached, ctx)).toBe(attached);
  });

  it("prefers the lesson's own structured engineering spec over the topic map", () => {
    const lesson = { steps: [{ id: "learn", stage: "learn", kind: "teach", structured: { schema: "forge.teaching-spec/v1", value: { focus: "gears", scenario: "bike-sprockets", gradeBand: "68" } } }] } as unknown as Lesson;
    const attached = forgeTeachingDomain.attach!(lesson, { tutorSlug: "forge", templateId: "tpl", graphSkillIds: ["aivo.engineering.3.light-first-bulb"] } as never)!;
    const m = attached.steps[0]!.teaching!.model as unknown as ForgeModel;
    expect(m.kind).toBe("forge_mechanism");
    expect(m.focus).toBe("gears");
  });
});
