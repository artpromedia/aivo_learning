import { z } from "zod";
import { fmt, forgeModelSchemaForKind, type ForgeFocus, type ForgeGradeBand, type ForgeShape } from "./forge-schema.js";

const name = z.string().min(1).max(40);
const num = z.number().finite().positive();
const simple = (g: ForgeGradeBand) => g === "prek2";
const N = (n: number) => `${fmt(n)} N`;
function lineup(items: { label: string; value: string }[], reveal: boolean, hide: number[]): ForgeShape[] {
  return items.flatMap((it, i) => [{ t: "rect" as const, x: 4, y: 8 + i * 40, w: 312, h: 32, tone: "muted" as const }, { t: "text" as const, x: 12, y: 28 + i * 40, s: it.label.slice(0, 26), tone: "ink" as const }, ...((reveal || !hide.includes(i)) && it.value ? [{ t: "text" as const, x: 220, y: 28 + i * 40, s: it.value.slice(0, 14), tone: "ink" as const }] : [])]);
}

// Lever: effort × effort arm = load × load arm.
const leverSchema = z.object({ tool: name, load: num, loadArm: num, effortArm: num, unit: z.enum(["cm", "m"]) }).strict();
type Lever = z.infer<typeof leverSchema>;
const effort = (l: Lever) => l.load * l.loadArm / l.effortArm;
const lever: ForgeFocus<Lever> = {
  inputs: leverSchema,
  scenarios: { "seesaw-books": { tool: "board lever", load: 12, loadArm: 20, effortArm: 60, unit: "cm" }, "ruler-pivot": { tool: "ruler lever", load: 6, loadArm: 10, effortArm: 20, unit: "cm" }, crowbar: { tool: "pry bar", load: 300, loadArm: 5, effortArm: 75, unit: "cm" }, "wrench-arm": { tool: "wrench", load: 40, loadArm: 3, effortArm: 24, unit: "cm" } },
  title: l => `Push needed on a ${l.tool}`,
  derive: (l, _g, reveal) => ({
    rows: [{ label: "Load", value: N(l.load), result: false }, { label: "Load to pivot", value: `${l.loadArm} ${l.unit}`, result: false }, { label: "Push to pivot", value: `${l.effortArm} ${l.unit}`, result: false }, { label: "Push needed", value: N(effort(l)), result: true }],
    verdict: `${N(l.load)} × ${l.loadArm} = push × ${l.effortArm}, so the push is ${N(effort(l))}.`,
    figure: { alt: `A ${l.tool} with the load ${l.loadArm} ${l.unit} and the push ${l.effortArm} ${l.unit} from the pivot.`, shapes: [
      { t: "line", x1: 20, y1: 90, x2: 300, y2: 90, tone: "ink" }, { t: "poly", points: [80, 90, 70, 110, 90, 110], tone: "ink" },
      { t: "rect", x: 30, y: 66, w: 30, h: 24, tone: "accent" }, { t: "arrow", x1: 290, y1: 50, x2: 290, y2: 88, tone: "accent" },
      { t: "text", x: 24, y: 130, s: `load ${N(l.load)}`, tone: "ink" }, { t: "text", x: 200, y: 40, s: reveal ? `push ${N(effort(l))}` : "push ?", tone: "ink" }] } }),
  answer: l => N(effort(l)),
  distractors: l => [
    { label: N(l.load * l.effortArm / l.loadArm), feedback: `That swaps the arms. The push is ${l.effortArm} ${l.unit} from the pivot, farther than the load, so it needs less than ${N(l.load)}, not more.` },
    { label: N(l.load), feedback: `${N(l.load)} is lifting straight up. With the push ${l.effortArm / l.loadArm} times farther from the pivot, the push is ${l.effortArm / l.loadArm} times smaller.` },
  ],
  construct: g => simple(g) ? "Push far from the pivot to lift with less push" : "Balance turning effects on a lever",
  prompt: l => `A ${l.tool} lifts ${N(l.load)}. The load is ${l.loadArm} ${l.unit} from the pivot and you push ${l.effortArm} ${l.unit} from it. How hard must you push?`,
  hints: l => ["Turning effect = force × distance from the pivot, on each side.", `Solve push × ${l.effortArm} = ${l.load} × ${l.loadArm}.`],
  right: l => `${l.load} × ${l.loadArm} ÷ ${l.effortArm} = ${fmt(effort(l))}, so ${N(effort(l))} balances the load.`,
  beats: l => [
    { caption: `The ${l.tool} turns on its pivot. The load is ${N(l.load)}, ${l.loadArm} ${l.unit} from the pivot.`, step: 2 },
    { caption: `We push ${l.effortArm} ${l.unit} from the pivot, on the other side.`, step: 3 },
    { caption: `The turning effects balance when the push is ${N(effort(l))}.`, why: "A smaller force far from the pivot turns as hard as a bigger force close to it.", step: 0 },
  ],
  claim: { type: "far_push_harder", holds: () => false, make: l => ({ params: {}, prompt: `Someone says: “Pushing farther from the pivot makes the ${l.tool} harder to push.” Is that right?`,
    yes: `No. At ${l.effortArm} ${l.unit} the push is ${N(effort(l))}; moving it closer would need more, up to ${N(l.load)} at ${l.loadArm} ${l.unit}.`,
    no: `Right. More distance from the pivot means less push: ${N(effort(l))} here, for a ${N(l.load)} load.` }) },
  reteach: l => [{ caption: `Try pushing at ${l.loadArm} ${l.unit}, the same distance as the load: you would need the full ${N(l.load)}. At ${l.effortArm} ${l.unit} it drops to ${N(effort(l))}.`, why: "Distance from the pivot trades for force.", step: 0 }],
  themes: { sports: { label: "Sports version", nouns: { "board lever": "seesaw at the playground" } } },
};

