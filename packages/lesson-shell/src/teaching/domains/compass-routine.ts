import { z } from "zod";
import { compassChoicePosition, compassModelSchemaForKind, type CompassClaim, type CompassFamily, type CompassModel, type CompassSpec, type CompassTask } from "./compass-schema.js";

const stepSchema = z.object({ id: z.string().min(1), label: z.string().min(1).max(80), needs: z.array(z.string().min(1)) }).strict();
const factsSchema = z.object({ validOrder: z.array(z.string()), firstStep: z.string(), nextStep: z.string(), blockedSteps: z.array(z.string()), orderValid: z.boolean() }).strict();
const rawSchema = z.object({ title: z.string().min(1).max(80), steps: z.array(stepSchema).min(1).max(12), done: z.array(z.string()), proposedOrder: z.array(z.string()), derived: factsSchema }).strict();
export type RoutineState = z.infer<typeof rawSchema>;
export function deriveRoutine(s: Omit<RoutineState, "derived"> | RoutineState): RoutineState["derived"] {
  const ids = s.steps.map(p => p.id), labels = s.steps.map(p => p.label);
  if (!ids.length || new Set(ids).size !== ids.length || new Set(labels).size !== labels.length || new Set(s.done).size !== s.done.length || s.done.some(id => !ids.includes(id)) || s.steps.some(p => new Set(p.needs).size !== p.needs.length || p.needs.some(id => !ids.includes(id) || id === p.id))) throw new Error("Invalid routine references");
  const order: string[] = [];
  while (order.length < ids.length) {
    const step = s.steps.find(p => !order.includes(p.id) && p.needs.every(id => order.includes(id)));
    if (!step) throw new Error("Routine has a dependency cycle");
    order.push(step.id);
  }
  if (s.steps.some(p => s.done.includes(p.id) && p.needs.some(id => !s.done.includes(id)))) throw new Error("Bookmark skips a prerequisite");
  const label = (id: string) => s.steps.find(p => p.id === id)!.label;
  const next = s.steps.find(p => !s.done.includes(p.id) && p.needs.every(id => s.done.includes(id)));
  const orderValid = s.proposedOrder.length === ids.length && new Set(s.proposedOrder).size === ids.length && s.proposedOrder.every((id, i) => ids.includes(id) && s.steps.find(p => p.id === id)!.needs.every(n => s.proposedOrder.indexOf(n) >= 0 && s.proposedOrder.indexOf(n) < i));
  return { validOrder: order.map(label), firstStep: label(order[0]!), nextStep: next?.label ?? "All steps done", blockedSteps: s.steps.filter(p => !s.done.includes(p.id) && p.needs.some(id => !s.done.includes(id))).map(p => p.label), orderValid };
}
export const routineStateSchema = rawSchema.superRefine((s, ctx) => {
  try { deriveRoutine(s); } catch { ctx.addIssue({ code: "custom", message: "Invalid routine dependencies or bookmark" }); }
});
export const ROUTINE_FOCUSES = ["first_step", "next_after_pause", "blocked_step"] as const;
export function routineAnswer(s: RoutineState, ask: string): string {
  const d = deriveRoutine(s);
  switch (ask) {
    case "first_step": return d.firstStep;
    case "next_after_pause": return d.nextStep;
    case "blocked_step": return d.blockedSteps[0] ?? "No steps blocked";
    default: throw new Error("Unknown routine question");
  }
}
export function routineClaim(s: RoutineState, c: CompassClaim): boolean { return routineAnswer(s, c.type) === c.params.answer; }
function schema(family: CompassFamily) {
  return compassModelSchemaForKind("compass_routine_sequence", family, { state: routineStateSchema, asks: [...ROUTINE_FOCUSES], focuses: [...ROUTINE_FOCUSES], claims: [...ROUTINE_FOCUSES], derive: deriveRoutine, answer: routineAnswer, claim: routineClaim, applyValid: s => routineStateSchema.safeParse(s).success });
}
export const routineModelSchema = z.union([schema("COM-E01"), schema("COM-E02"), schema("COM-L01"), schema("COM-L02")]);

