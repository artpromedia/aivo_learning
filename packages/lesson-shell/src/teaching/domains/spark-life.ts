import { z } from "zod";
import { chain, fieldKit, focus, plural, type Solved } from "./spark-field-kit.js";

const name = z.string().min(1).max(60);
const pick = (all: readonly string[], answer: string, why: (other: string) => string) => all.filter(x => x !== answer).slice(0, 2).map(label => ({ label, feedback: why(label) }));

const structure = focus({
  inputs: z.object({ parts: z.array(z.tuple([name, z.string().min(1).max(120)])).length(3), target: z.number().int().min(0).max(2) }).strict(),
  scenarios: {
    "bean-seedling-root-and-leaf-functions": { title: "Bean seedling parts", subject: "the bean seedling", inputs: { parts: [["Root", "takes in water from the soil"], ["Leaf", "captures light to make food"], ["Stem", "holds the leaves up toward light"]], target: 0 } },
    "duck-feet-beak-and-feathers": { title: "Duck body parts", subject: "the duck", bands: ["prek2", "35"], inputs: { parts: [["Beak", "scoops up food from the water"], ["Webbed feet", "push against water to swim"], ["Feathers", "keep its body warm and dry"]], target: 0 } },
    "cactus-stem-spines-and-roots": { title: "Cactus parts", subject: "the cactus", inputs: { parts: [["Spines", "protect the plant from thirsty animals"], ["Shallow roots", "spread wide to soak up rain"], ["Thick stem", "stores water for dry weeks"]], target: 2 } },
    "leaf-cell-chloroplast-and-membrane": { title: "Leaf cell parts", subject: "the leaf cell", bands: ["35", "68", "912"], inputs: { parts: [["Cell membrane", "controls what enters and leaves the cell"], ["Chloroplast", "captures light energy to build sugar"], ["Cell wall", "gives the plant cell a firm shape"]], target: 1 } },
  },
  ask: () => "part",
  solve: i => ({ answer: i.parts[i.target]![0], givens: i.parts.map(([label, value]) => ({ label, value })), results: [{ label: "Part that does this job", value: i.parts[i.target]![0] }] }),
  prompt: i => `Which part ${i.parts[i.target]![1]}?`,
  wrong: (i, s) => i.parts.filter(p => p[0] !== s.answer).map(([label, job]) => ({ label, feedback: `The ${label.toLowerCase()} ${job}; that part does not ${i.parts[i.target]![1].replace(/^(\w+?)s\b/, "$1")}.` })),
  hints: i => [`Read the job written beside each of the three parts.`, `Look for the part whose job is to ${i.parts[i.target]![1].replace(/^(\w+?)s\b/, "$1")}.`],
  right: (i, s) => `The ${s.answer.toLowerCase()} ${i.parts[i.target]![1]}; its structure suits that job.`,
  model: (i, _s, band) => [band === "prek2" ? "Each part has a job." : "Each structure is matched to a function.", band === "prek2" ? "A part's shape helps it do its job." : `Structure and function go together: ${i.parts[0]![0].toLowerCase()}, ${i.parts[1]![0].toLowerCase()} and ${i.parts[2]![0].toLowerCase()} each help the organism survive.`],
  why: (i, s) => `The ${s.answer.toLowerCase()} is built to ${i.parts[i.target]![1].replace(/^(\w+?)s\b/, "$1")}, so the organism keeps that need met.`,
  claim: "roots_take_in_food", claimText: () => "A plant takes in its ready-made food through its roots.",
  counter: () => "bean-seedling-root-and-leaf-functions",
  claimHolds: i => i.parts.some(([part, job]) => /root/i.test(part) && /make food|build sugar/.test(job)),
  repair: () => "In the bean seedling the leaf captures light to make food; the root takes in water, not ready-made food.",
});

