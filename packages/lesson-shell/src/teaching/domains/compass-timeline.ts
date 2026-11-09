import { z } from "zod";
import { compassChoicePosition, compassModelSchemaForKind, type CompassClaim, type CompassFamily, type CompassModel, type CompassSpec, type CompassTask } from "./compass-schema.js";

const legSchema = z.object({ id: z.string().min(1), label: z.string().min(1).max(80), minutes: z.number().int().min(1).max(720), after: z.string().min(1).optional() }).strict();
const factsSchema = z.object({ schedule: z.array(z.object({ id: z.string(), label: z.string(), start: z.number().int(), finish: z.number().int(), startText: z.string(), finishText: z.string() }).strict()), finishTime: z.number().int(), finishText: z.string(), totalMinutes: z.number().int(), bufferMinutes: z.number().int(), fits: z.boolean(), latestStart: z.number().int(), latestStartText: z.string(), startText: z.string(), deadlineText: z.string() }).strict();
const rawSchema = z.object({ title: z.string().min(1).max(80), startTime: z.number().int().min(0).max(1439), deadline: z.number().int().min(0).max(1439), tasks: z.array(legSchema).min(1).max(12), breaks: z.array(legSchema).max(6).optional(), derived: factsSchema }).strict();
export type TimelineState = z.infer<typeof rawSchema>;
export function formatCompassClock(minutes: number): string {
  if (!Number.isInteger(minutes)) throw new Error("Clock requires integer minutes");
  const day = Math.floor(minutes / 1440), within = ((minutes % 1440) + 1440) % 1440;
  const clock = `${Math.floor(within / 60)}:${String(within % 60).padStart(2, "0")}`;
  return day === 0 ? clock : `${clock} (${day > 0 ? "next" : "previous"} day${Math.abs(day) > 1 ? ` ${Math.abs(day)}` : ""})`;
}
export function deriveTimeline(s: Omit<TimelineState, "derived"> | TimelineState): TimelineState["derived"] {
  const legs = [...s.tasks, ...(s.breaks ?? [])], ids = legs.map(t => t.id);
  if (!legs.length || new Set(ids).size !== ids.length || new Set(legs.map(t => t.label)).size !== legs.length || legs.some(t => !Number.isInteger(t.minutes) || t.minutes <= 0 || (t.after !== undefined && !ids.includes(t.after)))) throw new Error("Invalid timeline references or duration");
  const completed = new Map<string, { start: number; finish: number }>(), visiting = new Set<string>();
  const visit = (id: string): { start: number; finish: number } => {
    const saved = completed.get(id); if (saved) return saved;
    if (visiting.has(id)) throw new Error("Timeline dependency cycle");
    visiting.add(id);
    const leg = legs.find(t => t.id === id)!;
    const start = leg.after === undefined ? s.startTime : visit(leg.after).finish;
    const result = { start, finish: start + leg.minutes };
    visiting.delete(id); completed.set(id, result); return result;
  };
  const schedule = legs.map(t => { const times = visit(t.id); return { id: t.id, label: t.label, ...times, startText: formatCompassClock(times.start), finishText: formatCompassClock(times.finish) }; });
  const finishTime = Math.max(...schedule.map(t => t.finish)), totalMinutes = finishTime - s.startTime, bufferMinutes = s.deadline - finishTime, latestStart = s.deadline - totalMinutes;
  return { schedule, finishTime, finishText: formatCompassClock(finishTime), totalMinutes, bufferMinutes, fits: bufferMinutes >= 0, latestStart, latestStartText: formatCompassClock(latestStart), startText: formatCompassClock(s.startTime), deadlineText: formatCompassClock(s.deadline) };
}
export const timelineStateSchema = rawSchema.superRefine((s, ctx) => {
  try { deriveTimeline(s); } catch { ctx.addIssue({ code: "custom", message: "Invalid timeline dependencies" }); }
});
export const TIMELINE_FOCUSES = ["finish_time", "buffer", "latest_start"] as const;
export function timelineAnswer(s: TimelineState, ask: string): string {
  const d = deriveTimeline(s);
  switch (ask) {
    case "finish_time": return d.finishText;
    case "buffer": return `${Math.abs(d.bufferMinutes)} ${Math.abs(d.bufferMinutes) === 1 ? "minute" : "minutes"} ${d.bufferMinutes < 0 ? "late" : "left"}`;
    case "latest_start": return d.latestStartText;
    default: throw new Error("Unknown timeline question");
  }
}
export function timelineClaim(s: TimelineState, c: CompassClaim): boolean { return timelineAnswer(s, c.type) === c.params.answer; }
function schema(family: CompassFamily) {
  return compassModelSchemaForKind("compass_plan_timeline", family, { state: timelineStateSchema, asks: [...TIMELINE_FOCUSES], focuses: [...TIMELINE_FOCUSES], claims: [...TIMELINE_FOCUSES], derive: deriveTimeline, answer: timelineAnswer, claim: timelineClaim, applyValid: s => timelineStateSchema.safeParse(s).success });
}
export const timelineModelSchema = z.union([schema("COM-E05"), schema("COM-E07"), schema("COM-E10"), schema("COM-E11"), schema("COM-L08"), schema("COM-L12")]);
const scenes = [
  { id: "homework-evening", family: "COM-E05", title: "Pretend homework afternoon", labels: ["Read the task", "Draw an idea", "Tell the idea", "Draft the response", "Check the directions", "Save the work"] },
  { id: "library-time", family: "COM-E05", title: "Library activity time", labels: ["Choose a story", "Read together", "Talk about the story", "Write a response", "Check the book list", "Pack the borrowed books"] },
  { id: "poster-plan", family: "COM-E07", title: "Club poster plan", labels: ["Choose the message", "Draw the poster", "Show the poster", "Check the wording", "Ask for club feedback", "Revise the layout"] },
  { id: "garden-plan", family: "COM-E07", title: "Class garden model plan", labels: ["Choose a plant picture", "Draw a garden", "Explain the drawing", "Label the model", "Check the materials list", "Revise the shared plan"] },
  { id: "project-milestones", family: "COM-E10", title: "Story project milestones", labels: ["Choose a character", "Draw a scene", "Tell the story", "Draft the ending", "Review with a partner", "Prepare the final version"] },
  { id: "display-milestones", family: "COM-E10", title: "Class display milestones", labels: ["Choose a topic", "Make a picture", "Share the picture", "Draft a caption", "Request display feedback", "Revise for the display"] },
  { id: "study-break", family: "COM-E11", title: "Reading block with a break", labels: ["Choose a book", "Rest break", "Read together", "Note a question", "Discuss the question", "Save a reading bookmark"] },
  { id: "practice-break", family: "COM-E11", title: "Drawing block with a break", labels: ["Choose a drawing tool", "Rest pause", "Draw together", "Try another outline", "Compare the outlines", "Save a next-step note"] },
  { id: "bus-transfer", family: "COM-L08", title: "Fictional bus trip with support", labels: ["Ride to the town stop", "Wait for the transfer", "Ride to the library", "Walk with agreed support", "Pause at the meeting point", "Check in with the group"] },
  { id: "train-delay", family: "COM-L08", title: "Fictional train trip with support", labels: ["Ride to the station", "Wait during the delay", "Ride to the museum stop", "Meet the agreed supporter", "Follow the access route", "Join the group at reception"] },
  { id: "pathway-visit", family: "COM-L12", title: "Explored option: fictional college visit", labels: ["Choose a visit picture", "List a question", "Share the question", "Explore a course option", "Discuss access with a supporter", "Record a learner-chosen next step"] },
  { id: "role-explore", family: "COM-L12", title: "Explored option: fictional studio visit", labels: ["Choose a role picture", "Draw a question", "Talk about the role", "Compare training options", "Discuss chosen support", "Record an option to explore later"] },
] as const;
export const TIMELINE_SCENARIOS = ["homework-evening", "library-time", "poster-plan", "garden-plan", "project-milestones", "display-milestones", "study-break", "practice-break", "bus-transfer", "train-delay", "pathway-visit", "role-explore"] as const;
function scene(scenario: string, band: CompassSpec["gradeBand"], variant: number): TimelineState {
  const row = scenes.find(s => s.id === scenario);
  if (!row) throw new Error("Unsupported timeline scenario");
  const count = { prek2: 3, "35": 4, "68": 5, "912": 6 }[band];
  if (!count) throw new Error("Unsupported timeline band");
  const unit = { prek2: 60, "35": 10, "68": 15, "912": 17 }[band], offset = variant % 2;
  const legs = row.labels.slice(0, count).map((label, i) => ({ id: `leg${i + 1}`, label, minutes: unit + (i === count - 1 ? offset * unit : 0), ...(i ? { after: `leg${i}` } : {}) }));
  const raw = { title: row.title, startTime: (band === "prek2" ? 8 : 15) * 60 + offset * 60, deadline: (band === "prek2" ? 12 : 18) * 60, tasks: row.family === "COM-E11" ? legs.filter((_, i) => i !== 1) : legs, ...(row.family === "COM-E11" ? { breaks: [legs[1]!] } : {}) };
  return { ...raw, derived: deriveTimeline(raw) };
}
const questions = {
  finish_time: "Start at the shown clock time. When does the last part finish? Include every wait and break.",
  buffer: "Compare the finish with the deadline. How much time is left, or how late is the plan?",
  latest_start: "Keep all the parts and their needs. What is the latest clock time this plan could begin and still meet its deadline?",
};
export function generateTimelineModel(spec: CompassSpec, segmentId: string, variant = 0): CompassModel<TimelineState> {
  const row = scenes.find(s => s.id === spec.scenario);
  if (!row || !TIMELINE_FOCUSES.includes(spec.focus as typeof TIMELINE_FOCUSES[number]) || !Number.isInteger(variant) || variant < 0) throw new Error("Unsupported timeline spec");
  const focus = spec.focus as typeof TIMELINE_FOCUSES[number], alternative = scenes.find(s => s.family === row.family && s.id !== row.id)!;
  const a = scene(row.id, spec.gradeBand, variant), b = scene(alternative.id, spec.gradeBand, variant + 1);
  const start = { ...a, startTime: a.startTime - 60 }; start.derived = deriveTimeline(start);
  const evidence = (s: TimelineState) => {
    const d = deriveTimeline(s);
    return `The linked parts take ${d.totalMinutes} minutes, including ${[...s.tasks, ...(s.breaks ?? [])][1]!.label.toLowerCase()}. From ${d.startText}, they finish at ${d.finishText}; the deadline is ${d.deadlineText}.`;
  };
  const task = (state: TimelineState, id: string): CompassTask<TimelineState> => {
    const d = state.derived, answer = timelineAnswer(state, focus), correct = compassChoicePosition(segmentId, id);
    const omitted = [...state.tasks, ...(state.breaks ?? [])][1]!.minutes;
    const wrong = focus === "buffer" ? [`${Math.abs(d.bufferMinutes) + omitted} minutes left`, `${Math.abs(d.bufferMinutes) + omitted + 10} minutes left`] : focus === "finish_time" ? [formatCompassClock(d.totalMinutes), formatCompassClock(d.finishTime - omitted)] : [formatCompassClock(d.latestStart + omitted), formatCompassClock(d.latestStart + omitted + 10)];
    const choices: CompassTask<TimelineState>["choices"] = wrong.map((label, i) => ({ label, misconception: focus === "finish_time" && !i ? "Duration is a clock time" : focus === "buffer" && d.bufferMinutes < 0 ? "A late finish still leaves time" : "Leave out a linked part", feedback: `In ${state.title.toLowerCase()}: ${focus === "finish_time" && !i ? "Duration is not a clock time." : "Do not skip or overlap linked parts."} ${evidence(state)}` }));
    choices.splice(correct, 0, { label: answer });
    return { id, prompt: questions[focus], state, ask: focus, choices, correct, hints: ["Follow each after arrow. Count waits and rest time too.", focus === "latest_start" ? "Work backward from the deadline, keeping every duration." : "Use the starting clock and the duration of each linked part."], right: `${evidence(state)} The answer is ${answer}.` };
  };
  const claim = { type: focus, params: { answer: timelineAnswer(b, focus) } };
  return timelineModelSchema.parse({ kind: "compass_plan_timeline", family: row.family, focus, construct: spec.gradeBand === "prek2" ? "Follow the plan from one clock time to the next." : "Account for linked tasks, waits and breaks when checking a deadline.",
    beats: [{ id: "earlier", state: start, caption: `Explore ${a.title.toLowerCase()}. ${evidence(start)}` }, { id: "shift", state: a, caption: `Move the start one hour later. ${evidence(a)}`, why: "Each after arrow makes one part wait for another to finish. Moving the start moves the finish; breaks and waits still take time." }], guided: task(a, "guided"),
    misconception: { id: "check", prompt: `A planner predicts “${claim.params.answer}” for this question. Does the shown timeline support that?`, state: a, claim, claimHolds: timelineClaim(a, claim), feedbackYes: `Use the actual clocks in ${a.title.toLowerCase()}. ${evidence(a)}`, feedbackNo: `That prediction uses a different plan. In ${a.title.toLowerCase()}, ${evidence(a)}`, reteach: [{ id: "trace", state: start, caption: "Trace the after arrows. Add each duration to the preceding finish, including every rest or wait." }, { id: "check-clock", state: a, caption: evidence(a), why: "A negative buffer means the plan ends after the deadline. It is a reason to revise the plan, not to rush." }], fresh: task(b, "fresh") },
    apply: { prompt: "Choose a fictional plan to revise. Change a start, add support, or explore another option. Both are possible starting plans, not required outcomes.", options: [{ id: "one", label: a.title, state: a }, { id: "two", label: b.title, state: b }], reflectionStems: ["I would allow time for…", "If this does not fit, I could change…"] }, themes: [{ variant: "plain", label: "Fictional plans", nouns: {} }],
  });
}
