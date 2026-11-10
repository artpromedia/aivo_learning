import { z } from "zod";
import { parseFormula } from "./spark-reactions.js";

const sample = z.object({ name: z.string().min(1), formula: z.string().min(1).optional(), boiling: z.number().finite().optional(), waterproof: z.boolean().optional(), structure: z.enum(["metal", "network", "layers"]).optional(), protons: z.number().int().min(1).max(20).optional() }).strict();
export const materialStudySchema = z.object({ mode: z.enum(["molecule", "extended_structure", "valence", "attraction", "material_design", "material_job", "reversible"]), samples: z.array(sample).min(1).max(3), cooledBack: z.boolean() }).strict().superRefine((s, ctx) => {
  const issue = (message: string) => ctx.addIssue({ code: "custom", message });
  if (s.samples.length !== (s.mode === "attraction" || s.mode === "material_job" ? 2 : 1)) issue("Sample count must fit the material study");
  for (const a of s.samples) {
    if (["molecule", "extended_structure", "attraction"].includes(s.mode)) { try { parseFormula(a.formula ?? ""); } catch { issue("This study needs a valid chemical formula"); } }
    if (s.mode === "valence" && a.protons === undefined) issue("Outer-shell study needs an atomic number");
    if (s.mode === "attraction" && a.boiling === undefined) issue("Attraction comparison needs both boiling points");
    if (s.mode === "material_design" && a.structure === undefined) issue("Material design needs a recorded structure");
    if (s.mode === "material_job" && a.waterproof === undefined) issue("Material selection needs water-test results");
  }
  if (s.mode === "attraction" && s.samples[0]?.boiling === s.samples[1]?.boiling) issue("This comparison needs distinct boiling points");
  if (s.mode === "material_job" && s.samples.filter(a => a.waterproof).length !== 1) issue("This task needs exactly one material that keeps water out");
});
export type MaterialStudy = z.infer<typeof materialStudySchema>;
export const MATERIAL_STUDY_SCENARIOS = {
  molecule: ["water-molecule-composition", "carbon-dioxide-molecule-composition", "ammonia-molecule-composition"],
  extended_structure: ["sodium-chloride-repeating-ratio", "silica-network-ratio", "calcium-fluoride-repeating-ratio"],
  valence: ["sodium-neutral-shell-pattern", "magnesium-neutral-shell-pattern", "chlorine-neutral-shell-pattern"],
  attraction: ["pentane-and-hexane-boiling", "hexane-and-heptane-boiling", "butane-and-pentane-boiling"],
  material_design: ["copper-mobile-electrons", "diamond-connected-network", "graphite-sliding-layers"],
  material_job: ["waterproof-roof-material", "waterproof-coat-material", "waterproof-container-material"],
  reversible: ["water-freezes-again", "cooked-egg-does-not-uncook", "wax-solidifies-again"],
} as const;
export function materialStudy(mode: keyof typeof MATERIAL_STUDY_SCENARIOS, index: number): MaterialStudy {
  const j = index % 3, names = mode === "molecule" ? ["Water", "Carbon dioxide", "Ammonia"] : mode === "extended_structure" ? ["Sodium chloride", "Silica", "Calcium fluoride"] : mode === "valence" ? ["Sodium", "Magnesium", "Chlorine"] : mode === "material_design" ? ["Copper wire", "Diamond cutter", "Graphite lubricant"] : mode === "reversible" ? ["Liquid water", "Cooked egg", "Melted wax"] : ["Roof cover", "Raincoat", "Water container"];
  const base: z.infer<typeof sample> = { name: names[j]! };
  if (mode === "molecule" || mode === "extended_structure") base.formula = mode === "extended_structure" ? ["NaCl", "SiO2", "CaF2"][j]! : ["H2O", "CO2", "NH3"][j]!;
  if (mode === "valence") base.protons = [11, 12, 17][j]!;
  if (mode === "material_design") base.structure = (["metal", "network", "layers"] as const)[j]!;
  const samples = mode === "attraction" ? [{ ...base, name: ["Pentane", "Hexane", "Butane"][j]!, formula: ["C5H12", "C6H14", "C4H10"][j]!, boiling: [36, 69, -1][j]! }, { ...base, name: ["Hexane", "Heptane", "Pentane"][j]!, formula: ["C6H14", "C7H16", "C5H12"][j]!, boiling: [69, 98, 36][j]! }] : mode === "material_job" ? [{ ...base, name: ["Plastic sheet", "Rubber fabric", "Glazed ceramic"][j]!, waterproof: true }, { ...base, name: ["Paper tissue", "Cotton cloth", "Open mesh"][j]!, waterproof: false }] : [base];
  return { mode, samples, cooledBack: j !== 1 };
}
export function deriveMaterialStudy(s: MaterialStudy) {
  materialStudySchema.parse(s);
  const a = s.samples[0]!, givens: { label: string; value: string }[] = [];
  let answer: string, prompt: string, right: string, alternatives: { label: string; feedback: string }[], hints: string[];
  if (s.mode === "molecule" || s.mode === "extended_structure") {
    const counts = parseFormula(a.formula!), total = Object.values(counts).reduce((a, b) => a + b, 0);
    answer = Object.entries(counts).map(([el, n]) => `${el}: ${n}`).join(", ");
    givens.push({ label: s.mode === "molecule" ? "Molecular formula" : "Repeating formula unit", value: a.formula! });
    prompt = `What element counts does ${a.formula} represent${s.mode === "extended_structure" ? " per repeating unit, not per isolated molecule" : " in one molecule"}?`;
    right = `${a.formula} gives ${answer}; ${total} atoms are counted ${s.mode === "molecule" ? "in each molecule" : "in each formula unit of an extended structure"}.`;
    alternatives = [{ label: `${total} of every element`, feedback: `${total} is the total in ${a.formula}; it is not the count of each separate element.` }, { label: "One of every element", feedback: `A missing subscript means one, but the explicit subscripts in ${a.formula} must still be counted.` }];
    hints = [`In ${a.formula}, a subscript belongs to the element immediately before it.`, `Count ${Object.keys(counts).join(" and ")} separately in ${a.formula}; an omitted subscript means 1.`];
  } else if (s.mode === "valence") {
    let n = a.protons!; const shells = [2, 8, 8, 2].map(capacity => { const count = Math.min(capacity, n); n -= count; return count; }).filter(Boolean), outer = shells.at(-1)!;
    answer = `${outer} outer ${outer === 1 ? "electron" : "electrons"}`;
    givens.push({ label: `Neutral ${a.name}`, value: `${a.protons} protons, ${a.protons} electrons; shells ${shells.join(", ")}` });
    prompt = `How many outer electrons guide ${a.name}'s main-group pattern?`;
    right = `${a.name} has shells ${shells.join(", ")}; the last occupied shell contains ${outer}, not all ${a.protons} electrons. Main-group elements with the same outer count often have similar chemical behavior.`;
    alternatives = [{ label: `${a.protons} outer electrons`, feedback: `${a.protons} counts every electron of neutral ${a.name}, including filled inner shells.` }, { label: "0 outer electrons", feedback: `Neutral ${a.name} is not a bare nucleus; its last occupied shell holds ${outer} electrons.` }];
    hints = [`Read the last occupied shell of ${a.name}: ${shells.join(", ")}.`, `Do not count ${a.name}'s inner-shell electrons as outer electrons.`];
  } else if (s.mode === "attraction") {
    const b = s.samples[1]!; const stronger = a.boiling! > b.boiling! ? a : b;
    answer = stronger.name;
    givens.push(...s.samples.map(r => ({ label: `${r.name} ${r.formula}`, value: `Boiling point ${r.boiling} °C at standard pressure` })));
    prompt = "Which similar alkane sample requires stronger intermolecular attractions to be overcome?";
    right = `${stronger.name} has the higher boiling point. For these related alkanes at the same pressure, that supports stronger intermolecular attractions, not stronger covalent bonds broken during boiling.`;
    alternatives = [{ label: stronger === a ? b.name : a.name, feedback: `${stronger.name}, not the lower-boiling sample, needs the higher temperature to separate molecules at this pressure.` }, { label: "Boiling breaks the molecules apart", feedback: `${a.formula} and ${b.formula} retain their molecular identities during boiling; the change overcomes attractions between molecules.` }];
    hints = [`Compare ${a.boiling} °C for ${a.name} with ${b.boiling} °C for ${b.name}.`, `Both ${a.name} and ${b.name} are alkanes measured at standard pressure.`];
  } else if (s.mode === "material_design") {
    const rules = { metal: ["Conducts electricity", "mobile electrons carry charge through the metal"], network: ["Resists scratching", "strong covalent bonds connect the three-dimensional network"], layers: ["Layers can slide", "attractions between layers are weaker than bonds within each layer"] } as const;
    const rule = rules[a.structure!]; answer = rule[0];
    givens.push({ label: a.name, value: rule[1] }); prompt = `Which useful property follows from ${a.name}'s structure?`; right = `${a.name}: ${rule[1]}, so the model explains why it ${answer.toLowerCase()}.`;
    alternatives = [{ label: "Every particle is free to flow", feedback: `${a.name} is a solid; its stated structure does not describe a gas or liquid.` }, { label: "Particle size alone explains the property", feedback: `${a.name}'s property depends on bonding or electron mobility, not simply on the size of a drawn dot.` }];
    hints = [`Find the structural feature recorded for ${a.name}: ${a.structure === "metal" ? "mobile electrons" : a.structure === "network" ? "a connected network" : "layers"}.`, `Relate ${a.name}'s bonding arrangement to its intended use, not the diagram's apparent size.`];
  } else if (s.mode === "material_job") {
    const good = s.samples.find(r => r.waterproof)!; answer = good.name;
    givens.push(...s.samples.map(r => ({ label: r.name, value: r.waterproof ? "Water does not pass through" : "Water passes through" })));
    prompt = "Which material keeps the model dry?"; right = `Water does not pass through ${good.name}, so it meets our keep-dry rule.`;
    alternatives = [{ label: s.samples.find(r => !r.waterproof)!.name, feedback: `The record says water passes through this material; it would not keep the model dry.` }, { label: "Either material keeps it dry", feedback: `Only ${good.name} keeps water out in the shown record.` }];
    hints = [`Look for the water result beside ${good.name}.`, `Compare whether water passes through ${s.samples.map(r => r.name).join(" and ")}.`];
  } else {
    answer = s.cooledBack ? "Cooling returns the starting material" : "Cooling does not undo this change";
    givens.push({ label: a.name, value: s.cooledBack ? "After cooling, the sample returns to its starting solid form" : "After cooling, the cooked sample stays cooked" });
    prompt = `Does cooling undo the shown change to ${a.name.toLowerCase()}?`; right = `${a.name}: ${s.cooledBack ? "cooling brings back the starting solid form" : "cooling leaves the cooked material changed"}, so this change ${s.cooledBack ? "can" : "cannot"} be undone just by cooling.`;
    alternatives = [{ label: s.cooledBack ? "Cooling does not undo this change" : "Cooling returns the starting material", feedback: `The result for ${a.name.toLowerCase()} says ${s.cooledBack ? "the starting solid returns" : "the cooked sample stays cooked"}.` }, { label: "Every heated material changes back", feedback: "A cooked egg stays cooked after cooling; not every change is undone by cooling." }];
    hints = [`Read what happened to ${a.name.toLowerCase()} after cooling.`, `Compare ${a.name.toLowerCase()}'s starting form with its recorded cooled form.`];
  }
  return { answer, prompt, right, alternatives, hints, givens, title: s.mode === "attraction" ? `${a.name} and ${s.samples[1]!.name} attractions` : a.name };
}
