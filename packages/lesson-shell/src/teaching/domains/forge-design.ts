import { z } from "zod";
import { buildForgeModel, forgeModelSchemaForKind, type ForgeDerived, type ForgeFamily, type ForgeFocus, type ForgeGradeBand, type ForgeShape } from "./forge-schema.js";

const name = z.string().min(1).max(40);
const ruleSchema = z.object({ name, unit: z.string().min(1).max(20), direction: z.enum(["at_most", "at_least"]), limit: z.number().finite(), type: z.enum(["criterion", "constraint"]) }).strict();
const boardSchema = z.object({
  need: z.string().min(1).max(160), rules: z.tuple([ruleSchema, ruleSchema]),
  designs: z.array(z.object({ name, values: z.tuple([z.number().finite(), z.number().finite()]) }).strict()).length(3),
  idea: z.string().min(1).max(60), factors: z.tuple([name, name]), outcome: name,
  target: z.number().int().min(0).max(2),
  changes: z.array(z.object({ change: z.string().min(1).max(60), deltas: z.tuple([z.number().finite(), z.number().finite()]) }).strict()).length(3),
}).strict();
export type DesignBoard = z.infer<typeof boardSchema>;
type Rule = DesignBoard["rules"][number];

const simple = (g: ForgeGradeBand) => g === "prek2";
const SINGULAR: Record<string, string> = { pennies: "penny" };
const q = (v: number, unit: string) => `${v} ${Math.abs(v) === 1 ? SINGULAR[unit] ?? (unit.endsWith("s") ? unit.slice(0, -1) : unit) : unit}`;
const ruleText = (r: Rule) => `${r.direction === "at_most" ? "at most" : "at least"} ${q(r.limit, r.unit)}`;
const passes = (r: Rule, v: number) => r.direction === "at_most" ? v <= r.limit : v >= r.limit;
const meetsAll = (b: DesignBoard, values: readonly number[]) => b.rules.every((r, i) => passes(r, values[i]!));
const qualifying = (b: DesignBoard) => b.designs.filter(d => meetsAll(b, d.values));
const word = (g: ForgeGradeBand, r: Rule) => simple(g) ? r.type === "criterion" ? "job" : "rule" : r.type;
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const best = (b: DesignBoard) => {
  const r = b.rules[0];
  return [...b.designs].sort((x, y) => r.direction === "at_least" ? y.values[0] - x.values[0] : x.values[0] - y.values[0])[0]!;
};
const revised = (b: DesignBoard, i: number) => b.designs[b.target]!.values.map((v, k) => v + b.changes[i]!.deltas[k]!) as [number, number];

function grid(b: DesignBoard, values: readonly (readonly number[])[], names: readonly string[], reveal: boolean): ForgeShape[] {
  const shapes: ForgeShape[] = [];
  b.rules.forEach((r, k) => shapes.push({ t: "text", x: 4, y: 52 + k * 40, s: r.name, tone: "ink" }, { t: "text", x: 4, y: 66 + k * 40, s: ruleText(r), tone: "muted" }));
  names.forEach((n, j) => {
    const x = 120 + j * 68;
    shapes.push({ t: "text", x, y: 20, s: n.length > 14 ? `${n.slice(0, 13)}…` : n, tone: "ink" });
    b.rules.forEach((r, k) => {
      const ok = passes(r, values[j]![k]!);
      shapes.push({ t: "rect", x: x - 4, y: 38 + k * 40, w: 64, h: 32, tone: reveal ? ok ? "good" : "bad" : "muted" }, { t: "text", x, y: 58 + k * 40, s: `${q(values[j]![k], r.unit)}`, tone: "ink" });
    });
  });
  return shapes;
}
function boardDerived(b: DesignBoard, reveal: boolean, extraRows: ForgeDerived["rows"], verdict: string): ForgeDerived {
  const rows = [
    ...b.rules.map(r => ({ label: `${r.type === "criterion" ? "Goal" : "Limit"}: ${r.name}`, value: ruleText(r), result: false })),
    ...b.designs.map(d => ({ label: d.name, value: b.rules.map((r, k) => `${q(d.values[k], r.unit)}`).join(", "), result: false })),
    ...extraRows,
  ];
  return { rows, verdict, figure: { alt: `Test results for ${b.designs.map(d => d.name).join(", ")} against ${b.rules.map(r => `${r.name} ${ruleText(r)}`).join(" and ")}.`, shapes: grid(b, b.designs.map(d => d.values), b.designs.map(d => d.name), reveal) } };
}
const meetRows = (b: DesignBoard) => b.designs.map(d => ({ label: `${d.name} meets every rule`, value: meetsAll(b, d.values) ? "yes" : `no — misses ${b.rules.find((r, k) => !passes(r, d.values[k]!))!.name.toLowerCase()}`, result: true }));

