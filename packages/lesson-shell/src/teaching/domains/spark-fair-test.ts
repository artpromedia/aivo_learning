import { z } from "zod";
import { sparkModelSchemaForKind, type SparkGradeBand } from "./spark-schema.js";
import { sparkChoicePosition, sparkCopy } from "./spark-copy.js";

export const FAIR_TEST_FOCUSES = ["observations", "questions", "variables", "reproducibility", "models", "evidence", "causation", "uncertainty", "criteria"] as const;
export const FAIR_TEST_ASKS = ["which_changed", "is_fair", "verdict", "mean_of", "which_supports", "best_design", "which_is_observation", "testable_question"] as const;
export const FAIR_TEST_FOCUS_ASK = { observations: "which_is_observation", questions: "testable_question", variables: "which_changed", reproducibility: "verdict", models: "which_supports", evidence: "which_supports", causation: "is_fair", uncertainty: "verdict", criteria: "best_design" } as const;
export const FAIR_TEST_CLAIMS = ["one_trial_enough", "confounded_proves_cause", "inconclusive_is_success", "correlation_is_cause"] as const;
const text = z.string().min(1).max(160);
const derivedSchema = z.object({
  changedFactors: z.array(text), factors: z.array(z.object({ name: text, changed: z.boolean() }).strict()), isFair: z.boolean(),
  means: z.tuple([z.number(), z.number()]), ranges: z.tuple([z.number(), z.number()]),
  verdict: z.enum(["A higher", "B higher", "inconclusive", "unfair"]),
  verdictKey: z.enum(["verdictHigher", "inconclusive", "unfair"]), verdictSetup: text.nullable(),
  statementLabels: z.array(text), supports: z.boolean(), qualifyingDesigns: z.array(text),
}).strict();
export const fairTestStateSchema = z.object({
  view: z.enum(["notebook", "fair_test", "claim_map", "criteria"]), scenario: text, title: text,
  gradeBand: z.enum(["prek2", "35", "68", "912"]),
  source: z.enum(["simulated", "sample", "learner"]), unit: z.enum(["cm", "mL", "°C", "s", "swings"]), outcome: text,
  setups: z.tuple([z.object({ name: text, factors: z.record(text), trials: z.array(z.number().finite()).min(1).max(10) }).strict(), z.object({ name: text, factors: z.record(text), trials: z.array(z.number().finite()).min(1).max(10) }).strict()]),
  targetFactor: text,
  factorInfo: z.record(z.object({ nounPhrase: text }).strict()),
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
    statementLabels: s.statements.map(x => sparkCopy(x.type === "observation" ? "Observation" : "Inference", s.gradeBand)),
    supports: s.evidence.some(e => e.relevant && e.supports) && !s.evidence.some(e => e.relevant && !e.supports),
    qualifyingDesigns: s.setups.filter((_, i) => s.criteria.length > 0 && s.criteria.every(c => c.direction === "at_most" ? c.values[i]! <= c.limit : c.values[i]! >= c.limit)).map(x => x.name),
  };
}
export function fairTestAnswer(s: FairTestState, ask: FairTestAsk): string {
  const d = deriveFairTest(s);
  const copy = (v: string) => sparkCopy(v, s.gradeBand);
  switch (ask) {
    case "which_changed": return d.changedFactors.join(" and ") || "Nothing changed";
    case "is_fair": return d.isFair ? "A fair comparison" : "Not a fair comparison";
    case "verdict": return copy({ "A higher": `${s.gradeBand === "prek2" ? "Larger most times" : "Higher mean"}: ${s.setups[0].name}`, "B higher": `${s.gradeBand === "prek2" ? "Larger most times" : "Higher mean"}: ${s.setups[1].name}`, inconclusive: "The results are inconclusive", unfair: "The test is unfair" }[d.verdict]);
    case "mean_of": return `${d.means[0].toFixed(1)} ${s.unit}`;
    case "which_supports": return d.supports ? "The evidence supports the claim" : "The evidence does not support the claim";
    case "best_design": return d.qualifyingDesigns.join(" and ") || "Neither design meets every limit";
    case "which_is_observation": return s.statements.find(x => x.type === "observation")?.text ?? "No observation is recorded";
    case "testable_question": return `Does changing ${s.factorInfo[s.targetFactor]!.nounPhrase} change ${s.outcome.toLowerCase()}?`;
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
  { id: "plant-light", title: "Bean plants and light", factor: "Light", nounPhrase: "light", a: "Bright", b: "Dim", held: "Water", heldNounPhrase: "water", heldValue: "20 mL", unit: "cm", outcome: "Plant height", trials: [[8, 9, 10], [3, 4, 5]], names: ["Bright-light plants", "Dim-light plants"] },
  { id: "ramp-car", title: "Toy cars on ramps", factor: "Ramp height", nounPhrase: "ramp height", a: "10 cm", b: "20 cm", held: "Toy car", heldNounPhrase: "toy car", heldValue: "Same car", unit: "cm", outcome: "Distance traveled", trials: [[20, 22, 24], [40, 42, 44]], names: ["Low ramp", "High ramp"] },
  { id: "towel-water", title: "Paper towels and water", factor: "Towel brand", nounPhrase: "towel brand", a: "Brand A", b: "Brand B", held: "Sheet size", heldNounPhrase: "sheet size", heldValue: "10 cm by 10 cm", unit: "mL", outcome: "Water absorbed", trials: [[10, 12, 14], [11, 13, 15]], names: ["Towel A", "Towel B"] },
  { id: "ice-salt", title: "Ice with and without salt", factor: "Salt", nounPhrase: "salt", a: "No salt", b: "5 g", held: "Ice mass", heldNounPhrase: "ice mass", heldValue: "20 g", unit: "s", outcome: "Melting time", trials: [[80, 90, 100], [40, 50, 60]], names: ["Plain ice", "Salted ice"] },
  { id: "pendulum-swings", title: "Pendulum lengths", factor: "String length", nounPhrase: "string length", a: "20 cm", b: "40 cm", held: "Bob mass", heldNounPhrase: "bob mass", heldValue: "10 g", unit: "swings", outcome: "Swings in 20 seconds", trials: [[20, 21, 22], [14, 15, 16]], names: ["Short pendulum", "Long pendulum"] },
  { id: "shade-designs", title: "Two shade structures", factor: "Roof design", nounPhrase: "roof design", a: "Flat", b: "Sloped", held: "Air temperature", heldNounPhrase: "air temperature", heldValue: "32 °C", unit: "°C", outcome: "Temperature under the roof", trials: [[28, 29, 30], [23, 24, 25]], names: ["Flat shade", "Sloped shade"] },
  { id: "shade-fabric", title: "Fabric shade designs", factor: "Roof fabric", nounPhrase: "roof fabric", a: "Light cloth", b: "Thick cloth", held: "Air temperature", heldNounPhrase: "air temperature", heldValue: "32 °C", unit: "°C", outcome: "Temperature under the roof", trials: [[24, 25, 26], [28, 29, 30]], names: ["Light-cloth shade", "Thick-cloth shade"] },
  { id: "shade-layers", title: "Shade roof layers", factor: "Roof layers", nounPhrase: "roof layers", a: "One layer", b: "Two layers", held: "Air temperature", heldNounPhrase: "air temperature", heldValue: "32 °C", unit: "°C", outcome: "Temperature under the roof", trials: [[23, 24, 25], [22, 23, 24]], names: ["One-layer shade", "Two-layer shade"] },
] as const;
export const FAIR_TEST_SCENARIOS = SCENARIOS.map(s => s.id);
export function fairTestScenario(id: string, view: FairTestState["view"] = "fair_test", offset = 0, gradeBand: SparkGradeBand = "68"): FairTestState {
  const c = SCENARIOS.find(s => s.id === id);
  if (!c) throw new Error("Unknown simulated scenario");
  const trials = c.trials.map(xs => xs.map(n => n + offset));
  const s: FairTestState = { view, gradeBand, scenario: c.id, title: c.title, source: "simulated", unit: c.unit, outcome: c.outcome, targetFactor: c.factor,
    factorInfo: { [c.factor]: { nounPhrase: c.nounPhrase }, [c.held]: { nounPhrase: c.heldNounPhrase } },
    setups: [{ name: c.names[0], factors: { [c.factor]: c.a, [c.held]: c.heldValue }, trials: trials[0]! }, { name: c.names[1], factors: { [c.factor]: c.b, [c.held]: c.heldValue }, trials: trials[1]! }],
    statements: [{ text: sparkCopy(`${c.names[0]}: ${trials[0]![0]} ${c.unit} in trial 1.`, gradeBand), type: "observation" }, { text: `${c.factor} may explain the difference.`, type: "inference" }],
    claimText: sparkCopy(gradeBand === "prek2" ? `Results for ${c.names[0]} are larger most times in this simulated test.` : `The mean for ${c.names[0]} is higher in this simulated test.`, gradeBand),
    evidence: [{ text: `${c.names[0]}: ${trials[0]!.join(", ")} ${c.unit}.`, relevant: true, supports: trials[0]![0]! > trials[1]![0]! }, { text: `${c.names[1]}: ${trials[1]!.join(", ")} ${c.unit}.`, relevant: true, supports: trials[0]![0]! > trials[1]![0]! + 4 }],
    criteria: [{ name: c.outcome, limit: c.id.startsWith("shade-") ? 26 : trials[0]![0]! + 3, direction: "at_most", values: [Math.max(...trials[0]!), Math.max(...trials[1]!)], unit: c.unit }, ...(c.id.startsWith("shade-") ? [{ name: "Material cost in the model", limit: 15, direction: "at_most" as const, values: [10, c.id === "shade-layers" ? 20 : 12] as [number, number], unit: "credits" }] : [])], derived: empty };
  return { ...s, derived: deriveFairTest(s) };
}

function task(state: FairTestState, ask: FairTestAsk, id: string, segmentId: string): FairTestModel["guided"] {
  const answer = fairTestAnswer(state, ask), d = state.derived;
  const [a, b] = state.setups, factor = state.targetFactor;
  const control = Object.keys(a.factors).find(k => k !== factor)!;
  const factorPhrase = state.factorInfo[factor]!.nounPhrase, controlPhrase = state.factorInfo[control]!.nounPhrase;
  const changedPhrases = d.changedFactors.map(name => state.factorInfo[name]!.nounPhrase).join(" and ");
  const copy = (v: string) => sparkCopy(v, state.gradeBand);
  const changed = `${factor} is ${a.factors[factor]} in one setup and ${b.factors[factor]} in the other; ${controlPhrase} is kept the same.`;
  const sum = a.trials.reduce((x, y) => x + y, 0);
  const question: Record<FairTestAsk, string> = {
    which_changed: "What did we change between the two setups?", is_fair: "Is this a fair test of just one change?",
    verdict: "What conclusion do all these results support?", mean_of: `What is the mean for ${a.name}?`,
    which_supports: `Claim: ${state.claimText} Does the evidence support it?`,
    best_design: "Which design meets every listed limit?", which_is_observation: "Which sentence records what we saw, not an explanation or prediction?",
    testable_question: "Which question can we test by changing one thing and measuring a result?",
  };
  const candidates: Record<FairTestAsk, { label: string; feedback: string }[]> = {
    which_changed: [
      { label: control, feedback: `${control} is ${a.factors[control]} in both setups, so it was kept the same.` },
      { label: state.outcome, feedback: `${state.outcome} is what we measured in ${state.unit}; ${factorPhrase} is what we changed before measuring.` },
    ],
    which_is_observation: [
      { label: state.statements[1]!.text, feedback: `Explaining the role of ${factorPhrase} is a guess about why, not a measurement we recorded.` },
      { label: `Next time ${b.name.toLowerCase()} will give ${b.trials[1]} ${state.unit}.`, feedback: `${b.trials[1]} ${state.unit} was recorded once for ${b.name}, but saying it will happen next time is a prediction.` },
    ],
    testable_question: [
      { label: "Which setup looks better?", feedback: `Looks better is a preference; it gives no measurement of ${state.outcome.toLowerCase()} to compare.` },
      { label: `What happens if both ${factorPhrase} and ${controlPhrase} change?`, feedback: `Changing ${factorPhrase} and ${controlPhrase} together prevents us from telling which change affected ${state.outcome.toLowerCase()}.` },
    ],
    is_fair: [
      { label: "A fair comparison", feedback: `The settings for ${changedPhrases} differ, so we cannot isolate just ${factorPhrase}.` },
      { label: "Not a fair comparison", feedback: `Only ${factorPhrase} differs here; ${controlPhrase} stays at ${a.factors[control]}.` },
      { label: `Fair because ${a.name} has the larger result`, feedback: `A result of ${a.trials[0]} ${state.unit} does not decide fairness; matching the other conditions does.` },
    ],
    verdict: [
      ...state.setups.map(s => ({ label: `${state.gradeBand === "prek2" ? "Larger most times" : "Higher mean"}: ${s.name}`, feedback: `${s.name} cannot be chosen from one result of ${s.trials[0]} ${state.unit}; compare both complete rows and their spread.` })),
      { label: "The results are inconclusive", feedback: `The gap is ${Math.abs(d.means[0] - d.means[1])} ${state.unit}, larger than the spread of ${Math.max(...d.ranges)} ${state.unit}, so the rows are separated.` },
      { label: "The test is unfair", feedback: `${control} is ${a.factors[control]} in both setups; only ${factorPhrase} changes, so these conditions are fair.` },
    ],
    mean_of: [
      { label: `${sum.toFixed(1)} ${state.unit}`, feedback: `${sum} ${state.unit} is the sum of ${a.trials.length} results, not their mean.` },
      { label: `${(d.means[0] + 2).toFixed(1)} ${state.unit}`, feedback: `Adding 2 to ${d.means[0]} ${state.unit} has no basis in ${a.name}'s recorded measurements.` },
    ],
    which_supports: [
      { label: "The evidence supports the claim", feedback: `${a.name} gives ${a.trials.join(", ")} ${state.unit}, while ${b.name} gives ${b.trials.join(", ")} ${state.unit}; these do not support the stated claim.` },
      { label: "The evidence does not support the claim", feedback: `All ${a.trials.length} values for ${a.name} are above those for ${b.name}, which fits this claim about larger measurements.` },
      { label: `Only ${a.name} data matter`, feedback: `Ignoring ${b.name}'s ${b.trials.join(", ")} ${state.unit} removes the comparison needed to check the claim.` },
    ],
    best_design: [...state.setups.map(s => s.name), "Neither design meets every limit", `${a.name} and ${b.name}`].map(label => {
      const selected = state.setups.filter(s => label.includes(s.name));
      const failed = selected.flatMap(setup => {
        const index = state.setups.indexOf(setup);
        return state.criteria.filter(c => c.direction === "at_most" ? c.values[index]! > c.limit : c.values[index]! < c.limit).map(c => `${setup.name}: ${c.name} is ${c.values[index]} ${c.unit}, outside the ${c.limit} ${c.unit} limit`);
      });
      const omitted = d.qualifyingDesigns.filter(name => !selected.some(s => s.name === name));
      return { label, feedback: failed.length ? `${failed[0]}; that design cannot qualify.` : `${omitted.join(" and ")} meets all ${state.criteria.length} limits but is missing from this selection.` };
    }),
  };
  const reasons: Record<FairTestAsk, string> = {
    which_changed: changed, is_fair: d.isFair ? changed : `The settings for ${changedPhrases} change together, so either could explain the difference.`,
    verdict: `The means are ${d.means.join(" and ")} ${state.unit}; the gap ${Math.abs(d.means[0] - d.means[1])} ${state.unit} is ${d.verdict === "inconclusive" ? "no greater" : "greater"} than the largest spread, ${Math.max(...d.ranges)} ${state.unit}.`,
    mean_of: `Add ${a.trials.join(" + ")} to get ${sum}, then divide by ${a.trials.length} to get ${d.means[0]} ${state.unit}.`,
    which_supports: `Comparing the full rows gives means of ${d.means.join(" and ")} ${state.unit}; this ${d.supports ? "fits" : "contradicts"} the claim about ${a.name}.`,
    best_design: `Checking all ${state.criteria.length} limits leaves ${d.qualifyingDesigns.join(" and ") || "no qualifying design"}.`,
    which_is_observation: `The record names ${a.name}, a measured value of ${a.trials[0]} ${state.unit}, and when we saw it; it does not explain a cause.`,
    testable_question: `We can set ${factorPhrase} to ${a.factors[factor]} or ${b.factors[factor]} and record ${state.outcome.toLowerCase()}${state.unit === "swings" ? "." : ` in ${state.unit}.`}`,
  };
  const wrong = candidates[ask].map(c => ({ label: copy(c.label), feedback: copy(c.feedback) })).filter(c => c.label !== answer).slice(0, 2);
  const correct = sparkChoicePosition(segmentId, id);
  const choices: FairTestModel["guided"]["choices"] = wrong;
  choices.splice(correct, 0, { label: answer });
  return { id, state, ask, prompt: copy(`${state.title}. In this simulated test: ${question[ask]}`), choices, correct,
    hints: [copy(`Think about what ${state.outcome.toLowerCase()} tells us.`), copy(`Look at the ${ask === "which_is_observation" ? "recorded sentence beside the first result" : ask === "best_design" ? "limits and the values listed under each design" : "two setup headings and the entries directly below them"}.`)],
    right: copy(reasons[ask]) };
}
export function generateFairTestModel(spec: FairTestSpec, scenario: string, freshScenario: string, offset = 0, segmentId = "spark"): FairTestModel {
  const view: FairTestState["view"] = spec.focus === "observations" ? "notebook" : spec.focus === "criteria" ? "criteria" : ["evidence", "models", "causation"].includes(spec.focus) ? "claim_map" : "fair_test";
  let state = fairTestScenario(scenario, view, offset, spec.gradeBand), freshState = fairTestScenario(freshScenario, view, offset, spec.gradeBand);
  if (spec.focus === "causation") {
    freshState = { ...freshState, setups: [freshState.setups[0], { ...freshState.setups[1], factors: { ...freshState.setups[1].factors, [Object.keys(freshState.setups[1].factors)[1]!]: "A different setting" } }] };
    freshState.derived = deriveFairTest(freshState);
  }
  const ask = FAIR_TEST_FOCUS_ASK[spec.focus];
  const small = spec.gradeBand === "prek2";
  const guided = task(state, ask, "guided", segmentId);
  const fresh = task(freshState, ask, "fresh", segmentId);
  const comparison = `${state.setups[0].name}: ${state.setups[0].trials.join(", ")} ${state.unit}. ${state.setups[1].name}: ${state.setups[1].trials.join(", ")} ${state.unit}.`;
  const notebook = { ...state, view: "notebook" as const };
  const focusCaption: Record<FairTestSpec["focus"], string> = {
    observations: `Read the record: ${state.statements[0]!.text} A possible cause is an inference, not something the ruler measured.`,
    questions: `A testable question is: does changing ${state.factorInfo[state.targetFactor]!.nounPhrase} change ${state.outcome.toLowerCase()}? The model lets us compare both setups.`,
    variables: `In the model, change ${state.factorInfo[state.targetFactor]!.nounPhrase}. Keep ${Object.keys(state.setups[0].factors).filter(k => k !== state.targetFactor).map(k => state.factorInfo[k]!.nounPhrase).join(" and ")} the same.`,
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
    misconception: { id: "one-trial", prompt: `${state.title}. Claim: Trial 1 alone settles what will happen every time. Do you agree?`, state, claim: { type: "one_trial_enough", params: {} }, claimHolds: false,
      feedbackYes: `Trial 1 gave ${state.setups[0].trials[0]} ${state.unit}, but trials 2 and 3 gave ${state.setups[0].trials[1]} and ${state.setups[0].trials[2]} ${state.unit}, so one result does not show the variation.`, feedbackNo: `You disagreed with the claim: ${state.setups[0].trials.join(", ")} ${state.unit} are different results, so repeated trials matter.`,
      reteach: [{ id: "notebook-check", state: view === "notebook" ? { ...state, view: "fair_test" } : notebook, caption: `${state.statements[0]!.text} This is an observation. ${state.statements[1]!.text} This is an inference, not a measured fact.`, why: "A record says what happened. An explanation needs more evidence." }], fresh },
    themes: [{ variant: "plain", label: "Plain version", nouns: {} }, ...(scenario === "ramp-car" || freshScenario === "ramp-car" ? [{ variant: "trains", label: "Toy trains", nouns: { "Toy cars": "Toy trains", "Toy car": "Toy train", "Same car": "Same train" } }] : [])],
  };
  for (const beat of [...model.beats, ...model.misconception.reteach]) {
    beat.caption = sparkCopy(beat.caption, spec.gradeBand);
    if (beat.why) beat.why = sparkCopy(beat.why, spec.gradeBand);
  }
  model.misconception.prompt = sparkCopy(model.misconception.prompt, spec.gradeBand);
  model.misconception.feedbackYes = sparkCopy(model.misconception.feedbackYes, spec.gradeBand);
  model.misconception.feedbackNo = sparkCopy(model.misconception.feedbackNo, spec.gradeBand);
  return fairTestModelSchema.parse(model);
}
