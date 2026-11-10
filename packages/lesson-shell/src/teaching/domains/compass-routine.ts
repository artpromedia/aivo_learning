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
  { id: "art-start", family: "COM-E01", person: "Ava", title: "Ava makes paper art", plan: "Set out paper and tools together", steps: ["Find paper", "Choose a shape", "Draw the shape", "Cut with chosen support", "Arrange the pieces", "Review the design"] },
  { id: "research-start", family: "COM-E01", person: "Noah", title: "Noah starts an animal poster", plan: "Choose an animal picture before drawing", steps: ["Choose an animal", "Find a picture", "Name the animal", "Read a source with support", "Note the source", "Draft a question to explore"] },
  { id: "bag-bookmark", family: "COM-E02", person: "Mia", title: "Mia packs her school bag", plan: "Pack the school bag the night before", steps: ["Read the picture list", "Find the book", "Put the book in the bag", "Add the folder", "Check tomorrow’s materials", "Leave a note showing where to continue"] },
  { id: "game-bookmark", family: "COM-E02", person: "Sam", title: "Sam sets up a board game", plan: "Put a game setup picture beside the box", steps: ["Open the game box", "Find the pieces", "Set out the board", "Read the setup card", "Place the starting pieces", "Record the paused turn"] },
  { id: "school-ready", family: "COM-L01", person: "Zoe", title: "Zoe gets ready for school", plan: "Put a weather picture list by the door", steps: ["Check the weather picture", "Choose a coat", "Put on the coat", "Pack the lunch bag", "Check the departure note", "Confirm the agreed support plan"] },
  { id: "room-ready", family: "COM-L01", person: "Ben", title: "Ben sets up a reading corner", plan: "Keep a book basket beside the reading spot", steps: ["Choose a reading spot", "Clear a space", "Bring a book", "Set out a reading light", "Put supplies within reach", "Check the shared room agreement"] },
  { id: "handwash", family: "COM-L02", person: "Ivy", title: "Ivy washes her hands", plan: "Put a handwashing picture card by the sink", steps: ["Wet hands", "Add soap", "Rub soapy hands", "Rinse hands", "Dry hands", "Check the sink area"] },
  { id: "sandwich", family: "COM-L02", person: "Omar", title: "Omar plans a sandwich", plan: "Plan a sandwich with a chosen helper", steps: ["Wash hands before food", "Set out bread", "Add the chosen filling", "Close the sandwich", "Put it in a container", "Check the food storage note"] },
  {"id":"desk-start","family":"COM-E01","person":"Lina","title":"Lina starts a picture journal","plan":"Put a small journal kit within reach","steps":["Choose a page","Find a pencil","Draw one idea","Add a short note","Check the next small step","Save a return cue"]},
  {"id":"recipe-memory","family":"COM-E02","person":"Owen","title":"Owen remembers a pretend picnic list","plan":"Use a picture list to keep a place after a pause","steps":["Read the picnic list","Find the cup card","Put the cup card in the basket","Find the plate card","Check the saved list position","Mark where to continue"]},
  {"id":"coat-routine","family":"COM-L01","person":"Imani","title":"Imani gets ready for a rainy morning","plan":"Keep a clothing picture strip beside the door","steps":["Look at the rain picture","Choose a raincoat","Put on the raincoat","Find the dry socks","Check the fastening","Confirm the agreed departure plan"]},
  {"id":"fruit-snack","family":"COM-L02","person":"Luis","title":"Luis prepares a fruit snack with Dad","plan":"Use fruit picture steps with a chosen helper","steps":["Wash hands before the snack","Ask Dad to wash the fruit","Place the fruit in a bowl","Set out a spoon","Cover the spare fruit with Dad","Check the storage picture together"]},
  { id: "meal-storage", family: "COM-L02", person: "Maya", title: "Maya labels pretend meal boxes", plan: "Use portion cards and storage labels with a chosen helper", steps: ["Read the portion picture", "Choose a pretend meal box", "Add the matching meal card", "Ask a helper to check the storage picture", "Mark the practice date box", "Compare the practice record before using a portion"] },
] as const;
export const ROUTINE_SCENARIOS = ["art-start", "research-start", "bag-bookmark", "game-bookmark", "school-ready", "room-ready", "handwash", "sandwich", "desk-start", "recipe-memory", "coat-routine", "fruit-snack", "meal-storage"] as const;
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
  next_after_pause: "We stopped here. The marks show what is done. Which step can come next?",
  blocked_step: "Look at the done marks. Which step is still waiting for something else?",
};
export function generateRoutineModel(spec: CompassSpec, segmentId: string, variant = 0): CompassModel<RoutineState> {
  const row = scenes.find(s => s.id === spec.scenario);
  if (!row || !ROUTINE_FOCUSES.includes(spec.focus as typeof ROUTINE_FOCUSES[number]) || !Number.isInteger(variant) || variant < 0) throw new Error("Unsupported routine spec");
  const focus = spec.focus as typeof ROUTINE_FOCUSES[number];
  const alternative = scenes.find(s => s.family === row.family && s.id !== row.id)!;
  const a = scene(row.id, spec.gradeBand, variant), b = scene(alternative.id, spec.gradeBand, variant + 1);
  const young = spec.gradeBand === "prek2";
  const changed = (state: RoutineState, person: string): RoutineState => {
    const copy = structuredClone(state), first = copy.steps.find(p => p.label === copy.derived.firstStep)!;
    const added = { id: "new-card", label: `${focus === "blocked_step" ? "Put away" : "Read"} ${person}'s new card`, needs: focus === "first_step" ? [] : [focus === "blocked_step" ? copy.steps.find(p => p.label === copy.derived.validOrder.at(-1))!.id : first.id] };
    if (focus === "first_step") { first.needs = [added.id]; copy.done = []; }
    if (focus === "next_after_pause") copy.steps.find(p => p.label === copy.derived.nextStep)!.needs = [added.id];
    if (focus === "blocked_step") { copy.steps.unshift(added); copy.proposedOrder.unshift(added.id); }
    else { copy.steps.push(added); copy.proposedOrder.push(added.id); }
    return { ...copy, derived: deriveRoutine(copy) };
  };
  const guided = changed(a, row.person), fresh = changed(b, alternative.person);
  const chain = [...a.steps].sort((x, y) => a.derived.validOrder.indexOf(x.label) - a.derived.validOrder.indexOf(y.label));
  const beats = chain.map((step, i) => {
    const raw = { ...a, done: chain.slice(0, i).map(p => p.id) }, state = { ...raw, derived: deriveRoutine(raw) };
    const previous = chain[i - 1], next = chain[i + 1];
    const caption = previous
      ? `Mark “${previous.label}” done. “${step.label}” needed that step, so it is ready now.${next ? ` “${next.label}” still waits for “${step.label}”.` : " No later step is waiting."}`
      : `${row.person} reads the needs arrows. “${step.label}” needs no earlier step. “${next!.label}” must wait for it. Nothing is done yet.`;
    return { id: `work-${i}`, state, caption, ...(i === 1 ? { why: `“${step.label}” needs “${previous!.label}” first. The done mark shows that need is met. List position alone cannot tell ${row.person} what is ready.` } : {}) };
  });
  const task = (state: RoutineState, id: string): CompassTask<RoutineState> => {
    const answer = routineAnswer(state, focus), correct = compassChoicePosition(segmentId, id);
    const wrong = focus === "blocked_step" ? state.steps.filter(p => !state.derived.blockedSteps.includes(p.label)).map(p => p.label).slice(0, 2) : focus === "next_after_pause" ? [state.steps.find(p => p.id === state.done[0])!.label, state.derived.blockedSteps[0]!] : state.steps.map(p => p.label).filter(l => l !== answer).slice(0, 2);
    const choices: CompassTask<RoutineState>["choices"] = wrong.map((label, i) => ({
      label,
      misconception: focus === "first_step" ? (i ? "A later step can start without its needs" : "The first listed step must start") : focus === "next_after_pause" ? (i ? "Skip unfinished work" : "Restart after a pause") : (i ? "Ready means blocked" : "Done means blocked"),
      feedback: `For “${state.title}”: “${label}” ${focus === "first_step" ? (i ? "still has an earlier need. Follow its arrow before starting." : "is listed first, but it still needs earlier work. Read its needs arrow.") : focus === "next_after_pause" ? (i ? "still needs unfinished work. Keep that step waiting until its needs are done." : "is already done. We stopped after it. Keep the work already finished.") : (i ? "has its earlier need done. It is ready, not waiting." : "is already done. A finished step is not a waiting step.")}`,
    }));
    choices.splice(correct, 0, { label: answer });
    return { id, prompt: questions[focus], state, ask: focus, choices, correct, hints: young ? ["Look at the arrows.", "Keep the done marks. What still needs help from an earlier step?"] : ["Read the needs arrows, not just the list order.", "Keep completed work marked. Check each unfinished need."], right: `For “${state.title}”, “${answer}” fits the needs arrows and the done marks.` };
  };
  const target = focus === "blocked_step" ? chain[0]! : a.steps[0]!;
  const claim = { type: focus, params: { answer: target.label } };
  const explanation = focus === "blocked_step"
    ? `“${target.label}” is already done. ${row.person} does not need to wait to do it again.`
    : `“${target.label}” needs “${a.steps.find(p => p.id === target.needs[0])!.label}” first. That need is not done yet.`;
  return routineModelSchema.parse({ kind: "compass_routine_sequence", family: row.family, focus, construct: young ? "Use a picture plan. Find what comes next." : "Use needs arrows and saved progress to explain a workable sequence.",
    beats,
    guided: task(guided, "guided"), misconception: { id: "check", prompt: `${row.person} says the step “${target.label}” ${focus === "blocked_step" ? "is still waiting" : focus === "first_step" ? "can be the very first step" : "can come next"}. Is that true for this plan?`, state: a, claim, claimHolds: routineClaim(a, claim), feedbackYes: `Look again at ${row.person}'s plan. ${explanation}`, feedbackNo: explanation, reteach: [
      { id: "check-done", state: a, caption: `Use a checklist for ${row.person}. Is “${chain[0]!.label}” marked done? Yes. Keep that mark.` },
      { id: "check-arrows", state: a, caption: `Check every arrow from “${chain[1]!.label}”. Each goes to a done step. This step is ready.`, why: `“${chain[1]!.label}” passes the all-needs-done check. A place near the top of the list is not enough.` },
      { id: "check-wait", state: a, caption: `Check “${chain[2]!.label}”. Its arrow goes to “${chain[1]!.label}”, which is not done. Leave it waiting.` },
    ], fresh: task(fresh, "fresh") },
    apply: { prompt: young ? "Make a plan for tomorrow. Pick an idea to change. You can ask someone to help." : "Make your own plan for getting ready tomorrow. Pick a starting routine to change; either can work. Add the support or pause you want.", options: [{ id: "one", label: row.plan, state: a }, { id: "two", label: alternative.plan, state: b }], reflectionStems: ["One step that must come first is…", "If I stop here, I will mark…"] }, themes: [{ variant: "plain", label: "Everyday plans", nouns: {} }],
  });
}