const BOARDS: Record<string, DesignBoard> = {
  "paper-bridge": { need: "A paper bridge must cross a 20 cm gap between two books and hold coins in the middle.", rules: [{ name: "Coins held", unit: "coins", direction: "at_least", limit: 10, type: "criterion" }, { name: "Paper used", unit: "sheets", direction: "at_most", limit: 4, type: "constraint" }], designs: [{ name: "Flat sheet", values: [3, 1] }, { name: "Folded beam", values: [12, 2] }, { name: "Tube stack", values: [15, 6] }], idea: "Fold the paper like a fan", factors: ["number of folds", "paper type"], outcome: "coins held", target: 0, changes: [{ change: "Fold the sheet into a fan beam", deltas: [9, 1] }, { change: "Stack five more flat sheets", deltas: [10, 5] }, { change: "Cut the sheet narrower", deltas: [-1, 0] }] },
  "foil-boat": { need: "A foil boat must float in a tub of water while it carries pennies.", rules: [{ name: "Pennies carried", unit: "pennies", direction: "at_least", limit: 25, type: "criterion" }, { name: "Foil used", unit: "cm²", direction: "at_most", limit: 400, type: "constraint" }], designs: [{ name: "Flat raft", values: [18, 400] }, { name: "Wide tray", values: [27, 360] }, { name: "Tall box", values: [34, 600] }], idea: "Use a tall box shape", factors: ["wall height", "foil thickness"], outcome: "pennies carried", target: 0, changes: [{ change: "Fold up 2 cm walls", deltas: [8, -40] }, { change: "Add a second foil layer", deltas: [12, 400] }, { change: "Round off the corners", deltas: [0, -20] }] },
  "shade-shelter": { need: "A shelter must keep a toy cool on a sunny windowsill.", rules: [{ name: "Inside temperature", unit: "°C", direction: "at_most", limit: 28, type: "criterion" }, { name: "Material cost", unit: "dollars", direction: "at_most", limit: 6, type: "constraint" }], designs: [{ name: "Paper roof", values: [31, 2] }, { name: "Card roof", values: [27, 5] }, { name: "Foil roof", values: [24, 9] }], idea: "Cover the roof with foil", factors: ["roof color", "roof height"], outcome: "inside temperature", target: 0, changes: [{ change: "Paint the paper roof white", deltas: [-4, 1] }, { change: "Add a foil layer on top", deltas: [-7, 7] }, { change: "Use thinner paper", deltas: [1, -1] }] },
  "water-filter": { need: "A filter must clean a cup of muddy water quickly.", rules: [{ name: "Cloudiness", unit: "units", direction: "at_most", limit: 10, type: "criterion" }, { name: "Filter time", unit: "s", direction: "at_most", limit: 90, type: "constraint" }], designs: [{ name: "Sand only", values: [14, 40] }, { name: "Sand and cloth", values: [8, 75] }, { name: "Three layers", values: [5, 160] }], idea: "Add a charcoal layer", factors: ["sand depth", "cloth layers"], outcome: "cloudiness", target: 0, changes: [{ change: "Add one cloth layer", deltas: [-5, 30] }, { change: "Add 10 cm more sand", deltas: [-7, 90] }, { change: "Pour the water faster", deltas: [2, -10] }] },
  "toy-ramp": { need: "A ramp must help a toy car roll all the way to the rug.", rules: [{ name: "Distance rolled", unit: "blocks", direction: "at_least", limit: 3, type: "criterion" }, { name: "Ramp height", unit: "blocks", direction: "at_most", limit: 2, type: "constraint" }], designs: [{ name: "Flat board", values: [1, 0] }, { name: "Low ramp", values: [4, 2] }, { name: "Steep ramp", values: [6, 4] }], idea: "Use a longer board", factors: ["ramp height", "car size"], outcome: "distance rolled", target: 0, changes: [{ change: "Lift one end two blocks", deltas: [3, 2] }, { change: "Lift one end four blocks", deltas: [5, 4] }, { change: "Paint the board", deltas: [0, 0] }] },
  "box-mover": { need: "Move a heavy box of books across the classroom floor.", rules: [{ name: "Push needed", unit: "N", direction: "at_most", limit: 5, type: "criterion" }, { name: "Set-up time", unit: "minutes", direction: "at_most", limit: 2, type: "constraint" }], designs: [{ name: "Slide on floor", values: [12, 0] }, { name: "On rollers", values: [3, 1] }, { name: "Wheeled cart", values: [2, 4] }], idea: "Put round rods under the box", factors: ["roller count", "box weight"], outcome: "push needed", target: 0, changes: [{ change: "Slide it on three round rods", deltas: [-9, 1] }, { change: "Build a wheeled cart", deltas: [-10, 4] }, { change: "Push from the other side", deltas: [0, 0] }] },
};

