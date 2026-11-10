import { describe, expect, it } from "vitest";
import { assertCadenceDemo } from "./cadence-test-helpers.js";
import { CADENCE_TOPIC_MAP } from "../../src/teaching/domains/cadence-topic-map.js";
import { generateListeningModel, deriveListening, listeningAnswer, listeningStateSchema, listeningModelSchema, listeningCreateValid } from "../../src/teaching/domains/cadence-listening.js";
const rows = CADENCE_TOPIC_MAP.filter(row => row.kind === "listening_map");
describe("listening_map", () => {
  for (const row of rows) for (const gradeBand of ["prek2", "35", "68", "912"] as const) it(row.skillId + " " + gradeBand, () => {
    const spec = { ...row.spec, gradeBand }, model = generateListeningModel(spec, "test");
    const parsed = listeningModelSchema.safeParse(model);
    expect(parsed.success, JSON.stringify(parsed.success ? {} : parsed.error.issues)).toBe(true);
    expect(generateListeningModel(spec, "test")).toEqual(model);
    assertCadenceDemo(model, listeningAnswer, 3);
    for (const task of [model.guided, model.misconception.fresh]) {
      expect(task.state.derived).toEqual(deriveListening(task.state));
      expect(task.choices[task.correct]!.label).toBe(listeningAnswer(task.state, task.ask));
      for (const text of [task.prompt, ...task.hints]) expect(text.toLowerCase()).not.toContain(task.choices[task.correct]!.label.toLowerCase());
    }
    expect(model.create.options.every(o => listeningCreateValid(o.state))).toBe(true);
    expect(JSON.stringify(model)).not.toMatch(/"(?:score|mastery|points|xp)"/);
    const bad = structuredClone(model); bad.guided.state.derived.events[0]!.atBeat += 1;
    expect(listeningModelSchema.safeParse(bad).success).toBe(false);
    const wrong = structuredClone(model); wrong.guided.correct = (wrong.guided.correct + 1) % 3;
    expect(listeningModelSchema.safeParse(wrong).success).toBe(false);
  });
  it("rejects empty, unknown and invalid states", () => {
    for (const input of [null, {}, { kind: "unknown" }]) expect(listeningStateSchema.safeParse(input).success).toBe(false);
    expect(() => generateListeningModel({ ...rows[0]!.spec, scenario: "unknown" }, "test")).toThrow();
    expect(() => listeningAnswer(generateListeningModel(rows[0]!.spec, "test").guided.state, "unknown")).toThrow();
  });
});


it("orders map points and distinguishes repeated samples from actual changes", () => {
  const s = generateListeningModel(rows[0]!.spec, "facts").guided.state;
  const d = deriveListening({ ...s, events: [s.events[0]!, s.events[2]!, s.events[1]!] });
  expect(d.ordered.map(e => e.atSec)).toEqual([...d.ordered.map(e => e.atSec)].sort((a, b) => a - b));
  expect(d.firstChangeAt).toBe(d.ordered[1]!.atSec);
  const repeated = s.events.map(e => ({ ...s.events[0]!, atSec: e.atSec, feature: "repeat" as const }));
  expect(deriveListening({ ...s, events: repeated }).firstChangeAt).toBeNull();
  const duplicate = { ...s, events: [s.events[0]!, s.events[1]!, s.events[1]!] };
  expect(listeningStateSchema.safeParse({ ...duplicate, derived: deriveListening(duplicate) }).success).toBe(false);
});
it("uses visible moving and supporting lines, not an audio requirement, to distinguish textures", () => {
  const row = rows.find(r => r.spec.scenario === "identify-textures")!;
  const m = generateListeningModel(row.spec, "texture");
  expect(m.guided.state.derived.texture).toBe("One musical line");
  expect(m.misconception.fresh.state.derived.texture).toBe("Melody with accompaniment");
  expect(m.beats.at(-1)!.state.derived.texture).toBe("Independent melodies");
  expect(m.beats.every(b => b.state.derived.events.every(e => e.midi === undefined))).toBe(true);
});

it("uses pitched sources for melodic comparisons and a repeated pitch for the drum pulse", () => {
  const row = rows.find(r => r.spec.scenario === "same-or-different")!;
  const m = generateListeningModel(row.spec, "pitched");
  expect(m.guided.state.events[0]!.source).not.toBe("Drum");
  const simple = generateListeningModel(rows.find(r => r.spec.scenario === "describe-with-cards")!.spec, "pulse");
  const drum = simple.guided.state.events[0]!.lines.find(l => l.name === "Drum")!;
  expect(new Set(drum.notes).size).toBe(1);
});
