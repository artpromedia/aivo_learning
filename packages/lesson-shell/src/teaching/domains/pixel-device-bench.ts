import { z } from "zod";

const reading = z.discriminatedUnion("type", [z.object({ type: z.literal("analog"), value: z.number().int().min(0).max(15) }).strict(), z.object({ type: z.literal("bits"), bits: z.tuple([z.union([z.literal(0), z.literal(1)]), z.union([z.literal(0), z.literal(1)]), z.union([z.literal(0), z.literal(1)]), z.union([z.literal(0), z.literal(1)])]) }).strict()]);
export const deviceProgramSchema = z.object({
  simulated: z.literal(true), caseId: z.string().regex(/^[a-z][a-z0-9-]{0,20}$/),
  origin: z.object({ x: z.number().int().min(-10).max(10), y: z.number().int().min(-10).max(10) }).strict(),
  frame: z.object({ axis: z.enum(["x", "y"]), sign: z.union([z.literal(-1), z.literal(1)]) }).strict(),
  calibration: z.number().int().min(-5).max(5), target: z.number().int().min(-10).max(20), gain: z.number().int().min(1).max(3), deadband: z.number().int().min(0).max(3), limit: z.number().int().min(1).max(8), maxAge: z.number().int().min(0).max(5),
  freshness: z.enum(["enforce", "ignore"]), coordinates: z.enum(["convert", "ignore"]), saturation: z.enum(["clamp", "ignore"]), bitOrder: z.enum(["msb-first", "lsb-first"]),
  samples: z.array(z.object({ time: z.number().int().min(0).max(30), sampledAt: z.number().int().min(0).max(30), reading }).strict()).min(1).max(6),
}).strict().superRefine((p, ctx) => {
  for (let i = 0; i < p.samples.length; i++) {
    const s = p.samples[i]!, prev = p.samples[i - 1];
    if (s.sampledAt > s.time || (prev && (s.time <= prev.time || s.sampledAt < prev.sampledAt || (s.sampledAt === prev.sampledAt && JSON.stringify(s.reading) !== JSON.stringify(prev.reading))))) ctx.addIssue({ code: "custom", message: "Ordered control times, nonfuture sample timestamps and consistent reused readings required" });
  }
});
export type DeviceProgram = z.infer<typeof deviceProgramSchema>;
const tickSchema = z.object({ simulated: z.literal(true), time: z.number(), sampledAt: z.number(), raw: z.number(), calibrated: z.number(), age: z.number(), stale: z.boolean(), state: z.enum(["hold", "drive", "safe-stop"]), requested: z.number(), output: z.number(), saturated: z.boolean(), x: z.number(), y: z.number() }).strict();
export const deviceSnapshotSchema = z.object({ simulated: z.literal(true), result: z.string().nullable(), event: z.string().nullable(), ticks: z.array(tickSchema).max(6), facts: z.array(z.object({ subject: z.string(), outcome: z.string() }).strict()).max(4) }).strict();
export type DeviceSnapshot = z.infer<typeof deviceSnapshotSchema>;
export function runDeviceBench(value: DeviceProgram, budget = 256) {
  const p = deviceProgramSchema.parse(value);
  if (!Number.isInteger(budget) || budget < 1 || budget > 4096) throw new RangeError("Invalid device simulation budget");
  let work = 0, x = p.origin.x, y = p.origin.y;
  const initial: DeviceSnapshot = { simulated: true, result: null, event: null, ticks: [], facts: [] }, state = structuredClone(initial), trace: DeviceSnapshot[] = [];
  for (const s of p.samples) {
    work += 16; if (work > budget) throw new RangeError("Device simulation budget exhausted");
    const raw = s.reading.type === "analog" ? s.reading.value : s.reading.bits.reduce<number>((n, bit, i) => n + bit * 2 ** (p.bitOrder === "msb-first" ? 3 - i : i), 0);
    const calibrated = raw + p.calibration, age = s.time - s.sampledAt, stale = age > p.maxAge, stop = stale && p.freshness === "enforce", error = p.target - calibrated;
    const mode = stop ? "safe-stop" : Math.abs(error) <= p.deadband ? "hold" : "drive";
    const requested = mode === "drive" ? error * p.gain : 0, output = p.saturation === "clamp" ? Math.max(-p.limit, Math.min(p.limit, requested)) : requested;
    const displacement = output * (p.coordinates === "convert" ? p.frame.sign : 1);
    if (p.frame.axis === "x") x += displacement; else y += displacement;
    state.ticks.push({ simulated: true, time: s.time, sampledAt: s.sampledAt, raw, calibrated, age, stale, state: mode, requested, output, saturated: output !== requested, x, y });
    state.event = `simulated tick ${s.time}: ${mode}`;
    state.facts = [{ subject: "simulated calibration", outcome: `${raw}+${p.calibration}=${calibrated}` }, { subject: "simulated sensor age", outcome: `${age}; maximum ${p.maxAge}` }, { subject: "simulated actuator", outcome: `${requested} → ${output}` }, { subject: "evidence limit", outcome: "Virtual coordinates only; no physical experiment or measured hardware evidence." }];
    if (state.ticks.length === p.samples.length) state.result = `${p.caseId}: simulated x=${x}, y=${y}; stale ${state.ticks.filter(t => t.stale).length}; saturated ${state.ticks.filter(t => t.saturated).length}`;
    trace.push(structuredClone(state));
  }
  return { initial, trace, final: structuredClone(state), work };
}
export type DeviceMisconception = "stale-is-current" | "skip-calibration" | "ignore-frame" | "unlimited-actuator" | "reverse-bits";
export function deviceCounterfactuals(p: DeviceProgram): { misconception: DeviceMisconception; program: DeviceProgram }[] {
  const x = structuredClone(p), y = structuredClone(p);
  if (p.samples[0]!.reading.type === "bits") { x.bitOrder = "lsb-first"; y.saturation = "ignore"; return [{ misconception: "reverse-bits", program: x }, { misconception: "unlimited-actuator", program: y }]; }
  if (p.frame.sign === -1) { x.coordinates = "ignore"; y.saturation = "ignore"; return [{ misconception: "ignore-frame", program: x }, { misconception: "unlimited-actuator", program: y }]; }
  x.freshness = "ignore"; y.calibration = 0; return [{ misconception: "stale-is-current", program: x }, { misconception: "skip-calibration", program: y }];
}