const board = <T extends Omit<ForgeFocus<DesignBoard>, "inputs" | "scenarios" | "title">>(focus: T): ForgeFocus<DesignBoard> => ({ inputs: boardSchema, scenarios: BOARDS, title: b => b.need.split(" must ")[0]!.replace(/^An? /, "").replace(/^\w/, c => c.toUpperCase()).slice(0, 80), ...focus });

const compare = board({
  derive: (b, _g, reveal) => boardDerived(b, reveal, meetRows(b), `${qualifying(b).map(d => d.name).join(", ")} meets every rule.`),
  answer: b => qualifying(b)[0]!.name,
  distractors: (b, g) => {
    const top = best(b), r = b.rules, other = b.designs.find(d => d !== top && !meetsAll(b, d.values))!;
    const miss = (d: DesignBoard["designs"][number]) => r.find((x, k) => !passes(x, d.values[k]!))!;
    return [
      { label: top.name, feedback: `${top.name} does best on ${r[0].name.toLowerCase()}, ${q(top.values[0], r[0].unit)}, but its ${miss(top).name.toLowerCase()} is ${q(top.values[r.indexOf(miss(top))], miss(top).unit)} and the ${word(g, miss(top))} says ${ruleText(miss(top))}.` },
      { label: other.name, feedback: `${other.name} reaches only ${q(other.values[r.indexOf(miss(other))], miss(other).unit)} for ${miss(other).name.toLowerCase()}, but the ${word(g, miss(other))} needs ${ruleText(miss(other))}.` },
    ];
  },
  construct: g => simple(g) ? "Check each try against the job and the rule" : "Pick the design that meets every criterion and constraint",
  prompt: (b, g) => `${b.need} Which design ${simple(g) ? "does the job and follows the rule" : "meets every criterion and constraint"}?`,
  hints: (b, g) => [`Check one ${word(g, b.rules[0])} at a time: ${b.rules[0].name.toLowerCase()} must be ${ruleText(b.rules[0])}.`, `Now cross out any design whose ${b.rules[1].name.toLowerCase()} is not ${ruleText(b.rules[1])}.`],
  right: b => `${qualifying(b)[0]!.name} meets both: ${q(qualifying(b)[0]!.values[0], b.rules[0].unit)} and ${q(qualifying(b)[0]!.values[1], b.rules[1].unit)}.`,
  beats: (b, g) => [
    { caption: `${b.need} First we write the ${simple(g) ? "job and the rule" : "criterion and the constraint"}.`, step: 2 },
    { caption: `Each design was tested. The results are measurements, not guesses.`, step: 5 },
    { caption: `${best(b).name} is best on ${b.rules[0].name.toLowerCase()}, but it misses a ${word(g, b.rules[1])}, so it is out.`, why: `A design is only a solution when it meets every ${simple(g) ? "rule" : "criterion and constraint"} at the same time.`, step: 0 },
  ],
  claim: { type: "top_scorer_best", holds: (b, p) => meetsAll(b, b.designs.find(d => d.name === p.design)!.values), make: (b, g) => {
    const top = best(b);
    return { params: { design: top.name }, prompt: `Someone says: “${top.name} did best on ${b.rules[0].name.toLowerCase()}, so it is the best design.” Is that right for this brief?`,
      yes: `Not for this brief. ${top.name} reached ${q(top.values[0], b.rules[0].unit)}, but it needs ${q(top.values[1], b.rules[1].unit)} and the ${word(g, b.rules[1])} allows ${ruleText(b.rules[1])}.`,
      no: `Yes, it breaks the ${word(g, b.rules[1])}: ${q(top.values[1], b.rules[1].unit)} is not ${ruleText(b.rules[1])}, so its high score does not make it a solution.` };
  } },
  reteach: (b, g) => [{ caption: `Look only at ${b.rules[1].name.toLowerCase()}: ${best(b).name} has ${q(best(b).values[1], b.rules[1].unit)}, over the ${word(g, b.rules[1])} of ${ruleText(b.rules[1])}.`, why: "A limit is not traded away for a better score.", step: 5 }],
});