const needs = focus({
  inputs: z.object({ control: z.object({ light: z.boolean(), water: z.boolean(), growth: z.number().int().nonnegative() }).strict(), test: z.object({ light: z.boolean(), water: z.boolean(), growth: z.number().int().nonnegative() }).strict(), plant: name }).strict(),
  scenarios: {
    "bean-seedlings-with-light-and-water-controls": { title: "Bean seedlings in light and dark", subject: "the bean seedlings", inputs: { plant: "bean", control: { light: true, water: true, growth: 40 }, test: { light: false, water: true, growth: 6 } } },
    "bean-seedlings-without-water": { title: "Bean seedlings with and without water", subject: "the dry bean pot", inputs: { plant: "bean", control: { light: true, water: true, growth: 38 }, test: { light: true, water: false, growth: 3 } } },
    "radish-sprouts-in-a-dark-box": { title: "Radish sprouts in a dark box", subject: "the radish sprouts", inputs: { plant: "radish", control: { light: true, water: true, growth: 30 }, test: { light: false, water: true, growth: 5 } } },
  },
  ask: () => "need",
  solve: i => {
    const missing = [!i.test.light && i.control.light ? "Light" : null, !i.test.water && i.control.water ? "Water" : null].filter((x): x is string => !!x);
    if (missing.length !== 1 || i.test.light !== i.control.light && i.test.water !== i.control.water) throw new Error("Exactly one need may differ");
    const answer = i.test.growth < i.control.growth ? missing[0]! : "Neither need";
    return { answer, givens: [{ label: "Pot A", value: `light ${i.control.light ? "yes" : "no"}, water ${i.control.water ? "yes" : "no"}, grew ${i.control.growth} mm` }, { label: "Pot B", value: `light ${i.test.light ? "yes" : "no"}, water ${i.test.water ? "yes" : "no"}, grew ${i.test.growth} mm` }], results: [{ label: "Need shown by Pot B", value: answer }] };
  },
  prompt: () => "Which need does Pot B show the plant has?",
  wrong: (i, s) => pick(["Light", "Water", "Pot color"], s.answer, x => x === "Pot color" ? "Both pots are the same color; only one need was changed." : `Both pots had ${x.toLowerCase()} the same way, so ${x.toLowerCase()} is not what changed.`),
  hints: i => [`Compare the light and water lines for Pot A and Pot B.`, `Pot B grew ${i.test.growth} mm while Pot A grew ${i.control.growth} mm.`],
  right: (i, s) => `Only ${s.answer.toLowerCase()} was taken away from Pot B, and it grew ${i.test.growth} mm instead of ${i.control.growth} mm, so the ${i.plant} plant needs ${s.answer.toLowerCase()}.`,
  model: () => ["Pot A gets light and water; Pot B is missing one of them.", "Change one need at a time and compare growth."],
  why: (_i, s) => `When only ${s.answer.toLowerCase()} is missing, poorer growth points to ${s.answer.toLowerCase()} as a need.`,
  claim: "light_not_needed", claimText: () => "A plant grows just as well without light if it gets water.",
  counter: () => "bean-seedlings-with-light-and-water-controls",
  claimHolds: i => !i.test.light && i.test.water && i.test.growth >= i.control.growth,
  repair: () => "The bean pot without light grew 6 mm, while the pot with light grew 40 mm. Water alone was not enough.",
});

const pathway = focus({
  inputs: z.object({ path: z.array(name).min(3).max(5), from: z.number().int().nonnegative() }).strict(),
  scenarios: {
    "light-signal-from-eye-to-brain": { title: "A light signal from eye to brain", subject: "the light signal", inputs: { path: ["Eye", "Optic nerve", "Brain", "Arm muscles"], from: 1 } },
    "sound-signal-from-ear-to-brain": { title: "A sound signal from ear to brain", subject: "the sound signal", inputs: { path: ["Ear", "Auditory nerve", "Brain", "Leg muscles"], from: 0 } },
    "touch-signal-through-the-spinal-cord": { title: "A touch signal through the spinal cord", subject: "the touch signal", inputs: { path: ["Skin receptor", "Sensory nerve", "Spinal cord", "Hand muscles"], from: 2 } },
  },
  ask: () => "next",
  solve: i => {
    if (i.from >= i.path.length - 1) throw new Error("No next stop");
    return { answer: i.path[i.from + 1]!, givens: [{ label: "Signal starts at", value: i.path[0]! }, { label: "Asked about the stop after", value: i.path[i.from]! }], results: [{ label: "Next stop", value: i.path[i.from + 1]! }], extras: chain(i.path, i.from + 1, "signal") };
  },
  prompt: i => `After the ${i.path[i.from]!.toLowerCase()}, where does the signal go next?`,
  wrong: (i, s) => i.path.filter((x, j) => x !== s.answer && j !== i.from).slice(0, 2).map(x => ({ label: x, feedback: `The ${x.toLowerCase()} is stop ${i.path.indexOf(x) + 1} in the path, not the stop right after the ${i.path[i.from]!.toLowerCase()}.` })),
  hints: i => [`Follow the arrows from the ${i.path[0]!.toLowerCase()}.`, `Find the ${i.path[i.from]!.toLowerCase()} and look one arrow along.`],
  right: (i, s) => `The signal travels from the ${i.path[i.from]!.toLowerCase()} to the ${s.answer.toLowerCase()}; senses send, the brain or cord sorts, and muscles respond.`,
  model: i => [`A sense organ, the ${i.path[0]!.toLowerCase()}, picks up information.`, "Nerves carry the signal in order: sense, process, respond."],
  why: i => `Each stop passes the signal on, so the ${i.path[i.path.length - 1]!.toLowerCase()} respond only after the message is processed.`,
  claim: "brain_senses_directly", claimText: () => "The brain detects light by itself, without the eye sending a signal.",
  counter: () => "light-signal-from-eye-to-brain",
  claimHolds: i => i.path[0] === "Brain",
  repair: () => "The eye detects the light first and the optic nerve carries the signal to the brain. The brain receives signals; it is not the light sensor.",
});