// Ramp: ideal pull = weight × height ÷ ramp length.
const rampSchema = z.object({ path: name, weight: num, height: num, length: num, unit: z.enum(["cm", "m"]) }).strict();
type Ramp = z.infer<typeof rampSchema>;
const pull = (r: Ramp) => r.weight * r.height / r.length;
const ramp: ForgeFocus<Ramp> = {
  inputs: rampSchema,
  scenarios: { "book-shelf-ramp": { path: "board to a shelf", weight: 8, height: 30, length: 120, unit: "cm" }, "loading-ramp": { path: "loading ramp", weight: 600, height: 1, length: 4, unit: "m" }, "screw-thread": { path: "screw thread (an unwrapped ramp)", weight: 200, height: 2, length: 50, unit: "cm" } },
  title: r => `Pull up a ${r.path}`,
  derive: (r, _g, reveal) => ({
    rows: [{ label: "Weight", value: N(r.weight), result: false }, { label: "Height gained", value: `${r.height} ${r.unit}`, result: false }, { label: "Ramp length", value: `${r.length} ${r.unit}`, result: false }, { label: "Ideal pull", value: N(pull(r)), result: true }],
    verdict: `Pull × ${r.length} = ${r.weight} × ${r.height}, so the ideal pull is ${N(pull(r))}.`,
    figure: { alt: `A ramp ${r.length} ${r.unit} long rising ${r.height} ${r.unit}.`, shapes: [{ t: "poly", points: [20, 140, 300, 140, 300, 140 - Math.max(12, 280 * r.height / r.length)], tone: "muted" }, { t: "rect", x: 140, y: 110 - 140 * r.height / r.length, w: 24, h: 18, tone: "accent" }, { t: "text", x: 20, y: 160, s: `${r.length} ${r.unit} long, ${r.height} ${r.unit} high`, tone: "ink" }, { t: "text", x: 20, y: 24, s: reveal ? `pull ${N(pull(r))}` : "pull ?", tone: "ink" }] } }),
  answer: r => N(pull(r)),
  distractors: r => [
    { label: N(r.weight), feedback: `${N(r.weight)} is lifting straight up. Along ${r.length} ${r.unit} of ramp the same height takes a gentler pull.` },
    { label: N(r.weight * r.length / r.height), feedback: `That divides the wrong way. A ramp longer than its height lowers the pull below ${N(r.weight)}.` },
  ],
  construct: g => simple(g) ? "A longer slope needs a gentler pull" : "Trade distance for force on a ramp",
  prompt: r => `A ${N(r.weight)} load goes up a ${r.path}: ${r.height} ${r.unit} high, ${r.length} ${r.unit} long. What is the ideal pull, ignoring friction?`,
  hints: r => ["Work in equals work out: pull × ramp length = weight × height.", `So pull = ${r.weight} × ${r.height} ÷ ${r.length}.`],
  right: r => `${r.weight} × ${r.height} ÷ ${r.length} = ${fmt(pull(r))}, so the ideal pull is ${N(pull(r))}.`,
  beats: r => [
    { caption: `Lifting straight up takes ${N(r.weight)} over ${r.height} ${r.unit}.`, step: 2 },
    { caption: `The ramp spreads that rise over ${r.length} ${r.unit}.`, step: 3 },
    { caption: `So the ideal pull is ${N(pull(r))}.`, why: "The work to raise the load is the same; a longer path lets a smaller force do it.", step: 0 },
  ],
  claim: { type: "ramp_saves_work", holds: () => false, make: r => ({ params: {}, prompt: `Someone says: “The ramp means we do less work to raise the load.” Is that right, ignoring friction?`,
    yes: `No. Lifting: ${r.weight} × ${r.height}. Ramp: ${fmt(pull(r))} × ${r.length}. Both give ${fmt(r.weight * r.height)}; only the force is smaller.`,
    no: `Right. The ramp lowers the force to ${N(pull(r))}, but we pull ${r.length} ${r.unit} instead of ${r.height}, so the work is the same.` }) },
  reteach: r => [{ caption: `Multiply force by distance for both routes: ${r.weight} × ${r.height} and ${fmt(pull(r))} × ${r.length}. They match.`, why: "Machines trade force for distance; they do not make work disappear.", step: 0 }],
};