const define = board({
  derive: (b, g, reveal) => boardDerived(b, reveal, b.rules.map(r => ({ label: `${r.name} is a`, value: word(g, r), result: true })), `${b.rules[1].name} is the limit; ${lower(b.idea)} is a solution idea.`),
  answer: b => `${b.rules[1].name}: ${ruleText(b.rules[1])}`,
  distractors: (b, g) => [
    { label: `${b.rules[0].name}: ${ruleText(b.rules[0])}`, feedback: `That is what success looks like, a ${word(g, b.rules[0])}. It says how well the design must work, not what it must stay within.` },
    { label: b.idea, feedback: `“${b.idea}” is one possible solution. It does not belong in the problem, because other designs could also meet the brief.` },
  ],
  construct: g => simple(g) ? "Say what the design must do and the rule it must follow" : "Separate criteria, constraints and solution ideas",
  prompt: (b, g) => `${b.need} Which item is a ${simple(g) ? "rule the design must stay within" : "constraint, a limit the design must stay within"}?`,
  hints: (b, g) => [`A ${simple(g) ? "rule" : "constraint"} sets a limit, like “at most”.`, `“${b.idea}” describes how to build it, not the problem.`],
  right: (b, g) => `${b.rules[1].name}, ${ruleText(b.rules[1])}, is the ${simple(g) ? "rule" : "constraint"}; the design must stay inside it.`,
  beats: (b, g) => [
    { caption: `${b.need} We start with the need, before any building.`, step: 1 },
    { caption: `${b.rules[0].name}, ${ruleText(b.rules[0])}, is the ${word(g, b.rules[0])}: how well it must work.`, step: 1 },
    { caption: `${b.rules[1].name}, ${ruleText(b.rules[1])}, is the ${word(g, b.rules[1])}: a limit we must stay within.`, why: `Writing limits first stops us choosing a design that cannot be used.`, step: 2 },
  ],
  claim: { type: "idea_in_brief", holds: (b, p) => b.rules.some(r => r.name === p.idea), make: (b, g) => ({ params: { idea: b.idea },
    prompt: `Someone says: “${b.idea}” should be written in the brief as a ${simple(g) ? "rule" : "requirement"}. Is that right?`,
    yes: `No. “${b.idea}” is one way to solve it. The brief only lists ${b.rules[0].name.toLowerCase()} and ${b.rules[1].name.toLowerCase()}, so other designs stay possible.`,
    no: `Right. “${b.idea}” is a solution idea; the brief keeps only what must be true: ${b.rules.map(r => `${r.name.toLowerCase()} ${ruleText(r)}`).join(" and ")}.` }) },
  reteach: (b, g) => [{ caption: `Ask of each item: does it say what must be true, or how to build it? “${b.idea}” says how, so it waits until we brainstorm.`, why: `A brief with a solution in it hides other ${simple(g) ? "ways" : "options"}.`, step: 2 }],
});

const planName = (b: DesignBoard, i: number) => [`Change only the ${b.factors[0]}`, `Change the ${b.factors[0]} and the ${b.factors[1]}`, `Change only the ${b.factors[1]}`][i]!;
const fairTest = board({
  derive: (b, _g, reveal) => {
    const plans = [0, 1, 2].map(i => planName(b, i));
    const shapes: ForgeShape[] = plans.flatMap((p, i) => [{ t: "rect" as const, x: 4, y: 8 + i * 44, w: 300, h: 36, tone: reveal ? i === 0 ? "good" as const : "bad" as const : "muted" as const }, { t: "text" as const, x: 12, y: 30 + i * 44, s: p.slice(0, 40), tone: "ink" as const }]);
    return { rows: [{ label: "Question", value: `Does the ${b.factors[0]} change the ${b.outcome}?`, result: false }, { label: "Measure", value: b.outcome, result: false }, ...plans.map((p, i) => ({ label: p, value: i === 0 ? "fair: one change" : i === 1 ? "unfair: two changes" : "tests the wrong thing", result: true }))],
      verdict: `${plans[0]} and keep the ${b.factors[1]} the same.`, figure: { alt: `Three test plans: ${plans.join("; ")}.`, shapes } };
  },
  answer: b => planName(b, 0),
  distractors: b => [
    { label: planName(b, 1), feedback: `If the ${b.factors[0]} and the ${b.factors[1]} both change, a different ${b.outcome} could come from either one.` },
    { label: planName(b, 2), feedback: `That plan keeps the ${b.factors[0]} the same, so it cannot show what the ${b.factors[0]} does.` },
  ],
  construct: g => simple(g) ? "Change one thing and keep the rest the same" : "Plan a fair test that changes one variable",
  prompt: b => `We want to know: does the ${b.factors[0]} change the ${b.outcome}? Which test plan is fair?`,
  hints: b => [`The question is about the ${b.factors[0]}, so that is the one thing to change.`, `Everything else, like the ${b.factors[1]}, stays the same.`],
  right: b => `Only the ${b.factors[0]} changes, so any change in ${b.outcome} comes from it.`,
  beats: (b, g) => [
    { caption: `Our question: does the ${b.factors[0]} change the ${b.outcome}? We will measure the ${b.outcome}.`, step: 2 },
    { caption: `Three plans are on the board. Count what each one changes.`, step: 2 },
    { caption: `Only the first plan changes one thing.`, why: `With one change, the ${b.outcome} result can only come from the ${b.factors[0]}${simple(g) ? "" : ", so the test gives evidence we can use"}.`, step: 0 },
  ],
  claim: { type: "two_changes_fair", holds: () => false, make: b => ({ params: { plan: planName(b, 1) },
    prompt: `Someone says: “Changing the ${b.factors[0]} and the ${b.factors[1]} together saves time and still shows what the ${b.factors[0]} does.” Is that right?`,
    yes: `No. If the ${b.outcome} changes, we cannot tell whether the ${b.factors[0]} or the ${b.factors[1]} caused it.`,
    no: `Right. Two changes at once mix their effects, so the ${b.outcome} result cannot be traced to the ${b.factors[0]}.` }) },
  reteach: b => [{ caption: `Picture both plans giving a better ${b.outcome}. In the two-change plan, the ${b.factors[1]} might be the reason, so we learn nothing sure.`, why: "A fair test removes every other explanation.", step: 0 }],
});

