import { runNetworkPath, networkCounterfactuals, type NetworkProgram, type NetworkMisconception } from "./pixel-network-path.js";
import { networkPathModelSchema, deriveNetworkState, networkAnswer, networkClaimHolds, type NetworkModel, type NetworkState } from "./pixel-network-model.js";
import { NETWORK_FOCUSES, NETWORK_SCENARIOS, networkProgram, type NetworkFocus, type NetworkScenario } from "./pixel-network-scenarios.js";
import { pixelChoicePosition } from "./pixel-copy.js";
import { normalizePixelAnswer } from "./pixel-grid-generator.js";
import type { PixelSpec } from "./pixel-topic-map.js";

const copy: Record<NetworkFocus, { title: string; rule: string; prompt: string }> = {
  "part-jobs": { title: "Match parts to storage jobs", rule: "Disk keeps saved data. RAM holds working data, not lasting storage.", prompt: "Which part provides lasting storage in this simulation?" },
  "computing-devices": { title: "Identify computing devices", rule: "Computers and routers process information. A book is not a computing device.", prompt: "Which objects are computing devices in this simulation?" },
  "device-flow": { title: "Trace a device data path", rule: "Follow live directed links from input through processing and saved storage to output.", prompt: "Which live path carries this saved drawing to the screen?" },
  "app-hardware": { title: "Connect an app to hardware", rule: "This app uses the kernel and driver to reach the screen. Follow the live links.", prompt: "Which path connects this app to its output hardware?" },
  "packet-message": { title: "Reassemble message pieces", rule: "Use packet indices, not arrival order. Repeated arrivals do not add new pieces.", prompt: "What message can be reassembled from the received pieces?" },
  "protocol-rules": { title: "Agree on a protocol", rule: "This simulated protocol needs matching formats and a hello before accepting data.", prompt: "Does this exchange satisfy both protocol rules?" },
  "software-layers": { title: "Follow a request through layers", rule: "This model routes an app request through a kernel and driver. Real systems may differ.", prompt: "Which software layers carry the request to the screen?" },
  "recovering-route": { title: "Connect a new endpoint around a broken link", rule: "This plan adds a computer. A live backup route connects it despite broken shortcuts.", prompt: "Which live route connects the proposed new computer after the marked failures?" },
  "os-jobs": { title: "Recognize operating system jobs", rule: "Scheduling processes, managing files and checking permissions are operating system jobs.", prompt: "Which components perform operating system jobs in this model?" },
  "capacity-delay": { title: "Separate capacity, traffic and delay", rule: "Capacity is packets per tick. Traffic is packet count. Fixed propagation adds time after transmission.", prompt: "How long does this transfer take with no competing traffic?" },
};
const feedback: Record<NetworkMisconception, string> = {
  "memory-is-storage": "That substitutes working memory for saved storage.", "wrong-component-role": "That selects a component with a different role.", "hardware-is-software": "That selects a processor rather than an operating system job.",
  "ignore-failure": "That treats the broken shortcut as live.", "ignore-redundancy": "That removes every live link, including the alternate route.",
  "arrival-is-order": "That joins pieces in arrival order rather than packet order.", "delivery-is-reliable": "That treats a lost piece as delivered. Missing data cannot be silently reassembled.",
  "format-is-enough": "That omits the required hello despite matching formats.", "format-does-not-matter": "That changes the sender format without receiver agreement.",
  "capacity-is-traffic": "That replaces the traffic count with one packet.", "capacity-erases-delay": "That removes the fixed propagation delay.",
};
export function networkState(program: NetworkProgram, cursor = 0): NetworkState {
  const raw = { network: "simulation" as const, program, cursor }; return { ...raw, derived: deriveNetworkState(raw) };
}
function taskFor(s: NetworkScenario, focus: NetworkFocus, segmentId: string, id: string): NetworkModel["guided"] {
  const program = networkProgram(s, focus), state = networkState(program), actual = networkAnswer(state), correct = pixelChoicePosition(segmentId, id);
  const choices: { label: string; feedback?: string }[] = networkCounterfactuals(program).map(c => ({ label: runNetworkPath(c.program).final.result!, feedback: `${feedback[c.misconception]} Follow the simulation rules.` }));
  choices.splice(correct, 0, { label: actual });
  return { id, state, ask: "result", prompt: copy[focus].prompt, choices, correct, hints: [copy[focus].rule], right: `Yes. The simulation gives ${actual}. ${copy[focus].rule}` };
}
export function generateNetworkPathModel(spec: PixelSpec, segmentId: string, avoid: ReadonlySet<string> = new Set()): NetworkModel | null {
  if (!NETWORK_FOCUSES.includes(spec.focus as NetworkFocus) || !NETWORK_SCENARIOS.some(s => s.id === spec.scenario)) return null;
  const focus = spec.focus as NetworkFocus, c = copy[focus], excluded = new Set([...avoid].map(normalizePixelAnswer));
  const pool = [...NETWORK_SCENARIOS].sort((a, b) => Number(b.id === spec.scenario) - Number(a.id === spec.scenario));
  for (const demo of pool) {
    const program = networkProgram(demo, focus), run = runNetworkPath(program), changed = networkCounterfactuals(program)[0]!, bad = runNetworkPath(changed.program);
    if ([run, bad].some(r => r.trace.some(t => t.result !== null && excluded.has(normalizePixelAnswer(t.result))))) continue;
    for (const a of pool.filter(s => s.id !== demo.id)) for (const b of pool.filter(s => s.id !== demo.id && s.id !== a.id)) {
      const guided = taskFor(a, focus, segmentId, "network-guided"), fresh = taskFor(b, focus, segmentId, "network-fresh");
      if ([guided, fresh].some(t => t.choices.some(v => excluded.has(normalizePixelAnswer(v.label))))) continue;
      const state = networkState(program), explanation = `${feedback[changed.misconception]} The changed simulation gives ${bad.final.result}. The original gives ${run.final.result}.`;
      const model: NetworkModel = { kind: "network_path", family: "C10", focus, construct: c.title,
        beats: Array.from({ length: run.trace.length + 1 }, (_, cursor) => ({ id: `network-model-${cursor}`, state: networkState(program, cursor), caption: cursor === 0 ? `Simulation only. ${c.rule}` : `Simulation trace: ${run.trace[cursor - 1]!.event}.`, ...(cursor === run.trace.length ? { why: c.rule } : {}) })),
        guided, misconception: { id: "network-check", prompt: `${feedback[changed.misconception]} Would that change leave the simulated result unchanged?`, state, claim: { type: "ignore-rule", params: {} }, claimHolds: networkClaimHolds(state, { type: "ignore-rule", params: {} }), feedbackYes: explanation, feedbackNo: `Right. ${explanation}`,
          reteach: [{ id: "network-changed", state: networkState(changed.program, bad.trace.length), caption: `Changed simulation: ${bad.final.result}.` }, { id: "network-original", state: networkState(program, run.trace.length), caption: `Original simulation: ${run.final.result}.`, why: "These bounded rules explain this simulation, not guarantees about a real device or network." }], fresh } };
      const parsed = networkPathModelSchema.safeParse(model); if (parsed.success) return parsed.data;
    }
  }
  return null;
}
