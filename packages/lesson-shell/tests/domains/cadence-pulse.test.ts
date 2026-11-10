import { assertCadenceDemo } from "./cadence-test-helpers.js";
import { describe, expect, it } from "vitest";
import { generatePulseModel, pulseModelSchema, derivePulse, pulseAnswer, pulseClaim, pulseCreateValid, PULSE_FOCUSES, PULSE_SCENARIOS } from "../../src/teaching/domains/cadence-pulse.js";
import type { CadenceGradeBand } from "../../src/teaching/domains/cadence-schema.js";

const outcomeCounts: Record<string, number> = {"count_beats":3,"on_or_off":3,"strong_beat":3,"seconds_per_beat":3,"beat_group":3,"tempo_direction":3,"new_tempo":3,"held_seconds":3,"return_tempo":3};
describe("CADENCE pulse", () => {
  for (const gradeBand of ["prek2", "35", "68", "912"] as CadenceGradeBand[]) for (const focus of PULSE_FOCUSES) for (const scenario of PULSE_SCENARIOS) for (const variant of [0, 1, 2]) {
    it(`${gradeBand} ${focus} ${scenario} variant ${variant}`, () => {
      const spec = { focus, scenario, gradeBand }, model = generatePulseModel(spec, "test", variant);
      expect(generatePulseModel(spec, "test", variant)).toEqual(model);
      expect(pulseModelSchema.safeParse(model).success).toBe(true);
      assertCadenceDemo(model, pulseAnswer, outcomeCounts[focus]!);
      for (const task of [model.guided, model.misconception.fresh]) {
        const expected = pulseAnswer(task.state, task.ask);
        expect(task.choices[task.correct]!.label).toBe(expected);
        expect(task.stage).toBe("guided"); expect(task.purpose).toBe("practice");
        for (const text of [task.prompt, ...task.hints]) {
          expect(text.toLowerCase()).not.toContain(expected.toLowerCase());
          expect(text).not.toContain("_");
        }
        const distractors = task.choices.filter((_, i) => i !== task.correct);
        expect(new Set(distractors.map(c => c.feedback)).size).toBe(2);
        expect(new Set(distractors.map(c => c.misconception)).size).toBe(2);
        expect(distractors.every(c => c.feedback && c.misconception)).toBe(true);
      }
      for (const item of [...model.beats, ...model.misconception.reteach, model.guided, model.misconception.fresh, ...model.create.options]) expect(item.state.derived).toEqual(derivePulse(item.state));
      expect(pulseClaim(model.misconception.state, model.misconception.claim)).toBe(model.misconception.claimHolds);
      expect(model.create.options.every(o => pulseCreateValid(o.state))).toBe(true);
      expect(model.guided.state).not.toEqual(model.misconception.fresh.state);
      expect(pulseAnswer(model.guided.state, focus)).not.toBe(pulseAnswer(model.misconception.fresh.state, focus));
      expect(JSON.stringify(model)).not.toMatch(/"(?:score|mastery|points|xp)"/i);
      expect(JSON.stringify(model.create)).not.toContain('"correct"');
      const mutate = (edit: (m: any) => void) => {
        const changed = structuredClone(model); edit(changed);
        expect(pulseModelSchema.safeParse(changed).success).toBe(false);
      };
      mutate(m => { m.beats[0].state.derived.extra = true; });
      mutate(m => { m.beats[0].state.derived.events[0].atBeat += 1; });
      mutate(m => { m.beats[0].state.extra = true; });
      mutate(m => { m.guided.correct = (m.guided.correct + 1) % 3; });
      mutate(m => { m.guided.choices[m.guided.correct].feedback = "No"; });
      mutate(m => { const d = m.guided.choices.filter((_: unknown, i: number) => i !== m.guided.correct); d[1].feedback = d[0].feedback; });
      mutate(m => { const d = m.guided.choices.filter((_: unknown, i: number) => i !== m.guided.correct); d[1].misconception = d[0].misconception; });
      mutate(m => { m.misconception.claimHolds = !m.misconception.claimHolds; });
      mutate(m => { m.misconception.fresh = m.guided; });
      mutate(m => { m.beats.forEach((b: any) => { delete b.why; }); });
      mutate(m => { m.themes = [{ variant: "flowers", label: "Flowers", nouns: {} }]; });
      mutate(m => { m.create.options[0].correct = true; });
      mutate(m => { m.guided.ask = "unknown"; });
      mutate(m => { m.misconception.claim.type = "unknown"; });
      mutate(m => { m.create.options[0].state.extra = true; });
    });
  }
  it("rejects unknown lesson requests", () => {
    expect(() => generatePulseModel({ focus: "unknown", scenario: PULSE_SCENARIOS[0], gradeBand: "35" }, "bad")).toThrow();
    expect(() => generatePulseModel({ focus: PULSE_FOCUSES[0], scenario: "unknown", gradeBand: "35" }, "bad")).toThrow();
  });
});

it("keeps pulse through silence, separates half-beat sounds and marks bar starts", () => {
  const raw = { tempoBpm: 80, beatsPerBar: 3 as const, bars: 2, sounds: [{ label: "Bell", onsetBeat: 0 }, { label: "Clap", onsetBeat: 0.5 }, { label: "Drum", onsetBeat: 3 }] };
  const facts = derivePulse(raw);
  expect(facts).toEqual({ totalBeats: 6, secondsPerBeat: 0.75, onBeat: ["Bell", "Drum"], offBeat: ["Clap"], strongBeats: [1, 4], events: [{ atBeat: 0, beats: 0.5, label: "Bell" }, { atBeat: 0.5, beats: 0.5, label: "Clap" }, { atBeat: 3, beats: 0.5, label: "Drum" }] });
  expect(derivePulse({ ...raw, sounds: [] }).totalBeats).toBe(6);
  expect(derivePulse({ ...raw, sounds: [] }).events).toEqual([]);
  expect(pulseCreateValid({ ...raw, sounds: [{ label: "Late", onsetBeat: 6 }], derived: facts })).toBe(false);
  expect(() => pulseAnswer({ ...raw, derived: facts }, "unknown")).toThrow();
});