const fixes = (b: DesignBoard) => [0, 1, 2].filter(i => meetsAll(b, revised(b, i)));
const iterate = board({
  derive: (b, _g, reveal) => {
    const t = b.designs[b.target]!, values = [t.values, ...[0, 1, 2].map(i => revised(b, i))];
    const base = boardDerived(b, reveal, [], "");
    return { rows: [...base.rows.slice(0, 2), { label: `${t.name} (tested)`, value: b.rules.map((r, k) => `${q(t.values[k], r.unit)}`).join(", "), result: false },
      ...b.changes.map(c => ({ label: `Effect of: ${lower(c.change)}`, value: b.rules.map((r, k) => `${c.deltas[k]! >= 0 ? "+" : "−"}${q(Math.abs(c.deltas[k]!), r.unit)}`).join(", "), result: false })),
      ...b.changes.map((c, i) => ({ label: c.change, value: `predicted ${b.rules.map((r, k) => `${q(revised(b, i)[k], r.unit)}`).join(", ")}`, result: true }))],
      verdict: `${b.changes[fixes(b)[0]!]!.change} fixes the failing goal and stays inside the limit.`,
      figure: { alt: `${t.name} and three predicted revisions.`, shapes: grid(b, values, ["Tested", "Change 1", "Change 2", "Change 3"].slice(0, 4).map((n, i) => i ? `Change ${i}` : n), reveal).filter(s => s.t !== "text" || s.x < 330) } };
  },
  answer: b => b.changes[fixes(b)[0]!]!.change,
  distractors: b => {
    const t = b.designs[b.target]!, others = [0, 1, 2].filter(i => !fixes(b).includes(i));
    return others.slice(0, 2).map(i => {
      const v = revised(b, i), miss = b.rules.findIndex((r, k) => !passes(r, v[k]!));
      return { label: b.changes[i]!.change, feedback: miss === 0 ? `That keeps ${b.rules[0].name.toLowerCase()} at ${q(v[0], b.rules[0].unit)}; ${t.name} already failed there, and it needs ${ruleText(b.rules[0])}.` : `That would reach ${q(v[0], b.rules[0].unit)}, but ${b.rules[1].name.toLowerCase()} becomes ${q(v[1], b.rules[1].unit)}, past the limit of ${ruleText(b.rules[1])}.` };
    }) as [{ label: string; feedback: string }, { label: string; feedback: string }];
  },
  construct: g => simple(g) ? "Use what the test showed to try a better fix" : "Use test data to choose the next revision",
  prompt: b => `${b.designs[b.target]!.name} was tested: ${b.rules[0].name.toLowerCase()} was ${q(b.designs[b.target]!.values[0], b.rules[0].unit)}, and the goal is ${ruleText(b.rules[0])}. Which change should we test next?`,
  hints: b => [`The failing goal is ${b.rules[0].name.toLowerCase()}: it must be ${ruleText(b.rules[0])}.`, `Check the prediction against the limit too: ${b.rules[1].name.toLowerCase()} ${ruleText(b.rules[1])}.`],
  right: b => `That change targets the failure and keeps ${b.rules[1].name.toLowerCase()} within ${ruleText(b.rules[1])}. Next we test it to see if the prediction holds.`,
  beats: (b, g) => [
    { caption: `${b.designs[b.target]!.name} was tested: ${q(b.designs[b.target]!.values[0], b.rules[0].unit)}. The ${word(g, b.rules[0])} needs ${ruleText(b.rules[0])}.`, step: 3 },
    { caption: `We list changes and predict each result before building.`, step: 0 },
    { caption: `Pick the change that fixes the failure without breaking the limit.`, why: "Each cycle changes what the data says is weak, then tests again.", step: 0 },
  ],
  claim: { type: "change_fixes", holds: (b, p) => fixes(b).includes(Number(p.index)), make: b => {
    const i = [0, 1, 2].find(k => !fixes(b).includes(k) && passes(b.rules[0], revised(b, k)[0]))!;
    return { params: { index: i }, prompt: `Someone says: “${b.changes[i]!.change} is the best next step because it improves ${b.rules[0].name.toLowerCase()}.” Is that right?`,
      yes: `No. It is predicted to reach ${q(revised(b, i)[1], b.rules[1].unit)} for ${b.rules[1].name.toLowerCase()}, and the limit is ${ruleText(b.rules[1])}.`,
      no: `Right. A bigger jump is no help when ${b.rules[1].name.toLowerCase()} goes to ${q(revised(b, i)[1], b.rules[1].unit)}, past ${ruleText(b.rules[1])}.` };
  } },
  reteach: b => [{ caption: `Read each prediction across both rows. Only one change passes ${b.rules[0].name.toLowerCase()} and ${b.rules[1].name.toLowerCase()} together.`, why: "Improving one result is not enough if another breaks.", step: 0 }],
});