const photo = focus({
  inputs: z.object({ co2: z.number().int().positive().max(60) }).strict(),
  scenarios: {
    "carbon-dioxide-water-and-sugar-ledger": { title: "A leaf's carbon dioxide and sugar ledger", subject: "the leaf ledger", inputs: { co2: 6 } },
    "twelve-carbon-dioxide-leaf-ledger": { title: "A grass blade's sugar ledger", subject: "the grass blade", inputs: { co2: 12 } },
    "eighteen-carbon-dioxide-leaf-ledger": { title: "A sunflower leaf's sugar ledger", subject: "the sunflower leaf", inputs: { co2: 18 } },
  },
  ask: () => "oxygen_released",
  solve: i => {
    if (i.co2 % 6) throw new Error("Whole sugar molecules only");
    const sugar = i.co2 / 6, o2 = i.co2, answer = plural(o2, "oxygen molecule", "oxygen molecules");
    return { answer, givens: [{ label: "Carbon dioxide used", value: plural(i.co2, "molecule", "molecules") }, { label: "Water used", value: plural(i.co2, "molecule", "molecules") }], results: [{ label: "Sugar made", value: plural(sugar, "molecule", "molecules") }, { label: "Oxygen released", value: answer }],
      extras: { ledger: [{ label: "Carbon atoms", before: i.co2, after: 6 * sugar }, { label: "Hydrogen atoms", before: 2 * i.co2, after: 12 * sugar }, { label: "Oxygen atoms", before: 3 * i.co2, after: 6 * sugar + 2 * o2 }] } };
  },
  prompt: () => "How many oxygen molecules are released?",
  wrong: (i, s) => [{ label: plural(i.co2 / 6, "oxygen molecule", "oxygen molecules"), feedback: `${i.co2 / 6} is the number of sugar molecules made, not the oxygen released; each sugar comes with six oxygen molecules.` }, { label: plural(2 * i.co2, "oxygen molecule", "oxygen molecules"), feedback: `${2 * i.co2} counts oxygen atoms in the released gas, and each oxygen molecule holds two of them.` }].filter(c => c.label !== s.answer),
  hints: i => [`Six carbon dioxide molecules build one sugar molecule.`, `Check the oxygen-atom row: ${3 * i.co2} atoms go in and must all come out.`],
  right: (i, s) => `${plural(i.co2, "carbon dioxide molecule", "carbon dioxide molecules")} and as many water molecules make ${plural(i.co2 / 6, "sugar molecule", "sugar molecules")} and release ${s.answer.toLowerCase()}; every atom is accounted for.`,
  model: (i, _s, band) => [band === "35" ? `Air and water go in: ${i.co2} carbon dioxide and ${i.co2} water.` : `Light energy drives ${i.co2} carbon dioxide and ${i.co2} water molecules.`, "Atoms are rearranged into sugar and oxygen; none are made or lost."],
  why: () => "The sugar's carbon comes from the air, so most of a plant's new mass is built from carbon dioxide and water.",
  claim: "mass_from_soil", claimText: () => "Most of a plant's new sugar is built from soil, not from air and water.",
  counter: () => "carbon-dioxide-water-and-sugar-ledger",
  claimHolds: i => 6 * (i.co2 / 6) > i.co2,
  repair: () => "Six carbon atoms enter as carbon dioxide and the same six carbon atoms end up in the sugar. The soil supplied none of that carbon.",
});

