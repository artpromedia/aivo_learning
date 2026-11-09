import { z } from "zod";
import { physicsDisplaySchema, physicsDisplay } from "./spark-physics.js";

const n = z.number().finite(), text = z.string().min(1).max(160);
const line = z.object({ x1: n, y1: n, x2: n, y2: n, label: text }).strict();
export const signalDisplaySchema = physicsDisplaySchema.extend({
  waveforms: z.array(z.object({ label: text, points: z.array(z.object({ x: n, y: n }).strict()).min(2) }).strict()),
  rays: z.array(line), wires: z.array(line),
  parts: z.array(z.object({ kind: z.enum(["battery", "resistor", "bulb", "switch", "coil"]), x: n, y: n, label: text, currentLabel: z.string().max(160), active: z.boolean() }).strict()),
}).strict();
export const signalDisplay = (): z.infer<typeof signalDisplaySchema> => ({ ...physicsDisplay(), waveforms: [], rays: [], wires: [], parts: [] });