const matrixSchema = z.object({ need: z.string().min(1).max(160), criteria: z.array(z.object({ name, weight: z.number().int().min(1).max(5) }).strict()).length(3), budget: z.number().positive(), unit: z.string().min(1).max(30), designs: z.array(z.object({ name, scores: z.array(z.number().int().min(1).max(5)).length(3), cost: z.number().positive() }).strict()).length(3) }).strict();
type Matrix = z.infer<typeof matrixSchema>;
const total = (m: Matrix, d: Matrix["designs"][number]) => d.scores.reduce((s, v, i) => s + v * m.criteria[i]!.weight, 0);
const sum = (d: Matrix["designs"][number]) => d.scores.reduce((s, v) => s + v, 0);
const eligible = (m: Matrix) => m.designs.filter(d => d.cost <= m.budget);
const maxBy = <T,>(xs: readonly T[], f: (x: T) => number) => [...xs].sort((a, b) => f(b) - f(a))[0]!;
const MATRICES: Record<string, Matrix> = {
  "bike-rack": { need: "A school needs a bike rack that is safe and lasts.", criteria: [{ name: "Safety", weight: 3 }, { name: "Reliability", weight: 2 }, { name: "Looks", weight: 1 }], budget: 400, unit: "dollars", designs: [{ name: "Steel hoop", scores: [5, 4, 1], cost: 350 }, { name: "Wood rail", scores: [2, 4, 5], cost: 200 }, { name: "Coated arch", scores: [5, 5, 4], cost: 520 }] },
  "water-station": { need: "A clinic needs a water station that gives safe water every day.", criteria: [{ name: "Safe water", weight: 3 }, { name: "Uptime", weight: 2 }, { name: "Easy repair", weight: 1 }], budget: 900, unit: "dollars", designs: [{ name: "Gravity filter", scores: [4, 3, 5], cost: 600 }, { name: "UV unit", scores: [5, 4, 2], cost: 800 }, { name: "Membrane plant", scores: [5, 5, 3], cost: 1400 }] },
  "flood-barrier": { need: "A town needs a flood barrier for one riverside street.", criteria: [{ name: "Protection", weight: 3 }, { name: "Durability", weight: 2 }, { name: "Low impact", weight: 1 }], budget: 50, unit: "thousand dollars", designs: [{ name: "Sandbag wall", scores: [2, 4, 5], cost: 20 }, { name: "Earth berm", scores: [4, 4, 2], cost: 45 }, { name: "Concrete wall", scores: [5, 5, 1], cost: 90 }] },
  "bus-shelter": { need: "A bus stop needs a shelter that riders can use in bad weather.", criteria: [{ name: "Weather cover", weight: 3 }, { name: "Access", weight: 2 }, { name: "Seating", weight: 1 }], budget: 3000, unit: "dollars", designs: [{ name: "Open canopy", scores: [2, 5, 5], cost: 1500 }, { name: "Walled shelter", scores: [5, 4, 2], cost: 2800 }, { name: "Heated shelter", scores: [5, 5, 4], cost: 6000 }] },
};
const tradeoff: ForgeFocus<Matrix> = {
  inputs: matrixSchema, scenarios: MATRICES, title: m => `Decision matrix: ${m.need.split(" needs ")[1]!.split(" that ")[0]!.replace(/^an? /, "").replace(/ for .*$/, "")}`.slice(0, 80),
  derive: (m, _g, reveal) => {
    const shapes: ForgeShape[] = [...m.criteria.map((c, i) => ({ t: "text" as const, x: 4, y: 52 + i * 30, s: `${c.name} ×${c.weight}`, tone: "ink" as const })), { t: "text", x: 4, y: 142, s: `Cost (limit ${m.budget})`, tone: "ink" }];
    m.designs.forEach((d, j) => {
      const x = 130 + j * 64;
      shapes.push({ t: "text", x, y: 20, s: d.name.slice(0, 14), tone: "ink" }, ...d.scores.map((v, i) => ({ t: "text" as const, x, y: 52 + i * 30, s: String(v), tone: "ink" as const })), { t: "rect", x: x - 4, y: 128, w: 60, h: 20, tone: reveal ? d.cost <= m.budget ? "good" : "bad" : "muted" }, { t: "text", x, y: 142, s: String(d.cost), tone: "ink" });
    });
    return { rows: [{ label: "Budget", value: `at most ${q(m.budget, m.unit)}`, result: false }, ...m.designs.map(d => ({ label: d.name, value: `scores ${d.scores.join(", ")}; cost ${q(d.cost, m.unit)}`, result: false })), ...m.designs.map(d => ({ label: `${d.name} weighted total`, value: `${d.scores.map((v, i) => `${v}×${m.criteria[i]!.weight}`).join(" + ")} = ${total(m, d)}${d.cost > m.budget ? " (over budget)" : ""}`, result: true }))],
      verdict: `${maxBy(eligible(m), d => total(m, d)).name} has the highest weighted total within budget.`, figure: { alt: `Decision matrix for ${m.designs.map(d => d.name).join(", ")} with weights ${m.criteria.map(c => `${c.name} ${c.weight}`).join(", ")}.`, shapes } };
  },
  answer: m => maxBy(eligible(m), d => total(m, d)).name,
  distractors: m => {
    const over = maxBy(m.designs, d => total(m, d)), plain = maxBy(eligible(m), sum);
    return [{ label: over.name, feedback: `${over.name} totals ${total(m, over)}, but it costs ${q(over.cost, m.unit)}, over the ${q(m.budget, m.unit)} budget, so it is screened out first.` },
      { label: plain.name, feedback: `${plain.name} wins only if every criterion counts the same (${sum(plain)} points). With the weights it totals ${total(m, plain)}.` }];
  },
  construct: () => "Screen by constraint, then weigh the criteria",
  prompt: m => `${m.need} Weights show how much each criterion matters. Which design should the team choose?`,
  hints: m => [`First remove any design that costs more than ${q(m.budget, m.unit)}.`, `Multiply each score by its weight before adding: ${m.criteria.map(c => `${c.name} ×${c.weight}`).join(", ")}.`],
  right: m => `${maxBy(eligible(m), d => total(m, d)).name} is within budget and has the highest weighted total, ${total(m, maxBy(eligible(m), d => total(m, d)))}.`,
  beats: m => [
    { caption: `${m.need} Each design is scored 1 to 5 on three criteria.`, step: 4 },
    { caption: `The budget is a constraint: at most ${q(m.budget, m.unit)}. Over-budget designs leave the matrix.`, step: 4 },
    { caption: `Weighted totals decide among the designs that remain.`, why: `Weights make the choice reflect what matters most, here ${m.criteria[0]!.name.toLowerCase()}.`, step: 0 },
  ],
  claim: { type: "unweighted_same", holds: m => maxBy(eligible(m), sum) === maxBy(eligible(m), d => total(m, d)), make: m => {
    const plain = maxBy(eligible(m), sum);
    return { params: {}, prompt: `Someone says: “Just add the scores without weights; the choice comes out the same.” Is that true for this matrix?`,
      yes: `Not here. Plain adding picks ${plain.name} (${sum(plain)} points), but with weights it scores ${total(m, plain)}, below ${maxBy(eligible(m), d => total(m, d)).name}.`,
      no: `Right. Without weights ${plain.name} would win, even though it is weaker on ${m.criteria[0]!.name.toLowerCase()}, the criterion weighted ×${m.criteria[0]!.weight}.` };
  } },
  reteach: m => [{ caption: `Compare ${m.criteria[0]!.name.toLowerCase()} only: each point there counts ${m.criteria[0]!.weight} times, so a low score on it costs more than a high score on ${m.criteria[2]!.name.toLowerCase()} gains.`, why: "The weights are part of the brief, not decoration.", step: 0 }],
};

