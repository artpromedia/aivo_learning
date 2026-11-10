import { z } from "zod";

const text = z.string().min(1).max(12000);
const row = z.object({ label: text, detail: z.string().max(12000) }).strict();
export interface ChronoDisplay {
  title: string; context?: string; notes: string[]; rows: { label: string; detail: string }[];
  sources: { title: string; byline: string; citation: string; original: string; provenance?: string; supportedReading?: string; bridge?: string }[];
  lanes: { label: string; events: { label: string; date: string; status?: string }[] }[];
  map?: { north: string; scale: string; key: { glyph: string; label: string }[]; points: { x: number; y: number; glyph: string; marker: string; label: string; symbolLabel: string; positionLabel: string }[]; routes: { x1: number; y1: number; x2: number; y2: number; label: string }[] };
}
export interface ChronoTaskPresentation { choices: { id: string; label: string }[]; responses: { id: string; accepted: boolean; explanation: string }[] }
export const chronoDisplaySchema: z.ZodType<ChronoDisplay> = z.object({
  title: text,
  context: text.optional(),
  notes: z.array(text),
  rows: z.array(row),
  sources: z.array(z.object({ title: text, byline: z.string().max(12000), citation: z.string().max(12000), original: text, provenance: text.optional(), supportedReading: text.optional(), bridge: text.optional() }).strict()),
  lanes: z.array(z.object({ label: text, events: z.array(z.object({ label: text, date: text, status: text.optional() }).strict()) }).strict()),
  map: z.object({ north: text, scale: text, key: z.array(z.object({ glyph: text, label: text }).strict()), points: z.array(z.object({ x: z.number(), y: z.number(), glyph: text, marker: text, label: text, symbolLabel: text, positionLabel: text }).strict()), routes: z.array(z.object({ x1: z.number(), y1: z.number(), x2: z.number(), y2: z.number(), label: text }).strict()) }).strict().optional(),
}).strict();
export const chronoTaskPresentationSchema: z.ZodType<ChronoTaskPresentation> = z.object({
  choices: z.array(z.object({ id: text, label: text }).strict()).min(1),
  responses: z.array(z.object({ id: text, accepted: z.boolean(), explanation: text }).strict()).min(1),
}).strict();
