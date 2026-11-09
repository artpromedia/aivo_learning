import { z } from "zod";

const n = z.number().finite();
export const atlasPresentationSchema = z.object({
  result: z.string(),
  marks: z.array(z.object({
    type: z.enum(["text", "rect", "circle", "line", "polyline", "polygon"]),
    x: n, y: n, x2: n.optional(), y2: n.optional(), width: n.optional(), height: n.optional(),
    r: n.optional(), points: z.string().optional(), text: z.string().optional(),
    fontSize: n.optional(),
    colour: z.string(), layer: z.string().optional(), arrow: z.boolean().optional(),
    rotation: n.optional(),
  }).strict()),
  rows: z.array(z.array(z.string())),
  columns: z.number().int().positive(),
  steps: z.array(z.string()),
  layers: z.array(z.string()),
  cards: z.array(z.object({ id: z.string(), label: z.string(), description: z.string(), colour: z.string(), size: z.string() }).strict()),
  bins: z.array(z.object({ id: z.string(), label: z.string() }).strict()),
  schematic: z.boolean(),
}).strict();
export type AtlasPresentation = z.infer<typeof atlasPresentationSchema>;
