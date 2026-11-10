import { runDeviceBench, deviceCounterfactuals, type DeviceProgram, type DeviceMisconception } from "./pixel-device-bench.js";
import { deviceBenchModelSchema, deriveDeviceState, deviceAnswer, deviceClaimHolds, type DeviceModel, type DeviceState } from "./pixel-device-model.js";
import { DEVICE_FOCUSES, DEVICE_SCENARIOS, deviceProgram, type DeviceFocus, type DeviceScenario } from "./pixel-device-scenarios.js";
import { pixelChoicePosition } from "./pixel-copy.js";
import { normalizePixelAnswer } from "./pixel-grid-generator.js";
import type { PixelSpec } from "./pixel-topic-map.js";

const copy: Record<DeviceFocus, { title: string; rule: string; prompt: string }> = {
  "sensor-control": { title: "Connect a simulated sensor to an actuator", rule: "Calibrate a reading before control. Old samples trigger a safe stop; virtual motion is not physical evidence.", prompt: "Where does the virtual marker finish after calibration and freshness checks?" },
  "everyday-controller": { title: "Look inside a simulated control loop", rule: "Convert the sensor frame to the scene frame. Clamp actuator requests and stop on stale readings.", prompt: "Which simulated position and saturation counts follow from this controller?" },
  "bit-actuator": { title: "Trace bits to a simulated hardware result", rule: "Decode bits in their declared order, calibrate, then control. An actuator cannot exceed its simulated limit.", prompt: "Which virtual output follows from the input bits, age checks and actuator limits?" },
};
const feedback: Record<DeviceMisconception, string> = {
  "stale-is-current": "That drives the virtual actuator using an old reading.",
  "skip-calibration": "That treats the raw sensor value as already calibrated.",
  "ignore-frame": "That uses sensor direction without converting to scene coordinates.",
  "unlimited-actuator": "That allows requests beyond the virtual actuator's limit.",
  "reverse-bits": "That reverses the declared bit significance.",
};
export function deviceState(program: DeviceProgram, cursor = 0): DeviceState {
  const raw = { device: "simulated" as const, program, cursor }; return { ...raw, derived: deriveDeviceState(raw) };
}
function taskFor(s: DeviceScenario, focus: DeviceFocus, segmentId: string, id: string): DeviceModel["guided"] {
  const program = deviceProgram(s, focus), state = deviceState(program), actual = deviceAnswer(state), correct = pixelChoicePosition(segmentId, id);
  const choices: { label: string; feedback?: string }[] = deviceCounterfactuals(program).map(c => ({ label: runDeviceBench(c.program).final.result!, feedback: `${feedback[c.misconception]} Follow the simulation rules.` }));
  choices.splice(correct, 0, { label: actual });
  return { id, state, ask: "result", prompt: copy[focus].prompt, choices, correct, hints: [copy[focus].rule], right: `Yes. The simulation gives ${actual}. ${copy[focus].rule}` };
}
export function generateDeviceBenchModel(spec: PixelSpec, segmentId: string, avoid: ReadonlySet<string> = new Set()): DeviceModel | null {
  if (!DEVICE_FOCUSES.includes(spec.focus as DeviceFocus) || !DEVICE_SCENARIOS.some(s => s.id === spec.scenario)) return null;
  const focus = spec.focus as DeviceFocus, c = copy[focus], excluded = new Set([...avoid].map(normalizePixelAnswer));
  const pool = [...DEVICE_SCENARIOS].sort((a, b) => Number(b.id === spec.scenario) - Number(a.id === spec.scenario));
  for (const demo of pool) {
    const program = deviceProgram(demo, focus), run = runDeviceBench(program), changed = deviceCounterfactuals(program)[0]!, bad = runDeviceBench(changed.program);
    if ([run, bad].some(r => r.trace.some(t => t.result !== null && excluded.has(normalizePixelAnswer(t.result))))) continue;
    for (const a of pool.filter(s => s.id !== demo.id)) for (const b of pool.filter(s => s.id !== demo.id && s.id !== a.id)) {
      const guided = taskFor(a, focus, segmentId, "device-guided"), fresh = taskFor(b, focus, segmentId, "device-fresh");
      if ([guided, fresh].some(t => t.choices.some(v => excluded.has(normalizePixelAnswer(v.label))))) continue;
      const state = deviceState(program), explanation = `${feedback[changed.misconception]} The changed simulation gives ${bad.final.result}. The original gives ${run.final.result}.`;
      const model: DeviceModel = { kind: "device_bench", family: "C14", focus, construct: c.title,
        beats: Array.from({ length: run.trace.length + 1 }, (_, cursor) => ({ id: `device-model-${cursor}`, state: deviceState(program, cursor), caption: cursor === 0 ? `Simulation only. ${c.rule}` : `Simulation trace: ${run.trace[cursor - 1]!.event}.`, ...(cursor === run.trace.length ? { why: c.rule } : {}) })),
        guided, misconception: { id: "device-check", prompt: `${feedback[changed.misconception]} Would that change leave the simulated result unchanged?`, state, claim: { type: "ignore-device", params: {} }, claimHolds: deviceClaimHolds(state, { type: "ignore-device", params: {} }), feedbackYes: explanation, feedbackNo: `Right. ${explanation}`,
          reteach: [{ id: "device-changed", state: deviceState(changed.program, bad.trace.length), caption: `Changed simulation: ${bad.final.result}.` }, { id: "device-original", state: deviceState(program, run.trace.length), caption: `Original simulation: ${run.final.result}.`, why: "Every run is simulated. No physical device is connected, and no physical experiment or measured device evidence is claimed." }], fresh } };
      const parsed = deviceBenchModelSchema.safeParse(model); if (parsed.success) return parsed.data;
    }
  }
  return null;
}