// Efficiency: useful work out ÷ work in.
const effSchema = z.object({ machine: name, load: num, rise: num, effort: num, pulled: num, unit: z.enum(["cm", "m"]) }).strict();
type Eff = z.infer<typeof effSchema>;
const pct = (e: Eff) => Math.round(e.load * e.rise / (e.effort * e.pulled) * 100);
const efficiency: ForgeFocus<Eff> = {
  inputs: effSchema,
  scenarios: { "ramp-efficiency": { machine: "ramp", load: 40, rise: 0.5, effort: 10, pulled: 2.5, unit: "m" }, "pulley-efficiency": { machine: "two-rope pulley", load: 60, rise: 1, effort: 40, pulled: 2, unit: "m" }, "winch-efficiency": { machine: "hand winch", load: 90, rise: 2, effort: 25, pulled: 10, unit: "m" } },
  title: e => `How efficient is the ${e.machine}?`,
  derive: (e, _g, reveal) => ({
    rows: [{ label: "Work out (load × rise)", value: `${fmt(e.load * e.rise)} J`, result: false }, { label: "Work in (effort × pull)", value: `${fmt(e.effort * e.pulled)} J`, result: false }, { label: "Efficiency", value: `${pct(e)}%`, result: true }],
    verdict: `${fmt(e.load * e.rise)} ÷ ${fmt(e.effort * e.pulled)} = ${pct(e)}%; the rest went to friction.`,
    figure: { alt: `Measured work in and work out for the ${e.machine}.`, shapes: lineup([{ label: "Work in", value: `${fmt(e.effort * e.pulled)} J` }, { label: "Work out", value: `${fmt(e.load * e.rise)} J` }, { label: "Efficiency", value: `${pct(e)}%` }], reveal, [2]) } }),
  answer: e => `${pct(e)}%`,
  distractors: e => [
    { label: "100%", feedback: `100% would mean no losses, but ${fmt(e.effort * e.pulled)} J went in and only ${fmt(e.load * e.rise)} J came out.` },
    { label: `${Math.round(e.effort * e.pulled / (e.load * e.rise) * 100)}%`, feedback: "That divides work in by work out. A real machine never gives back more than it takes in." },
  ],
  construct: () => "Compare measured work out with work in",
  prompt: e => `With the ${e.machine}, a ${N(e.load)} load rose ${e.rise} ${e.unit} while we pulled ${N(e.effort)} for ${e.pulled} ${e.unit}. What is its efficiency?`,
  hints: () => ["Work = force × distance moved along the force.", "Efficiency = work out ÷ work in × 100."],
  right: e => `${fmt(e.load * e.rise)} J out ÷ ${fmt(e.effort * e.pulled)} J in = ${pct(e)}%.`,
  beats: e => [
    { caption: `Measured: ${N(e.effort)} pulled over ${e.pulled} ${e.unit}, and the load rose ${e.rise} ${e.unit}.`, step: 2 },
    { caption: "Work out is less than work in.", step: 2 },
    { caption: `The efficiency is ${pct(e)}%.`, why: "Friction turns part of the input into heat, so the measured advantage falls below the ideal one.", step: 0 },
  ],
  claim: { type: "over_100", holds: e => pct(e) > 100, make: e => ({ params: {}, prompt: `Someone says: “A well-built ${e.machine} can give out more work than we put in.” Is that right?`,
    yes: `No. Here ${fmt(e.effort * e.pulled)} J went in and ${fmt(e.load * e.rise)} J came out; energy is not created by a machine.`,
    no: `Right. Even ideal it would be 100%; this one measured ${pct(e)}%.` }) },
  reteach: e => [{ caption: `Put both works side by side: ${fmt(e.effort * e.pulled)} J in, ${fmt(e.load * e.rise)} J out. The gap is friction.`, why: "Measured results show losses the ideal formula leaves out.", step: 0 }],
};

