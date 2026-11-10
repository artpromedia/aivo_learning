import { z } from "zod";
import { compassChoicePosition, compassModelSchemaForKind, type CompassClaim, type CompassFamily, type CompassModel, type CompassSpec, type CompassTask } from "./compass-schema.js";

const legSchema = z.object({ id: z.string().min(1), label: z.string().min(1).max(80), minutes: z.number().int().min(1).max(720), after: z.string().min(1).optional() }).strict();
const factsSchema = z.object({ schedule: z.array(z.object({ id: z.string(), label: z.string(), start: z.number().int(), finish: z.number().int(), startText: z.string(), finishText: z.string() }).strict()), finishTime: z.number().int(), finishText: z.string(), totalMinutes: z.number().int(), bufferMinutes: z.number().int(), fits: z.boolean(), latestStart: z.number().int(), latestStartText: z.string(), startText: z.string(), deadlineText: z.string() }).strict();
const rawSchema = z.object({ title: z.string().min(1).max(80), startTime: z.number().int().min(0).max(1439), deadline: z.number().int().min(0).max(1439), tasks: z.array(legSchema).min(1).max(12), breaks: z.array(legSchema).max(6).optional(), derived: factsSchema }).strict();
export type TimelineState = z.infer<typeof rawSchema>;
export function formatCompassClock(minutes: number): string {
  if (!Number.isInteger(minutes)) throw new Error("Clock requires integer minutes");
  const day = Math.floor(minutes / 1440), within = ((minutes % 1440) + 1440) % 1440;
  const hour = Math.floor(within / 60);
  const clock = `${hour % 12 || 12}:${String(within % 60).padStart(2, "0")} ${hour < 12 ? "a.m." : "p.m."}`;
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
  { id: "homework-evening", family: "COM-E05", person: "Nia", title: "Nia plans her homework afternoon", plan: "Start homework before the afternoon snack", labels: ["Read the task", "Draw an idea", "Tell the idea", "Draft the response", "Check the directions", "Save the work"] },
  { id: "library-time", family: "COM-E05", person: "Ella", title: "Ella reads at the library", plan: "Leave a reading block after lunch", labels: ["Choose a story", "Read together", "Talk about the story", "Write a response", "Check the book list", "Pack the borrowed books"] },
  { id: "poster-plan", family: "COM-E07", person: "Kai", title: "Kai makes a club poster", plan: "Start the poster before the club meeting", labels: ["Choose the message", "Draw the poster", "Show the poster", "Check the wording", "Ask for club feedback", "Revise the layout"] },
  { id: "garden-plan", family: "COM-E07", person: "Ada", title: "Ada draws a class garden", plan: "Leave a garden drawing block after lunch", labels: ["Choose a plant picture", "Draw a garden", "Explain the drawing", "Label the model", "Check the materials list", "Revise the shared plan"] },
  { id: "project-milestones", family: "COM-E10", person: "Max", title: "Max plans a story project", plan: "Plan story stages backward from sharing time", labels: ["Choose a character", "Draw a scene", "Tell the story", "Draft the ending", "Review with a partner", "Prepare the final version"] },
  { id: "display-milestones", family: "COM-E10", person: "Rae", title: "Rae plans a class display", plan: "Leave time to review the display before sharing", labels: ["Choose a topic", "Make a picture", "Share the picture", "Draft a caption", "Request display feedback", "Revise for the display"] },
  { id: "study-break", family: "COM-E11", person: "Luca", title: "Luca reads and takes a break", plan: "Keep a rest break in the reading plan", labels: ["Choose a book", "Rest break", "Read together", "Note a question", "Discuss the question", "Save a reading note"] },
  { id: "practice-break", family: "COM-E11", person: "Tess", title: "Tess draws and takes a break", plan: "Leave a rest pause between drawing tasks", labels: ["Choose a drawing tool", "Rest pause", "Draw together", "Try another outline", "Compare the outlines", "Save a next-step note"] },
  { id: "bus-transfer", family: "COM-L08", person: "Leo", title: "Leo's bus trip to the library", plan: "Take an earlier bus and keep the transfer wait", labels: ["Ride to the town stop", "Wait for the transfer", "Ride to the library", "Walk with Mom to the door", "Pause at the meeting point", "Check in with the group"] },
  { id: "train-delay", family: "COM-L08", person: "Aria", title: "Aria's train trip to the museum", plan: "Plan extra time for a train delay", labels: ["Ride to the station", "Wait during the delay", "Ride to the museum stop", "Meet the agreed supporter", "Follow the access route", "Join the group at reception"] },
  { id: "pathway-visit", family: "COM-L12", person: "Alex", title: "Alex explores a college visit", plan: "Explore a college visit with chosen support", labels: ["Choose a visit picture", "List a question", "Share the question", "Explore a course option", "Discuss access with a supporter", "Record a learner-chosen next step"] },
  { id: "role-explore", family: "COM-L12", person: "Jo", title: "Jo explores a studio visit", plan: "Explore a studio visit and keep other paths open", labels: ["Choose a role picture", "Draw a question", "Talk about the role", "Compare training options", "Discuss chosen support", "Record an option to explore later"] },
  {"id":"club-plan","family":"COM-E05","person":"Omar","title":"Omar plans a club drawing session","plan":"Leave time for materials before sharing drawings","labels":["Choose paper","Set out pencils","Draw together","Write a caption","Ask for feedback","Save the club display"]},
  {"id":"baking-clock","family":"COM-E07","person":"Mina","title":"Mina times a pretend baking session","plan":"Count preparation and waiting time with a chosen helper","labels":["Read the picture recipe","Mix with a helper","Wait for the pretend oven","Cool with the helper","Check the serving plan","Put away the recipe"]},
  {"id":"reading-goal","family":"COM-E10","person":"Ben","title":"Ben plans a reading club goal","plan":"Work backward from a learner-chosen sharing time","labels":["Choose a book picture","Read a short part","Share one idea","Record a question","Review the chosen goal","Save a next-step plan"]},
  {"id":"puzzle-break","family":"COM-E11","person":"Zoe","title":"Zoe pauses and returns to a puzzle","plan":"Keep a rest pause and a clear place to return","labels":["Choose a puzzle","Rest pause","Find the saved piece","Try a new section","Check the return cue","Save the next piece"]},
  {"id":"museum-shuttle","family":"COM-L08","person":"Eli","title":"Eli plans a pretend shuttle trip","plan":"Keep the shuttle wait and meet a chosen helper","labels":["Meet the agreed helper","Wait for the shuttle","Ride to the museum","Check the entrance together","Pause at the meeting spot","Join the booked group"]},
  {"id":"work-visit","family":"COM-L12","person":"Noor","title":"Noor explores a workplace visit","plan":"Plan a visit to explore a role without choosing a career outcome","labels":["Choose a role picture","Draw a question","Share the question","Visit the pretend work area","Discuss chosen access supports","Record an option to explore"]},
  {"id":"application-schedule","family":"COM-L12","person":"Leo","title":"Leo plans time for a course application","plan":"Schedule small application steps while keeping other paths open","labels":["Choose a course picture","Ask a general question","Save a question card","Draft a practice response","Review with chosen support","Record a learner-chosen next step"]},
] as const;
export const TIMELINE_SCENARIOS = ["homework-evening", "library-time", "poster-plan", "garden-plan", "project-milestones", "display-milestones", "study-break", "practice-break", "bus-transfer", "train-delay", "pathway-visit", "role-explore", "club-plan", "baking-clock", "reading-goal", "puzzle-break", "museum-shuttle", "work-visit", "application-schedule"] as const;
function scene(scenario: string, band: CompassSpec["gradeBand"], variant: number): TimelineState {
  const row = scenes.find(s => s.id === scenario);
  if (!row) throw new Error("Unsupported timeline scenario");
  const count = { prek2: 3, "35": 4, "68": 5, "912": 6 }[band];
  if (!count) throw new Error("Unsupported timeline band");
  const durations: Record<string, number[]> = {
    "homework-evening": [5, 12, 8, 20, 7, 3], "library-time": [6, 18, 9, 15, 4, 5],
    "poster-plan": [8, 25, 6, 10, 12, 15], "garden-plan": [7, 22, 8, 12, 6, 14],
    "project-milestones": [10, 18, 12, 25, 15, 8], "display-milestones": [9, 24, 7, 14, 11, 16],
    "study-break": [5, 10, 20, 7, 12, 3], "practice-break": [4, 8, 18, 12, 6, 5],
    "bus-transfer": [22, 8, 14, 6, 5, 3], "train-delay": [18, 12, 25, 5, 8, 4],
    "pathway-visit": [8, 12, 6, 25, 20, 10], "role-explore": [7, 15, 10, 22, 18, 8],
    "club-plan": [5, 7, 18, 9, 6, 4], "baking-clock": [5, 12, 18, 15, 6, 4],
    "reading-goal": [5, 18, 7, 9, 12, 4], "puzzle-break": [4, 8, 16, 12, 6, 5],
    "museum-shuttle": [6, 10, 18, 7, 5, 4], "work-visit": [6, 8, 5, 22, 12, 7],
    "application-schedule": [5, 8, 4, 18, 12, 6],
  };
  const offset = variant % 2;
  const legs = row.labels.slice(0, count).map((label, i) => ({ id: `leg${i + 1}`, label, minutes: (band === "prek2" ? (i === 1 ? 60 : 120) : durations[row.id]![i]!) + (i === count - 1 ? offset * (band === "prek2" ? 60 : 7) : 0), ...(i ? { after: `leg${i}` } : {}) }));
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
  const young = spec.gradeBand === "prek2";
  const ordered = (s: TimelineState) => [...s.tasks, ...(s.breaks ?? [])].sort((x, y) => s.derived.schedule.find(t => t.id === x.id)!.start - s.derived.schedule.find(t => t.id === y.id)!.start);
  const parts = ordered(a);
  const changed = (state: TimelineState, extra: number): TimelineState => {
    const copy = structuredClone(state), last = ordered(copy).at(-1)!;
    last.minutes += extra;
    return { ...copy, derived: deriveTimeline(copy) };
  };
  const beats = parts.map((part, i) => {
    const included = parts.slice(0, i + 1);
    const raw = { ...a, tasks: included.filter(t => !a.breaks?.some(b => b.id === t.id)), ...(a.breaks ? { breaks: included.filter(t => a.breaks!.some(b => b.id === t.id)) } : {}) };
    const state = { ...raw, derived: deriveTimeline(raw) }, slot = state.derived.schedule.find(t => t.id === part.id)!;
    const compare = i === parts.length - 1 ? ` Finish: ${state.derived.finishText} Due: ${state.derived.deadlineText} ${timelineAnswer(state, "buffer")}.` : "";
    return { id: `place-${i}`, state, caption: `${row.person} adds “${part.label}”: ${slot.startText} + ${part.minutes} minutes = ${slot.finishText}${compare}`, ...(i === 1 ? { why: `“${part.label}” takes ${part.minutes} minutes after “${parts[0]!.label}”. ${row.person} must leave that time on the clock before the next part can start.` } : {}) };
  });
  const increment = young ? 60 : 11;
  let extra = increment, guided = changed(a, extra);
  while (beats.some(beat => beat.caption.includes(timelineAnswer(guided, focus)))) { extra += increment; guided = changed(a, extra); }
  let fresh = changed(b, increment);
  for (let delay = increment * 2; timelineAnswer(fresh, focus) === timelineAnswer(guided, focus); delay += increment) fresh = changed(b, delay);
  const evidence = (s: TimelineState) => {
    const d = deriveTimeline(s);
    return `${s.title}. Start: ${d.startText} All parts take ${d.totalMinutes} minutes. Finish: ${d.finishText} Due: ${d.deadlineText}`;
  };
  const bufferText = (minutes: number) => `${Math.abs(minutes)} ${Math.abs(minutes) === 1 ? "minute" : "minutes"} ${minutes < 0 ? "late" : "left"}`;
  const mistakes = (state: TimelineState) => {
    const d = state.derived, omitted = ordered(state)[1]!;
    const withoutPart = focus === "buffer" ? bufferText(d.bufferMinutes + omitted.minutes) : formatCompassClock((focus === "finish_time" ? d.finishTime - omitted.minutes : d.latestStart + omitted.minutes));
    const other = focus === "buffer" ? bufferText(d.bufferMinutes + 120) : focus === "finish_time" ? formatCompassClock(d.totalMinutes) : d.deadlineText;
    return [
      { label: withoutPart, misconception: "Leave out a planned part", feedback: `For “${state.title}”: this leaves out “${omitted.label}”, ${/^(8|11|18|8\d)$/.test(String(omitted.minutes)) ? "an" : "a"} ${omitted.minutes}-minute part. Put that time back and check the clock again.` },
      { label: other, misconception: focus === "buffer" ? "Use an old start time" : focus === "finish_time" ? "Read elapsed minutes as a clock" : "Start at the deadline",
        feedback: `For “${state.title}”: ${focus === "buffer" ? "this uses a start two hours earlier than the plan shows. Use the current start and keep every part." : focus === "finish_time" ? "this reads the total minutes as time since midnight. Add the minutes to the plan’s starting clock instead." : "this begins when the work is due. Allow time for all the parts before that deadline."}` },
    ];
  };
  const task = (state: TimelineState, id: string): CompassTask<TimelineState> => {
    const answer = timelineAnswer(state, focus), correct = compassChoicePosition(segmentId, id);
    const choices: CompassTask<TimelineState>["choices"] = mistakes(state);
    choices.splice(correct, 0, { label: answer });
    return { id, prompt: young ? ({ finish_time: "Follow the clock. When does the plan end?", buffer: "Look at the end and the due time. How much time is left? Is the plan late?", latest_start: "When can we start and still be done on time?" }[focus]) : questions[focus], state, ask: focus, choices, correct, hints: young ? ["Count each part.", "Keep the rest and wait time too."] : ["Follow each after arrow. Count waits and rest time too.", focus === "latest_start" ? "Work backward from the deadline, keeping every duration." : "Use the starting clock and the duration of each linked part."], right: `${evidence(state)} The answer is ${answer}.` };
  };
  const claim = { type: focus, params: { answer: mistakes(a)[0]!.label } };
  const explanation = `“${parts[1]!.label}” takes ${parts[1]!.minutes} minutes. ${row.person} left it out. Keep it between “${parts[0]!.label}” and “${parts[2]!.label}”, then check the clock again.`;
  return timelineModelSchema.parse({ kind: "compass_plan_timeline", family: row.family, focus, construct: spec.gradeBand === "prek2" ? "Follow the plan from one clock time to the next." : "Account for linked tasks, waits and breaks when checking a deadline.",
    beats, guided: task(guided, "guided"),
    misconception: { id: "check", prompt: `${row.person} skips “${parts[1]!.label}” in the sum and says ${focus === "buffer" ? "there will be" : focus === "finish_time" ? "the finish will be" : "the latest start will be"} ${claim.params.answer}. Does that count the whole plan?`, state: a, claim, claimHolds: timelineClaim(a, claim), feedbackYes: `Check the missing part. ${explanation}`, feedbackNo: explanation, reteach: [
      { id: "sum", state: a, caption: `Try a minutes list for ${row.person}: ${parts.map(p => p.minutes).join(" + ")} = ${a.derived.totalMinutes} minutes. Include “${parts[1]!.label}”.` },
      { id: "add-start", state: a, caption: `Now add the whole ${a.derived.totalMinutes}-minute block to ${a.derived.startText} It ends at ${a.derived.finishText}`, why: `The ${parts[1]!.minutes} minutes for “${parts[1]!.label}” belong inside the total, even though they are not the main activity.` },
      { id: "compare", state: a, caption: `Compare ${row.person}'s finish, ${a.derived.finishText} with the due time, ${a.derived.deadlineText} There are ${timelineAnswer(a, "buffer")}.` },
    ], fresh: task(fresh, "fresh") },
    apply: { prompt: young ? "This is a pretend plan. Make your own. Pick an idea. What time would you start?" : row.family === "COM-L12" ? "Explore a visit you might choose, or choose neither. Pick an idea to change and include the support you want. No pathway is the required outcome." : "Make your own pretend afternoon or journey plan. Pick an idea to change. Keep time for waits and breaks; choose any support you want.", options: [{ id: "one", label: row.plan, state: a }, { id: "two", label: alternative.plan, state: b }], reflectionStems: young ? ["I will leave time for…", "I can ask for help with…"] : ["One part I must leave time for is…", "My backup plan if we finish late is…"] }, themes: [{ variant: "plain", label: "Pretend plans", nouns: {} }],
  });
}
