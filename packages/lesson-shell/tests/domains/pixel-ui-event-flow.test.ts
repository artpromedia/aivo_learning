import { describe, expect, it } from "vitest";
import { runUiEvents, type UiProgram } from "../../src/teaching/domains/pixel-ui-events.js";
import { UI_FOCUSES, UI_SCENARIOS, uiProgram, type UiFocus } from "../../src/teaching/domains/pixel-ui-scenarios.js";
import { uiAnswer, uiClaimHolds, uiEventFlowModelSchema, deriveUiState, type UiModel } from "../../src/teaching/domains/pixel-ui-model.js";
import { generatePixelSegment, PENDING_KINDS } from "../../src/teaching/domains/pixel.js";
import { PIXEL_TOPIC_MAP } from "../../src/teaching/domains/pixel-topic-map.js";
import { isRenderableTeachingSegment } from "../../src/teaching-segment.js";
const fixture = UI_SCENARIOS[0]!;
function generate(focus: UiFocus = "action-state", avoid?: ReadonlySet<string>) {
  const segment = generatePixelSegment({ kind: "ui_event_flow", focus, scenario: fixture.id, gradeBand: "68" }, { segmentId: `ui-${focus}`, avoid });
  expect(isRenderableTeachingSegment(segment)).toBe(true); return uiEventFlowModelSchema.parse(segment!.model);
}
describe("bounded UI event interpreter", () => {
  it("executes action then handler then state then render without mutating input", () => {
    const p = uiProgram(fixture, "action-state"), original = JSON.stringify(p), r = runUiEvents(p);
    expect(r.trace.map(s => s.note.split(":")[0])).toEqual(["Action", "Run handler for Add oak.", "State change", "Render feedback"]);
    expect(r.trace[2]).toMatchObject({ count: 3, preview: "oak: 2" }); expect(r.final).toMatchObject({ count: 3, preview: "oak: 3" });
    expect(runUiEvents(p)).toEqual(r); expect(JSON.stringify(p)).toBe(original);
    p.handlers[0] = [{ op: "render" }]; expect(runUiEvents(p).final.preview).toBe(r.initial.preview);
  });
  it("routes pointer and keyboard actions to the same handler", () => {
    const r = runUiEvents(uiProgram(fixture, "two-inputs")); expect(r.final.count).toBe(4); expect(r.final.event).toContain("keyboard"); expect(r.trace.filter(s => s.note.startsWith("Run handler"))).toHaveLength(2);
    expect(runUiEvents(uiProgram(fixture, "choose-tool")).final.preview).toBe("Picture of oak");
  });
  it("shows loading, success, error and a successful retry, never a fabricated live response", () => {
    const r = runUiEvents(uiProgram(fixture, "request-recovery")); expect(r.initial.note).toMatch(/fixture simulation/);
    expect(r.trace.map(s => s.status)).toContain("loading"); expect(r.trace.map(s => s.preview)).toContain("Could not save oak"); expect(r.final.preview).toBe("Saved oak"); expect(r.final.status).toBe("success");
    const p = uiProgram(fixture, "request-error"); expect(runUiEvents(p).final.preview).toBe("Could not save oak"); p.showError = false; expect(runUiEvents(p).final).toMatchObject({ status: "error", preview: "Saving oak…" });
  });
  it("checks labels, keyboard support, focus order and colour-only feedback", () => {
    expect(runUiEvents(uiProgram(fixture, "label-access")).final.checks).toEqual(["Add oak needs a label."]);
    const p = uiProgram(fixture, "focus-path"); expect(runUiEvents(p).final.focusPath).toEqual(["Add oak", "Draw oak", "Save oak"]); p.controls.forEach((c, i) => { c.focus = i; }); expect(runUiEvents(p).final.auditGood).toBe(true);
    p.controls[0]!.keyboard = false; expect(runUiEvents(p).final.checks).toContain("Add oak needs keyboard access.");
    const colour = uiProgram(fixture, "colour-feedback"); expect(runUiEvents(colour).final).toMatchObject({ preview: "●", auditGood: false }); colour.feedback = "text"; expect(runUiEvents(colour).final).toMatchObject({ preview: "Could not save oak", auditGood: true });
  });
  it("handles empty action lists and rejects invalid controls, responses, duplicate requests and budgets", () => {
    const p = uiProgram(fixture, "action-state"); p.actions = []; expect(runUiEvents(p).trace).toEqual([]);
    p.actions = [{ op: "respond", outcome: "success" }]; expect(() => runUiEvents(p)).toThrow(/loading/);
    p.actions = [{ op: "dispatch", control: 3, via: "pointer" }]; expect(() => runUiEvents(p)).toThrow(/control/);
    const request = uiProgram(fixture, "request-error"); request.actions[1] = request.actions[0]!; expect(() => runUiEvents(request)).toThrow(/already loading/);
    expect(() => runUiEvents(uiProgram(fixture, "action-state"), 1)).toThrow(/limit/); expect(() => runUiEvents(p, 0)).toThrow(/limit/);
    expect(() => runUiEvents({ ...p, actions: [{ op: "fetch", url: "https://example.org" }] } as unknown as UiProgram)).toThrow();
  });
});
describe("UI event teaching", () => {
  it("implements nine mapped topics and makes all named misconceptions reachable", () => {
    expect(PENDING_KINDS).not.toContain("ui_event_flow"); const rows = PIXEL_TOPIC_MAP.filter(r => r.kind === "ui_event_flow"); expect(rows).toHaveLength(9); const claims = new Set<string>();
    for (const row of rows) { const segment = generatePixelSegment(row, { segmentId: row.skillId }); expect(isRenderableTeachingSegment(segment)).toBe(true); claims.add(uiEventFlowModelSchema.parse(segment!.model).misconception.claim.type); }
    expect([...claims].sort()).toEqual(["colour-accessible", "error-hidden", "no-state-needed"]);
  });
  it.each(UI_FOCUSES)("%s derives every fact, hides future outcomes and offers fresh unscored practice", focus => {
    const m = generate(focus); expect(generate(focus)).toEqual(m);
    for (const state of [...m.beats.map(b => b.state), m.misconception.state, ...m.misconception.reteach.map(b => b.state)]) expect(state.derived).toEqual(deriveUiState(state));
    for (const t of [m.guided, m.misconception.fresh]) { expect(t.state.cursor).toBe(0); expect(t.state.derived.trace).toEqual([]); expect(t.state.derived.snapshot).toMatchObject({ event: null, handler: null, checks: null, auditGood: null, focusPath: [], status: "idle" }); expect(t.choices[t.correct]!.label).toBe(uiAnswer(t.state, t.ask)); expect(t.choices[t.correct]!.feedback).toBeUndefined(); expect(new Set(t.choices.map(c => c.label)).size).toBe(3); }
    expect(m.misconception.claimHolds).toBe(false); expect(uiClaimHolds(m.misconception.state, m.misconception.claim)).toBe(false);
    expect(m.guided.state.program).not.toEqual(m.misconception.fresh.state.program); expect(m.guided.choices[m.guided.correct]!.label).not.toBe(m.misconception.fresh.choices[m.misconception.fresh.correct]!.label); expect(m.misconception.reteach[0]!.state).not.toEqual(m.misconception.reteach[1]!.state); expect(m.beats.some(b => b.why)).toBe(true); expect(Object.keys(m).join(" ")).not.toMatch(/score|mastery|evidence/);
    const avoided = generate(focus, new Set([m.guided.choices[m.guided.correct]!.label])); expect(avoided.guided.choices[avoided.guided.correct]!.label).not.toBe(m.guided.choices[m.guided.correct]!.label);
  });
  it("rejects changed counts, feedback, labels, focus paths, audits, trace, claims and task facts", () => {
    const edits: ((m: UiModel) => void)[] = [m => { m.beats.at(-1)!.state.derived.snapshot.count = 99; }, m => { m.beats.at(-1)!.state.derived.snapshot.preview = "Invented view"; }, m => { m.beats[0]!.state.derived.controls[0]!.label = "Invented label"; }, m => { m.beats.at(-1)!.state.derived.snapshot.focusPath = ["Invented focus"]; }, m => { m.beats.at(-1)!.state.derived.snapshot.auditGood = true; }, m => { m.beats.at(-1)!.state.derived.trace[0]!.note = "Invented action"; }, m => { m.guided.state.cursor = 1; m.guided.state.derived = deriveUiState(m.guided.state); }, m => { m.guided.correct = (m.guided.correct + 1) % 3; }, m => { m.misconception.claimHolds = true; }, m => { m.misconception.fresh = structuredClone(m.guided); }];
    for (const edit of edits) { const m = generate(); edit(m); expect(uiEventFlowModelSchema.safeParse(m).success).toBe(false); }
  });
  it("fails closed for unknown and exhausted fixtures", () => {
    expect(generatePixelSegment({ kind: "ui_event_flow", focus: "unknown", scenario: fixture.id, gradeBand: "68" }, { segmentId: "unknown" })).toBeNull();
    expect(generatePixelSegment({ kind: "ui_event_flow", focus: "request-error", scenario: fixture.id, gradeBand: "68" }, { segmentId: "avoid", avoid: new Set(UI_SCENARIOS.map(s => `Could not save ${s.topic}`)) })).toBeNull();
  });
});
