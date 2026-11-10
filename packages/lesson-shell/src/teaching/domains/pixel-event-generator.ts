import { runBlockEvents, type BlockProgram } from "./pixel-block-events.js";
import type { PixelInstruction } from "./pixel-text-trace.js";
import { blockEventsModelSchema, deriveEventState, eventAnswer, eventClaimHolds, eventTimeline, type EventModel, type EventState } from "./pixel-event-model.js";
import { EVENT_FOCUSES, EVENT_SCENARIOS, eventProgram, type EventFocus, type EventScenario } from "./pixel-event-scenarios.js";
import { pixelChoicePosition } from "./pixel-copy.js";
import { normalizePixelAnswer } from "./pixel-grid-generator.js";
import type { PixelSpec } from "./pixel-topic-map.js";

const titles: Record<EventFocus, string> = { "repeat-cards": "Run the whole repeat", "trigger-and-branch": "Wait for the matching trigger", "reuse-handler": "Reuse a block, keep its memory" };
export const EVENT_MISCONCEPTIONS = ["body-counted-once", "one-extra-repeat", "event-before-trigger", "reset-per-event"] as const;
function stateFor(scenario: EventScenario, focus: EventFocus, demo: boolean, cursor = 0): EventState {
  const raw = { program: eventProgram(scenario, focus, demo), world: scenario.world, cursor };
  return { ...raw, derived: deriveEventState(raw) };
}
function changeRepeats(program: BlockProgram, extra: boolean): BlockProgram {
  const walk = (body: PixelInstruction[]): PixelInstruction[] => body.map(i => i.op === "repeat" ? { ...i, count: extra ? i.count + 1 : 1, body: walk(i.body) } : i.op === "if" ? { ...i, then: walk(i.then), otherwise: walk(i.otherwise) } : i);
  return { ...program, hats: program.hats.map(h => ({ ...h, body: walk(h.body) })) };
}
export function eventDistractors(program: BlockProgram, focus: EventFocus): { label: string; feedback: string }[] {
  const count = (p: BlockProgram) => String(runBlockEvents(p).variables.stars);
  if (focus === "trigger-and-branch") {
    const early = { ...program, events: [...program.events, "tap" as const] };
    return [{ label: count(early), feedback: `That runs the tap hat early. This trigger list contains only start. The tap hat must wait.` },
      { label: count(changeRepeats(early, true)), feedback: `That runs a tap that never arrived, then adds one repeat. Only the start hat runs here.` }];
  }
  if (focus === "reuse-handler") {
    const reset: BlockProgram = { ...program, hats: program.hats.map(h => h.event === "tap" ? { ...h, body: [{ op: "set", name: "stars", value: { type: "literal", value: program.initial!.stars! } }, ...h.body] } : h) };
    return [{ label: count(reset), feedback: `That resets stars before each tap. This hat has no reset block. The second tap keeps the first tap's stars.` },
      { label: count(changeRepeats(program, true)), feedback: `That adds one extra repeat on each tap. Use the count on the repeat block, not one more.` }];
  }
  return [{ label: count(changeRepeats(program, false)), feedback: `That runs the repeat body only once. This block says repeat ${program.hats[1]!.body[0]!.op === "if" ? (program.hats[1]!.body[0]!.then[0] as Extract<PixelInstruction, { op: "repeat" }>).count : ""}. Run both blocks on every repeat.` },
    { label: count(changeRepeats(program, true)), feedback: `That adds one extra repeat. Stop after the count on this repeat block.` }];
}
function taskFor(scenario: EventScenario, focus: EventFocus, segmentId: string, id: string): EventModel["guided"] {
  const state = stateFor(scenario, focus, false), answer = eventAnswer(state), wrong = eventDistractors(state.program, focus);
  const correct = pixelChoicePosition(segmentId, id), choices: EventModel["guided"]["choices"] = [...wrong];
  choices.splice(correct, 0, { label: answer });
  return { id, state, ask: "stars", prompt: "Follow the trigger list in order. What number is in stars at the end?", choices, correct,
    hints: [focus === "trigger-and-branch" ? "A hat waits until its own trigger arrives." : focus === "reuse-handler" ? "Keep the memory box between taps. Only a set block can replace its value." : "Run every block inside repeat each time. Count repeats, not the starting value."], right: `Yes. After this trigger list, stars is ${answer}.` };
}
export function generateBlockEventsModel(spec: PixelSpec, segmentId: string, avoid: ReadonlySet<string> = new Set()): EventModel | null {
  if (spec.kind !== "block_events" || !EVENT_FOCUSES.includes(spec.focus as EventFocus) || !EVENT_SCENARIOS.some(s => s.id === spec.scenario)) return null;
  const focus = spec.focus as EventFocus, scenarios = [...EVENT_SCENARIOS.filter(s => s.id === spec.scenario), ...EVENT_SCENARIOS.filter(s => s.id !== spec.scenario)];
  const excluded = new Set([...avoid].map(normalizePixelAnswer));
  for (const demo of scenarios) for (const guided of scenarios) for (const fresh of scenarios) {
    if (new Set([demo.id, guided.id, fresh.id]).size !== 3) continue;
    const start = stateFor(demo, focus, true), timeline = eventTimeline(start.program, start.world);
    const ends = [...new Set(timeline.map(r => r.trigger))].map(trigger => timeline.reduce((end, row, index) => row.trigger === trigger ? index + 1 : end, 0));
    const beats = [0, ...ends].map((cursor, i) => {
      const state = stateFor(demo, focus, true, cursor), stars = state.derived.variables.find(v => v.name === "stars")!.value;
      const caption = i === 0 ? focus === "reuse-handler" ? "We can reuse the tap hat. Its memory stays between taps." : focus === "trigger-and-branch" ? "A hat waits for its trigger. The if block checks the memory before choosing a path." : "The repeat body has two blocks. Run both blocks each time."
        : `${state.derived.trace.at(-1)!.event} has run. The stars box holds ${stars}. The sprite is on ${state.derived.sprite.square}.`;
      return { id: `event-model-${i}`, state, caption, ...(i === 2 ? { why: focus === "trigger-and-branch" ? "Only one path runs. The next tap checks the new value, not the old value." : "Repeat runs its whole body. A new tap uses the memory left by the last tap." } : {}) };
    });
    const before = stateFor(demo, focus, true, ends[1]!), after = stateFor(demo, focus, true, ends[1]! + 1);
    const kept = before.derived.variables.find(v => v.name === "stars")!.value;
    const model: EventModel = { kind: "block_events", family: "C02", focus, construct: titles[focus], beats,
      guided: taskFor(guided, focus, segmentId, "guided"),
      misconception: { id: "memory-check", prompt: "Each tap starts stars from its first value. Is that true here?", state: before, claim: { type: "reset-on-tap", params: {} }, claimHolds: eventClaimHolds(before),
        feedbackYes: `Look at the memory box. The first tap left ${kept} in stars. The next tap starts with ${kept}, not the first value.`,
        feedbackNo: `Right. The next tap keeps ${kept} in stars. There is no reset block in this hat.`,
        reteach: [{ id: "memory-before", state: before, caption: `Before the next tap, stars is ${kept}.` }, { id: "memory-after", state: after, caption: `The next tap has started. Stars is still ${kept}.`, why: "An event starts blocks. It does not empty the memory box." }],
        fresh: taskFor(fresh, focus, segmentId, "fresh") },
      themes: [{ variant: "plain", label: "Sprite", nouns: {} }, { variant: "space", label: "Rover", nouns: { sprite: "rover" } }],
    };
    const exposed = [eventAnswer(model.guided.state), eventAnswer(model.misconception.fresh.state), ...[...model.beats, ...model.misconception.reteach].flatMap(b => [b.state.derived.variables.find(v => v.name === "stars")!.value, ...b.state.derived.trace.flatMap(r => r.variables.filter(v => v.name === "stars").map(v => v.value))])];
    if (exposed.some(value => excluded.has(normalizePixelAnswer(value)))) continue;
    const parsed = blockEventsModelSchema.safeParse(model);
    if (parsed.success) return parsed.data;
  }
  return null;
}