// Pulley: n supporting rope sections; pull = load ÷ n, rope = n × rise.
const pulleySchema = z.object({ setup: name, load: num, sections: z.number().int().min(1).max(6), rise: num, unit: z.enum(["cm", "m"]) }).strict();
type Pulley = z.infer<typeof pulleySchema>;
const pulley: ForgeFocus<Pulley> = {
  inputs: pulleySchema,
  scenarios: { "basket-fixed": { setup: "single fixed pulley", load: 20, sections: 1, rise: 50, unit: "cm" }, "basket-movable": { setup: "moving pulley", load: 30, sections: 2, rise: 40, unit: "cm" }, "block-and-tackle": { setup: "block and tackle", load: 240, sections: 4, rise: 1, unit: "m" } },
  title: p => `Lift with a ${p.setup}`,
  derive: (p, _g, reveal) => ({
    rows: [{ label: "Load", value: N(p.load), result: false }, { label: "Rope sections holding the load", value: String(p.sections), result: false }, { label: "Pull needed", value: N(p.load / p.sections), result: true }, { label: `Rope pulled to lift ${p.rise} ${p.unit}`, value: `${fmt(p.sections * p.rise)} ${p.unit}`, result: true }],
    verdict: `${p.sections} section${p.sections > 1 ? "s share" : " holds"} ${N(p.load)}: pull ${N(p.load / p.sections)}, rope ${fmt(p.sections * p.rise)} ${p.unit}.`,
    figure: { alt: `A ${p.setup} with ${p.sections} rope sections holding the load.`, shapes: [{ t: "line", x1: 40, y1: 10, x2: 280, y2: 10, tone: "ink" }, ...Array.from({ length: p.sections }, (_, i) => ({ t: "line" as const, x1: 120 + i * 20, y1: 10, x2: 120 + i * 20, y2: 110, tone: "accent" as const })), { t: "rect", x: 110, y: 110, w: 40 + p.sections * 20, h: 30, tone: "muted" }, { t: "text", x: 112, y: 160, s: `load ${N(p.load)}`, tone: "ink" }] } }),
  answer: p => N(p.load / p.sections),
  distractors: p => [
    { label: N(p.load * (p.sections === 1 ? 2 : 1)), feedback: p.sections === 1 ? `One rope section holds the whole ${N(p.load)}; a fixed pulley only changes the direction, it does not double the pull.` : `That ignores the ${p.sections} rope sections: they share the ${N(p.load)} equally.` },
    { label: N(p.sections === 1 ? p.load / 2 : p.load * p.sections), feedback: p.sections === 1 ? "Halving needs a pulley that moves with the load; this one stays fixed, so one section holds it all." : "More sections share the load, so the pull goes down, not up." },
  ],
  construct: g => simple(g) ? "Count the ropes holding the basket" : "Count supporting rope sections to find the pull",
  prompt: p => `A ${p.setup} lifts ${N(p.load)}. ${p.sections} rope section${p.sections > 1 ? "s hold" : " holds"} the load. Ignoring friction, what pull is needed?`,
  hints: () => ["Count only rope sections that hold up the moving load.", "The sections share the load equally."],
  right: p => `${N(p.load)} ÷ ${p.sections} = ${N(p.load / p.sections)}, and we pull ${fmt(p.sections * p.rise)} ${p.unit} of rope to lift it ${p.rise} ${p.unit}.`,
  beats: p => [
    { caption: `The load is ${N(p.load)}. Count the rope sections that hold it: ${p.sections}.`, step: 2 },
    { caption: `Each section carries an equal share, so the pull is ${N(p.load / p.sections)}.`, step: 3 },
    { caption: `To lift ${p.rise} ${p.unit}, every section must shorten, so we pull ${fmt(p.sections * p.rise)} ${p.unit}.`, why: "Less force always comes with more rope pulled; the work stays the same.", step: 0 },
  ],
  claim: { type: "less_force_less_rope", holds: () => false, make: p => ({ params: {}, prompt: `Someone says: “With the ${p.setup} we pull with less force and also pull less rope.” Is that right?`,
    yes: `No. We pull ${fmt(p.sections * p.rise)} ${p.unit} of rope to lift the load ${p.rise} ${p.unit}${p.sections === 1 ? ", the same distance, and with the same force" : ", more distance for less force"}.`,
    no: `Right. Rope pulled is ${fmt(p.sections * p.rise)} ${p.unit} for a ${p.rise} ${p.unit} lift; force and distance trade.` }) },
  reteach: p => [{ caption: `Mark the rope and lift the load ${p.rise} ${p.unit}: ${p.sections} section${p.sections > 1 ? "s each shorten" : " shortens"}, so ${fmt(p.sections * p.rise)} ${p.unit} passes through our hands.`, why: "Each supporting section must take up the rise.", step: 0 }],
};

