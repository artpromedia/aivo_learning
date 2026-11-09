import { z } from "zod";
import { chemicalFormulaTokens } from "./spark-reactions.js";
import { MATERIAL_STUDY_SCENARIOS, materialStudySchema, materialStudy, deriveMaterialStudy } from "./spark-material-studies.js";
import { sparkModelSchemaForKind, type SparkGradeBand } from "./spark-schema.js";
import { labModel, labTask, labTotal, type LabFacts } from "./spark-lab.js";

export const PHASE_POINTS = { water: [0, 100], ethanol: [-114, 78], iron: [1538, 2862], nitrogen: [-210, -196] } as const;
export const ELEMENTS = [
  ["H", "Hydrogen"], ["He", "Helium"], ["Li", "Lithium"], ["Be", "Beryllium"], ["B", "Boron"],
  ["C", "Carbon"], ["N", "Nitrogen"], ["O", "Oxygen"], ["F", "Fluorine"], ["Ne", "Neon"],
  ["Na", "Sodium"], ["Mg", "Magnesium"], ["Al", "Aluminum"], ["Si", "Silicon"], ["P", "Phosphorus"],
  ["S", "Sulfur"], ["Cl", "Chlorine"], ["Ar", "Argon"], ["K", "Potassium"], ["Ca", "Calcium"],
] as const;
export const MATTER_FOCUS_ASK = { state_change: "phase", particle_model: "motion", conservation: "total_mass", density: "density", atom: "charge", properties: "identify", synthetic_materials: "manufactured", molecule: "study", extended_structure: "study", valence: "study", attraction: "study", material_design: "study", material_job: "study", reversible: "study" } as const;
export const MATTER_ASKS = ["phase", "motion", "total_mass", "density", "buoyancy", "charge", "mass_number", "identify", "sort", "manufactured", "study"] as const;
export const MATTER_CLAIMS = ["dissolved_mass_vanishes", "heavy_sinks", "particles_expand_when_heated", "atom_charge_from_neutrons"] as const;
export type MatterAsk = typeof MATTER_ASKS[number];
export type MatterFocus = keyof typeof MATTER_FOCUS_ASK;
export interface MatterSpec { focus: MatterFocus; scenario: string; gradeBand: SparkGradeBand }
const text = z.string().min(1).max(160), finite = z.number().finite();
const facts = z.object({
  givens: z.array(z.object({ label: text, value: text }).strict()), results: z.array(z.object({ label: text, value: text }).strict()),
  points: z.array(z.object({ x: finite, y: finite, radius: finite.positive() }).strict()),
  shells: z.array(z.object({ radius: finite.positive(), electrons: z.array(z.object({ x: finite, y: finite }).strict()) }).strict()),
  ledger: z.array(z.object({ label: text, before: finite, after: finite }).strict()), formulas: z.array(z.object({ formula: text, parts: z.array(z.object({ text, subscript: z.boolean() }).strict()) }).strict()).optional(),
}).strict();
const derived = z.object({ phase: text, motion: text, before: finite, after: finite, density: finite, densityLabel: text, buoyancy: text,
  element: text, symbol: text, massNumber: finite, charge: finite, chargeLabel: text, identity: text, sorting: text, manufactured: text, display: facts }).strict();
