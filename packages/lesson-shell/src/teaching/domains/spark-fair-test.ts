import { z } from "zod";
import { sparkModelSchemaForKind, type SparkGradeBand } from "./spark-schema.js";

export const FAIR_TEST_FOCUSES = ["observations", "questions", "variables", "reproducibility", "models", "evidence", "causation", "uncertainty", "criteria"] as const;
export const FAIR_TEST_ASKS = ["which_changed", "is_fair", "verdict", "mean_of", "which_supports", "best_design", "which_is_observation"] as const;
export const FAIR_TEST_CLAIMS = ["one_trial_enough", "confounded_proves_cause", "inconclusive_is_success", "correlation_is_cause"] as const;
const text = z.string().min(1).max(160);
const derivedSchema = z.object({
  changedFactors: z.array(text), factors: z.array(z.object({ name: text, changed: z.boolean() }).strict()), isFair: z.boolean(),
  means: z.tuple([z.number(), z.number()]), ranges: z.tuple([z.number(), z.number()]),
  verdict: z.enum(["A higher", "B higher", "inconclusive", "unfair"]),
  verdictKey: z.enum(["verdictHigher", "inconclusive", "unfair"]), verdictSetup: text.nullable(),
  statementLabels: z.array(z.enum(["Observation", "Inference"])), supports: z.boolean(), qualifyingDesigns: z.array(text),
}).strict();
export const fairTestStateSchema = z.object({
  view: z.enum(["notebook", "fair_test", "claim_map", "criteria"]), scenario: text, title: text,
  source: z.enum(["simulated", "sample", "learner"]), unit: z.enum(["cm", "mL", "°C", "s", "swings"]), outcome: text,
  setups: z.tuple([z.object({ name: text, factors: z.record(text), trials: z.array(z.number().finite()).min(1).max(10) }).strict(), z.object({ name: text, factors: z.record(text), trials: z.array(z.number().finite()).min(1).max(10) }).strict()]),
  targetFactor: text,
  statements: z.array(z.object({ text, type: z.enum(["observation", "inference"]) }).strict()).min(1),
  claimText: text, evidence: z.array(z.object({ text, relevant: z.boolean(), supports: z.boolean() }).strict()).min(1),
  criteria: z.array(z.object({ name: text, limit: z.number().finite(), direction: z.enum(["at_most", "at_least"]), values: z.tuple([z.number().finite(), z.number().finite()]), unit: text }).strict()),
  derived: derivedSchema,
}).strict().superRefine((s, ctx) => {
  const keys = Object.keys(s.setups[0].factors);
  if (!keys.length || !Object.hasOwn(s.setups[0].factors, s.targetFactor) || keys.length !== Object.keys(s.setups[1].factors).length || !keys.every(k => Object.hasOwn(s.setups[1].factors, k))) ctx.addIssue({ code: "custom", message: "Setups must describe the same factors, including the target" });
  if (s.view === "criteria" && !s.criteria.length) ctx.addIssue({ code: "custom", message: "Design comparison requires criteria" });
});