// Gears: turns out = turns in × driver teeth ÷ driven teeth; idlers only flip direction.
const gearSchema = z.object({ train: name, teeth: z.array(z.number().int().min(6).max(80)).min(2).max(3), turnsIn: num }).strict();
type Gears = z.infer<typeof gearSchema>;
const turnsOut = (g: Gears) => g.turnsIn * g.teeth[0]! / g.teeth[g.teeth.length - 1]!;
const dir = (g: Gears) => g.teeth.length % 2 === 0 ? "the opposite way" : "the same way";
const gears: ForgeFocus<Gears> = {
  inputs: gearSchema,
  scenarios: { "two-gear": { train: "two-gear toy", teeth: [12, 36], turnsIn: 6 }, "three-gear": { train: "three-gear train", teeth: [40, 15, 10], turnsIn: 2 }, "bike-sprockets": { train: "bicycle chain drive", teeth: [48, 16], turnsIn: 1 } },
  title: g => `Predict the ${g.train}`,
  derive: (g, _b, reveal) => ({
    rows: [{ label: "Teeth, first to last", value: g.teeth.join(", "), result: false }, { label: "Input turns", value: fmt(g.turnsIn), result: false }, { label: "Last gear turns", value: `${fmt(turnsOut(g))} turns, ${dir(g)}`, result: true }],
    verdict: `${fmt(g.turnsIn)} × ${g.teeth[0]} ÷ ${g.teeth[g.teeth.length - 1]} = ${fmt(turnsOut(g))} turns.`,
    figure: { alt: `Gears with ${g.teeth.join(", ")} teeth.`, shapes: g.teeth.flatMap((t, i) => [{ t: "circle" as const, cx: 60 + i * 100, cy: 80, r: Math.max(12, Math.min(48, t)), tone: i === 0 ? "accent" as const : "muted" as const }, { t: "text" as const, x: 44 + i * 100, y: 150, s: `${t} teeth`, tone: "ink" as const }]).concat(reveal ? [{ t: "text", x: 200, y: 20, s: `${fmt(turnsOut(g))} turns`, tone: "ink" }] : []) } }),
  answer: g => `${fmt(turnsOut(g))} turns, ${dir(g)}`,
  distractors: g => [
    { label: `${fmt(g.turnsIn * g.teeth[g.teeth.length - 1]! / g.teeth[0]!)} turns, ${dir(g)}`, feedback: `That flips the ratio. Teeth pass one for one, so the ${g.teeth[0]}-tooth driver moves the ${g.teeth[g.teeth.length - 1]}-tooth gear ${g.teeth[0]} ÷ ${g.teeth[g.teeth.length - 1]} of a turn each turn.` },
    { label: `${fmt(turnsOut(g))} turns, ${dir(g) === "the same way" ? "the opposite way" : "the same way"}`, feedback: `Each meshing pair reverses direction. With ${g.teeth.length} gears in a row${g.train.includes("chain") ? " (a chain does not reverse)" : ""}, the last turns ${dir(g)}.` },
  ],
  construct: () => "Use tooth counts to predict speed and direction",
  prompt: g => `The first gear of a ${g.train} turns ${fmt(g.turnsIn)} times. Teeth, first to last: ${g.teeth.join(", ")}. How does the last gear turn?`,
  hints: g => ["Teeth pass one for one where gears meet.", `Middle gears do not change the ratio: use ${g.teeth[0]} and ${g.teeth[g.teeth.length - 1]}.`],
  right: g => `${fmt(g.turnsIn)} × ${g.teeth[0]} ÷ ${g.teeth[g.teeth.length - 1]} = ${fmt(turnsOut(g))} turns, ${dir(g)}.`,
  beats: g => [
    { caption: `The driver has ${g.teeth[0]} teeth and turns ${fmt(g.turnsIn)} times.`, step: 2 },
    { caption: `${fmt(g.turnsIn * g.teeth[0]!)} teeth pass the last gear, which has ${g.teeth[g.teeth.length - 1]}.`, step: 2 },
    { caption: `So it turns ${fmt(turnsOut(g))} times, ${dir(g)}.`, why: "Gears trade turns for turning force; tooth counts set the trade.", step: 0 },
  ],
  claim: { type: "bigger_gear_faster", holds: g => turnsOut(g) > g.turnsIn === g.teeth[g.teeth.length - 1]! > g.teeth[0]!, make: g => ({ params: {}, prompt: `Someone says: “The gear with more teeth always spins faster.” Is that right for this ${g.train}?`,
    yes: `No. Here the gears have ${g.teeth[0]} and ${g.teeth[g.teeth.length - 1]} teeth; the one with more teeth makes fewer turns.`,
    no: `Right. More teeth means each turn takes more teeth to pass, so it turns fewer times.` }) },
  reteach: g => [{ caption: `Count teeth passing: ${fmt(g.turnsIn)} driver turns push ${fmt(g.turnsIn * g.teeth[0]!)} teeth through.`, why: "Counting teeth makes the ratio visible.", step: 0 }],
  themes: { trains: { label: "Train version", nouns: { "two-gear toy": "toy train's gearbox" } } },
};

