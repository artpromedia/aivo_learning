import { z } from "zod";
import { describe, expect, it } from "vitest";
import { pixelModelSchemaForKind, type PixelModel } from "../../src/teaching/domains/pixel-schema.js";
import { pixelChoicePosition, pixelCopy } from "../../src/teaching/domains/pixel-copy.js";

const stateSchema = z.object({ count: z.number().int().min(1).max(9), revealed: z.boolean(), derived: z.object({ visible: z.number().nullable() }).strict() }).strict();
type State = z.infer<typeof stateSchema>;
const state = (count: number, revealed: boolean): State => ({ count, revealed, derived: { visible: revealed ? count : null } });
const schema = pixelModelSchemaForKind("command_grid", {
  state: stateSchema, asks: ["count"], claims: ["same"], focuses: ["sequence"],
  derive: s => ({ visible: s.revealed ? s.count : null }),
  answer: s => String(s.count), claim: (s, c) => s.count === c.params.count,
  choiceStateSafe: s => !s.revealed && s.derived.visible === null,
});
function model(): PixelModel<State, "count", "same", "sequence"> {
  const task = (count: number) => ({
    id: `task-${count}`, prompt: "How many moves will the robot make?", state: state(count, false), ask: "count" as const,
    choices: [{ label: String(count) }, { label: String(count + 1), feedback: "The wait card does not move this robot." }, { label: String(count - 1), feedback: "Count the first move as well as the last move." }],
    correct: 0, hints: ["Point to each move card once."], right: "Each move card changes the robot's place once.",
  });
  return {
    kind: "command_grid", family: "C01", focus: "sequence", construct: "Follow the move cards",
    beats: [{ id: "start", state: state(2, false), caption: "Start at the marked square." }, { id: "end", state: state(2, true), caption: "The robot moves two squares.", why: "Each move card changes its place once." }],
    guided: task(3),
    misconception: {
      id: "claim", prompt: "Does a wait card move this robot?", state: state(2, false), claim: { type: "same", params: { count: 0 } }, claimHolds: false,
      feedbackYes: "The robot stays in place during this wait card.", feedbackNo: "Yes, the wait card leaves this robot in place.",
      reteach: [{ id: "wait", state: state(2, true), caption: "The wait card leaves the robot in place." }], fresh: task(4),
    },
    themes: [{ variant: "plain", label: "Robot", nouns: {} }, { variant: "space", label: "Space robot", nouns: { robot: "rover" } }],
  };
}

describe("pixel shared model schema factory", () => {
  it("accepts a complete unscored cycle with safe choice states", () => {
    const valid = schema.parse(model());
    expect(valid).toEqual(model());
    expect(valid.guided.state.derived.visible).toBeNull();
    expect(valid.misconception.fresh.state.derived.visible).toBeNull();
    expect(valid).not.toHaveProperty("score");
    expect(valid).not.toHaveProperty("mastery");
  });
  it.each([
    ["derived tampering", (m: ReturnType<typeof model>) => { m.beats[1]!.state.derived.visible = 9; }],
    ["answer tampering", (m: ReturnType<typeof model>) => { m.guided.correct = 1; }],
    ["claim tampering", (m: ReturnType<typeof model>) => { m.misconception.claimHolds = true; }],
    ["answer leak", (m: ReturnType<typeof model>) => { m.guided.state = state(3, true); }],
    ["duplicate choices", (m: ReturnType<typeof model>) => { m.guided.choices[2]!.label = m.guided.choices[1]!.label; }],
    ["missing wrong feedback", (m: ReturnType<typeof model>) => { delete m.guided.choices[1]!.feedback; }],
    ["right choice feedback", (m: ReturnType<typeof model>) => { m.guided.choices[0]!.feedback = "The answer is shown."; }],
    ["missing why", (m: ReturnType<typeof model>) => { delete m.beats[1]!.why; }],
    ["reused fresh content", (m: ReturnType<typeof model>) => { m.misconception.fresh = structuredClone(m.guided); }],
    ["missing plain theme", (m: ReturnType<typeof model>) => { m.themes = m.themes!.slice(1); }],
    ["duplicate theme", (m: ReturnType<typeof model>) => { m.themes!.push(m.themes![0]!); }],
    ["duplicate beat id", (m: ReturnType<typeof model>) => { m.misconception.reteach[0]!.id = "start"; }],
    ["empty model beats", (m: ReturnType<typeof model>) => { m.beats = []; }],
  ])("rejects %s", (_name, tamper) => {
    const changed = model();
    tamper(changed);
    expect(schema.safeParse(changed).success).toBe(false);
  });
  it("keeps deterministic choice ordering and age-appropriate copy", () => {
    const position = pixelChoicePosition("segment", "task");
    expect(pixelChoicePosition("segment", "task")).toBe(position);
    expect(position).toBeGreaterThanOrEqual(0);
    expect(position).toBeLessThan(3);
    expect(pixelCopy("Initialize, execute, and check the condition each iteration.", "prek2")).toBe("Start, run, and check the rule each turn.");
    expect(pixelCopy("Initialize the variable.", "912")).toBe("Initialize the variable.");
  });
});