const scenes = [
  { id: "art-start", family: "COM-E01", title: "Paper art start", steps: ["Find paper", "Choose a shape", "Draw the shape", "Cut with chosen support", "Arrange the pieces", "Review the design"] },
  { id: "research-start", family: "COM-E01", title: "Animal poster start", steps: ["Choose an animal", "Find a picture", "Name the animal", "Read a source with support", "Note the source", "Draft a question to explore"] },
  { id: "bag-bookmark", family: "COM-E02", title: "Bag packing bookmark", steps: ["Read the picture list", "Find the book", "Put the book in the bag", "Add the folder", "Check tomorrow’s materials", "Save a packing bookmark"] },
  { id: "game-bookmark", family: "COM-E02", title: "Board game bookmark", steps: ["Open the game box", "Find the pieces", "Set out the board", "Read the setup card", "Place the starting pieces", "Record the paused turn"] },
  { id: "school-ready", family: "COM-L01", title: "School morning plan", steps: ["Check the weather picture", "Choose a coat", "Put on the coat", "Pack the lunch bag", "Check the departure note", "Confirm the agreed support plan"] },
  { id: "room-ready", family: "COM-L01", title: "Reading corner plan", steps: ["Choose a reading spot", "Clear a space", "Bring a book", "Set out a reading light", "Put supplies within reach", "Check the shared room agreement"] },
  { id: "handwash", family: "COM-L02", title: "Handwashing picture plan", steps: ["Wet hands", "Add soap", "Rub soapy hands", "Rinse hands", "Dry hands", "Check the sink area"] },
  { id: "sandwich", family: "COM-L02", title: "Pretend sandwich plan", steps: ["Wash hands before food", "Set out bread", "Add the chosen filling", "Close the sandwich", "Put it in a container", "Check the food storage note"] },
] as const;
export const ROUTINE_SCENARIOS = ["art-start", "research-start", "bag-bookmark", "game-bookmark", "school-ready", "room-ready", "handwash", "sandwich"] as const;
function scene(scenario: string, band: CompassSpec["gradeBand"], variant: number): RoutineState {
  const row = scenes.find(s => s.id === scenario);
  if (!row) throw new Error("Unsupported routine scenario");
  const count = { prek2: 3, "35": 4, "68": 5, "912": 6 }[band];
  if (!count) throw new Error("Unsupported routine band");
  const chain = row.steps.slice(0, count).map((label, i) => ({ id: `step${i + 1}`, label, needs: i ? [`step${i}`] : [] }));
  const steps = variant % 2 ? [...chain].reverse() : [chain.at(-1)!, ...chain.slice(0, -1)];
  const raw = { title: row.title, steps, done: [chain[0]!.id], proposedOrder: steps.map(p => p.id) };
  return { ...raw, derived: deriveRoutine(raw) };
}
const questions = {
  first_step: "Look at what each step needs. Which step can begin before anything is done?",
  next_after_pause: "The bookmark shows what is done. Which step can come next?",
  blocked_step: "Use the bookmark and the needs arrows. Which step is still waiting for something else?",
};
export function generateRoutineModel(spec: CompassSpec, segmentId: string, variant = 0): CompassModel<RoutineState> {
  const row = scenes.find(s => s.id === spec.scenario);
  if (!row || !ROUTINE_FOCUSES.includes(spec.focus as typeof ROUTINE_FOCUSES[number]) || !Number.isInteger(variant) || variant < 0) throw new Error("Unsupported routine spec");
  const focus = spec.focus as typeof ROUTINE_FOCUSES[number];
  const alternatives = scenes.filter(s => s.family === row.family && s.id !== row.id);
  const a = scene(row.id, spec.gradeBand, variant), b = scene(alternatives[0]!.id, spec.gradeBand, variant + 1);
  const start = { ...a, done: [] as string[] }; start.derived = deriveRoutine(start);
  const evidence = (s: RoutineState) => {
    const d = deriveRoutine(s);
    if (focus === "first_step") return `${d.firstStep} needs no earlier step. The list position is not a needs arrow.`;
    if (focus === "next_after_pause") return `${s.steps.find(p => p.id === s.done[0])!.label} is already done. Continue with ${d.nextStep}, rather than restarting or skipping ahead.`;
    const blocked = s.steps.find(p => p.label === d.blockedSteps[0])!;
    return `${blocked.label} still needs ${blocked.needs.map(id => s.steps.find(p => p.id === id)!.label).join(" and ")}. A small step still counts.`;
  };
  const task = (state: RoutineState, id: string): CompassTask<RoutineState> => {
    const answer = routineAnswer(state, focus), correct = compassChoicePosition(segmentId, id);
    const wrong = focus === "blocked_step" ? state.steps.filter(p => !state.derived.blockedSteps.includes(p.label)).map(p => p.label).slice(0, 2) : focus === "next_after_pause" ? [state.steps.find(p => p.id === state.done[0])!.label, state.derived.blockedSteps[0]!] : state.steps.map(p => p.label).filter(l => l !== answer).slice(0, 2);
    const choices: CompassTask<RoutineState>["choices"] = wrong.map((label, i) => ({ label, misconception: focus === "first_step" ? "List position is the starting point" : focus === "next_after_pause" ? (i ? "Skip a needed step" : "Restart after a pause") : "Small prerequisites do not matter", feedback: `In ${state.title.toLowerCase()}, ${evidence(state)} That rules out “${label}”.` }));
    choices.splice(correct, 0, { label: answer });
    return { id, prompt: questions[focus], state, ask: focus, choices, correct, hints: ["Read the needs arrows, not just the list order.", "Keep the done marks. Check which needs are still waiting."], right: `In ${state.title.toLowerCase()}, ${evidence(state)}` };
  };
  const claim = { type: focus, params: { answer: a.steps.find(p => p.label !== routineAnswer(a, focus))!.label } };
  return routineModelSchema.parse({ kind: "compass_routine_sequence", family: row.family, focus, construct: spec.gradeBand === "prek2" ? "Use a picture plan. Find what comes next." : "Use prerequisites and a bookmark to explain a workable sequence.",
    beats: [{ id: "read", state: start, caption: `Explore ${a.title.toLowerCase()}. Nothing is done yet. The arrows say what must happen first.` }, { id: "bookmark", state: a, caption: `Mark ${a.derived.firstStep} done. ${evidence(a)}`, why: "A needs arrow tells us what must happen earlier. A bookmark saves what is already done, even after a pause." }],
    guided: task(a, "guided"), misconception: { id: "check", prompt: `A planner says “${claim.params.answer}” fits this question. Do the needs arrows and bookmark support that?`, state: a, claim, claimHolds: routineClaim(a, claim), feedbackYes: `Check ${a.title.toLowerCase()}: ${evidence(a)}`, feedbackNo: `The suggestion misses a need or bookmark in ${a.title.toLowerCase()}. ${evidence(a)}`, reteach: [{ id: "trace", state: start, caption: "Trace the needs arrows before marking anything done." }, { id: "resume", state: a, caption: evidence(a), why: "Keep completed steps marked. Check every remaining need before continuing." }], fresh: task(b, "fresh") },
    apply: { prompt: "Choose a pretend plan to change. You may add support, pause, or choose another activity. Explain one needs arrow; both plans are starting ideas.", options: [{ id: "one", label: a.title, state: a }, { id: "two", label: b.title, state: b }], reflectionStems: ["Before this step, I need…", "If I pause, my bookmark will show…"] }, themes: [{ variant: "plain", label: "Everyday plans", nouns: {} }],
  });
}