const stateObject = fairTestStateSchema.innerType();
export type FairTestState = z.infer<typeof stateObject>;
export type FairTestAsk = typeof FAIR_TEST_ASKS[number];
export function deriveFairTest(s: FairTestState): FairTestState["derived"] {
  const factors = Object.keys(s.setups[0].factors).map(name => ({ name, changed: s.setups[0].factors[name] !== s.setups[1].factors[name] }));
  const changedFactors = factors.filter(f => f.changed).map(f => f.name);
  const isFair = changedFactors.length === 1 && changedFactors[0] === s.targetFactor;
  const mean = (xs: number[]) => Math.round(xs.reduce((a, b) => a + b, 0) / xs.length * 10) / 10;
  const range = (xs: number[]) => Math.max(...xs) - Math.min(...xs);
  const means: [number, number] = [mean(s.setups[0].trials), mean(s.setups[1].trials)];
  const ranges: [number, number] = [range(s.setups[0].trials), range(s.setups[1].trials)];
  const verdict = !isFair ? "unfair" : Math.abs(means[0] - means[1]) <= Math.max(...ranges) ? "inconclusive" : means[0] > means[1] ? "A higher" : "B higher";
  return { factors, changedFactors, isFair, means, ranges,
    verdict, verdictKey: verdict === "A higher" || verdict === "B higher" ? "verdictHigher" : verdict,
    verdictSetup: verdict === "A higher" ? s.setups[0].name : verdict === "B higher" ? s.setups[1].name : null,
    statementLabels: s.statements.map(x => x.type === "observation" ? "Observation" : "Inference"),
    supports: s.evidence.some(e => e.relevant && e.supports) && !s.evidence.some(e => e.relevant && !e.supports),
    qualifyingDesigns: s.setups.filter((_, i) => s.criteria.length > 0 && s.criteria.every(c => c.direction === "at_most" ? c.values[i]! <= c.limit : c.values[i]! >= c.limit)).map(x => x.name),
  };
}
export function fairTestAnswer(s: FairTestState, ask: FairTestAsk): string {
  const d = deriveFairTest(s);
  switch (ask) {
    case "which_changed": return d.changedFactors.join(" and ") || "Nothing changed";
    case "is_fair": return d.isFair ? "A fair comparison" : "Not a fair comparison";
    case "verdict": return { "A higher": `Higher mean: ${s.setups[0].name}`, "B higher": `Higher mean: ${s.setups[1].name}`, inconclusive: "The results are inconclusive", unfair: "The test is unfair" }[d.verdict];
    case "mean_of": return `${d.means[0].toFixed(1)} ${s.unit}`;
    case "which_supports": return d.supports ? "The evidence supports the claim" : "The evidence does not support the claim";
    case "best_design": return d.qualifyingDesigns.join(" and ") || "Neither design meets every limit";
    case "which_is_observation": return s.statements.find(x => x.type === "observation")?.text ?? "No observation is recorded";
  }
}
export function fairTestClaim(s: FairTestState, claim: { type: typeof FAIR_TEST_CLAIMS[number]; params: Record<string, number | string> }): boolean {
  const d = deriveFairTest(s);
  switch (claim.type) {
    case "one_trial_enough": return false;
    case "confounded_proves_cause": return false;
    case "inconclusive_is_success": return d.verdict === "inconclusive";
    case "correlation_is_cause": return false;
  }
}
export const fairTestModelSchema = sparkModelSchemaForKind("fair_test", { state: stateObject, focuses: [...FAIR_TEST_FOCUSES], asks: [...FAIR_TEST_ASKS], claims: [...FAIR_TEST_CLAIMS], derive: deriveFairTest, answer: fairTestAnswer, claim: fairTestClaim }).superRefine((m, ctx) => {
  const states = [...m.beats.map(b => b.state), m.guided.state, m.misconception.state, ...m.misconception.reteach.map(b => b.state), m.misconception.fresh.state];
  for (const state of states) if (!fairTestStateSchema.safeParse(state).success) ctx.addIssue({ code: "custom", message: "Invalid factor comparison" });
});
export type FairTestModel = z.infer<typeof fairTestModelSchema>;
export interface FairTestSpec { focus: typeof FAIR_TEST_FOCUSES[number]; scenario: string; gradeBand: SparkGradeBand }

