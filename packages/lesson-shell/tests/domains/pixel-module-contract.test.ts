import { describe, expect, it } from "vitest";
import { runModules, type ModuleProgram } from "../../src/teaching/domains/pixel-modules.js";
import { MODULE_FOCUSES, MODULE_SCENARIOS, moduleProgram, type ModuleFocus } from "../../src/teaching/domains/pixel-module-scenarios.js";
import { moduleAnswer, moduleClaimHolds, moduleContractModelSchema, deriveModuleState, type ModuleModel } from "../../src/teaching/domains/pixel-module-model.js";
import { generatePixelSegment, PENDING_KINDS } from "../../src/teaching/domains/pixel.js";
import { PIXEL_TOPIC_MAP } from "../../src/teaching/domains/pixel-topic-map.js";
import { isRenderableTeachingSegment } from "../../src/teaching-segment.js";

const fixture = MODULE_SCENARIOS[0]!;
function generate(focus: ModuleFocus = "procedure-return", avoid?: ReadonlySet<string>) {
  const segment = generatePixelSegment({ kind: "module_contract", focus, scenario: fixture.id, gradeBand: "68" }, { segmentId: `module-${focus}`, avoid });
  expect(isRenderableTeachingSegment(segment)).toBe(true); return moduleContractModelSchema.parse(segment!.model);
}
describe("bounded procedure interpreter", () => {
  it("binds copied numeric arguments, keeps caller unchanged and snapshots locals and returns", () => {
    const p = moduleProgram(fixture, "parameter-copy"), original = JSON.stringify(p), r = runModules(p);
    expect(r.final.variables).toEqual({ input: 3, answer: 5 }); expect(r.final.returned).toBe(5);
    expect(r.trace[1]!.stack).toEqual([{ name: "water", locals: { value: 3 } }]);
    expect(r.trace[2]!.stack[0]!.locals.value).toBe(5); expect(r.trace[1]!.stack[0]!.locals.value).toBe(3);
    expect(r.final.calls[0]).toMatchObject({ binding: { value: 3 }, returned: 5, complete: true });
    expect(JSON.stringify(p)).toBe(original); expect(runModules(p)).toEqual(r);
  });
  it("separates printing from returning and checks return contracts", () => {
    const p = moduleProgram(fixture, "print-return"), r = runModules(p);
    expect(r.final).toMatchObject({ console: [5], returned: null, variables: { input: 3, answer: null }, error: null });
    p.procedures[0]!.returns = "number"; expect(runModules(p).final.error).toMatch(/Return contract mismatch/);
    const returning = moduleProgram(fixture, "procedure-return"); returning.procedures[0]!.returns = "void"; expect(runModules(returning).final.error).toMatch(/Return contract mismatch/);
  });
  it("rejects argument-count mismatches and calls before definition without binding or output", () => {
    for (const focus of ["argument-count", "define-before-call"] as const) { const r = runModules(moduleProgram(fixture, focus)); expect(r.final.error).toMatch(/^Call refused:/); expect(r.final.calls).toEqual([]); expect(r.final.console).toEqual([]); expect(r.final.returned).toBeNull(); }
    const p = moduleProgram(fixture, "procedure-return"); p.main[1] = { op: "call", name: fixture.name, args: [{ type: "number", value: 1 }, { type: "number", value: 2 }], to: "answer" }; expect(runModules(p).final.error).toContain("got 2");
  });
  it("traces component dependencies and reuses fresh call environments", () => {
    const r = runModules(moduleProgram(fixture, "component-chain")); expect(r.final.returned).toBe(7); expect(r.final.calls.map(c => c.name)).toEqual(["compose", "water"]); expect(Math.max(...r.trace.map(s => s.stack.length))).toBe(2);
    const reused = runModules(moduleProgram(fixture, "reuse-procedure")); expect(reused.final.variables).toEqual({ input: 3, answer: 5, second: 6 }); expect(reused.final.calls.map(c => c.binding.value)).toEqual([3, 4]);
  });
  it("updates shared object state explicitly and reads the latest field on a repeated call", () => {
    const p = moduleProgram(fixture, "object-method"); expect(runModules(p).final.object).toEqual({ total: 13 }); p.main.push(p.main[1]!);
    const r = runModules(p); expect(r.final.object).toEqual({ total: 16 }); expect(r.final.variables.input).toBe(3); expect(r.final.returned).toBe(16);
  });
  it("handles empty programs, invalid references, duplicate definitions and bounded recursion", () => {
    const empty: ModuleProgram = { variables: {}, object: {}, procedures: [], main: [] }; expect(runModules(empty).trace).toEqual([]);
    const p = moduleProgram(fixture, "procedure-return"); expect(runModules(p, 1).final.error).toMatch(/step limit/); expect(() => runModules(p, 0)).toThrow(/limit/);
    p.procedures[0]!.body = [{ op: "return", value: { type: "variable", name: "missing" } }]; expect(runModules(p).final.error).toContain("No numeric value");
    p.procedures[0]!.body = [{ op: "call", name: "water", args: [{ type: "variable", name: "value" }], to: "again" }]; expect(runModules(p).final.error).toContain("stack limit");
    p.procedures.push(p.procedures[0]!); expect(() => runModules(p)).toThrow(/unique/);
    expect(() => runModules({ ...empty, main: [{ op: "execute", code: "input++" }] } as unknown as ModuleProgram)).toThrow();
  });
});
describe("module teaching", () => {
  it("backs all ten mapped rows with renderable engine-checked teaching", () => {
    expect(PENDING_KINDS).not.toContain("module_contract"); const rows = PIXEL_TOPIC_MAP.filter(r => r.kind === "module_contract"); expect(rows).toHaveLength(10);
    const claims = new Set<string>();
    for (const row of rows) { const segment = generatePixelSegment(row, { segmentId: row.skillId }); expect(isRenderableTeachingSegment(segment)).toBe(true); const parsed = moduleContractModelSchema.parse(segment?.model); claims.add(parsed.misconception.claim.type); }
    expect([...claims].sort()).toEqual(["bad-call-allowed", "parameter-mutates-caller", "print-is-return"]);
  });
  it.each(MODULE_FOCUSES)("%s has safe tasks, a checked misconception, distinct fresh data and unscored teaching", focus => {
    const m = generate(focus); expect(generate(focus)).toEqual(m);
    for (const state of [...m.beats.map(b => b.state), m.misconception.state, ...m.misconception.reteach.map(b => b.state)]) expect(state.derived).toEqual(deriveModuleState(state));
    for (const t of [m.guided, m.misconception.fresh]) { expect(t.state.cursor).toBe(0); expect(t.state.derived.trace).toEqual([]); expect(t.state.derived.bindings).toEqual([]); expect(t.state.derived.returnLabel).toBe(""); expect(t.state.derived.snapshot).toMatchObject({ returned: null, console: [], calls: [], error: null, stack: [], defined: [] }); expect(t.choices[t.correct]!.label).toBe(moduleAnswer(t.state, t.ask)); expect(t.choices[t.correct]!.feedback).toBeUndefined(); expect(new Set(t.choices.map(c => c.label)).size).toBe(3); }
    expect(m.misconception.claimHolds).toBe(false); expect(moduleClaimHolds(m.misconception.state, m.misconception.claim)).toBe(false);
    expect(m.guided.state.program).not.toEqual(m.misconception.fresh.state.program); expect(m.guided.choices[m.guided.correct]!.label).not.toBe(m.misconception.fresh.choices[m.misconception.fresh.correct]!.label);
    expect(m.misconception.reteach[0]!.state).not.toEqual(m.misconception.reteach[1]!.state); expect(m.beats.some(b => b.why)).toBe(true); expect(m.themes?.filter(t => t.variant === "plain")).toHaveLength(1); expect(Object.keys(m).join(" ")).not.toMatch(/score|mastery|evidence/);
    const avoided = generate(focus, new Set([m.guided.choices[m.guided.correct]!.label])); expect(avoided.guided.choices[avoided.guided.correct]!.label).not.toBe(m.guided.choices[m.guided.correct]!.label);
  });
  it("rejects tampered bindings, locals, returns, console, object state, errors, claims and task outcomes", () => {
    const edits: ((m: ModuleModel) => void)[] = [m => { m.beats[0]!.state.derived.interfaces[0] = "Invented interface"; }, m => { m.beats.at(-1)!.state.derived.snapshot.object.total = 99; }, m => { m.beats.at(-1)!.state.derived.snapshot.calls[0]!.binding.value = 99; }, m => { m.beats.at(-1)!.state.derived.returnLabel = "99"; }, m => { m.beats.at(-1)!.state.derived.snapshot.console = [99]; }, m => { m.beats.at(-1)!.state.derived.snapshot.error = "Invented refusal"; }, m => { m.guided.state.cursor = 1; m.guided.state.derived = deriveModuleState(m.guided.state); }, m => { m.guided.correct = (m.guided.correct + 1) % 3; }, m => { m.misconception.claimHolds = true; }, m => { m.misconception.fresh = structuredClone(m.guided); }];
    for (const edit of edits) { const m = generate(); edit(m); expect(moduleContractModelSchema.safeParse(m).success).toBe(false); }
  });
  it("fails closed on unknown and exhausted content", () => {
    expect(generatePixelSegment({ kind: "module_contract", focus: "unknown", scenario: fixture.id, gradeBand: "68" }, { segmentId: "unknown" })).toBeNull();
    expect(generatePixelSegment({ kind: "module_contract", focus: "procedure-return", scenario: fixture.id, gradeBand: "68" }, { segmentId: "avoid", avoid: new Set(["none"]) })).toBeNull();
  });
});