export const matterStateSchema = z.object({
  view: z.enum(["state_change", "conservation", "density", "atom", "properties", "molecule", "extended_structure"]), gradeBand: z.enum(["prek2", "35", "68", "912"]), scenario: text, title: text, source: z.literal("simulated"),
  substance: z.enum(["water", "ethanol", "iron", "nitrogen"]), temperature: finite.min(-273.15),
  transformation: z.enum(["dissolving", "melting", "mixing", "reassembling"]), massesBefore: z.array(finite.nonnegative()).min(1).max(8), massesAfter: z.array(finite.nonnegative()).min(1).max(8), closed: z.literal(true),
  mass: finite.positive(), volume: finite.positive(), atom: z.object({ protons: z.number().int().min(1).max(20), neutrons: z.number().int().min(0).max(40), electrons: z.number().int().min(0).max(20) }).strict(),
  unknown: z.object({ density: finite.positive(), melting: finite.nullable(), texture: z.enum(["hard", "soft"]), state: z.enum(["solid", "liquid"]), stretch: finite.nonnegative() }).strict(),
  references: z.array(z.object({ name: text, density: finite.positive(), melting: finite.nullable(), manufactured: z.boolean(), stretch: finite.nonnegative() }).strict()).min(2).max(6),
  study: materialStudySchema.optional(), derived,
}).strict().superRefine((s, ctx) => {
  if (labTotal(s.massesBefore).exact !== labTotal(s.massesAfter).exact) ctx.addIssue({ code: "custom", message: "Closed transformations must conserve mass" });
  if (s.view === "properties" && s.gradeBand !== "prek2" && !s.references.some(r => r.density === s.unknown.density && r.melting === s.unknown.melting) && !s.references.some(r => r.manufactured && r.stretch === s.unknown.stretch)) ctx.addIssue({ code: "custom", message: "The reference table must identify the sample" });
});
export type MatterState = z.infer<ReturnType<typeof matterStateSchema.innerType>>;
function total(xs: number[]): number { return labTotal(xs).value; }
export function deriveMatter(s: MatterState): MatterState["derived"] {
  const [mp, bp] = PHASE_POINTS[s.substance];
  const phase = s.temperature < mp ? "solid" : s.temperature === mp ? "solid and liquid" : s.temperature < bp ? "liquid" : s.temperature === bp ? "liquid and gas" : "gas";
  const motion = phase === "solid" ? "Close together, vibrating in fixed positions" : phase === "liquid" ? "Close together, moving past one another" : phase === "gas" ? "Far apart, moving freely" : "Two states coexist at the change temperature";
  const before = total(s.massesBefore), after = total(s.massesAfter), density = s.mass / s.volume;
  const buoyancy = density < 1 ? "Floats up in water" : density > 1 ? "Sinks in water" : "Neither floats up nor sinks in this model";
  const element = ELEMENTS[s.atom.protons - 1] ?? ["?", "Unsupported element"], charge = s.atom.protons - s.atom.electrons, massNumber = s.atom.protons + s.atom.neutrons;
  const chargeLabel = charge === 0 ? "0: neutral atom" : `${charge > 0 ? "+" : ""}${charge}: ion`;
  const identity = s.references.find(r => r.density === s.unknown.density && r.melting === s.unknown.melting)?.name ?? "No reference matches both properties";
  const manufactured = s.references.find(r => r.manufactured && r.stretch === s.unknown.stretch)?.name ?? "No manufactured sample matches";
  const sorting = s.unknown.state === "liquid" ? "Liquid" : `${s.unknown.texture === "soft" ? "Soft" : "Hard"} solid`;
  const display: LabFacts = { givens: [], results: [], points: [], shells: [], ledger: [] };
  if (s.view === "state_change") {
    display.givens = [{ label: s.substance, value: `${s.temperature} °C` }, { label: "Melting / boiling at standard pressure", value: `${mp} / ${bp} °C` }];
    display.results = [{ label: "State", value: phase }, ...(s.gradeBand === "prek2" ? [] : [{ label: "Simplified particle model", value: motion }])];
    if (s.gradeBand !== "prek2") display.points = Array.from({ length: 12 }, (_, j) => ({ x: phase === "gas" ? 15 + j % 4 * 55 : phase === "liquid and gas" && j >= 6 ? 20 + (j - 6) % 3 * 75 : 75 + j % 4 * 16 + (phase === "liquid" ? Math.floor(j / 4) % 2 * 5 : 0), y: phase === "gas" ? 20 + Math.floor(j / 4) * 50 : phase === "liquid and gas" && j >= 6 ? 20 + Math.floor((j - 6) / 3) * 90 : 75 + Math.floor(j / 4) * 16, radius: 5 }));
  } else if (s.view === "conservation") {
    display.givens = [{ label: s.gradeBand === "prek2" ? "Same blocks, new shape" : `${s.transformation} in a closed container`, value: `${s.massesBefore.join(" + ")} g before` }];
    display.results = [{ label: "Total after", value: `${after} g` }];
    display.ledger = [{ label: "Mass / g", before, after }];
  } else if (s.view === "density") {
    display.givens = [{ label: "Mass", value: `${s.mass} g` }, { label: "Volume", value: `${s.volume} cm³` }, { label: "Water density", value: "1.00 g/cm³" }];
    display.results = [{ label: "Density", value: `${density.toFixed(2)} g/cm³` }, { label: "In water", value: buoyancy }];
    if (s.gradeBand === "prek2") {
      display.givens = [{ label: "Test block in the water model", value: `${s.volume > 10 ? "Bigger" : s.volume < 10 ? "Smaller" : "Same size"} and ${s.mass > 50 ? "heavier" : s.mass < 50 ? "lighter" : "the same weight"} compared with the reference; ${buoyancy.toLowerCase()}` }, { label: "Reference block in the same water model", value: "The reference block sinks in this model" }];
      display.results = [{ label: "Water check", value: buoyancy }];
    }
  } else if (s.view === "atom") {
    display.givens = [{ label: "Protons / neutrons / electrons", value: `${s.atom.protons} / ${s.atom.neutrons} / ${s.atom.electrons}` }];
    display.results = [{ label: element[0], value: element[1] }, { label: "Mass number", value: String(massNumber) }, { label: "Charge", value: chargeLabel }];
    let remaining = s.atom.electrons;
    display.shells = [2, 8, 8, 2].flatMap((capacity, shell) => {
      const count = Math.min(capacity, remaining); remaining -= count;
      const radius = 20 + shell * 16;
      return count ? [{ radius, electrons: Array.from({ length: count }, (_, j) => ({ x: 120 + radius * Math.cos(j * 2 * Math.PI / count), y: 80 + radius * Math.sin(j * 2 * Math.PI / count) })) }] : [];
    });
  } else {
    display.givens = s.gradeBand === "prek2" ? [{ label: "Observed sample", value: s.unknown.state === "liquid" ? "liquid" : `${s.unknown.texture}, ${s.unknown.state}` }] : [
      { label: "Unknown: density / melting point / stretch", value: `${s.unknown.density} g/cm³ / ${s.unknown.melting === null ? "no sharp melting point" : `${s.unknown.melting} °C`} / ${s.unknown.stretch}%` },
      ...s.references.map(r => ({ label: r.name, value: `${r.density} g/cm³; ${r.melting === null ? "no sharp melting point" : `${r.melting} °C`}; ${r.manufactured ? "manufactured" : "natural"}; ${r.stretch}%` }))];
    display.results = [{ label: "Matching sample", value: s.gradeBand === "prek2" ? sorting : identity }];
  }
  if (s.study) { const study = deriveMaterialStudy(s.study); display.givens = study.givens; display.results = [{ label: "Model conclusion", value: study.answer }]; display.points = []; display.shells = []; display.ledger = []; display.formulas = s.study.samples.flatMap(r => r.formula ? [chemicalFormulaTokens(r.formula)] : []); }
  return { phase, motion, before, after, density, densityLabel: `${density.toFixed(2)} g/cm³`, buoyancy, element: element[1], symbol: element[0], massNumber, charge, chargeLabel, identity, sorting, manufactured, display };
}
export function matterAnswer(s: MatterState, ask: MatterAsk): string {
  const d = deriveMatter(s);
  if (ask === "study" && s.study) return deriveMaterialStudy(s.study).answer;
  return ({ phase: d.phase, motion: d.motion, total_mass: `${d.after} g`, density: d.densityLabel, buoyancy: d.buoyancy, charge: d.chargeLabel, mass_number: String(d.massNumber), identify: d.identity, sort: d.sorting, manufactured: d.manufactured, study: "No material study" })[ask];
}
export function matterClaim(_s: MatterState, _claim: { type: typeof MATTER_CLAIMS[number] }): boolean { return false; }
export const matterModelSchema = sparkModelSchemaForKind("particle_matter", { state: matterStateSchema.innerType(), asks: [...MATTER_ASKS], claims: [...MATTER_CLAIMS], focuses: Object.keys(MATTER_FOCUS_ASK) as [MatterFocus, ...MatterFocus[]], derive: deriveMatter, answer: matterAnswer, claim: matterClaim }).superRefine((m, ctx) => {
  for (const s of [...m.beats.map(b => b.state), m.guided.state, m.misconception.state, ...m.misconception.reteach.map(b => b.state), m.misconception.fresh.state]) if (!matterStateSchema.safeParse(s).success) ctx.addIssue({ code: "custom", message: "Invalid matter model" });
});
export type MatterModel = z.infer<typeof matterModelSchema>;
export const MATTER_SCENARIOS: Record<MatterFocus, readonly string[]> = {
  ...MATERIAL_STUDY_SCENARIOS,
  state_change: ["water-at-minus-10-and-110-c", "ethanol-at-room-temperature", "nitrogen-at-room-temperature"],
  particle_model: ["water-ice-liquid-and-vapor", "liquid-ethanol-model", "nitrogen-gas-model"],
  conservation: ["salt-dissolving-in-a-closed-jar", "ice-melting-in-a-closed-jar", "same-blocks-reassembled-into-two-shapes", "liquids-mixed-in-a-closed-jar"],
  density: ["large-light-block", "small-dense-block", "equal-to-water-block"], atom: ["sodium-with-11-protons", "oxygen-with-ten-electrons", "carbon-with-six-electrons"],
  properties: ["iron-and-aluminum-sample-table", "aluminum-sample-table", "copper-sample-table"],
  synthetic_materials: ["natural-rubber-and-synthetic-rubber-property-table", "nylon-and-cotton-property-table", "polyester-and-cotton-property-table"],
};
export function matterScenario(spec: MatterSpec, scenario: string, offset = 0): MatterState {
  const j = MATTER_SCENARIOS[spec.focus].indexOf(scenario);
  if (j < 0) throw new Error("Unknown matter scenario");
  const baseFocus = Object.hasOwn(MATERIAL_STUDY_SCENARIOS, spec.focus) ? "properties" : spec.focus as Exclude<MatterFocus, keyof typeof MATERIAL_STUDY_SCENARIOS>;
  const metals = [{ name: "Iron", density: 7.87, melting: 1538, manufactured: false, stretch: 0 }, { name: "Aluminum", density: 2.70, melting: 660, manufactured: false, stretch: 0 }, { name: "Copper", density: 8.96, melting: 1085, manufactured: false, stretch: 0 }];
  const observable = spec.focus === "properties" && spec.gradeBand === "prek2";
  const references = observable ? [{ name: "Wax", density: 0.9, melting: 60, manufactured: false, stretch: 0 }, { name: "Foam", density: 0.03, melting: null, manufactured: true, stretch: 0 }, { name: "Water", density: 1, melting: 0, manufactured: false, stretch: 0 }] : spec.focus === "synthetic_materials" ? [{ name: ["Synthetic rubber", "Nylon", "Polyester"][j]!, density: [0.94, 1.14, 1.38][j]!, melting: j === 0 ? null : j === 1 ? 220 : 260, manufactured: true, stretch: 150 + j * 10 }, { name: j === 0 ? "Natural rubber" : "Cotton", density: 0.92, melting: null, manufactured: false, stretch: 80 }] : metals;
  const target = spec.focus === "synthetic_materials" ? references[0]! : references[j % 3]!;
  const masses = spec.gradeBand === "prek2" ? [10 + j * 5 + offset, 10] : [40 + j * 10 + offset, 5];
  const state = { view: baseFocus === "particle_model" ? "state_change" : baseFocus === "synthetic_materials" ? "properties" : baseFocus,
    gradeBand: spec.gradeBand, scenario, title: ({ state_change: ["Water cooled in the model", "Liquid ethanol in the model", "Nitrogen in the model"], particle_model: ["Ice particle model", "Liquid particle model", "Gas particle model"], conservation: ["Dissolving in a closed jar", "Melting in a closed jar", "Same blocks, new shapes", "Mixing in a closed jar"], density: ["Large light block", "Small dense block", "Block matching water"], atom: ["Sodium ion", "Oxygen ion", "Neutral carbon"], properties: ["Unknown metal sample A", "Unknown metal sample B", "Unknown metal sample C"], synthetic_materials: ["Rubber stretch samples", "Nylon stretch samples", "Polyester stretch samples"] })[baseFocus][j]!, source: "simulated",
    substance: ["water", "ethanol", "nitrogen"][j % 3], temperature: [-10, 20, 20][j % 3], transformation: ["dissolving", "melting", "reassembling", "mixing"][j % 4], massesBefore: masses, massesAfter: [total(masses)], closed: true,
    mass: [200, 50, 100][j % 3], volume: [400, 10, 100][j % 3], atom: [{ protons: 11, neutrons: 12, electrons: 10 }, { protons: 8, neutrons: 8, electrons: 10 }, { protons: 6, neutrons: 8, electrons: 6 }][j % 3],
    unknown: { density: target.density, melting: target.melting, texture: j === 1 ? "soft" : "hard", state: spec.gradeBand === "prek2" && j === 2 ? "liquid" : "solid", stretch: references[0]!.stretch }, references, derived: {} } as MatterState;
  if (Object.hasOwn(MATERIAL_STUDY_SCENARIOS, spec.focus)) { state.study = materialStudy(spec.focus as keyof typeof MATERIAL_STUDY_SCENARIOS, j); state.title = deriveMaterialStudy(state.study).title; if (spec.focus === "molecule" || spec.focus === "extended_structure") state.view = spec.focus; }
  if (observable) state.title = ["Hard wax block", "Soft foam piece", "Liquid water sample"][j]!;
  return { ...state, derived: deriveMatter(state) };
}
function matterTask(s: MatterState, ask: MatterAsk, id: string, segment: string): MatterModel["guided"] {
  if (ask === "study") { if (!s.study) throw new Error("A study task needs structured material data"); const x = deriveMaterialStudy(s.study); return labTask(s, ask, id, segment, x.prompt, x.answer, x.alternatives, x.hints, x.right); }
  const d = s.derived, answer = matterAnswer(s, ask), wrong = (label: string, feedback: string) => ({ label, feedback });
  const alternatives: Record<MatterAsk, { label: string; feedback: string }[]> = {
    study: [],
    phase: ["solid", "liquid", "gas", "solid and liquid"].map(p => wrong(p, p === "solid" ? `A wholly solid ${s.substance} sample needs a temperature below ${PHASE_POINTS[s.substance][0]} °C; ${s.temperature} °C does not meet that condition.` : p === "liquid" ? `A wholly liquid ${s.substance} sample must be above ${PHASE_POINTS[s.substance][0]} °C and below ${PHASE_POINTS[s.substance][1]} °C; ${s.temperature} °C is outside that interval.` : p === "gas" ? `A wholly gaseous ${s.substance} sample requires a temperature above ${PHASE_POINTS[s.substance][1]} °C, not the shown ${s.temperature} °C.` : `Solid and liquid coexist at ${PHASE_POINTS[s.substance][0]} °C in this model, not at the shown ${s.temperature} °C.`)),
    motion: [wrong("Particles grow larger and fill the space", `Heating ${s.substance} changes motion and spacing, not the size of each particle.`), wrong("Particles stop moving completely", `${s.substance} at ${s.temperature} °C is ${d.phase}; its particles are ${d.motion.toLowerCase()}. Stopping completely does not fit this state.`)],
    total_mass: [wrong(`${s.massesBefore[0]} g`, `${s.massesBefore[0]} g counts only the first part; the other ${s.massesBefore.slice(1).join(" + ")} g also stays inside.`), wrong(`${d.before + 5} g`, `Rearranging the ${d.before} g inside a closed container does not add another 5 g.`)],
    density: [wrong(`${(s.volume / s.mass).toFixed(2)} g/cm³`, `${s.volume} divided by ${s.mass} reverses volume and mass; density is mass divided by volume.`), wrong(`${s.mass.toFixed(2)} g/cm³`, `${s.mass} g is the mass alone; it does not account for the ${s.volume} cm³ volume.`), wrong(`${(s.mass + s.volume).toFixed(2)} g/cm³`, `Adding ${s.mass} and ${s.volume} combines different dimensions rather than forming mass per unit volume.`)],
    buoyancy: ["Floats up in water", "Sinks in water", "Neither floats up nor sinks in this model"].map(label => wrong(label, `The prediction “${label}” requires density ${label.startsWith("Floats") ? "below" : label.startsWith("Sinks") ? "above" : "equal to"} 1.00 g/cm³; the shown ${s.mass} g ÷ ${s.volume} cm³ gives ${d.densityLabel}.`)),
    charge: [wrong(`${s.atom.protons - s.atom.neutrons}: ion`, `${s.atom.neutrons} neutrons have no electric charge; subtract electrons from protons instead.`), wrong(`${d.massNumber}: ion`, `${d.massNumber} counts protons plus neutrons; that is mass number, not electrical charge.`)],
    mass_number: [wrong(String(s.atom.protons + s.atom.electrons), `${s.atom.electrons} electrons do not contribute to the mass number; count the nucleus.`), wrong(String(s.atom.neutrons), `${s.atom.neutrons} counts neutrons alone and leaves out ${s.atom.protons} protons.`)],
    identify: s.references.map(r => wrong(r.name, `${r.name} has density ${r.density} g/cm³ and melting point ${r.melting} °C; both must match the unknown's ${s.unknown.density} g/cm³ and ${s.unknown.melting} °C.`)),
    sort: ["Hard solid", "Soft solid", "Liquid"].map(label => wrong(label, `The group “${label}” does not match the sample record: ${s.unknown.state === "liquid" ? "it is liquid, not a solid with a hard or soft feel" : `it is a ${s.unknown.texture} solid`}.`)),
    manufactured: [wrong(s.references[1]!.name, `${s.references[1]!.name} is recorded as natural; a stretch of ${s.references[1]!.stretch}% does not make it manufactured.`), wrong("All stretchy materials are manufactured", `The natural ${s.references[1]!.name} sample also stretches ${s.references[1]!.stretch}%; stretch alone does not tell us origin.`)],
  };
  const prompts: Record<Exclude<MatterAsk, "study">, string> = { phase: "Which state is present at the stated temperature?", motion: "Which description fits this particle model?", total_mass: "What total mass remains after the closed-container change?", density: "What is the density, to two decimal places?", buoyancy: "What does the block do in water in this model?", charge: "What is the atom's net charge and charge type?", mass_number: "What is the mass number?", identify: "Which reference matches both properties of the unknown?", sort: "Which group matches both things we observed?", manufactured: "Which manufactured sample matches the recorded stretch?" };
  const reasons: Record<Exclude<MatterAsk, "study">, string> = { phase: `${s.temperature} °C lies relative to melting at ${PHASE_POINTS[s.substance][0]} °C and boiling at ${PHASE_POINTS[s.substance][1]} °C, giving ${d.phase}.`, motion: `At ${s.temperature} °C, ${s.substance} is ${d.phase}: ${d.motion.toLowerCase()}. Particle size and count stay fixed in this diagram.`, total_mass: `${s.massesBefore.join(" + ")} = ${d.after} g; the closed container keeps every part inside.`, density: `${s.mass} g ÷ ${s.volume} cm³ = ${d.densityLabel}; ${d.buoyancy.toLowerCase()}.`, buoyancy: `${d.densityLabel} compared with 1.00 g/cm³ gives this water-model prediction.`, charge: `${s.atom.protons} positive protons minus ${s.atom.electrons} negative electrons gives ${d.chargeLabel}; neutrons change mass, not charge.`, mass_number: `${s.atom.protons} protons + ${s.atom.neutrons} neutrons = ${d.massNumber}.`, identify: `${d.identity} matches both ${s.unknown.density} g/cm³ and ${s.unknown.melting} °C; one property alone would not be enough.`, sort: `Our record says ${s.unknown.texture} and ${s.unknown.state}, so we sort by those two things.`, manufactured: `${d.manufactured} is labeled manufactured and reaches the sample's ${s.unknown.stretch}% stretch; the natural comparison has a different origin.` };
  return labTask(s, ask, id, segment, `${s.title}. ${prompts[ask]}`, answer, alternatives[ask], [`In ${s.title.toLowerCase()}, ${s.view === "state_change" ? `place ${s.temperature} °C relative to ${PHASE_POINTS[s.substance][0]} and ${PHASE_POINTS[s.substance][1]} °C` : s.view === "atom" ? `compare ${s.atom.protons} protons with ${s.atom.electrons} electrons` : s.view === "conservation" ? `include every part: ${s.massesBefore.join(" + ")} g` : s.view === "density" ? `divide ${s.mass} g by ${s.volume} cm³` : `check the recorded properties of ${s.references.map(r => r.name).join(" and ")}`}.`, `For ${s.title.toLowerCase()}, ${s.view === "state_change" ? `the description must fit ${d.phase} ${s.substance} at ${s.temperature} °C` : s.view === "atom" ? `${s.atom.neutrons} neutrons carry no electrical charge` : s.view === "conservation" ? `all ${d.before} g stay inside the closed boundary` : s.view === "density" ? "compare density with water at 1.00 g/cm³" : "one matching property alone may not identify the sample"}.`], reasons[ask]);
}
export function generateMatterModel(spec: MatterSpec, scenario: string, freshScenario: string, segment: string, offset = 0): MatterModel {
  const s = matterScenario(spec, scenario, offset), fresh = matterScenario(spec, freshScenario, offset);
  const ask: MatterAsk = spec.gradeBand === "prek2" && spec.focus === "properties" ? "sort" : MATTER_FOCUS_ASK[spec.focus];
  const atom = spec.focus === "atom", conservation = spec.focus === "conservation", observable = spec.gradeBand === "prek2";
  let claimState = atom || conservation || spec.focus === "particle_model" || spec.focus === "state_change" && !observable ? s : matterScenario({ focus: "density", scenario: "large-light-block", gradeBand: spec.gradeBand }, "large-light-block");
  if (claimState.view === "state_change") {
    claimState = { ...s, temperature: Math.max(s.temperature + 20, PHASE_POINTS[s.substance][1] + 10), title: `Heated ${s.substance} comparison` };
    claimState.derived = deriveMatter(claimState);
  }
  const type = atom ? "atom_charge_from_neutrons" : conservation ? "dissolved_mass_vanishes" : claimState.view === "density" ? "heavy_sinks" : "particles_expand_when_heated";
  const claims = { atom_charge_from_neutrons: "The number of neutrons determines electrical charge.", dissolved_mass_vanishes: observable ? "Changing the shape makes some of the same blocks disappear." : "Mass disappears when a substance dissolves or changes arrangement.", heavy_sinks: "A heavy object must sink, regardless of its size.", particles_expand_when_heated: "Heating makes each particle grow larger." };
  const repair = atom ? `${s.atom.neutrons} neutrons carry no charge; ${s.atom.protons} protons minus ${s.atom.electrons} electrons gives charge ${s.derived.charge}.` : conservation ? `${s.massesBefore.join(" + ")} g before becomes ${s.derived.after} g after; no material left the closed container.` : type === "heavy_sinks" ? observable ? "The bigger, heavier block floats in our water model, while the smaller, lighter block sinks. We must check floating, not guess from weight." : `This 200 g block occupies 400 cm³. It is less dense than water and floats, despite being heavier than a 50 g, 10 cm³ sinking block.` : `Compare ${s.temperature} °C with ${claimState.temperature} °C: both models keep 12 equally sized dots. Heating can change motion or spacing, but individual particles do not grow.`;
  const repairWhy = atom ? `${s.title}: the ${s.atom.neutrons} neutrons are uncharged; only the ${s.atom.protons} protons and ${s.atom.electrons} electrons determine net charge.` : conservation ? `${s.title}: all ${s.derived.after} g stay within the closed boundary, so changing arrangement does not remove material.` : type === "heavy_sinks" ? observable ? `For ${s.title.toLowerCase()}, use the separate water check: the bigger, heavier block floats, so weight alone cannot tell us which block sinks.` : `${s.title}: the separate water-model block has density ${claimState.derived.densityLabel}, below water at 1.00 g/cm³; its ${claimState.mass} g mass alone cannot predict sinking.` : `${s.title}: heating ${s.substance} changes spacing or motion, while the matching sets of 12 equal-sized dots show that individual particles do not grow.`;
  const descriptions = s.derived.display;
  return matterModelSchema.parse(labModel("particle_matter", spec.focus, s, fresh, ask, segment, matterTask,
    [`${s.title}. These are simulated records, not measurements you made.`, `${descriptions.givens[0]!.label}: ${descriptions.givens[0]!.value}.`,
      observable ? "Sort by what the record shows. A drawing is not the real object's size." : "A particle or atom diagram is a simplified explanation, not a photograph or a scale drawing.",
      matterTask(s, ask, "worked-example", segment).right],
    s.study ? deriveMaterialStudy(s.study).right.split(/(?<=[.!?])\s/)[0]! : `${s.title}: ${s.view === "state_change" ? `${s.temperature} °C must be compared with ${PHASE_POINTS[s.substance][0]} and ${PHASE_POINTS[s.substance][1]} °C to predict state` : s.view === "atom" ? `${s.atom.protons} positive protons and ${s.atom.electrons} negative electrons determine charge` : s.view === "conservation" ? `all ${s.derived.before} g stay inside the closed boundary` : s.view === "density" ? `${s.mass} g occupies ${s.volume} cm³, so mass alone cannot predict floating` : "the recorded properties, not appearance alone, distinguish these samples"}.`, claimState, type, claims[type], repair, s.study ? `${deriveMaterialStudy(s.study).title}: ${spec.focus === "molecule" ? "count the atoms in each molecule" : spec.focus === "extended_structure" ? "explain the repeating atom ratio" : spec.focus === "valence" ? "use outer electrons to predict a periodic-table pattern" : spec.focus === "attraction" ? "infer attractions from boiling points" : spec.focus === "material_design" ? "link bonding to useful material properties" : spec.focus === "material_job" ? "choose a material that keeps water out" : "check whether cooling restores the starting form"}.` : spec.focus === "particle_model" || spec.focus === "state_change" ? `Use ${s.substance} at ${s.temperature} °C to explain ${s.gradeBand === "prek2" ? "solid, liquid and gas" : "state and particle motion"}.` : spec.focus === "conservation" ? `Track all ${s.derived.before} g through ${s.transformation} in the closed container.` : spec.focus === "atom" ? `Use ${s.atom.protons} protons and ${s.atom.electrons} electrons to explain charge.` : spec.focus === "density" ? `Compare ${s.mass} g in ${s.volume} cm³ with water using density.` : spec.focus === "synthetic_materials" ? `Distinguish manufactured ${s.references[0]!.name.toLowerCase()} from ${s.references[1]!.name.toLowerCase()}.` : `Identify ${s.title.toLowerCase()} from recorded properties.`, repairWhy));
}