const planSchema = z.object({ item: name, parts: z.array(z.object({ part: name, planned: name, built: name }).strict()).length(3) }).strict();
type PlanCheck = z.infer<typeof planSchema>;
const PLANS: Record<string, PlanCheck> = {
  "block-tower": { item: "Block tower", parts: [{ part: "Bottom layer", planned: "4 blocks", built: "4 blocks" }, { part: "Middle layer", planned: "2 blocks", built: "2 blocks" }, { part: "Top block", planned: "red", built: "blue" }] },
  "stick-bridge": { item: "Stick bridge", parts: [{ part: "Deck", planned: "6 sticks", built: "6 sticks" }, { part: "Side rails", planned: "2 rails", built: "1 rail" }, { part: "Supports", planned: "2 at the ends", built: "2 at the ends" }] },
  "lamp-board": { item: "Lamp and switch board", parts: [{ part: "Lamps", planned: "2 lamps", built: "2 lamps" }, { part: "Battery", planned: "1 cell", built: "1 cell" }, { part: "Switch", planned: "next to the battery", built: "after lamp 1" }] },
  "breadboard-led": { item: "Breadboard lamp", parts: [{ part: "Resistor", planned: "row 12", built: "row 12" }, { part: "Lamp long leg", planned: "row 14", built: "row 15" }, { part: "Return wire", planned: "blue rail", built: "blue rail" }] },
};
const mismatch = (p: PlanCheck) => p.parts.filter(x => x.planned !== x.built);
const planCheck: ForgeFocus<PlanCheck> = {
  inputs: planSchema, scenarios: PLANS, title: p => `Plan check: ${p.item.toLowerCase()}`,
  derive: (p, _g, reveal) => ({ rows: [...p.parts.map(x => ({ label: x.part, value: `plan: ${x.planned}; build: ${x.built}`, result: false })), ...p.parts.map(x => ({ label: `${x.part} matches`, value: x.planned === x.built ? "yes" : "no", result: true }))],
    verdict: `${mismatch(p).map(x => x.part).join(", ")} does not match the plan.`,
    figure: { alt: `Plan and build side by side for ${p.parts.map(x => x.part).join(", ")}.`, shapes: [{ t: "text", x: 110, y: 18, s: "Plan", tone: "ink" }, { t: "text", x: 220, y: 18, s: "Build", tone: "ink" }, ...p.parts.flatMap((x, i) => [{ t: "text" as const, x: 4, y: 48 + i * 36, s: x.part, tone: "ink" as const }, { t: "text" as const, x: 110, y: 48 + i * 36, s: x.planned, tone: "ink" as const }, { t: "rect" as const, x: 214, y: 32 + i * 36, w: 104, h: 24, tone: reveal ? x.planned === x.built ? "good" as const : "bad" as const : "muted" as const }, { t: "text" as const, x: 220, y: 48 + i * 36, s: x.built, tone: "ink" as const }])] } }),
  answer: p => mismatch(p)[0]!.part,
  distractors: p => {
    const ok = p.parts.filter(x => x.planned === x.built), m = mismatch(p)[0]!;
    return [{ label: ok[0]!.part, feedback: `The plan says ${ok[0]!.planned} and the build has ${ok[0]!.built}, so that part matches.` },
      { label: "Every part matches", feedback: `Look at ${m.part.toLowerCase()}: the plan says ${m.planned}, but the build has ${m.built}.` }];
  },
  construct: g => simple(g) ? "Check the build against the picture, one part at a time" : "Check a build against its labeled plan",
  prompt: p => `Here is the plan and the finished ${p.item.toLowerCase()}. Which part does not match the plan?`,
  hints: () => ["Read one row at a time and compare the two columns.", "A part matches only when plan and build say the same thing."],
  right: p => `${mismatch(p)[0]!.part} is the mismatch: the plan says ${mismatch(p)[0]!.planned}, the build has ${mismatch(p)[0]!.built}.`,
  beats: p => [
    { caption: `The plan lists each part of the ${p.item.toLowerCase()}. We check the build one part at a time.`, step: 3 },
    { caption: `${p.parts[0]!.part}: plan ${p.parts[0]!.planned}, build ${p.parts[0]!.built}.`, step: 4 },
    { caption: `${mismatch(p)[0]!.part} is different: ${mismatch(p)[0]!.planned} planned, ${mismatch(p)[0]!.built} built.`, why: "A labeled plan lets us find the exact part to fix instead of starting over.", step: 0 },
  ],
  claim: { type: "stands_means_matches", holds: p => mismatch(p).length === 0, make: p => ({ params: {},
    prompt: `Someone says: “The ${p.item.toLowerCase()} works, so it must match the plan.” Is that right?`,
    yes: `No. It can work and still differ: ${mismatch(p)[0]!.part.toLowerCase()} is ${mismatch(p)[0]!.built}, but the plan says ${mismatch(p)[0]!.planned}.`,
    no: `Right. Working is a test result; matching is a part-by-part check, and ${mismatch(p)[0]!.part.toLowerCase()} does not match.` }) },
  reteach: p => [{ caption: `Cover the build and read the plan aloud, then check each part. ${mismatch(p)[0]!.part} is the row that changes.`, why: "Checking every part catches a difference that a quick look misses.", step: 0 }],
};

export const DESIGN_FOCUSES = { define, compare, fair_test: fairTest, iterate, tradeoff, plan_check: planCheck };
export type DesignFocus = keyof typeof DESIGN_FOCUSES;
export const designModelSchema = forgeModelSchemaForKind("forge_design_cycle", DESIGN_FOCUSES);
export function generateDesignModel(family: ForgeFamily, focus: DesignFocus, g: ForgeGradeBand, scenarios: readonly [string, string, string], segmentId: string) {
  return buildForgeModel("forge_design_cycle", family, DESIGN_FOCUSES, focus, g, scenarios, segmentId);
}