const empty: FairTestState["derived"] = { changedFactors: [], factors: [], isFair: false, means: [0, 0], ranges: [0, 0], verdict: "unfair", verdictKey: "unfair", verdictSetup: null, statementLabels: [], supports: false, qualifyingDesigns: [] };
const SCENARIOS = [
  { id: "plant-light", title: "Bean plants and light", factor: "Light", a: "Bright", b: "Dim", held: "Water", heldValue: "20 mL", unit: "cm", outcome: "Plant height", trials: [[8, 9, 10], [3, 4, 5]], names: ["Bright-light plants", "Dim-light plants"] },
  { id: "ramp-car", title: "Toy cars on ramps", factor: "Ramp height", a: "10 cm", b: "20 cm", held: "Toy car", heldValue: "Same car", unit: "cm", outcome: "Distance traveled", trials: [[20, 22, 24], [40, 42, 44]], names: ["Low ramp", "High ramp"] },
  { id: "towel-water", title: "Paper towels and water", factor: "Towel brand", a: "Brand A", b: "Brand B", held: "Sheet size", heldValue: "10 cm by 10 cm", unit: "mL", outcome: "Water absorbed", trials: [[10, 12, 14], [11, 13, 15]], names: ["Towel A", "Towel B"] },
  { id: "ice-salt", title: "Ice with and without salt", factor: "Salt", a: "No salt", b: "5 g", held: "Ice mass", heldValue: "20 g", unit: "s", outcome: "Melting time", trials: [[80, 90, 100], [40, 50, 60]], names: ["Plain ice", "Salted ice"] },
  { id: "pendulum-swings", title: "Pendulum lengths", factor: "String length", a: "20 cm", b: "40 cm", held: "Bob mass", heldValue: "10 g", unit: "swings", outcome: "Swings in 20 seconds", trials: [[20, 21, 22], [14, 15, 16]], names: ["Short pendulum", "Long pendulum"] },
  { id: "shade-designs", title: "Two shade structures", factor: "Roof design", a: "Flat", b: "Sloped", held: "Air temperature", heldValue: "32 °C", unit: "°C", outcome: "Temperature under the roof", trials: [[28, 29, 30], [23, 24, 25]], names: ["Flat shade", "Sloped shade"] },
  { id: "shade-fabric", title: "Fabric shade designs", factor: "Roof fabric", a: "Light cloth", b: "Thick cloth", held: "Air temperature", heldValue: "32 °C", unit: "°C", outcome: "Temperature under the roof", trials: [[24, 25, 26], [28, 29, 30]], names: ["Light-cloth shade", "Thick-cloth shade"] },
  { id: "shade-layers", title: "Shade roof layers", factor: "Roof layers", a: "One layer", b: "Two layers", held: "Air temperature", heldValue: "32 °C", unit: "°C", outcome: "Temperature under the roof", trials: [[23, 24, 25], [22, 23, 24]], names: ["One-layer shade", "Two-layer shade"] },
] as const;
export const FAIR_TEST_SCENARIOS = SCENARIOS.map(s => s.id);
export function fairTestScenario(id: string, view: FairTestState["view"] = "fair_test", offset = 0): FairTestState {
  const c = SCENARIOS.find(s => s.id === id);
  if (!c) throw new Error("Unknown simulated scenario");
  const trials = c.trials.map(xs => xs.map(n => n + offset));
  const s: FairTestState = { view, scenario: c.id, title: c.title, source: "simulated", unit: c.unit, outcome: c.outcome, targetFactor: c.factor,
    setups: [{ name: c.names[0], factors: { [c.factor]: c.a, [c.held]: c.heldValue }, trials: trials[0]! }, { name: c.names[1], factors: { [c.factor]: c.b, [c.held]: c.heldValue }, trials: trials[1]! }],
    statements: [{ text: `${c.names[0]}: ${trials[0]![0]} ${c.unit} in trial 1.`, type: "observation" }, { text: `${c.factor} may explain the difference.`, type: "inference" }],
    claimText: `The mean for ${c.names[0]} is higher in this simulated test.`,
    evidence: [{ text: `${c.names[0]}: ${trials[0]!.join(", ")} ${c.unit}.`, relevant: true, supports: trials[0]![0]! > trials[1]![0]! }, { text: `${c.names[1]}: ${trials[1]!.join(", ")} ${c.unit}.`, relevant: true, supports: trials[0]![0]! > trials[1]![0]! + 4 }],
    criteria: [{ name: c.outcome, limit: c.id.startsWith("shade-") ? 26 : trials[0]![0]! + 3, direction: "at_most", values: [Math.max(...trials[0]!), Math.max(...trials[1]!)], unit: c.unit }, ...(c.id.startsWith("shade-") ? [{ name: "Material cost in the model", limit: 15, direction: "at_most" as const, values: [10, c.id === "shade-layers" ? 20 : 12] as [number, number], unit: "credits" }] : [])], derived: empty };
  return { ...s, derived: deriveFairTest(s) };
}

