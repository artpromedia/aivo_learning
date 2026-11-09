import { z } from "zod";
import { chronoDisplaySchema, chronoTaskPresentationSchema } from "./chrono-display-schema.js";

const text = z.string().trim().min(1).max(240);
export const chronoEventSchema = z.object({
  id: z.string().min(1).max(40),
  label: text,
  time: z.number().int().min(-100000).max(100000),
  lane: z.string().min(1).max(60),
  status: z.enum(["happened", "planned"]),
}).strict();

export const chronoTimelineStateSchema = z.object({
  display: chronoDisplaySchema.optional(),
  title: text,
  context: z.string().trim().min(1).max(1200),
  unit: z.enum(["school-day", "year"]),
  yearStyle: z.enum(["plain", "era"]).optional(),
  events: z.array(chronoEventSchema).min(3).max(12),
  focus: z.string().min(1).max(40).optional(),
  view: z.enum(["cards", "ordered"]),
}).strict().superRefine((state, ctx) => {
  const ids = state.events.map((event) => event.id);
  if (new Set(ids).size !== ids.length) ctx.addIssue({ code: "custom", message: "Event IDs must be unique" });
  if (state.focus && !ids.includes(state.focus)) ctx.addIssue({ code: "custom", message: "Focus must name an event" });
  if (state.unit === "school-day" && state.events.some((event) => event.time < 1)) ctx.addIssue({ code: "custom", message: "School days start at one" });
  if (state.unit === "year" && state.events.some((event) => event.time === 0)) ctx.addIssue({ code: "custom", message: "Historical year numbering has no year zero" });
});

export type ChronoTimelineState = z.infer<typeof chronoTimelineStateSchema>;
export type ChronoEvent = z.infer<typeof chronoEventSchema>;

function ordinalYear(year: number): number {
  return year < 0 ? year + 1 : year;
}

export function chronoDateLabel(time: number, unit: ChronoTimelineState["unit"]): string {
  return unit === "school-day" ? `School day ${time}` : time < 0 ? `${-time} BCE` : `${time} CE`;
}

export function chronoTimelineFacts(input: ChronoTimelineState) {
  const state = chronoTimelineStateSchema.parse(input);
  const ordered = [...state.events].sort((a, b) => a.time - b.time || a.id.localeCompare(b.id, "en"));
  const firstTime = ordered[0]!.time;
  const lastTime = ordered[ordered.length - 1]!.time;
  const coordinate = state.unit === "year" ? ordinalYear : (time: number) => time;
  const start = coordinate(firstTime);
  const span = coordinate(lastTime) - start;
  return {
    title: state.title,
    context: state.context,
    lanes: [...new Set(ordered.map((event) => event.lane))],
    events: (state.view === "ordered" ? ordered : state.events).map((event) => ({
      ...event,
      dateLabel: state.unit === "year" && state.yearStyle === "plain" && state.events.every((entry) => entry.time > 0) ? String(event.time) : chronoDateLabel(event.time, state.unit),
      ...(event.status === "planned" ? { statusLabel: "Planned, not yet happened" } : {}),
      position: state.view === "cards" ? null : span ? (coordinate(event.time) - start) / span : 0,
      focused: state.focus === event.id,
    })),
    earliest: ordered.filter((event) => event.time === firstTime).map((event) => event.id),
    latest: ordered.filter((event) => event.time === lastTime).map((event) => event.id),
    interval: span,
  };
}

export function chronoSequenceFeedback(state: ChronoTimelineState, picked: string): { accepted: boolean; explanation: string } {
  const facts = chronoTimelineFacts(state);
  const choice = facts.events.find((event) => event.id === picked);
  if (!choice) return { accepted: false, explanation: "Choose one of the event cards on this timeline." };
  const earliest = facts.events.find((event) => event.id === facts.earliest[0])!;
  const accepted = facts.earliest.includes(picked);
  return {
    accepted,
    explanation: accepted
      ? `“${choice.label}” belongs first: its date is ${choice.dateLabel}, the earliest date shown.`
      : `“${choice.label}” is dated ${choice.dateLabel}. “${earliest.label}” is earlier, at ${earliest.dateLabel}. Use the dates, not the order of the cards.`,
  };
}

const beatSchema = z.object({
  id: z.string().min(1), caption: z.string().trim().min(1).max(1200), why: text.optional(), state: chronoTimelineStateSchema,
}).strict();
const taskSchema = z.object({
  presentation: chronoTaskPresentationSchema.optional(),
  id: z.string().min(1), prompt: text, state: chronoTimelineStateSchema,
  action: z.literal("pick-earliest"), hints: z.tuple([text, text]),
}).strict();

export const chronoTimelineModelSchema = z.object({
  kind: z.literal("chrono-timeline"),
  construct: z.literal("chronological-order"),
  beats: z.array(beatSchema).min(2).max(8),
  guided: taskSchema,
  misconception: z.object({
    name: z.literal("card-order-is-time-order"),
    claim: text,
    explanation: text,
    reteach: z.array(beatSchema).min(1).max(4),
  }).strict(),
  fresh: taskSchema,
}).strict().superRefine((model, ctx) => {
  if (!model.beats.some((beat) => beat.why)) ctx.addIssue({ code: "custom", message: "A key beat needs a reason" });
  if (new Set(model.beats.map((beat) => beat.id)).size !== model.beats.length) ctx.addIssue({ code: "custom", message: "Beat IDs must be unique" });
  for (const task of [model.guided, model.fresh]) {
    const facts = chronoTimelineFacts(task.state);
    if (task.state.view !== "cards" || task.state.focus) ctx.addIssue({ code: "custom", message: "Choice states must not mark or order the answer" });
    if (facts.earliest.length !== 1) ctx.addIssue({ code: "custom", message: "Pick-earliest tasks need one earliest event" });
    if (facts.events.some((event, index) => event.id !== task.state.events[index]?.id)) ctx.addIssue({ code: "custom", message: "Choice order must be retained" });
  }
  const demoLabels = new Set(model.beats.flatMap((beat) => beat.state.events.map((event) => event.label)));
  if (model.fresh.state.events.some((event) => demoLabels.has(event.label))) ctx.addIssue({ code: "custom", message: "Fresh content must differ from the demonstration" });
});

export type ChronoTimelineModel = z.infer<typeof chronoTimelineModelSchema>;
export const chronoTimelineSegmentSchema = z.object({
  version: z.literal("teaching-segment/v1"),
  segmentId: z.string().min(1).max(80),
  domain: z.literal("social_studies"),
  path: text,
  model: chronoTimelineModelSchema,
}).strict();
export type ChronoTimelineSegment = z.infer<typeof chronoTimelineSegmentSchema>;
