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
export function chemicalFormulaTokens(formula: string): NonNullable<LabFacts["formulas"]>[number] {
  parseFormula(formula);
  return { formula, parts: formula.match(/[A-Z][a-z]?|\d+|[()]/g)!.map(text => ({ text, subscript: /^\d/.test(text) })) };
}
export const REACTION_FOCUS_ASK = { balance: "balanced", mass: "remaining_mass", evidence: "evidence", bond_energy: "net_energy", rate: "faster", nuclear: "daughter", equilibrium: "net_direction", electron_products: "product_formula" } as const;
export const REACTION_ASKS = ["balanced", "remaining_mass", "evidence", "net_energy", "faster", "daughter", "net_direction", "product_formula"] as const;
export const REACTION_CLAIMS = ["atoms_destroyed", "open_system_mass_loss_is_destruction", "color_change_always_chemical", "catalyst_used_up"] as const;
export type ReactionAsk = typeof REACTION_ASKS[number];
export type ReactionFocus = keyof typeof REACTION_FOCUS_ASK;
export interface ReactionSpec { focus: ReactionFocus; scenario: string; gradeBand: SparkGradeBand }
const text = z.string().min(1).max(160), number = z.number().finite(), species = z.object({ formula: text, coefficient: z.number().int().min(1).max(20) }).strict();
const row = z.object({ label: text, before: number, after: number }).strict();
const displaySchema = z.object({ givens: z.array(z.object({ label: text, value: text }).strict()), results: z.array(z.object({ label: text, value: text }).strict()),
  points: z.array(z.object({ x: number, y: number, radius: number.positive() }).strict()), shells: z.array(z.object({ radius: number.positive(), electrons: z.array(z.object({ x: number, y: number }).strict()) }).strict()), ledger: z.array(row), formulas: z.array(z.object({ formula: text, parts: z.array(z.object({ text, subscript: z.boolean() }).strict()) }).strict()).optional() }).strict();
const derived = z.object({ equation: text, left: z.record(number), right: z.record(number), balanced: z.boolean(), remaining: number,
  evidence: text, netEnergy: number, energyLabel: text, faster: text, daughterZ: number, daughterA: number, daughter: text, nuclearConserved: z.boolean(), netDirection: text, display: displaySchema }).strict();