function task(state: FairTestState, ask: FairTestAsk, id: string): FairTestModel["guided"] {
  const answer = fairTestAnswer(state, ask);
  const d = state.derived;
  const question: Record<FairTestAsk, string> = {
    which_changed: "Which factor changed between the two setups?", is_fair: "Is only the tested factor different?", verdict: "What conclusion do these repeated trials support?",
    mean_of: `What is the mean for ${state.setups[0].name}? Add its ${state.setups[0].trials.length} results and divide by ${state.setups[0].trials.length}.`,
    which_supports: `Claim: ${state.claimText} Does the evidence support it?`, best_design: `Which design meets every listed limit?`, which_is_observation: "Which sentence records a result, not an explanation?",
  };
  const alternatives: Record<FairTestAsk, string[]> = {
    which_changed: [Object.keys(state.setups[0].factors).find(k => k !== state.targetFactor)!, "Every factor changed"],
    is_fair: ["Not a fair comparison", "A fair comparison", "Matching results make any test fair"],
    verdict: [`Higher mean: ${state.setups[0].name}`, `Higher mean: ${state.setups[1].name}`, "The results are inconclusive", "The test is unfair"],
    mean_of: [`${(d.means[0] * state.setups[0].trials.length).toFixed(1)} ${state.unit}`, `${(d.means[0] + 2).toFixed(1)} ${state.unit}`],
    which_supports: ["The evidence supports the claim", "The evidence does not support the claim", "One result proves every future result"],
    best_design: [state.setups[0].name, state.setups[1].name, "Neither design meets every limit", `${state.setups[0].name} and ${state.setups[1].name}`],
    which_is_observation: [state.statements[1]!.text, "One result explains every future test."],
  };
  const wrong = alternatives[ask].filter(x => x !== answer).slice(0, 2);
  const explanation = `${state.setups[0].name}: ${state.setups[0].trials.join(", ")} ${state.unit}. Check ${state.targetFactor} and all trials.`;
  const misconceptions: Record<FairTestAsk, [string, string]> = {
    which_changed: [`A control stays the same: ${wrong[0]} matches in both setups.`, `Changing ${state.targetFactor} does not mean every factor changed.`],
    is_fair: [`Fairness depends on the factors, not which result you prefer.`, `Matching results cannot repair a confounded test.`],
    verdict: [`A larger single result is not enough; compare means and the spread.`, `Do not force a winner when the spread overlaps the gap.`],
    mean_of: [`That is not the mean; add the results and divide by ${state.setups[0].trials.length}.`, `The mean is not one chosen result or the mean plus 2.`],
    which_supports: [`Check both data rows before accepting or rejecting ${state.setups[0].name}'s claim.`, `Evidence from this test cannot prove every future result.`],
    best_design: [`A preferred design must pass every limit, not just look promising.`, `Check each listed limit; passing one is not passing all.`],
    which_is_observation: [`A possible cause is an inference, not a recorded result.`, `One measurement cannot explain all future tests.`],
  };
  const correct = state.setups[0].trials[0]! % 3;
  const choices: FairTestModel["guided"]["choices"] = wrong.map((label, i) => ({ label, feedback: `${misconceptions[ask][i]} ${explanation}` }));
  choices.splice(correct, 0, { label: answer });
  return { id, prompt: `${state.title}. In this simulated test: ${question[ask]}`, state, ask, choices, correct,
    hints: [`Compare ${state.targetFactor} in both setups.`, explanation], right: `${answer.replace(/[.!?]$/, "")}. ${explanation}` };
}