const resp = focus({
  inputs: z.object({ glucose: z.number().int().positive().max(10) }).strict(),
  scenarios: {
    "one-glucose-molecule-in-a-cell": { title: "One glucose molecule in a muscle cell", subject: "the muscle cell", inputs: { glucose: 1 } },
    "two-glucose-molecules-in-a-cell": { title: "Two glucose molecules in a yeast cell", subject: "the yeast cell", inputs: { glucose: 2 } },
    "three-glucose-molecules-in-a-cell": { title: "Three glucose molecules in a root cell", subject: "the root cell", inputs: { glucose: 3 } },
  },
  ask: () => "oxygen_used",
  solve: i => {
    const o2 = 6 * i.glucose, answer = plural(o2, "oxygen molecule", "oxygen molecules");
    return { answer, givens: [{ label: "Glucose broken down", value: plural(i.glucose, "molecule", "molecules") }], results: [{ label: "Oxygen used", value: answer }, { label: "Carbon dioxide released", value: plural(o2, "molecule", "molecules") }, { label: "Water released", value: plural(o2, "molecule", "molecules") }],
      extras: { ledger: [{ label: "Carbon atoms", before: 6 * i.glucose, after: o2 }, { label: "Hydrogen atoms", before: 12 * i.glucose, after: 2 * o2 }, { label: "Oxygen atoms", before: 6 * i.glucose + 2 * o2, after: 2 * o2 + o2 }] } };
  },
  prompt: () => "How many oxygen molecules does the cell use?",
  wrong: (i, s) => [{ label: plural(i.glucose, "oxygen molecule", "oxygen molecules"), feedback: `One oxygen per glucose leaves carbon and hydrogen atoms unmatched; each glucose needs six oxygen molecules.` }, { label: plural(12 * i.glucose, "oxygen molecule", "oxygen molecules"), feedback: `${12 * i.glucose} counts oxygen atoms in the gas used, not oxygen molecules.` }].filter(c => c.label !== s.answer),
  hints: () => ["One glucose has six carbon atoms, and each leaves inside one carbon dioxide molecule.", "Balance the oxygen-atom row so the totals before and after match."],
  right: (i, s) => `${plural(i.glucose, "glucose molecule uses", "glucose molecules use")} ${s.answer.toLowerCase()} and release the same number of carbon dioxide and water molecules.`,
  model: i => [`The cell breaks down ${plural(i.glucose, "glucose molecule", "glucose molecules")} with oxygen.`, "Atoms are rearranged; the energy released powers the cell."],
  why: () => "Cellular respiration rearranges the same atoms into carbon dioxide and water while releasing stored chemical energy.",
  claim: "atoms_destroyed", claimText: () => "Cellular respiration destroys atoms to release energy.",
  counter: () => "one-glucose-molecule-in-a-cell",
  claimHolds: i => { const before = 6 * i.glucose + 12 * i.glucose + 18 * i.glucose, o2 = 6 * i.glucose; return before !== 3 * o2 + 3 * o2; },
  repair: () => "One glucose and six oxygen molecules hold 6 carbon, 12 hydrogen and 18 oxygen atoms, and the products hold the same atoms. Energy is released by rearranging bonds.",
});

const feedback = focus({
  inputs: z.object({ setpoint: z.number().min(30).max(45), reading: z.number().min(30).max(45), tolerance: z.number().positive().max(2) }).strict(),
  scenarios: {
    "synthetic-body-temperature-around-a-setpoint": { title: "A warm body temperature reading", subject: "the warm reading", inputs: { setpoint: 37, reading: 38.2, tolerance: 0.5 } },
    "cold-room-body-temperature-reading": { title: "A cold-room body temperature reading", subject: "the cold-room reading", inputs: { setpoint: 37, reading: 36.1, tolerance: 0.5 } },
    "resting-body-temperature-reading": { title: "A resting body temperature reading", subject: "the resting reading", inputs: { setpoint: 37, reading: 37.2, tolerance: 0.5 } },
  },
  ask: () => "response",
  solve: i => {
    const answer = i.reading > i.setpoint + i.tolerance ? "Cooling: sweating" : i.reading < i.setpoint - i.tolerance ? "Warming: shivering" : "No correction needed";
    return { answer, givens: [{ label: "Set point", value: `${i.setpoint.toFixed(1)} °C` }, { label: "Reading", value: `${i.reading.toFixed(1)} °C` }, { label: "Allowed band", value: `±${i.tolerance.toFixed(1)} °C` }], results: [{ label: "Body response", value: answer }] };
  },
  prompt: () => "Which response brings the body back toward its set point?",
  wrong: (i, s) => pick(["Cooling: sweating", "Warming: shivering", "No correction needed"], s.answer, x => x === "No correction needed" ? `${i.reading.toFixed(1)} °C is outside the ±${i.tolerance.toFixed(1)} °C band, so the body does respond.` : s.answer === "No correction needed" ? `${i.reading.toFixed(1)} °C is inside the ±${i.tolerance.toFixed(1)} °C band, so ${x.startsWith("Cool") ? "sweating" : "shivering"} is not triggered.` : `${x.startsWith("Cool") ? "Sweating cools" : "Shivering warms"} the body, moving ${i.reading.toFixed(1)} °C further from the set point.`),
  hints: i => [`Compare the reading with ${i.setpoint.toFixed(1)} °C.`, `Check whether the reading is more than ${i.tolerance.toFixed(1)} °C away.`],
  right: (i, s) => `The reading is ${i.reading.toFixed(1)} °C against a ${i.setpoint.toFixed(1)} °C set point, so the response is ${s.answer.toLowerCase()}.`,
  model: () => ["The body compares each reading with a set point.", "Negative feedback reverses a change that leaves the allowed band."],
  why: i => `A response that opposes the change returns the reading toward ${i.setpoint.toFixed(1)} °C, which keeps cells working steadily.`,
  claim: "feedback_amplifies", claimText: () => "When body temperature rises, the body responds by warming itself further.",
  counter: () => "synthetic-body-temperature-around-a-setpoint",
  claimHolds: i => i.reading > i.setpoint + i.tolerance && i.reading < i.setpoint - i.tolerance,
  repair: () => "At 38.2 °C the body sweats to cool down, opposing the rise. Warming further would push it away from 37.0 °C.",
});

