import { describe, expect, it } from "vitest";
import { runNetworkPath, networkCounterfactuals, type NetworkProgram } from "../../src/teaching/domains/pixel-network-path.js";
import { NETWORK_FOCUSES, NETWORK_SCENARIOS, networkProgram, type NetworkFocus } from "../../src/teaching/domains/pixel-network-scenarios.js";
import { networkPathModelSchema, deriveNetworkState, networkAnswer, networkClaimHolds, type NetworkModel } from "../../src/teaching/domains/pixel-network-model.js";
import { generatePixelSegment, PENDING_KINDS, pixelScoredAnswers } from "../../src/teaching/domains/pixel.js";
import { PIXEL_TOPIC_MAP } from "../../src/teaching/domains/pixel-topic-map.js";
import { isRenderableTeachingSegment } from "../../src/teaching-segment.js";
import type { Lesson } from "../../src/types.js";

const fixture = NETWORK_SCENARIOS[0]!;
function generate(focus: NetworkFocus = "part-jobs", avoid?: ReadonlySet<string>) {
  const segment = generatePixelSegment({ kind: "network_path", focus, scenario: fixture.id, gradeBand: "68" }, { segmentId: "network-" + focus, avoid });
  expect(isRenderableTeachingSegment(segment), focus).toBe(true); return networkPathModelSchema.parse(segment!.model);
}
describe("bounded systems/network simulator", () => {
  it("classifies parts and OS responsibilities from typed component semantics", () => {
    expect(runNetworkPath(networkProgram(fixture, "part-jobs")).final.result).toBe("lab-disk");
    expect(runNetworkPath(networkProgram(fixture, "computing-devices")).final.path).toEqual(["lab-backup", "lab-laptop", "lab-router"]);
    expect(runNetworkPath(networkProgram(fixture, "os-jobs")).final.path).toEqual(["lab-file-manager", "lab-permission-manager", "lab-scheduler"]);
    const p = networkProgram(fixture, "part-jobs"); p.nodes = []; p.links = [];
    expect(runNetworkPath(p).final.result).toBe("∅");
  });
  it("routes deterministically around broken links, terminates cycles and supports an added endpoint", () => {
    const p = networkProgram(fixture, "recovering-route"), original = JSON.stringify(p), r = runNetworkPath(p);
    expect(r.final.path).toEqual(["lab-laptop", "lab-backup", "lab-router", "lab-new-computer"]);
    expect(runNetworkPath(p)).toEqual(r); expect(JSON.stringify(p)).toBe(original);
    p.links.reverse(); expect(runNetworkPath(p).final.path).toEqual(r.final.path);
    p.links.push({ from: "lab-backup", to: "lab-laptop", up: true });
    p.nodes.push({ id: "new-screen", kind: "screen" }); p.links.push({ from: "lab-router", to: "new-screen", up: true });
    p.action = { op: "route", from: "lab-laptop", to: "new-screen" };
    expect(runNetworkPath(p).final.path.at(-1)).toBe("new-screen");
    p.links = []; expect(runNetworkPath(p).final.result).toBe("unreachable lab-laptop → new-screen");
    p.action = { op: "route", from: "lab-laptop", to: "lab-laptop" }; expect(runNetworkPath(p).final.path).toEqual(["lab-laptop"]);
    const tied = networkProgram(fixture, "recovering-route"); tied.links = [{ from: "lab-laptop", to: "lab-router", up: true }, { from: "lab-router", to: "lab-new-computer", up: true }, { from: "lab-laptop", to: "lab-backup", up: true }, { from: "lab-backup", to: "lab-new-computer", up: true }];
    expect(runNetworkPath(tied).final.path).toEqual(["lab-laptop", "lab-backup", "lab-new-computer"]);
  });
  it("splits, orders and deduplicates packets, reporting loss rather than inventing content", () => {
    const p = networkProgram(fixture, "packet-message");
    if (p.action.op !== "packets") throw new Error("packets");
    p.action.lost = [];
    expect(runNetworkPath(p).final).toMatchObject({ result: "SUN", packets: [{ index: 0, text: "S" }, { index: 1, text: "U" }, { index: 2, text: "N" }], missing: [] });
    if (p.action.op !== "packets") throw new Error("packets");
    p.action.lost = [1]; expect(runNetworkPath(p).final).toMatchObject({ result: "missing 1; received SN", missing: [1] });
    p.action.arrivals = []; expect(runNetworkPath(p).final).toMatchObject({ result: "missing 0, 1, 2; received ∅", packets: [] });
    p.action = { op: "packets", message: ["A", "B", "C", "D", "E"], size: 2, arrivals: [2, 0, 1], lost: [], ordered: true };
    expect(runNetworkPath(p).final.packets.map(r => r.text)).toEqual(["AB", "CD", "E"]);
  });
  it("checks format AND handshake and computes serialization plus propagation under explicit timing assumptions", () => {
    const p = networkProgram(fixture, "protocol-rules"); expect(runNetworkPath(p).final.result).toBe("lab-message: accepted");
    if (p.action.op !== "protocol") throw new Error("protocol");
    p.action.hello = false; expect(runNetworkPath(p).final.result).toContain("rejected (handshake)");
    p.action.requiresHello = false; expect(runNetworkPath(p).final.result).toContain("accepted");
    p.action.sender = "v2"; expect(runNetworkPath(p).final.result).toContain("rejected (format)");
    const q = networkProgram(fixture, "capacity-delay"); expect(runNetworkPath(q).final.ticks).toBe(5);
    if (q.action.op !== "capacity") throw new Error("capacity");
    q.action.capacity = 12; expect(runNetworkPath(q).final.ticks).toBe(3);
    q.action.traffic = 0; expect(runNetworkPath(q).final.ticks).toBe(0);
  });
  it("rejects malformed graphs, unknown operations, unsupported limits and exhausted budgets without mutation", () => {
    const p = networkProgram(fixture, "device-flow");
    expect(() => runNetworkPath(p, 1)).toThrow(/budget/); expect(() => runNetworkPath(p, 0)).toThrow(/budget/);
    expect(() => runNetworkPath({ ...p, nodes: [...p.nodes, p.nodes[0]!] })).toThrow(/Unique nodes/);
    expect(() => runNetworkPath({ ...p, links: [{ from: "missing", to: "lab-screen", up: true }] })).toThrow(/known endpoints/);
    for (const op of ["fetch", "exec", "socket"]) expect(() => runNetworkPath({ ...p, action: { op, url: "https://example.invalid" } } as unknown as NetworkProgram)).toThrow();
    const packets = networkProgram(fixture, "packet-message"); if (packets.action.op !== "packets") throw new Error("packets");
    packets.action.arrivals = [9]; expect(() => runNetworkPath(packets)).toThrow(/Packet index/);
    expect(() => runNetworkPath({ ...p, simulation: false } as unknown as NetworkProgram)).toThrow();
    expect(() => runNetworkPath({ ...p, nodes: Array.from({ length: 17 }, (_, i) => ({ id: "node-" + i, kind: "cpu" })) } as NetworkProgram)).toThrow();
    const before = JSON.stringify(p); expect(() => runNetworkPath(p, 1)).toThrow(); expect(JSON.stringify(p)).toBe(before);
  });
});
describe("network-path teaching", () => {
  it("implements all ten concrete mapped rows", () => {
    expect(PENDING_KINDS).not.toContain("network_path");
    const rows = PIXEL_TOPIC_MAP.filter(r => r.kind === "network_path"); expect(rows).toHaveLength(10);
    for (const row of rows) { const segment = generatePixelSegment(row, { segmentId: row.skillId }); expect(isRenderableTeachingSegment(segment), row.skillId).toBe(true); expect(networkPathModelSchema.safeParse(segment!.model).success).toBe(true); }
  });
  it.each(NETWORK_FOCUSES)("%s derives its trace, executes named distractors and changes fresh data and answers", focus => {
    const m = generate(focus); expect(generate(focus)).toEqual(m);
    for (const s of [...m.beats.map(b => b.state), m.misconception.state, ...m.misconception.reteach.map(b => b.state)]) expect(s.derived).toEqual(deriveNetworkState(s));
    for (const t of [m.guided, m.misconception.fresh]) {
      expect(t.state.cursor).toBe(0); expect(t.state.derived.trace).toEqual([]);
      expect(t.state.derived.snapshot).toEqual({ result: null, path: [], packets: [], missing: [], ticks: null, event: null });
      expect(JSON.stringify(t.state.derived)).not.toContain('"' + networkAnswer(t.state) + '"');
      expect(t.choices[t.correct]!.label).toBe(networkAnswer(t.state)); expect(t.choices[t.correct]!.feedback).toBeUndefined();
      const wrong = networkCounterfactuals(t.state.program); expect(wrong.every(c => c.misconception.length > 0)).toBe(true);
      expect(t.choices.filter(c => c.feedback).map(c => c.label)).toEqual(wrong.map(c => runNetworkPath(c.program).final.result));
    }
    expect(m.guided.state.program).not.toEqual(m.misconception.fresh.state.program); expect(networkAnswer(m.guided.state)).not.toBe(networkAnswer(m.misconception.fresh.state));
    expect(m.misconception.claimHolds).toBe(false); expect(networkClaimHolds(m.misconception.state, m.misconception.claim)).toBe(false);
    expect(m.misconception.reteach[0]!.state.derived.snapshot.result).not.toBe(m.misconception.reteach[1]!.state.derived.snapshot.result);
    const avoid = new Set([networkAnswer(m.guided.state).toUpperCase()]); expect(networkAnswer(generate(focus, avoid).guided.state)).not.toBe(networkAnswer(m.guided.state));
    expect(Object.keys(m).join(" ")).not.toMatch(/score|mastery|evidence/);
  });
  it("rejects tampered results, traces, claims, task outputs and unchanged fresh tasks", () => {
    const edits: ((m: NetworkModel) => void)[] = [m => { m.beats[1]!.state.derived.snapshot.result = "invented"; }, m => { m.beats[1]!.state.derived.trace = []; }, m => { m.guided.state.cursor = 1; m.guided.state.derived = deriveNetworkState(m.guided.state); }, m => { m.guided.correct = (m.guided.correct + 1) % 3; }, m => { m.misconception.claimHolds = true; }, m => { m.misconception.fresh = structuredClone(m.guided); }];
    for (const edit of edits) { const m = generate(); edit(m); expect(networkPathModelSchema.safeParse(m).success).toBe(false); }
  });
  it("honours scored answers and fails closed on unknown or exhausted scenarios", () => {
    const m = generate(), answer = networkAnswer(m.guided.state);
    const lesson = { steps: [{ id: "scored", stage: "practice", kind: "choice", choices: [{ t: answer, correct: true }] }] } as unknown as Lesson;
    expect(networkAnswer(generate("part-jobs", pixelScoredAnswers(lesson)).guided.state)).not.toBe(answer);
    const spec = { kind: "network_path" as const, focus: "part-jobs", scenario: fixture.id, gradeBand: "68" as const };
    expect(generatePixelSegment({ ...spec, focus: "unknown" }, { segmentId: "unknown" })).toBeNull();
    expect(generatePixelSegment({ ...spec, scenario: "unknown" }, { segmentId: "unknown" })).toBeNull();
    const avoid = new Set(NETWORK_SCENARIOS.map(s => runNetworkPath(networkProgram(s, "part-jobs")).final.result!));
    expect(generatePixelSegment(spec, { segmentId: "exhausted", avoid })).toBeNull();
  });
});
