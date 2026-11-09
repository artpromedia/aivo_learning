import { z } from "zod";
import { sparkModelSchemaForKind, type SparkGradeBand } from "./spark-schema.js";
import { labModel, labTask, labTotal, type LabFacts } from "./spark-lab.js";

export function parseFormula(formula: string): Record<string, number> {
  const tokens = formula.match(/[A-Z][a-z]?|\d+|[()]/g);
  if (!tokens || tokens.join("") !== formula) throw new Error("Unsupported chemical formula");
  let index = 0;
  const multiplier = () => {
    if (!/^\d+$/.test(tokens[index] ?? "")) return 1;
    const n = Number(tokens[index++]);
    if (!Number.isSafeInteger(n) || n < 1 || n > 1000) throw new Error("Invalid subscript");
    return n;
  };
  const group = (nested: boolean): Record<string, number> => {
    const counts: Record<string, number> = {};
    while (index < tokens.length && tokens[index] !== ")") {
      let part: Record<string, number>;
      const token = tokens[index++]!;
      if (token === "(") {
        part = group(true);
        if (tokens[index++] !== ")") throw new Error("Unclosed formula group");
      } else if (/^[A-Z][a-z]?$/.test(token)) part = { [token]: 1 };
      else throw new Error("Expected element or group");
      const n = multiplier();
      for (const [element, count] of Object.entries(part)) counts[element] = (counts[element] ?? 0) + count * n;
    }
    if (!Object.keys(counts).length || !nested && index !== tokens.length) throw new Error("Empty or unmatched formula group");
    return counts;
  };
  return group(false);
}
export const REACTION_FOCUS_ASK = { balance: "balanced", mass: "remaining_mass", evidence: "evidence", bond_energy: "net_energy", rate: "faster", nuclear: "daughter", equilibrium: "net_direction" } as const;
export const REACTION_ASKS = ["balanced", "remaining_mass", "evidence", "net_energy", "faster", "daughter", "net_direction"] as const;
export const REACTION_CLAIMS = ["atoms_destroyed", "open_system_mass_loss_is_destruction", "color_change_always_chemical", "catalyst_used_up"] as const;
export type ReactionAsk = typeof REACTION_ASKS[number];
export type ReactionFocus = keyof typeof REACTION_FOCUS_ASK;
export interface ReactionSpec { focus: ReactionFocus; scenario: string; gradeBand: SparkGradeBand }
const text = z.string().min(1).max(160), number = z.number().finite(), species = z.object({ formula: text, coefficient: z.number().int().min(1).max(20) }).strict();
const row = z.object({ label: text, before: number, after: number }).strict();
const displaySchema = z.object({ givens: z.array(z.object({ label: text, value: text }).strict()), results: z.array(z.object({ label: text, value: text }).strict()),
  points: z.array(z.object({ x: number, y: number, radius: number.positive() }).strict()), shells: z.array(z.object({ radius: number.positive(), electrons: z.array(z.object({ x: number, y: number }).strict()) }).strict()), ledger: z.array(row) }).strict();
const derived = z.object({ equation: text, left: z.record(number), right: z.record(number), balanced: z.boolean(), remaining: number,
  evidence: text, netEnergy: number, energyLabel: text, faster: text, daughterZ: number, daughterA: number, daughter: text, nuclearConserved: z.boolean(), netDirection: text, display: displaySchema }).strict();