export const reactionStateSchema = z.object({
  ions: z.object({ metal: z.enum(["Na", "Mg", "Al"]), charge: z.number().int().min(1).max(3) }).strict(),
  view: z.enum(["ion_products", "balance", "mass", "evidence", "bond_energy", "rate", "nuclear", "equilibrium"]), gradeBand: z.enum(["prek2", "35", "68", "912"]), scenario: text, title: text, source: z.literal("simulated"),
  reactants: z.array(species).min(1).max(5), products: z.array(species).min(1).max(5),
  system: z.enum(["closed", "open"]), massBefore: number.positive(), escapedGas: number.nonnegative(),
  observations: z.array(z.object({ text, type: z.enum(["observation", "inference"]), confirmsNewSubstance: z.boolean() }).strict()).min(1).max(6),
  bonds: z.object({ broken: z.array(z.object({ label: text, count: number.int().positive(), energy: number.positive() }).strict()).min(1), formed: z.array(z.object({ label: text, count: number.int().positive(), energy: number.positive() }).strict()).min(1) }).strict(),
  conditions: z.array(z.object({ name: text, temperature: number.min(-273.15), concentration: number.positive(), surfaceArea: number.positive(), time: number.positive() }).strict()).length(2),
  catalystBefore: number.nonnegative(), catalystAfter: number.nonnegative(),
  nuclear: z.object({ mode: z.enum(["alpha", "beta", "fusion", "fission"]), protons: number.int().min(1).max(118), massNumber: number.int().min(1).max(300) }).strict(),
  forwardRate: number.nonnegative(), reverseRate: number.nonnegative(), derived,
}).strict().superRefine((s, ctx) => {
  try { for (const sp of [...s.reactants, ...s.products]) parseFormula(sp.formula); } catch { ctx.addIssue({ code: "custom", message: "Invalid species formula" }); }
  if (s.escapedGas > s.massBefore || s.system === "closed" && s.escapedGas !== 0) ctx.addIssue({ code: "custom", message: "Escaped mass must match the system boundary" });
  if (s.catalystBefore !== s.catalystAfter) ctx.addIssue({ code: "custom", message: "This catalyst model must preserve the catalyst" });
  if (s.ions.charge !== ({ Na: 1, Mg: 2, Al: 3 })[s.ions.metal]) ctx.addIssue({ code: "custom", message: "Metal ion charge must match the stated outer-electron transfer" });
  if (s.nuclear.massNumber < s.nuclear.protons || s.nuclear.mode === "alpha" && (s.nuclear.protons < 3 || s.nuclear.massNumber < 5) || s.nuclear.mode === "fusion" && (s.nuclear.protons !== 1 || s.nuclear.massNumber !== 1) || s.nuclear.mode === "fission" && (s.nuclear.protons !== 92 || s.nuclear.massNumber !== 235)) ctx.addIssue({ code: "custom", message: "Invalid nuclear configuration" });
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
  const n = s.nuclear, daughterZ = n.mode === "alpha" ? n.protons - 2 : n.mode === "beta" ? n.protons + 1 : n.mode === "fission" ? 56 : 2, daughterA = n.mode === "alpha" ? n.massNumber - 4 : n.mode === "beta" ? n.massNumber : n.mode === "fission" ? 141 : 4;
  const nuclearConserved = n.mode === "fission" ? n.protons === 92 && n.massNumber === 235 && daughterZ + 36 === 92 && daughterA + 92 + 3 === 236 : n.mode === "fusion" ? daughterZ + 2 === 4 * n.protons && daughterA === 4 * n.massNumber : daughterZ + (n.mode === "alpha" ? 2 : -1) === n.protons && daughterA + (n.mode === "alpha" ? 4 : 0) === n.massNumber;
  const daughter = `Z = ${daughterZ}, A = ${daughterA}`;
  const netDirection = s.forwardRate === s.reverseRate ? s.forwardRate === 0 ? "No net change; both rates are zero" : "No net change; both directions continue" : s.forwardRate > s.reverseRate ? "Net forward reaction" : "Net reverse reaction";
  const display: LabFacts = { givens: [], results: [], points: [], shells: [], ledger: [] };
  if (s.view === "ion_products") {
    display.givens = [{ label: "Ions from outer-electron transfer", value: `${s.ions.metal}: +${s.ions.charge}; Cl: −1; neutral product required` }];
    display.givens.push({ label: "Outer-electron pattern", value: `${s.ions.metal} loses ${s.ions.charge} outer ${s.ions.charge === 1 ? "electron" : "electrons"}; each chlorine atom gains one electron` });
    display.results = [{ label: "Neutral formula unit", value: `${s.ions.metal}Cl${s.ions.charge === 1 ? "" : s.ions.charge}` }];
  } else if (s.view === "balance") {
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
    display.givens = [{ label: "Reversible reaction: forward is endothermic", value: `${equation}; warming favors NO2, cooling favors N2O4` }, { label: "Forward / reverse rate in the sealed model", value: `${s.forwardRate} / ${s.reverseRate} amount units/s` }]; display.results = [{ label: "Net direction", value: netDirection }];
  } else {
    display.givens = [{ label: n.mode === "fusion" ? "Net proton-chain fusion model" : `${n.mode === "alpha" ? "Alpha" : "Beta-minus"} decay`, value: `Z = ${n.protons}, A = ${n.massNumber}${n.mode === "fusion" ? "; four hydrogen nuclei" : ""}` },
      { label: "Emitted particles", value: n.mode === "alpha" ? "Helium nucleus: Z = 2, A = 4" : n.mode === "beta" ? "Electron: charge number −1, A = 0; antineutrino: 0, 0" : "Two positrons: charge number +1, A = 0 each; two neutrinos: 0, 0" }];
    display.results = [{ label: "Daughter nucleus", value: daughter }];
    display.ledger = [{ label: "Charge number including emitted particles", before: n.mode === "fusion" ? 4 : n.protons, after: daughterZ + (n.mode === "alpha" ? 2 : n.mode === "beta" ? -1 : 2) }, { label: "Mass number", before: n.mode === "fusion" ? 4 : n.massNumber, after: daughterA + (n.mode === "alpha" ? 4 : 0) }];
  }
  if (s.view === "nuclear" && n.mode === "fission") {
    display.givens = [{ label: "Neutron-induced fission", value: "U-235 + neutron → Ba-141 + Kr-92 + 3 neutrons" }];
    display.results = [{ label: "Barium fragment", value: daughter }];
    display.ledger = [{ label: "Charge number: barium plus krypton", before: 92, after: 56 + 36 }, { label: "Mass number including all neutrons", before: 235 + 1, after: 141 + 92 + 3 }];
  }
  if (s.view === "nuclear" && n.mode === "fusion") display.givens.push({ label: "Source of the Sun's energy", value: "A small loss of rest mass appears as released energy; charge and mass number remain conserved" });
  display.formulas = [...new Set([...s.reactants, ...s.products].map(r => r.formula))].flatMap(formula => { try { return [chemicalFormulaTokens(formula)]; } catch { return []; } });
  if (s.view === "ion_products") display.formulas.push(...[`${s.ions.metal}Cl`, `${s.ions.metal}Cl2`, `${s.ions.metal}Cl3`, `${s.ions.metal}2Cl`].map(chemicalFormulaTokens));
  return { equation, left, right, balanced, remaining, evidence, netEnergy, energyLabel, faster, daughterZ, daughterA, daughter, nuclearConserved, netDirection, display };
}
export function reactionAnswer(s: ReactionState, ask: ReactionAsk): string {
  const d = deriveReaction(s);
  if (ask === "product_formula") return `${s.ions.metal}Cl${s.ions.charge === 1 ? "" : s.ions.charge}`;
  return ({ balanced: d.balanced ? "Balanced: every element is conserved" : "Not balanced: some counts differ", remaining_mass: `${d.remaining} g`, evidence: d.evidence, net_energy: d.energyLabel, faster: d.faster, daughter: d.daughter, net_direction: d.netDirection, product_formula: "No ionic product" })[ask];
}
export function reactionClaim(_s: ReactionState, _claim: { type: typeof REACTION_CLAIMS[number] }): boolean { return false; }
export const reactionModelSchema = sparkModelSchemaForKind("reaction_ledger", { state: reactionStateSchema.innerType(), focuses: Object.keys(REACTION_FOCUS_ASK) as [ReactionFocus, ...ReactionFocus[]], asks: [...REACTION_ASKS], claims: [...REACTION_CLAIMS], derive: deriveReaction, answer: reactionAnswer, claim: reactionClaim }).superRefine((m, ctx) => {
  for (const s of [...m.beats.map(b => b.state), m.guided.state, m.misconception.state, ...m.misconception.reteach.map(b => b.state), m.misconception.fresh.state]) if (!reactionStateSchema.safeParse(s).success) ctx.addIssue({ code: "custom", message: "Invalid reaction ledger" });
});
export type ReactionModel = z.infer<typeof reactionModelSchema>;
export const REACTION_SCENARIOS: Record<ReactionFocus, readonly string[]> = {
  electron_products: ["sodium-chloride-charge-pattern", "magnesium-chloride-charge-pattern", "aluminum-chloride-charge-pattern"],
  balance: ["hydrogen-plus-oxygen-to-water", "methane-combustion-ledger", "calcium-hydroxide-neutralization"],
  mass: ["closed-water-formation", "open-baking-soda-model", "open-carbonate-model"], evidence: ["gas-and-temperature-observations", "copper-oxide-observations", "melting-colored-ice"],
  bond_energy: ["hydrogen-oxygen-bond-ledger", "virtual-closed-heat-pack-energy-ledger", "nitrogen-oxygen-bond-ledger"],
  rate: ["two-temperatures-and-reaction-times", "two-concentrations-and-reaction-times", "two-surface-areas-and-reaction-times"],
  nuclear: ["uranium-alpha-decay-ledger", "carbon-beta-decay-ledger", "hydrogen-fusion-to-helium-ledger", "radium-alpha-decay-ledger", "uranium-neutron-fission-ledger"],
  equilibrium: ["sealed-reaction-mixture-after-heating", "sealed-equilibrium-with-equal-rates", "sealed-mixture-with-faster-reverse-rate"],
};
const sp = (formula: string, coefficient = 1) => ({ formula, coefficient });
export function reactionScenario(spec: ReactionSpec, scenario: string, offset = 0): ReactionState {
  const j = REACTION_SCENARIOS[spec.focus].indexOf(scenario); if (j < 0) throw new Error("Unknown reaction scenario");
  const equations = [ [[sp("H2", 2), sp("O2")], [sp("H2O", 2)]], [[sp("CH4"), sp("O2", 2)], [sp("CO2"), sp("H2O", 2)]], [[sp("Ca(OH)2"), sp("HCl", 2)], [sp("CaCl2"), sp("H2O", 2)]] ];
  const equation = equations[j % 3]!;
  const broken = [[{ label: "H–H", count: 2, energy: 436 }, { label: "O=O", count: 1, energy: 498 }], [{ label: "H–H", count: 1, energy: 436 }, { label: "Cl–Cl", count: 1, energy: 243 }], [{ label: "N≡N", count: 1, energy: 945 }, { label: "O=O", count: 1, energy: 498 }]][j % 3]!;
  const formed = [[{ label: "O–H", count: 4, energy: 463 }], [{ label: "H–Cl", count: 2, energy: 431 }], [{ label: "N–O", count: 2, energy: 631 }]][j % 3]!;
  const state = { view: spec.focus === "electron_products" ? "ion_products" : spec.focus,
    ions: { metal: ["Na", "Mg", "Al"][j % 3], charge: j % 3 + 1 }, gradeBand: spec.gradeBand, scenario, title: ({ electron_products: ["Sodium outer-electron transfer", "Magnesium outer-electron transfer", "Aluminum outer-electron transfer"], balance: ["Water formation ledger", "Methane combustion ledger", "Neutralization ledger"], mass: ["Closed-container model", "Open gas-producing model", "Open carbonate model"], evidence: ["Simulated gas and temperature record", "Simulated copper oxidation record", "Colored ice melting in the model"], bond_energy: ["Water bond-energy model", "Hydrogen chloride bond-energy model", "Nitrogen monoxide bond-energy model"], rate: ["Temperature comparison", "Concentration comparison", "Surface-area comparison"], nuclear: ["Uranium-238 alpha decay", "Carbon-14 beta-minus decay", "Hydrogen fusion net ledger", "Radium-226 alpha decay", "Neutron-induced uranium fission"], equilibrium: ["Heated sealed mixture", "Dynamic equilibrium", "Reverse-favored sealed mixture"] })[spec.focus][j]!, source: "simulated",
    reactants: equation[0], products: equation[1], system: j === 0 ? "closed" : "open", massBefore: 20 + offset, escapedGas: j === 0 ? 0 : j * 2,
    observations: j === 2 ? [{ text: "Colored solid water becomes liquid; the dye remains the same substance.", type: "observation", confirmsNewSubstance: false }, { text: "A color difference alone proves a reaction.", type: "inference", confirmsNewSubstance: false }] : [{ text: j === 0 ? "In the simulated baking soda and vinegar record, a gas test identifies carbon dioxide; the temperature changes." : "The simulated copper sample gains a black coating identified as copper oxide.", type: "observation", confirmsNewSubstance: true }, { text: "The product evidence supports a new substance, not just a new appearance.", type: "inference", confirmsNewSubstance: false }],
    bonds: { broken, formed }, conditions: [{ name: "Reference condition", temperature: 20, concentration: 1, surfaceArea: 1, time: 60 }, { name: ["Warmer model", "More concentrated model", "Smaller pieces model"][j % 3], temperature: j === 0 ? 40 : 20, concentration: j === 1 ? 2 : 1, surfaceArea: j === 2 ? 4 : 1, time: 30 - j * 5 }],
    catalystBefore: 0.5, catalystAfter: 0.5, nuclear: j === 4 ? { mode: "fission", protons: 92, massNumber: 235 } : j === 2 ? { mode: "fusion", protons: 1, massNumber: 1 } : j === 1 ? { mode: "beta", protons: 6, massNumber: 14 } : j === 3 ? { mode: "alpha", protons: 88, massNumber: 226 } : { mode: "alpha", protons: 92, massNumber: 238 },
    forwardRate: [2, 1, 1][j % 3], reverseRate: [1, 1, 2][j % 3], derived: {} } as ReactionState;
  if (spec.focus === "bond_energy") { state.reactants = j === 0 ? [sp("H2", 2), sp("O2")] : j === 1 ? [sp("H2"), sp("Cl2")] : [sp("N2"), sp("O2")]; state.products = j === 0 ? [sp("H2O", 2)] : j === 1 ? [sp("HCl", 2)] : [sp("NO", 2)]; }
  if (spec.focus === "balance" && j === 1) state.products[1]!.coefficient = 1;
  if (spec.focus === "equilibrium") { state.reactants = [sp("N2O4")]; state.products = [sp("NO2", 2)]; state.title = ["Warmed nitrogen dioxide mixture", "Nitrogen dioxide at equilibrium", "Cooled nitrogen dioxide mixture"][j % 3]!; }
  return { ...state, derived: deriveReaction(state) };
}
export function reactionTask(s: ReactionState, ask: ReactionAsk, id: string, segment: string): ReactionModel["guided"] {
  if (ask === "product_formula") {
    const formula = reactionAnswer(s, ask), ion = s.ions;
    const alternatives = [`${ion.metal}Cl`, `${ion.metal}Cl2`, `${ion.metal}Cl3`, `${ion.metal}2Cl`].map(label => ({ label, feedback: `${label} does not balance the shown ${ion.metal} charge +${ion.charge} with chloride charge −1; the formula unit must have zero total charge.` }));
    return labTask(s, ask, id, segment, `${s.title}: which formula has zero net charge?`, formula, alternatives, [`Each ${ion.metal} ion contributes +${ion.charge}, while each chloride contributes −1.`, `For ${ion.metal}, count how many chloride ions cancel +${ion.charge}; a subscript changes ion number, not charge per ion.`], `${formula} has +${ion.charge} + ${ion.charge} × (−1) = 0 charge; outer-electron transfer explains this neutral ionic ratio.`);
  }
  const d = s.derived, wrong = (label: string, feedback: string) => ({ label, feedback });
  const n = s.nuclear, inputZ = n.mode === "fusion" ? 4 * n.protons : n.protons, inputA = n.mode === "fusion" ? 4 * n.massNumber : n.mode === "fission" ? n.massNumber + 1 : n.massNumber;
  const mismatch = [...new Set([...Object.keys(d.left), ...Object.keys(d.right)])].find(el => d.left[el] !== d.right[el]) ?? Object.keys(d.left)[0]!;
  const alternatives: Record<Exclude<ReactionAsk, "product_formula">, { label: string; feedback: string }[]> = {
    balanced: [wrong("Balanced: every element is conserved", `${d.equation} has ${d.left[mismatch] ?? 0} ${mismatch} atoms before but ${d.right[mismatch] ?? 0} after; similar molecule counts do not guarantee equal atom counts.`), wrong("Not balanced: some counts differ", `The ${d.equation} ledger matches every element on both sides; different molecules can still conserve atoms.`), wrong("Balanced only if formulas are changed", `Changing a subscript changes the substance in ${d.equation}; balancing changes coefficients instead.`)],
    remaining_mass: [wrong(`${s.massBefore} g`, `${s.escapedGas} g of gas left the open boundary, so the original ${s.massBefore} g is not all on the balance.`), wrong(`${s.massBefore + s.escapedGas} g`, `Adding ${s.escapedGas} g counts escaped gas twice; it was part of the starting ${s.massBefore} g.`), wrong(`${s.massBefore / 2} g`, `Dividing ${s.massBefore} g between product labels does not halve the total material remaining in the system.`), wrong(`${s.massBefore * 2} g`, `Two product labels do not create twice the starting ${s.massBefore} g; count conserved mass, not the number of substances.`)],
    evidence: [wrong("Evidence supports new substances", "The colored ice record still identifies water and the same dye; a changed appearance alone does not identify a new substance."), wrong("Only physical change is supported", `${s.observations[0]!.text} Identified products provide more than a change in appearance.`), wrong("Any color change proves a chemical reaction", `${s.title}: the record identifies ${s.observations[0]!.confirmsNewSubstance ? s.observations[0]!.text.includes("carbon dioxide") ? "carbon dioxide with a gas test" : "copper oxide in the coating" : "unchanged water and dye"}. Color alone would not establish that substance identification.`)],
    net_energy: [wrong(`${-d.netEnergy} kJ: ${d.netEnergy < 0 ? "endothermic" : "exothermic"}`, `Reversing the subtraction reverses the sign; breaking bonds costs energy and forming bonds releases it in ${d.equation}.`), wrong(`${s.bonds.broken.reduce((a, b) => a + b.count * b.energy, 0)} kJ: endothermic`, `This counts only the broken bonds in ${d.equation} and omits the energy released by formed bonds.`)],
    faster: [0, 1].map(i => wrong(s.conditions[i]!.name, `Choosing ${s.conditions[i]!.name.toLowerCase()} as uniquely faster conflicts with its ${s.conditions[i]!.time} s and the other condition’s ${s.conditions[1 - i]!.time} s at the same endpoint.`)).concat([wrong("Same completion time", `${s.conditions[0]!.time} s and ${s.conditions[1]!.time} s are not equal; compare measured times while checking the unchanged conditions.`)]),
    daughter: [wrong(`Z = ${s.nuclear.protons}, A = ${s.nuclear.massNumber}`, `Keeping the original ${s.nuclear.protons}-proton nucleus ignores ${s.nuclear.mode === "fission" ? "the Ba-141 and Kr-92 fragments plus three neutrons" : s.nuclear.mode === "fusion" ? "four input nuclei and emitted positrons" : "the emitted particle's charge and mass numbers"}.`), wrong(`Z = ${d.daughterZ + 1}, A = ${d.daughterA + 1}`, `Adding one to both daughter values would not conserve total input Z = ${inputZ}, A = ${inputA}, including every input particle.`)],
    net_direction: ["No net change; both directions continue", "Net forward reaction", "Net reverse reaction"].map(label => wrong(label, `The conclusion “${label}” must match forward ${s.forwardRate} and reverse ${s.reverseRate}; ${s.forwardRate === 0 && s.reverseRate === 0 ? "both rates are zero, so neither direction is active in this record" : "equal nonzero rates do not mean both reactions stopped"}.`)),
  };
  const prompt: Record<Exclude<ReactionAsk, "product_formula">, string> = { balanced: "Do the coefficients conserve every element?", remaining_mass: "What mass remains on the balance?", evidence: "What conclusion does the product evidence support?", net_energy: "What is the net modeled energy: broken minus formed?", faster: "Which condition reaches the same completion point faster?", daughter: "What are Z and A of the product nucleus?", net_direction: "What net direction do the two rates support?" };
  const right: Record<Exclude<ReactionAsk, "product_formula">, string> = { balanced: `Counting each element gives ${Object.keys(d.left).map(el => `${el}: ${d.left[el]} before, ${d.right[el] ?? 0} after`).join("; ")}. ${d.balanced ? "Every count matches." : "At least one count differs, so adjust coefficients."}`, remaining_mass: `${s.massBefore} − ${s.escapedGas} = ${d.remaining} g remains; including escaped gas restores the total ${s.massBefore} g.`, evidence: `The observation record and product identification support: ${d.evidence.toLowerCase()}; an inference is not itself a measured product.`, net_energy: `Breaking needs ${s.bonds.broken.reduce((a, b) => a + b.count * b.energy, 0)} kJ; forming releases ${s.bonds.formed.reduce((a, b) => a + b.count * b.energy, 0)} kJ. Their difference gives ${d.energyLabel}.`, faster: s.conditions[0]!.time === s.conditions[1]!.time ? `Both conditions take ${s.conditions[0]!.time} s to reach the same endpoint, so neither is faster in this record.` : `${d.faster} reaches the same endpoint in ${Math.min(...s.conditions.map(c => c.time))} s rather than ${Math.max(...s.conditions.map(c => c.time))} s in this simulated comparison.`, daughter: `${s.nuclear.mode === "fission" ? "U-235 plus one neutron gives Ba-141, Kr-92 and three neutrons: charge 56 + 36 = 92, mass number 141 + 92 + 3 = 236" : s.nuclear.mode === "alpha" ? "Subtract the emitted helium nucleus's Z = 2 and A = 4" : s.nuclear.mode === "beta" ? "An emitted electron has charge number −1 and A = 0, so the daughter gains one proton at fixed A" : "Four hydrogen nuclei give helium plus two positrons and two neutrinos; total charge number and mass number remain 4"}: ${d.daughter}.`, net_direction: `${s.forwardRate} forward and ${s.reverseRate} reverse give ${d.netDirection.toLowerCase()}; ${s.forwardRate === 0 && s.reverseRate === 0 ? "neither direction is active at this instant" : "the rates describe continuing processes"}.` };
  const product = s.observations[0]!.text.includes("carbon dioxide") ? "carbon dioxide" : s.observations[0]!.text.includes("copper oxide") ? "copper oxide" : "water and the unchanged dye";
  const hints: Record<Exclude<ReactionAsk, "product_formula">, string[]> = {
    balanced: [`Count ${Object.keys(d.left).join(" and ")} separately in ${d.equation}.`, `The ${mismatch} row gives ${d.left[mismatch] ?? 0} before and ${d.right[mismatch] ?? 0} after; change coefficients, not ${mismatch} subscripts.`],
    remaining_mass: [`Start with ${s.massBefore} g and locate the ${s.escapedGas} g gas record relative to the ${s.system} boundary.`, `For ${s.title.toLowerCase()}, distinguish what remains on the balance from gas recorded outside it.`],
    evidence: [`The ${product} identification in ${s.title.toLowerCase()} is a product check; separate it from the line marked inference.`, `In ${s.title.toLowerCase()}, a changed color or temperature alone would not identify a new substance.`],
    net_energy: [`For ${d.equation}, compare ${s.bonds.broken.reduce((sum, b) => sum + b.count * b.energy, 0)} kJ of breaking costs with ${s.bonds.formed.reduce((sum, b) => sum + b.count * b.energy, 0)} kJ released on forming bonds.`, `Locate the ${s.bonds.broken[0]!.count} ${s.bonds.broken[0]!.label} bonds in the broken group; a released quantity belongs to the formed group, not this cost.`],
    faster: [`Compare the ${s.conditions[0]!.time} s reference with ${s.conditions[1]!.time} s for ${s.conditions[1]!.name.toLowerCase()} at the same endpoint.`, `Check the changed condition: ${s.conditions[0]!.temperature !== s.conditions[1]!.temperature ? `${s.conditions[0]!.temperature} to ${s.conditions[1]!.temperature} °C` : s.conditions[0]!.concentration !== s.conditions[1]!.concentration ? `concentration ${s.conditions[0]!.concentration} to ${s.conditions[1]!.concentration} model units` : `surface area ${s.conditions[0]!.surfaceArea} to ${s.conditions[1]!.surfaceArea} relative units`}; the other recorded conditions match.`],
    daughter: [`The total input has Z = ${inputZ} and A = ${inputA}: ${n.mode === "fusion" ? "four hydrogen nuclei" : n.mode === "fission" ? "U-235 plus an incident neutron" : s.title.toLowerCase()}.`, `Include ${n.mode === "fusion" ? "two positrons with Z = +1 each and two neutral neutrinos" : n.mode === "fission" ? "Kr-92 and three free neutrons as well as the barium fragment" : n.mode === "alpha" ? "the emitted helium nucleus with Z = 2 and A = 4" : "the emitted electron with charge number −1 and A = 0, plus a neutral antineutrino"} after the change.`],
    net_direction: [`Read the ${s.forwardRate} forward and ${s.reverseRate} reverse rates for N2O4 ⇌ 2NO2.`, `For ${s.title.toLowerCase()}, compare ${s.forwardRate} − ${s.reverseRate}; equal nonzero rates still represent two active processes.`],
  };
  return labTask(s, ask, id, segment, `${s.title}. ${prompt[ask]}`, reactionAnswer(s, ask), alternatives[ask], hints[ask], right[ask]);
}
export function generateReactionModel(spec: ReactionSpec, scenario: string, freshScenario: string, segment: string, offset = 0): ReactionModel {
  const s = reactionScenario(spec, scenario, offset), fresh = reactionScenario(spec, freshScenario, offset);
  const type = spec.focus === "evidence" ? "color_change_always_chemical" : spec.focus === "rate" ? "catalyst_used_up" : spec.focus === "mass" ? "open_system_mass_loss_is_destruction" : "atoms_destroyed";
  const claimState = type === "color_change_always_chemical" ? reactionScenario({ ...spec, focus: "evidence" }, "melting-colored-ice") : type === "open_system_mass_loss_is_destruction" ? reactionScenario({ ...spec, focus: "mass" }, "open-baking-soda-model") : type === "atoms_destroyed" ? reactionScenario({ ...spec, focus: "balance" }, "hydrogen-plus-oxygen-to-water") : s;
  const claimText = { atoms_destroyed: "A chemical reaction destroys atoms when products appear.", open_system_mass_loss_is_destruction: "A lower open-system balance reading means matter was destroyed.", color_change_always_chemical: "Every change in color proves a chemical reaction.", catalyst_used_up: "A catalyst must be used up to make the reaction faster." }[type];
  const repair = type === "atoms_destroyed" ? "In 2H2 + O2 → 2H2O, four hydrogen atoms and two oxygen atoms remain. The atoms rearrange; none disappear." : type === "open_system_mass_loss_is_destruction" ? "The model starts with 20 g; 2 g escapes as gas and 18 g remains. Counting both sides of the open boundary restores 20 g." : type === "color_change_always_chemical" ? "Colored ice changes appearance while remaining water with the same dye. Color alone does not identify a new substance." : "The catalyst is 0.5 g before and 0.5 g after in this model. A changed rate does not imply that the catalyst was consumed.";
  const repairWhy = type === "atoms_destroyed" ? `${s.title}: in the separate water-formation ledger, 4 H and 2 O remain on each side because chemical bonds rearrange rather than destroy atoms.` : type === "catalyst_used_up" ? `${s.title}: the separate catalyst record stays at 0.5 g before and after; changing a reaction rate does not mean consuming the catalyst.` : type === "open_system_mass_loss_is_destruction" ? `${s.title}: the open-boundary counterexample has 18 g inside plus 2 g outside, accounting for all 20 g rather than destroying mass.` : `${s.title}: the separate colored-ice record identifies unchanged water and dye, so color alone cannot establish a new substance.`;
  const d = s.derived.display;
  return reactionModelSchema.parse(labModel("reaction_ledger", spec.focus, s, fresh, REACTION_FOCUS_ASK[spec.focus], segment, reactionTask,
    [`${s.title}. This is a simulated record, never an instruction for a home experiment.`, `${d.givens[0]!.label}: ${d.givens[0]!.value}.`,
      spec.focus === "bond_energy" ? "These are average bond-energy estimates for the stated equation, not exact laboratory reaction energies." : spec.focus === "nuclear" ? "Mass number counts nucleons, not exact rest mass. Nuclear energy accounts for the mass difference; charge includes emitted leptons." : "Separate recorded observations from explanations, and keep the system boundary explicit.",
      reactionTask(s, REACTION_FOCUS_ASK[spec.focus], "worked-example", segment).right], spec.focus === "nuclear" ? `For ${s.title.toLowerCase()}, total input Z = ${s.derived.display.ledger[0]!.before} and A = ${s.derived.display.ledger[1]!.before} include ${s.nuclear.mode === "fusion" ? "all four protons" : s.nuclear.mode === "fission" ? "the incident neutron" : "the parent nucleus"}; count every output particle.` : `For ${s.title.toLowerCase()}, ${s.view === "balance" ? `${s.derived.equation} preserves each element only when both atom-count columns match` : s.view === "mass" ? `${s.escapedGas} g leaving explains the lower reading without destroying matter` : s.view === "evidence" ? "identified products, not color alone, distinguish chemical from physical change" : s.view === "rate" ? `${s.conditions[1]!.time} s and ${s.conditions[0]!.time} s compare the same completion point` : s.view === "equilibrium" ? `forward ${s.forwardRate} and reverse ${s.reverseRate} determine net product change` : s.view === "ion_products" ? `chloride charge −1 must cancel the metal charge +${s.ions.charge}` : "bond breaking costs energy while bond formation releases it"}.`, claimState, type, claimText, repair, s.view === "balance" ? `Check atom conservation in ${s.derived.equation}.` : s.view === "ion_products" ? `Use ${s.ions.metal} charge +${s.ions.charge} and chloride charge −1 to predict a neutral product.` : s.view === "nuclear" ? `Account for every output particle in ${s.title.toLowerCase()}.` : s.view === "mass" ? `Explain where ${s.escapedGas} g goes across the ${s.system} system boundary.` : s.view === "evidence" ? `Identify new-substance evidence in ${s.title.toLowerCase()}.` : s.view === "rate" ? `Explain the ${s.conditions[0]!.time} s and ${s.conditions[1]!.time} s reaction times.` : s.view === "equilibrium" ? `Predict net change in ${s.title.toLowerCase()} from both reaction rates.` : `Account for bond-breaking costs and bond-forming releases in ${s.derived.equation}.`, repairWhy));
}