// Compound machine: total advantage = stage 1 × stage 2.
const compSchema = z.object({ system: name, load: num, stages: z.tuple([z.object({ name, advantage: num }).strict(), z.object({ name, advantage: num }).strict()]) }).strict();
type Comp = z.infer<typeof compSchema>;
const totalMA = (c: Comp) => c.stages[0].advantage * c.stages[1].advantage;
const compound: ForgeFocus<Comp> = {
  inputs: compSchema,
  scenarios: { "lever-pulley": { system: "lever and pulley lift", load: 120, stages: [{ name: "Lever", advantage: 3 }, { name: "Moving pulley", advantage: 2 }] }, "ramp-pulley": { system: "ramp and pulley cart", load: 400, stages: [{ name: "Ramp", advantage: 4 }, { name: "Two-rope pulley", advantage: 2 }] }, "gear-winch": { system: "geared winch", load: 900, stages: [{ name: "Gear pair", advantage: 5 }, { name: "Winch drum", advantage: 6 }] } },
  title: c => `Advantage of a ${c.system}`,
  derive: (c, _g, reveal) => ({
    rows: [{ label: "Load", value: N(c.load), result: false }, ...c.stages.map(s => ({ label: `${s.name} advantage`, value: `×${fmt(s.advantage)}`, result: false })), { label: "Total advantage", value: `×${fmt(totalMA(c))}`, result: true }, { label: "Ideal input force", value: N(c.load / totalMA(c)), result: true }],
    verdict: `Stage 1's output is stage 2's input: ×${fmt(c.stages[0].advantage)} then ×${fmt(c.stages[1].advantage)}.`,
    figure: { alt: `Two stages, ${c.stages.map(s => s.name).join(" then ")}.`, shapes: lineup([{ label: c.stages[0].name, value: `×${fmt(c.stages[0].advantage)}` }, { label: c.stages[1].name, value: `×${fmt(c.stages[1].advantage)}` }, { label: "Input force", value: N(c.load / totalMA(c)) }], reveal, [2]) } }),
  answer: c => N(c.load / totalMA(c)),
  distractors: c => [
    { label: N(c.load / (c.stages[0].advantage + c.stages[1].advantage)), feedback: `That adds the advantages. Each stage multiplies the force the previous one passes on, so the total is ${fmt(c.stages[0].advantage)} × ${fmt(c.stages[1].advantage)}.` },
    { label: N(c.load / c.stages[0].advantage), feedback: `That uses only the ${c.stages[0].name.toLowerCase()}. The ${c.stages[1].name.toLowerCase()} also cuts the force.` },
  ],
  construct: () => "Multiply stage advantages in a compound machine",
  prompt: c => `A ${c.system} raises ${N(c.load)}. Its stages give ×${fmt(c.stages[0].advantage)} and ×${fmt(c.stages[1].advantage)}. What ideal input force is needed?`,
  hints: () => ["The first stage's output force becomes the second stage's input.", "Multiply the advantages, then divide the load by the total."],
  right: c => `Total ×${fmt(totalMA(c))}, so ${N(c.load)} ÷ ${fmt(totalMA(c))} = ${N(c.load / totalMA(c))}.`,
  beats: c => [
    { caption: `${c.stages[0].name} first, then ${c.stages[1].name.toLowerCase()}, working on a ${N(c.load)} load.`, step: 3 },
    { caption: `The ${c.stages[1].name.toLowerCase()} needs ${N(c.load / c.stages[1].advantage)}; the ${c.stages[0].name.toLowerCase()} makes that from ${N(c.load / totalMA(c))}.`, step: 3 },
    { caption: `Total advantage ×${fmt(totalMA(c))}.`, why: "Linked machines pass force along, so their advantages multiply.", step: 0 },
  ],
  claim: { type: "add_advantages", holds: c => c.stages[0].advantage + c.stages[1].advantage === totalMA(c), make: c => ({ params: {}, prompt: `Someone says: “Two stages of ×${fmt(c.stages[0].advantage)} and ×${fmt(c.stages[1].advantage)} give ×${fmt(c.stages[0].advantage + c.stages[1].advantage)} in total.” Is that right?`,
    yes: `No. The second stage multiplies what the first passes on: ×${fmt(totalMA(c))}, not ×${fmt(c.stages[0].advantage + c.stages[1].advantage)}.`,
    no: `Right. Advantages multiply through linked stages, giving ×${fmt(totalMA(c))}.` }) },
  reteach: c => [{ caption: `Work backward: ${N(c.load)} ÷ ${fmt(c.stages[1].advantage)} = ${N(c.load / c.stages[1].advantage)}, then ÷ ${fmt(c.stages[0].advantage)} = ${N(c.load / totalMA(c))}.`, why: "Following one stage at a time shows the multiplying.", step: 0 }],
};