const cycle = focus({
  inputs: z.object({ stages: z.array(name).min(3).max(5), at: z.number().int().nonnegative() }).strict(),
  scenarios: {
    "frog-life-cycle": { title: "A frog's life cycle", subject: "the frog", inputs: { stages: ["Egg", "Tadpole", "Froglet", "Adult frog"], at: 0 } },
    "butterfly-life-cycle": { title: "A butterfly's life cycle", subject: "the butterfly", inputs: { stages: ["Egg", "Caterpillar", "Pupa", "Adult butterfly"], at: 2 } },
    "bean-plant-life-cycle": { title: "A bean plant's life cycle", subject: "the bean plant", inputs: { stages: ["Seed", "Seedling", "Flowering plant", "Bean pod"], at: 1 } },
  },
  ask: () => "next_stage",
  solve: i => {
    if (i.at >= i.stages.length) throw new Error("Unknown stage");
    const next = i.stages[(i.at + 1) % i.stages.length]!;
    return { answer: next, givens: [{ label: "Current stage", value: i.stages[i.at]! }], results: [{ label: "Next stage", value: next }], extras: chain(i.stages, (i.at + 1) % i.stages.length, "grows into") };
  },
  prompt: i => `What stage comes after the ${i.stages[i.at]!.toLowerCase()}?`,
  wrong: (i, s) => i.stages.filter((x, j) => x !== s.answer && j !== i.at).slice(0, 2).map(x => ({ label: x, feedback: `The ${x.toLowerCase()} is stage ${i.stages.indexOf(x) + 1} of ${i.stages.length}, not the one right after the ${i.stages[i.at]!.toLowerCase()}.` })),
  hints: i => [`Start at the ${i.stages[0]!.toLowerCase()} and follow the cycle.`, `Find the ${i.stages[i.at]!.toLowerCase()} and move one stage on.`],
  right: (i, s) => `The ${i.stages[i.at]!.toLowerCase()} grows into the ${s.answer.toLowerCase()}; the cycle repeats when the adult reproduces.`,
  model: i => [`It starts as ${/^[aeiou]/i.test(i.stages[0]!) ? "an" : "a"} ${i.stages[0]!.toLowerCase()}.`, "Living things grow and change through stages in order."],
  why: i => `Each stage of ${i.stages[i.stages.length - 1]!.toLowerCase()} growth must come before the next, so the order never skips.`,
  claim: "young_is_small_adult", claimText: () => "Every young animal is just a smaller copy of the adult.",
  counter: () => "frog-life-cycle",
  claimHolds: i => i.stages.slice(0, -1).every(s => s.toLowerCase().includes(i.stages[i.stages.length - 1]!.split(" ").pop()!.toLowerCase())),
  repair: () => "A tadpole has gills and a tail and lives in water. It changes shape to become a frog, so it is not a small copy.",
});

export const LIFE_FOCUSES = { structure_function: structure, plant_needs: needs, body_systems: pathway, photosynthesis: photo, respiration: resp, feedback, life_cycle: cycle };
export const lifeKit = fieldKit("life_process", LIFE_FOCUSES, ["part", "need", "next", "oxygen_released", "oxygen_used", "response", "next_stage"]);
export type LifeSolved = Solved;