export const reactionStateSchema = z.object({
  view: z.enum(["balance", "mass", "evidence", "bond_energy", "rate", "nuclear", "equilibrium"]), gradeBand: z.enum(["prek2", "35", "68", "912"]), scenario: text, title: text, source: z.literal("simulated"),
  reactants: z.array(species).min(1).max(5), products: z.array(species).min(1).max(5),
  system: z.enum(["closed", "open"]), massBefore: number.positive(), escapedGas: number.nonnegative(),
  observations: z.array(z.object({ text, type: z.enum(["observation", "inference"]), confirmsNewSubstance: z.boolean() }).strict()).min(1).max(6),
  bonds: z.object({ broken: z.array(z.object({ label: text, count: number.int().positive(), energy: number.positive() }).strict()).min(1), formed: z.array(z.object({ label: text, count: number.int().positive(), energy: number.positive() }).strict()).min(1) }).strict(),
  conditions: z.array(z.object({ name: text, temperature: number.min(-273.15), concentration: number.positive(), surfaceArea: number.positive(), time: number.positive() }).strict()).length(2),
  catalystBefore: number.nonnegative(), catalystAfter: number.nonnegative(),
  nuclear: z.object({ mode: z.enum(["alpha", "beta", "fusion"]), protons: number.int().min(1).max(118), massNumber: number.int().min(1).max(300) }).strict(),
  forwardRate: number.nonnegative(), reverseRate: number.nonnegative(), derived,
}).strict().superRefine((s, ctx) => {
  try { for (const sp of [...s.reactants, ...s.products]) parseFormula(sp.formula); } catch { ctx.addIssue({ code: "custom", message: "Invalid species formula" }); }
  if (s.escapedGas > s.massBefore || s.system === "closed" && s.escapedGas !== 0) ctx.addIssue({ code: "custom", message: "Escaped mass must match the system boundary" });
  if (s.catalystBefore !== s.catalystAfter) ctx.addIssue({ code: "custom", message: "This catalyst model must preserve the catalyst" });
  if (s.nuclear.massNumber < s.nuclear.protons || s.nuclear.mode === "alpha" && (s.nuclear.protons < 3 || s.nuclear.massNumber < 5) || s.nuclear.mode === "fusion" && (s.nuclear.protons !== 1 || s.nuclear.massNumber !== 1)) ctx.addIssue({ code: "custom", message: "Invalid nuclear configuration" });
});
export type ReactionState = z.infer<ReturnType<typeof reactionStateSchema.innerType>>;
function atomTotals(species: ReactionState["reactants"]): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const sp of species) for (const [element, count] of Object.entries(parseFormula(sp.formula))) totals[element] = (totals[element] ?? 0) + count * sp.coefficient;
  return totals;
}
export function deriveReaction(s: ReactionState): ReactionState["derived"] {
  let left: Record<string, number> = {}, right: Record<string, number> = {};
  try { left = atomTotals(s.reactants); right = atomTotals(s.products); } catch { /* Invalid formulas are rejected by the state schema. */ }
  const elements = [...new Set([...Object.keys(left), ...Object.keys(right)])].sort();
  const balanced = elements.length > 0 && elements.every(el => left[el] === right[el]);
  const side = (xs: ReactionState["reactants"]) => xs.map(sp => `${sp.coefficient === 1 ? "" : sp.coefficient}${sp.formula}`).join(" + ");
  const equation = `${side(s.reactants)} → ${side(s.products)}`;
  const remaining = labTotal([s.massBefore, -s.escapedGas]).value;
  const evidence = s.observations.some(o => o.type === "observation" && o.confirmsNewSubstance) ? "Evidence supports new substances" : "Only physical change is supported";
  const sum = (xs: ReactionState["bonds"]["broken"]) => xs.reduce((a, b) => a + b.count * b.energy, 0);
  const netEnergy = sum(s.bonds.broken) - sum(s.bonds.formed), energyLabel = `${netEnergy > 0 ? "+" : ""}${netEnergy} kJ: ${netEnergy < 0 ? "exothermic" : netEnergy > 0 ? "endothermic" : "no net energy change"}`;
  const a = s.conditions[0]!, b = s.conditions[1]!, faster = a.time === b.time ? "Same completion time" : a.time < b.time ? a.name : b.name;
  const n = s.nuclear, daughterZ = n.mode === "alpha" ? n.protons - 2 : n.mode === "beta" ? n.protons + 1 : 2, daughterA = n.mode === "alpha" ? n.massNumber - 4 : n.mode === "beta" ? n.massNumber : 4;
  const nuclearConserved = n.mode === "fusion" ? daughterZ + 2 === 4 * n.protons && daughterA === 4 * n.massNumber : daughterZ + (n.mode === "alpha" ? 2 : -1) === n.protons && daughterA + (n.mode === "alpha" ? 4 : 0) === n.massNumber;
  const daughter = `Z = ${daughterZ}, A = ${daughterA}`;
  const netDirection = s.forwardRate === s.reverseRate ? "No net change; both directions continue" : s.forwardRate > s.reverseRate ? "Net forward reaction" : "Net reverse reaction";
  const display: LabFacts = { givens: [], results: [], points: [], shells: [], ledger: [] };
  if (s.view === "balance") {
    display.givens = [{ label: "Equation", value: equation }]; display.ledger = elements.map(el => ({ label: el, before: left[el] ?? 0, after: right[el] ?? 0 }));
    display.results = [{ label: "Atom balance", value: balanced ? "Balanced" : "Not balanced" }];
  } else if (s.view === "mass") {
    display.givens = [{ label: "System", value: s.system }, { label: "Before / escaped gas", value: `${s.massBefore} / ${s.escapedGas} g` }];
    display.ledger = [{ label: "Mass including escaped gas / g", before: s.massBefore, after: labTotal([remaining, s.escapedGas]).value }]; display.results = [{ label: "Mass still on the balance", value: `${remaining} g` }];
  } else if (s.view === "evidence") {
    display.givens = s.observations.map(o => ({ label: s.gradeBand === "prek2" ? o.type === "observation" ? "What we saw" : "A guess about why" : o.type === "observation" ? "Observation" : "Inference", value: o.text }));
    display.results = [{ label: "Supported conclusion", value: evidence }];
  } else if (s.view === "bond_energy") {
    display.givens = [{ label: "Reaction", value: equation }, ...s.bonds.broken.map(bond => ({ label: `Break ${bond.label}`, value: `${bond.count} × ${bond.energy} kJ` })), ...s.bonds.formed.map(bond => ({ label: `Form ${bond.label}`, value: `${bond.count} × ${bond.energy} kJ` }))];
    display.results = [{ label: "Net modeled bond energy", value: energyLabel }];
  } else if (s.view === "rate") {
    display.givens = s.conditions.map(c => ({ label: c.name, value: `${c.temperature} °C; ${c.concentration} mol/L; ${c.surfaceArea} cm²; ${c.time} s` }));
    display.givens.push({ label: "Catalyst before / after", value: `${s.catalystBefore} / ${s.catalystAfter} g` }); display.results = [{ label: "Faster", value: faster }];
  } else if (s.view === "equilibrium") {
    display.givens = [{ label: "Forward / reverse rate in the sealed model", value: `${s.forwardRate} / ${s.reverseRate} amount units/s` }]; display.results = [{ label: "Net direction", value: netDirection }];
  } else {
    display.givens = [{ label: n.mode === "fusion" ? "Net proton-chain fusion model" : `${n.mode === "alpha" ? "Alpha" : "Beta-minus"} decay`, value: `Z = ${n.protons}, A = ${n.massNumber}${n.mode === "fusion" ? "; four hydrogen nuclei" : ""}` },
      { label: "Emitted particles", value: n.mode === "alpha" ? "Helium nucleus: Z = 2, A = 4" : n.mode === "beta" ? "Electron: charge number −1, A = 0; antineutrino: 0, 0" : "Two positrons: charge number +1, A = 0 each; two neutrinos: 0, 0" }];
    display.results = [{ label: "Daughter nucleus", value: daughter }];
    display.ledger = [{ label: "Charge number including emitted particles", before: n.mode === "fusion" ? 4 : n.protons, after: daughterZ + (n.mode === "alpha" ? 2 : n.mode === "beta" ? -1 : 2) }, { label: "Mass number", before: n.mode === "fusion" ? 4 : n.massNumber, after: daughterA + (n.mode === "alpha" ? 4 : 0) }];
  }
  return { equation, left, right, balanced, remaining, evidence, netEnergy, energyLabel, faster, daughterZ, daughterA, daughter, nuclearConserved, netDirection, display };
}
export function reactionAnswer(s: ReactionState, ask: ReactionAsk): string {
  const d = deriveReaction(s);
  return ({ balanced: d.balanced ? "Balanced: every element is conserved" : "Not balanced: some counts differ", remaining_mass: `${d.remaining} g`, evidence: d.evidence, net_energy: d.energyLabel, faster: d.faster, daughter: d.daughter, net_direction: d.netDirection })[ask];
}
export function reactionClaim(_s: ReactionState, _claim: { type: typeof REACTION_CLAIMS[number] }): boolean { return false; }
export const reactionModelSchema = sparkModelSchemaForKind("reaction_ledger", { state: reactionStateSchema.innerType(), focuses: ["balance", "mass", "evidence", "bond_energy", "rate", "nuclear", "equilibrium"], asks: [...REACTION_ASKS], claims: [...REACTION_CLAIMS], derive: deriveReaction, answer: reactionAnswer, claim: reactionClaim }).superRefine((m, ctx) => {
  for (const s of [...m.beats.map(b => b.state), m.guided.state, m.misconception.state, ...m.misconception.reteach.map(b => b.state), m.misconception.fresh.state]) if (!reactionStateSchema.safeParse(s).success) ctx.addIssue({ code: "custom", message: "Invalid reaction ledger" });
});
export type ReactionModel = z.infer<typeof reactionModelSchema>;
export const REACTION_SCENARIOS: Record<ReactionFocus, readonly string[]> = {
  balance: ["hydrogen-plus-oxygen-to-water", "methane-combustion-ledger", "calcium-hydroxide-neutralization"],
  mass: ["closed-water-formation", "open-baking-soda-model", "open-carbonate-model"], evidence: ["gas-and-temperature-observations", "copper-oxide-observations", "melting-colored-ice"],
  bond_energy: ["hydrogen-oxygen-bond-ledger", "virtual-closed-heat-pack-energy-ledger", "nitrogen-oxygen-bond-ledger"],
  rate: ["two-temperatures-and-reaction-times", "two-concentrations-and-reaction-times", "two-surface-areas-and-reaction-times"],
  nuclear: ["uranium-alpha-decay-ledger", "carbon-beta-decay-ledger", "hydrogen-fusion-to-helium-ledger", "radium-alpha-decay-ledger"],
  equilibrium: ["sealed-reaction-mixture-after-heating", "sealed-equilibrium-with-equal-rates", "sealed-mixture-with-faster-reverse-rate"],
};
const sp = (formula: string, coefficient = 1) => ({ formula, coefficient });
export function reactionScenario(spec: ReactionSpec, scenario: string, offset = 0): ReactionState {
  const j = REACTION_SCENARIOS[spec.focus].indexOf(scenario); if (j < 0) throw new Error("Unknown reaction scenario");
  const equations = [ [[sp("H2", 2), sp("O2")], [sp("H2O", 2)]], [[sp("CH4"), sp("O2", 2)], [sp("CO2"), sp("H2O", 2)]], [[sp("Ca(OH)2"), sp("HCl", 2)], [sp("CaCl2"), sp("H2O", 2)]] ];
  const equation = equations[j % 3]!;
  const broken = [[{ label: "H–H", count: 2, energy: 436 }, { label: "O=O", count: 1, energy: 498 }], [{ label: "H–H", count: 1, energy: 436 }, { label: "Cl–Cl", count: 1, energy: 243 }], [{ label: "N≡N", count: 1, energy: 945 }, { label: "O=O", count: 1, energy: 498 }]][j % 3]!;
  const formed = [[{ label: "O–H", count: 4, energy: 463 }], [{ label: "H–Cl", count: 2, energy: 431 }], [{ label: "N–O", count: 2, energy: 631 }]][j % 3]!;
  const state = { view: spec.focus, gradeBand: spec.gradeBand, scenario, title: ({ balance: ["Water formation ledger", "Methane combustion ledger", "Neutralization ledger"], mass: ["Closed-container model", "Open gas-producing model", "Open carbonate model"], evidence: ["Simulated gas and temperature record", "Simulated copper oxidation record", "Colored ice melting in the model"], bond_energy: ["Water bond-energy model", "Hydrogen chloride bond-energy model", "Nitrogen monoxide bond-energy model"], rate: ["Temperature comparison", "Concentration comparison", "Surface-area comparison"], nuclear: ["Uranium-238 alpha decay", "Carbon-14 beta-minus decay", "Hydrogen fusion net ledger", "Radium-226 alpha decay"], equilibrium: ["Heated sealed mixture", "Dynamic equilibrium", "Reverse-favored sealed mixture"] })[spec.focus][j]!, source: "simulated",
    reactants: equation[0], products: equation[1], system: j === 0 ? "closed" : "open", massBefore: 20 + offset, escapedGas: j === 0 ? 0 : j * 2,
    observations: j === 2 ? [{ text: "Colored solid water becomes liquid; the dye remains the same substance.", type: "observation", confirmsNewSubstance: false }, { text: "A color difference alone proves a reaction.", type: "inference", confirmsNewSubstance: false }] : [{ text: j === 0 ? "In the simulated baking soda and vinegar record, a gas test identifies carbon dioxide; the temperature changes." : "The simulated copper sample gains a black coating identified as copper oxide.", type: "observation", confirmsNewSubstance: true }, { text: "The product evidence supports a new substance, not just a new appearance.", type: "inference", confirmsNewSubstance: false }],
    bonds: { broken, formed }, conditions: [{ name: "Reference condition", temperature: 20, concentration: 1, surfaceArea: 1, time: 60 }, { name: ["Warmer model", "More concentrated model", "Smaller pieces model"][j % 3], temperature: j === 0 ? 40 : 20, concentration: j === 1 ? 2 : 1, surfaceArea: j === 2 ? 4 : 1, time: 30 - j * 5 }],
    catalystBefore: 0.5, catalystAfter: 0.5, nuclear: j === 2 ? { mode: "fusion", protons: 1, massNumber: 1 } : j === 1 ? { mode: "beta", protons: 6, massNumber: 14 } : j === 3 ? { mode: "alpha", protons: 88, massNumber: 226 } : { mode: "alpha", protons: 92, massNumber: 238 },
    forwardRate: [2, 1, 1][j % 3], reverseRate: [1, 1, 2][j % 3], derived: {} } as ReactionState;
  if (spec.focus === "bond_energy") { state.reactants = j === 0 ? [sp("H2", 2), sp("O2")] : j === 1 ? [sp("H2"), sp("Cl2")] : [sp("N2"), sp("O2")]; state.products = j === 0 ? [sp("H2O", 2)] : j === 1 ? [sp("HCl", 2)] : [sp("NO", 2)]; }
  if (spec.focus === "balance" && j === 1) state.products[1]!.coefficient = 1;
  return { ...state, derived: deriveReaction(state) };
}
function reactionTask(s: ReactionState, ask: ReactionAsk, id: string, segment: string): ReactionModel["guided"] {
  const d = s.derived, wrong = (label: string, feedback: string) => ({ label, feedback });
  const mismatch = [...new Set([...Object.keys(d.left), ...Object.keys(d.right)])].find(el => d.left[el] !== d.right[el]) ?? Object.keys(d.left)[0]!;
  const alternatives: Record<ReactionAsk, { label: string; feedback: string }[]> = {
    balanced: [wrong("Balanced: every element is conserved", `${d.equation} has ${d.left[mismatch] ?? 0} ${mismatch} atoms before but ${d.right[mismatch] ?? 0} after; similar molecule counts do not guarantee equal atom counts.`), wrong("Not balanced: some counts differ", `The ${d.equation} ledger matches every element on both sides; different molecules can still conserve atoms.`), wrong("Balanced only if formulas are changed", `Changing a subscript changes the substance in ${d.equation}; balancing changes coefficients instead.`)],
    remaining_mass: [wrong(`${s.massBefore} g`, `${s.escapedGas} g of gas left the open boundary, so the original ${s.massBefore} g is not all on the balance.`), wrong(`${s.massBefore + s.escapedGas} g`, `Adding ${s.escapedGas} g counts escaped gas twice; it was part of the starting ${s.massBefore} g.`), wrong(`${s.massBefore / 2} g`, `Dividing ${s.massBefore} g between product labels does not halve the total material remaining in the system.`), wrong(`${s.massBefore * 2} g`, `Two product labels do not create twice the starting ${s.massBefore} g; count conserved mass, not the number of substances.`)],
    evidence: [wrong("Evidence supports new substances", "The colored ice record still identifies water and the same dye; a changed appearance alone does not identify a new substance."), wrong("Only physical change is supported", `${s.observations[0]!.text} Identified products provide more than a change in appearance.`), wrong("Any color change proves a chemical reaction", "Colored ice and liquid water can look different without making new water substances; color is evidence to investigate, not a universal test.")],
    net_energy: [wrong(`${-d.netEnergy} kJ: ${d.netEnergy < 0 ? "endothermic" : "exothermic"}`, `Reversing the subtraction reverses the sign; breaking bonds costs energy and forming bonds releases it in ${d.equation}.`), wrong(`${s.bonds.broken.reduce((a, b) => a + b.count * b.energy, 0)} kJ: endothermic`, `This counts only the broken bonds in ${d.equation} and omits the energy released by formed bonds.`)],
    faster: [wrong(s.conditions[0]!.name, `The reference takes ${s.conditions[0]!.time} s, longer than ${s.conditions[1]!.time} s for the same completion point.`), wrong("Same completion time", `${s.conditions[0]!.time} s and ${s.conditions[1]!.time} s are not equal; compare measured times while checking the unchanged conditions.`)],
    daughter: [wrong(`Z = ${s.nuclear.protons}, A = ${s.nuclear.massNumber}`, `Keeping the original nucleus ignores the ${s.nuclear.mode === "fusion" ? "four input nuclei and emitted positrons" : "emitted particle's charge and mass numbers"}.`), wrong(`Z = ${d.daughterZ + 1}, A = ${d.daughterA + 1}`, `Adding one to both values would give totals inconsistent with input Z = ${s.nuclear.protons}, A = ${s.nuclear.massNumber}.`)],
    net_direction: ["No net change; both directions continue", "Net forward reaction", "Net reverse reaction"].map(label => wrong(label, `The conclusion “${label}” must match forward ${s.forwardRate} and reverse ${s.reverseRate}; equal nonzero rates do not mean both reactions stopped.`)),
  };
  const prompt: Record<ReactionAsk, string> = { balanced: "Do the coefficients conserve every element?", remaining_mass: "What mass remains on the balance?", evidence: "What conclusion does the product evidence support?", net_energy: "What is the net modeled energy: broken minus formed?", faster: "Which condition reaches the same completion point faster?", daughter: "What are Z and A of the product nucleus?", net_direction: "What net direction do the two rates support?" };
  const right: Record<ReactionAsk, string> = { balanced: `Counting each element gives ${Object.keys(d.left).map(el => `${el}: ${d.left[el]} before, ${d.right[el] ?? 0} after`).join("; ")}. ${d.balanced ? "Every count matches." : "At least one count differs, so adjust coefficients."}`, remaining_mass: `${s.massBefore} − ${s.escapedGas} = ${d.remaining} g remains; including escaped gas restores the total ${s.massBefore} g.`, evidence: `The observation record and product identification support: ${d.evidence.toLowerCase()}; an inference is not itself a measured product.`, net_energy: `Breaking needs ${s.bonds.broken.reduce((a, b) => a + b.count * b.energy, 0)} kJ; forming releases ${s.bonds.formed.reduce((a, b) => a + b.count * b.energy, 0)} kJ. Their difference gives ${d.energyLabel}.`, faster: `${s.conditions[1]!.time} s is shorter than ${s.conditions[0]!.time} s for the same endpoint, so ${d.faster.toLowerCase()} is faster in this simulated comparison.`, daughter: `${s.nuclear.mode === "alpha" ? "Subtract the emitted helium nucleus's Z = 2 and A = 4" : s.nuclear.mode === "beta" ? "An emitted electron has charge number −1 and A = 0, so the daughter gains one proton at fixed A" : "Four hydrogen nuclei give helium plus two positrons and two neutrinos; total charge number and mass number remain 4"}: ${d.daughter}.`, net_direction: `${s.forwardRate} forward and ${s.reverseRate} reverse give ${d.netDirection.toLowerCase()}; the rates describe continuing processes.` };
  const firstHint: Record<ReactionAsk, string> = { balanced: "Track each element separately.", remaining_mass: "Decide which material is inside the system boundary.", evidence: "Distinguish a recorded product check from an explanation.", net_energy: "Breaking costs energy; forming releases energy.", faster: "For the same completion point, shorter time means faster.", daughter: "Track charge number and mass number separately, including emitted particles.", net_direction: "Compare the two continuing rates, not just the amount present." };
  return labTask(s, ask, id, segment, `${s.title}. ${prompt[ask]}`, reactionAnswer(s, ask), alternatives[ask], [firstHint[ask], `Look at ${s.view === "balance" || s.view === "nuclear" ? "both columns of the ledger" : s.view === "evidence" ? "the labeled observations and the product check" : s.view === "rate" ? "both recorded times and the condition that differs" : s.view === "bond_energy" ? "both groups of broken and formed bonds" : "the two quantities in the given record"}.`], right[ask]);
}
export function generateReactionModel(spec: ReactionSpec, scenario: string, freshScenario: string, segment: string, offset = 0): ReactionModel {
  const s = reactionScenario(spec, scenario, offset), fresh = reactionScenario(spec, freshScenario, offset);
  const type = spec.focus === "evidence" ? "color_change_always_chemical" : spec.focus === "rate" ? "catalyst_used_up" : spec.focus === "mass" ? "open_system_mass_loss_is_destruction" : "atoms_destroyed";
  const claimState = type === "color_change_always_chemical" ? reactionScenario({ ...spec, focus: "evidence" }, "melting-colored-ice") : type === "open_system_mass_loss_is_destruction" ? reactionScenario({ ...spec, focus: "mass" }, "open-baking-soda-model") : type === "atoms_destroyed" ? reactionScenario({ ...spec, focus: "balance" }, "hydrogen-plus-oxygen-to-water") : s;
  const claimText = { atoms_destroyed: "A chemical reaction destroys atoms when products appear.", open_system_mass_loss_is_destruction: "A lower open-system balance reading means matter was destroyed.", color_change_always_chemical: "Every change in color proves a chemical reaction.", catalyst_used_up: "A catalyst must be used up to make the reaction faster." }[type];
  const repair = type === "atoms_destroyed" ? "In 2H2 + O2 → 2H2O, four hydrogen atoms and two oxygen atoms remain. The atoms rearrange; none disappear." : type === "open_system_mass_loss_is_destruction" ? "The model starts with 20 g; 2 g escapes as gas and 18 g remains. Counting both sides of the open boundary restores 20 g." : type === "color_change_always_chemical" ? "Colored ice changes appearance while remaining water with the same dye. Color alone does not identify a new substance." : "The catalyst is 0.5 g before and 0.5 g after in this model. A changed rate does not imply that the catalyst was consumed.";
  const d = s.derived.display;
  return reactionModelSchema.parse(labModel("reaction_ledger", spec.focus, s, fresh, REACTION_FOCUS_ASK[spec.focus], segment, reactionTask,
    [`${s.title}. This is a simulated record, never an instruction for a home experiment.`, `${d.givens[0]!.label}: ${d.givens[0]!.value}.`,
      spec.focus === "bond_energy" ? "These are average bond-energy estimates for the stated equation, not exact laboratory reaction energies." : spec.focus === "nuclear" ? "Mass number counts nucleons, not exact rest mass. Nuclear energy accounts for the mass difference; charge includes emitted leptons." : "Separate recorded observations from explanations, and keep the system boundary explicit.",
      reactionTask(s, REACTION_FOCUS_ASK[spec.focus], "worked-example", segment).right], spec.focus === "nuclear" ? "Conserve charge number and mass number including emitted particles; elements can change in nuclear processes." : "Track atoms, charge or mass through the whole stated boundary before drawing a conclusion.", claimState, type, claimText, repair));
}