// Machine type: identify the simple machine in a tool part.
const MACHINES = ["lever", "wheel and axle", "pulley", "inclined plane", "wedge", "screw"] as const;
const typeSchema = z.object({ tool: name, part: name, machine: z.enum(MACHINES), job: z.string().min(1).max(80), confusions: z.tuple([z.object({ machine: z.enum(MACHINES), why: z.string().min(1).max(160) }).strict(), z.object({ machine: z.enum(MACHINES), why: z.string().min(1).max(160) }).strict()]) }).strict();
type MType = z.infer<typeof typeSchema>;
const machineType: ForgeFocus<MType> = {
  inputs: typeSchema,
  scenarios: {
    "kitchen-tools": { tool: "kitchen knife", part: "sharp blade", machine: "wedge", job: "pushes food apart as it moves down", confusions: [{ machine: "lever", why: "The blade does not turn around a pivot; its thin edge splits the food apart." }, { machine: "inclined plane", why: "A ramp stays still while a load moves up it; the blade itself moves into the food." }] },
    "garden-tools": { tool: "wheelbarrow", part: "handles and wheel axle", machine: "lever", job: "lifts the load when you raise the handles", confusions: [{ machine: "pulley", why: "There is no rope or groove; the handles turn about the axle like a bar on a pivot." }, { machine: "wedge", why: "Nothing is being split apart; the load is lifted about a pivot." }] },
    toolbox: { tool: "screwdriver", part: "fat handle", machine: "wheel and axle", job: "turns a big circle to twist a thin shaft", confusions: [{ machine: "screw", why: "The screw is the part going into the wood; the handle is a wide wheel turning a narrow axle." }, { machine: "lever", why: "The handle turns all the way round on its shaft, like a wheel, not about a fixed pivot point." }] },
  },
  title: m => `The ${m.part} of a ${m.tool}`,
  derive: (m, _g, reveal) => ({ rows: [{ label: "Tool", value: m.tool, result: false }, { label: "Part", value: `${m.part}: ${m.job}`, result: false }, { label: "Simple machine", value: m.machine, result: true }],
    verdict: `The ${m.part} is a ${m.machine}.`, figure: { alt: `A ${m.tool} with its ${m.part} marked.`, shapes: lineup([{ label: m.tool, value: "" }, { label: m.part, value: reveal ? m.machine : "?" }], true, []) } }),
  answer: m => m.machine,
  distractors: m => [{ label: m.confusions[0].machine, feedback: m.confusions[0].why }, { label: m.confusions[1].machine, feedback: m.confusions[1].why }],
  construct: () => "Name the simple machine by what a part does",
  prompt: m => `The ${m.part} of a ${m.tool} ${m.job}. Which simple machine is it?`,
  hints: () => ["Ask what the part does: turn on a pivot, roll, split, or spiral.", "Name the machine by the job of the part, not the whole tool."],
  right: m => `It is a ${m.machine}: it ${m.job}.`,
  beats: m => [{ caption: `Look at the ${m.part} of a ${m.tool}.`, step: 1 }, { caption: `It ${m.job}.`, step: 2 }, { caption: `That job makes it a ${m.machine}.`, why: "Simple machines are named by how they change a force, not by what the tool is called.", step: 0 }],
  claim: { type: "named_by_tool", holds: (m, p) => p.machine === m.machine, make: m => ({ params: { machine: m.confusions[0].machine }, prompt: `Someone says: “The ${m.part} of a ${m.tool} is a ${m.confusions[0].machine}.” Is that right?`,
    yes: `No. ${m.confusions[0].why}`, no: `Right. It ${m.job}, which makes it a ${m.machine}.` }) },
  reteach: m => [{ caption: `Watch the ${m.part} move: it ${m.job}. Match that action to the machine, a ${m.machine}.`, why: "Watching motion beats guessing from the tool's name.", step: 0 }],
};

export const MECHANISM_FOCUSES = { lever, ramp, efficiency, pulley, gears, compound, machine_type: machineType };
export const mechanismModelSchema = forgeModelSchemaForKind("forge_mechanism", MECHANISM_FOCUSES);
