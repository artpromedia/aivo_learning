import { vigorChoicePosition, vigorCopy } from "./vigor-copy.js";
import type { VigorSpec, VigorKind, VigorFamily, VigorModel, VigorTask } from "./vigor-schema.js";

export function buildVigorModel<S>(spec: VigorSpec, segment: string, variant: number, config: {
  kind: VigorKind; family: VigorFamily; scenarios: readonly string[];
  scene: (scenario: string, variant: number) => S; derive: (s: S) => unknown;
  answer: (s: S, focus: string) => string; choices: (s: S, focus: string) => string[];
  wrong?: (s: S, focus: string, label: string) => string;
  prompt: (focus: string) => string; evidence: (s: S) => string; hint: string;
}): VigorModel<S> {
  if (!config.scenarios.includes(spec.scenario)) throw new Error("Unsupported scenario");
  const copy = (s: string) => vigorCopy(s, spec.gradeBand);
  const a = config.scene(spec.scenario, variant);
  const b = config.scene(config.scenarios[(config.scenarios.indexOf(spec.scenario) + 1) % config.scenarios.length]!, variant + 1);
  const start = config.scene(spec.scenario, variant + 1);
  const task = (state: S, id: string): VigorTask<S> => {
    const answer = config.answer(state, spec.focus), correct = vigorChoicePosition(segment, id);
    const choices = config.choices(state, spec.focus).filter(x => x !== answer).map((label, i) => ({ label, misconception: i ? "ignore_changed_state" : config.kind === "movement_pathway" ? "ignore_movers_or_turns" : "serving_equals_pack", feedback: copy(config.wrong?.(state, spec.focus, label) ?? `${config.evidence(state)} This gives ${answer}, not “${label}”.`) }));
    choices.splice(correct, 0, { label: answer } as typeof choices[number]);
    return { id, state, ask: spec.focus, prompt: copy(config.prompt(spec.focus)), correct, choices, hints: [copy(config.hint)], right: copy(`${config.evidence(state)} The result is ${answer}.`) };
  };
  const explain = (state: S) => copy(`${config.evidence(state)} Result: ${config.answer(state, spec.focus)}.`);
  const claim = { type: spec.focus, params: { answer: config.choices(a, spec.focus).find(x => x !== config.answer(a, spec.focus))! } };
  return { kind: config.kind, family: config.family, focus: spec.focus, construct: copy(config.kind === "movement_pathway" ? "Read a route and explain how its spaces and turns fit together." : "Use serving labels to compare amounts without judging foods."),
    beats: [{ id: "start", state: start, caption: explain(start) }, { id: "change", state: a, caption: explain(a), why: copy(config.kind === "movement_pathway" ? "Count each grid move once. A turn changes direction; check occupied spaces as well as the endpoint." : "Compare matching servings. Multiply the amount per serving by the number of servings for a total.") }],
    guided: task(a, "guided"),
    misconception: { id: "claim", prompt: copy(`Someone predicts “${claim.params.answer}” for this example. Do the labeled inputs support that claim?`), state: a, claim, claimHolds: config.answer(a, spec.focus) === claim.params.answer, feedbackYes: copy(config.wrong?.(a, spec.focus, claim.params.answer) ?? `That prediction misses a labeled input. ${explain(a)}`), feedbackNo: copy(config.wrong?.(a, spec.focus, claim.params.answer) ?? `The claim does not fit these inputs. ${explain(a)}`), reteach: [{ id: "reset", state: start, caption: explain(start) }, { id: "retry", state: a, caption: explain(a), why: copy("Use this example's inputs, not a result remembered from another example.") }], fresh: task(b, "fresh") },
    apply: { prompt: copy(config.kind === "movement_pathway" ? "Choose a way to plan a route. Describe how you would leave space for the waiting mover. Trace or guide a marker instead of moving your body if you prefer." : "Choose a way to explore these food labels. Describe which serving number you would use to work out an amount for your plan. You do not need to eat or handle food."), options: [{ id: "describe", label: "Describe a plan", mode: "describe", state: a }, { id: "seated", label: "Explore from a seat", mode: "seated", state: b }, { id: "wheeled", label: "Guide a marker or use wheels", mode: "wheeled", state: a }], reflectionStems: [copy("I used the labels to notice…"), copy("If I changed one input, I would check…")] },
    access: { alternatives: ["Describe, point, watch, or guide a marker while seated; wheels are welcome."], stopNote: "Stop if anything feels uncomfortable. Ask a trusted adult for help." },
    safety: ["Use clear space and comfortable movements only. You can choose a non-physical version."],
    evidence: { knowledge: config.kind === "movement_pathway" ? "The questions check route, direction-change, and grid-move reasoning." : "The questions check per-serving comparisons and pack or eaten totals.", performance: "Physical practice is optional and is not recorded as a skill check." },
    themes: [{ variant: "plain", label: "Plain model", nouns: {} }],
  };
}
