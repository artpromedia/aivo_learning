import type { DeviceProgram } from "./pixel-device-bench.js";
export const DEVICE_FOCUSES = ["sensor-control", "everyday-controller", "bit-actuator"] as const;
export type DeviceFocus = typeof DEVICE_FOCUSES[number];
export const DEVICE_SCENARIOS = [{ id: "lab-device", prefix: "lab", target: 6, limit: 3, start: 0 }, { id: "pond-device", prefix: "pond", target: 7, limit: 4, start: 1 }, { id: "dune-device", prefix: "dune", target: 8, limit: 5, start: 2 }, { id: "glen-device", prefix: "glen", target: 9, limit: 6, start: 3 }] as const;
export type DeviceScenario = typeof DEVICE_SCENARIOS[number];
export function deviceProgram(s: DeviceScenario, focus: DeviceFocus): DeviceProgram {
  const bits = focus === "bit-actuator", first: DeviceProgram["samples"][number]["reading"] = bits ? { type: "bits", bits: [0, 0, 1, 1] } : { type: "analog", value: 6 }, second: DeviceProgram["samples"][number]["reading"] = bits ? { type: "bits", bits: [0, 1, 0, 0] } : { type: "analog", value: 4 };
  return { simulated: true, caseId: s.prefix, origin: { x: s.start, y: s.start }, frame: { axis: focus === "everyday-controller" ? "y" : "x", sign: focus === "everyday-controller" ? -1 : 1 }, calibration: -2, target: s.target, gain: 2, deadband: 0, limit: s.limit, maxAge: 1, freshness: "enforce", coordinates: "convert", saturation: "clamp", bitOrder: "msb-first", samples: [{ time: 0, sampledAt: 0, reading: first }, { time: 1, sampledAt: 1, reading: second }, { time: 2, sampledAt: 1, reading: structuredClone(second) }, { time: 5, sampledAt: 1, reading: structuredClone(second) }] };
}
