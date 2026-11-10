import { describe, expect, it } from "vitest";
import { generatePixelSegment, PENDING_KINDS } from "../../src/teaching/domains/pixel.js";
import { PIXEL_TOPIC_MAP, type PixelSpec } from "../../src/teaching/domains/pixel-topic-map.js";
import { EVENT_FOCUSES, EVENT_SCENARIOS, eventProgram, type EventFocus } from "../../src/teaching/domains/pixel-event-scenarios.js";
import { blockEventsModelSchema, deriveEventState, eventAnswer, eventClaimHolds, eventTimeline, type EventModel } from "../../src/teaching/domains/pixel-event-model.js";
import { EVENT_MISCONCEPTIONS } from "../../src/teaching/domains/pixel-event-generator.js";
import { runBlockEvents } from "../../src/teaching/domains/pixel-block-events.js";
import { isRenderableTeachingSegment } from "../../src/teaching-segment.js";

const spec = (focus: EventFocus): PixelSpec => ({ kind: "block_events", focus, scenario: "garden-bells", gradeBand: "prek2" });
function generate(focus: EventFocus = "repeat-cards", avoid?: ReadonlySet<string>) {
  const segment = generatePixelSegment(spec(focus), { segmentId: `events-${focus}`, avoid });
  expect(isRenderableTeachingSegment(segment)).toBe(true);
  return blockEventsModelSchema.parse(segment!.model);
}
describe("block event teaching", () => {
  it("backs all three C02 rows with deterministic, renderable teaching", () => {
    expect(PENDING_KINDS).not.toContain("block_events");
    const rows = PIXEL_TOPIC_MAP.filter(row => row.kind === "block_events");
    expect(rows).toHaveLength(3);
    for (const row of rows) {
      const options = { segmentId: row.skillId };
      const segment = generatePixelSegment(row, options);
      expect(segment).toEqual(generatePixelSegment(row, options));
      expect(isRenderableTeachingSegment(segment)).toBe(true);
      expect(blockEventsModelSchema.safeParse(segment?.model).success).toBe(true);
    }
  });
  it.each(EVENT_FOCUSES)("%s has engine-derived sprite, blocks, triggers, memory and traces without future task facts", focus => {
    const model = generate(focus);
    for (const state of [...model.beats.map(b => b.state), model.guided.state, model.misconception.state, ...model.misconception.reteach.map(b => b.state), model.misconception.fresh.state]) expect(state.derived).toEqual(deriveEventState(state));
    for (const task of [model.guided, model.misconception.fresh]) {
      expect(task.choices).toHaveLength(3);
      expect(new Set(task.choices.map(c => c.label)).size).toBe(3);
      expect(task.choices[task.correct]!.label).toBe(eventAnswer(task.state));
      expect(task.state.cursor).toBe(0);
      expect(task.state.derived.trace).toEqual([]);
      expect(task.state.derived.console).toEqual([]);
      expect(task.state.derived.blocks.every(b => !b.current)).toBe(true);
      expect(task.state.derived).not.toHaveProperty("answer");
      expect(task.choices.filter(c => c.feedback)).toHaveLength(2);
      expect(task.choices[task.correct]!.feedback).toBeUndefined();
      expect(task.choices.filter(c => c.feedback).every(c => /tap|repeat|hat|stars/.test(c.feedback!))).toBe(true);
    }
    expect(model.beats).toHaveLength(4);
    expect(model.beats.some(b => b.why)).toBe(true);
    expect(model.guided.state).not.toEqual(model.misconception.fresh.state);
    expect(eventAnswer(model.guided.state)).not.toBe(eventAnswer(model.misconception.fresh.state));
    expect(model.misconception.claimHolds).toBe(eventClaimHolds(model.misconception.state));
    expect(model.misconception.claimHolds).toBe(false);
    expect(model.themes?.filter(t => t.variant === "plain")).toHaveLength(1);
    for (const key of ["score", "mastery", "evidence"]) expect(model).not.toHaveProperty(key);
  });
  it("executes both branch outcomes and retains memory between separately dispatched taps", () => {
    const scenario = EVENT_SCENARIOS[0]!;
    const program = eventProgram(scenario, "trigger-and-branch", true), result = runBlockEvents(program);
    expect(result.events.map(e => e.trigger)).toEqual([1, 2, 3]);
    expect(result.events[1]!.result.variables.stars).toBe(2);
    expect(result.events[2]!.result.variables.stars).toBe(2);
    expect(result.events[2]!.result.variables.y).toBe(scenario.row + 1);
    expect(result.events[2]!.result.trace.some(r => r.line.includes(".F."))).toBe(true);
    expect(runBlockEvents(eventProgram(scenario, "repeat-cards", false)).variables.stars).toBe(2);
    expect(runBlockEvents(eventProgram(scenario, "reuse-handler", false)).variables.stars).toBe(4);
    expect(EVENT_MISCONCEPTIONS).toEqual(["body-counted-once", "one-extra-repeat", "event-before-trigger", "reset-per-event"]);
  });
  it("rejects tampered sprites, variables, trace rows, hats, claims and task answer leaks", () => {
    const edits: ((m: EventModel) => void)[] = [
      m => { m.beats[1]!.state.derived.sprite.square = "G7"; },
      m => { m.beats[1]!.state.derived.variables[0]!.value = "99"; },
      m => { m.beats[1]!.state.derived.trace[0]!.trigger = 99; },
      m => { m.beats[1]!.state.derived.blocks[0]!.notation = "when message"; },
      m => { m.misconception.claimHolds = true; },
      m => { m.guided.correct = (m.guided.correct + 1) % 3; },
      m => { m.guided.state.cursor = 1; m.guided.state.derived = deriveEventState(m.guided.state); },
      m => { m.misconception.fresh = structuredClone(m.guided); },
    ];
    for (const edit of edits) { const model = generate(); edit(model); expect(blockEventsModelSchema.safeParse(model).success).toBe(false); }
  });
  it("honors avoid, fails closed on exhaustion/unknown content and rejects invalid programs", () => {
    const base = generate(), answer = eventAnswer(base.guided.state), changed = generate("repeat-cards", new Set([answer]));
    expect(eventAnswer(changed.guided.state)).not.toBe(answer);
    expect(eventAnswer(changed.misconception.fresh.state)).not.toBe(answer);
    for (const b of [...changed.beats, ...changed.misconception.reteach]) expect(b.state.derived.trace.flatMap(r => r.variables.filter(v => v.name === "stars").map(v => v.value))).not.toContain(answer);
    expect(generatePixelSegment(spec("repeat-cards"), { segmentId: "exhausted", avoid: new Set(Array.from({ length: 30 }, (_, n) => String(n))) })).toBeNull();
    expect(generatePixelSegment({ ...spec("repeat-cards"), scenario: "unknown" }, { segmentId: "unknown" })).toBeNull();
    expect(runBlockEvents({ hats: [], events: [] })).toMatchObject({ events: [], variables: {}, console: [] });
    expect(() => runBlockEvents(eventProgram(EVENT_SCENARIOS[0]!, "repeat-cards", true), 2)).toThrow(/limit/);
    const state = generate().guided.state;
    expect(() => deriveEventState({ ...state, cursor: eventTimeline(state.program, state.world).length + 1 })).toThrow();
    expect(() => runBlockEvents({ hats: [], events: [], initial: { "bad-name": 1 } })).toThrow();
  });
});