export function generateFairTestModel(spec: FairTestSpec, scenario: string, freshScenario: string, offset = 0): FairTestModel {
  const view: FairTestState["view"] = spec.focus === "observations" ? "notebook" : spec.focus === "criteria" ? "criteria" : ["evidence", "models", "causation"].includes(spec.focus) ? "claim_map" : "fair_test";
  let state = fairTestScenario(scenario, view, offset), freshState = fairTestScenario(freshScenario, view, offset);
  if (spec.focus === "causation") {
    freshState = { ...freshState, setups: [freshState.setups[0], { ...freshState.setups[1], factors: { ...freshState.setups[1].factors, [Object.keys(freshState.setups[1].factors)[1]!]: "A different setting" } }] };
    freshState.derived = deriveFairTest(freshState);
  }
  const asks: Record<FairTestSpec["focus"], FairTestAsk> = { observations: "which_is_observation", questions: "which_changed", variables: "which_changed", reproducibility: "verdict", models: "which_supports", evidence: "which_supports", causation: "is_fair", uncertainty: "verdict", criteria: "best_design" };
  const ask = asks[spec.focus];
  const small = spec.gradeBand === "prek2";
  const guided = task(state, small && ask === "mean_of" ? "which_is_observation" : ask, "guided");
  const fresh = task(freshState, small && ask === "mean_of" ? "which_is_observation" : ask, "fresh");
  const comparison = `${state.setups[0].name}: ${state.setups[0].trials.join(", ")} ${state.unit}. ${state.setups[1].name}: ${state.setups[1].trials.join(", ")} ${state.unit}.`;
  const notebook = { ...state, view: "notebook" as const };
  const focusCaption: Record<FairTestSpec["focus"], string> = {
    observations: `Read the record: ${state.statements[0]!.text} A possible cause is an inference, not something the ruler measured.`,
    questions: `A testable question is: does changing ${state.targetFactor.toLowerCase()} change ${state.outcome.toLowerCase()}? The model lets us compare both setups.`,
    variables: `In the model, change ${state.targetFactor}. Keep ${Object.keys(state.setups[0].factors).filter(k => k !== state.targetFactor).join(" and ")} the same.`,
    reproducibility: `Repeat the simulated test three times. ${state.setups[0].name} varies from ${Math.min(...state.setups[0].trials)} to ${Math.max(...state.setups[0].trials)} ${state.unit}; one trial hides that spread.`,
    models: `${state.claimText} Compare that model claim with both rows of data. A model must change if its prediction does not fit.`,
    evidence: `Claim: ${state.claimText} Use both sets of measurements as evidence, not just the trial that fits the claim.`,
    causation: `${state.targetFactor} changes here. A comparison where another factor also changes cannot tell us which factor caused the difference.`,
    uncertainty: `Compare the gap between the means with the largest range. If the gap is not larger, call these data inconclusive, not a success for one setup.`,
    criteria: `Check every design against the same limits. ${state.criteria[0]!.name} must be at most ${state.criteria[0]!.limit} ${state.unit}. Passing one limit does not excuse failing another.`,
  };
  const focusWhy: Record<FairTestSpec["focus"], string> = {
    observations: "A record says what happened. An explanation needs more evidence.",
    questions: "Changing one thing lets us test whether the measured result changes too.",
    variables: "Keeping other factors the same helps us separate their effects from the changed factor.",
    reproducibility: "Repeated trials show variation that a single result hides.",
    models: "A model is useful only where its predictions fit the evidence; a mismatch is a reason to revise it.",
    evidence: "Both rows matter because a claim must account for all the measured results.",
    causation: "If two factors change, either could explain a difference in results.",
    uncertainty: "When trial spread is as large as the gap, these data do not clearly separate the setups.",
    criteria: "The same limits make comparisons fair; every required limit must be met.",
  };
  const model: FairTestModel = { kind: "fair_test", family: "S01", focus: spec.focus, construct: small ? "Look closely. Compare the results." : "Compare evidence without claiming more than the test can show.",
    beats: [
      { id: "notice", state: notebook, caption: `${state.title}. These are simulated data, not measurements we made. ${state.statements[0]!.text}` },
      { id: "compare", state, caption: focusCaption[spec.focus], why: focusWhy[spec.focus] },
      { id: "repeat", state, caption: `${comparison} ${small ? "Look at all three tries." : `The means are ${state.derived.means[0].toFixed(1)} and ${state.derived.means[1].toFixed(1)} ${state.unit}; the ranges are ${state.derived.ranges[0]} and ${state.derived.ranges[1]} ${state.unit}.`}` },
      { id: "conclude", state, caption: `${fairTestAnswer(state, "verdict")}. ${state.derived.verdict === "inconclusive" ? "The gap is not bigger than the trial spread. We cannot pick a winner." : "This describes this model, not every possible test."}` },
    ], guided,
    misconception: { id: "one-trial", prompt: `${state.title}: does trial 1 alone settle what will happen in every test?`, state, claim: { type: "one_trial_enough", params: {} }, claimHolds: false,
      feedbackYes: `Not yet. ${comparison} The repeated results vary; one trial cannot describe that spread.`, feedbackNo: `Right. ${comparison} We need repeated trials to see the spread.`,
      reteach: [{ id: "notebook-check", state: view === "notebook" ? { ...state, view: "fair_test" } : notebook, caption: `${state.statements[0]!.text} This is an observation. ${state.statements[1]!.text} This is an inference, not a measured fact.`, why: "A record says what happened. An explanation needs more evidence." }], fresh },
    themes: [{ variant: "plain", label: "Plain version", nouns: {} }, ...(scenario === "ramp-car" || freshScenario === "ramp-car" ? [{ variant: "trains", label: "Toy trains", nouns: { "Toy cars": "Toy trains", "Toy car": "Toy train", "Same car": "Same train" } }] : [])],
  };
  return fairTestModelSchema.parse(model);
}
