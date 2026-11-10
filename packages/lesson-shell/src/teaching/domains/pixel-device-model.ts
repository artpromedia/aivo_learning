import { z } from "zod";
import { deviceProgramSchema, deviceSnapshotSchema, runDeviceBench, deviceCounterfactuals } from "./pixel-device-bench.js";
import { DEVICE_FOCUSES } from "./pixel-device-scenarios.js";
import { pixelModelSchemaForKind, type PixelModel } from "./pixel-schema.js";

export const deviceStateSchema = z.object({ device: z.literal("simulated"), program: deviceProgramSchema, cursor: z.number().int().min(0).max(7), derived: z.object({ snapshot: deviceSnapshotSchema, trace: z.array(deviceSnapshotSchema).max(7) }).strict() }).strict();
export type DeviceState = z.infer<typeof deviceStateSchema>;
export type DeviceModel = PixelModel<DeviceState, "result", "ignore-device", typeof DEVICE_FOCUSES[number]>;
export function deriveDeviceState(s: Omit<DeviceState, "derived">): DeviceState["derived"] {
  const run = runDeviceBench(s.program);
  if (s.cursor > run.trace.length) throw new RangeError("Cursor beyond device trace");
  const trace = run.trace.slice(0, s.cursor); return { snapshot: trace.at(-1) ?? run.initial, trace };
}
export function deviceAnswer(s: DeviceState): string { return runDeviceBench(s.program).final.result!; }
export function deviceClaimHolds(s: DeviceState, _claim: DeviceModel["misconception"]["claim"]): boolean {
  return deviceAnswer(s) === runDeviceBench(deviceCounterfactuals(s.program)[0]!.program).final.result;
}
export const deviceBenchModelSchema = pixelModelSchemaForKind<typeof deviceStateSchema, ["result"], ["ignore-device"], [...typeof DEVICE_FOCUSES]>("device_bench", {
  state: deviceStateSchema, asks: ["result"], claims: ["ignore-device"], focuses: [...DEVICE_FOCUSES], derive: deriveDeviceState, answer: deviceAnswer, claim: deviceClaimHolds,
  choiceStateSafe: s => s.cursor === 0 && s.derived.trace.length === 0 && s.derived.snapshot.result === null && s.derived.snapshot.facts.length === 0 && s.derived.snapshot.event === null,
});
