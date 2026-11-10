import { z } from "zod";
import { chain, fieldKit, focus } from "./spark-field-kit.js";

const name = z.string().min(1).max(60);
const others = (all: readonly string[], answer: string, why: (label: string) => string) => all.filter(x => x !== answer).slice(0, 2).map(label => ({ label, feedback: why(label) }));
const genotype = z.string().regex(/^[Aa]{2}$/);

const cross = (p1: string, p2: string) => [...p1].map(a => [...p2].map(b => [a, b].sort().join("")));
const punnett = focus({
  inputs: z.object({ p1: genotype, p2: genotype, dominant: name, recessive: name, dominance: z.literal("complete") }).strict(),
  scenarios: {
    "two-heterozygous-model-pea-parents": { title: "Two Aa pea parents", subject: "the Aa by Aa cross", inputs: { p1: "Aa", p2: "Aa", dominant: "purple flowers", recessive: "white flowers", dominance: "complete" } },
    "heterozygous-and-recessive-pea-parents": { title: "An Aa parent and an aa parent", subject: "the Aa by aa cross", inputs: { p1: "Aa", p2: "aa", dominant: "purple flowers", recessive: "white flowers", dominance: "complete" } },
    "dominant-and-recessive-pea-parents": { title: "An AA parent and an aa parent", subject: "the AA by aa cross", inputs: { p1: "AA", p2: "aa", dominant: "purple flowers", recessive: "white flowers", dominance: "complete" } },
  },
  ask: () => "recessive_share",
  solve: i => {
    const cells = cross(i.p1, i.p2), recessive = cells.flat().filter(c => c === "aa").length, answer = `${recessive} out of 4`;
    return { answer, givens: [{ label: "Parent 1", value: i.p1 }, { label: "Parent 2", value: i.p2 }, { label: "A allele", value: i.dominant }, { label: "a allele", value: `${i.recessive} only when aa` }], results: [{ label: `Offspring with ${i.recessive}`, value: answer }],
      extras: { grid: { rowLabels: [...i.p1], colLabels: [...i.p2], cells, secret: true } } };
  },
  prompt: i => `How many of the 4 equally likely offspring boxes show ${i.recessive}?`,
  wrong: (i, s) => {
    const r = Number(s.answer[0]), d = 4 - r;
    return [{ label: d === r ? "4 out of 4" : `${d} out of 4`, feedback: `${d} out of 4 boxes contain at least one A, and those show ${i.dominant}, not ${i.recessive}.` }, { label: "All show a blend", feedback: `In this model A is dominant, so offspring show ${i.dominant} or ${i.recessive}, never a blend.` }].filter(c => c.label !== s.answer);
  },
  hints: i => [`Write one allele from ${i.p1} on each row and one from ${i.p2} on each column.`, "Count only the boxes that hold two lowercase a alleles."],
  right: (i, s) => `The ${i.p1} by ${i.p2} square gives ${s.answer} aa boxes, so ${s.answer} offspring are expected to show ${i.recessive}.`,
  model: i => [`Each parent passes on one allele: ${i.p1} and ${i.p2}.`, "Four boxes show the equally likely allele pairs."],
  why: i => `An offspring shows ${i.recessive} only with two a alleles, because one A is enough for ${i.dominant}.`,
  claim: "traits_blend", claimText: () => "Offspring of purple and white parents always show a blended pale purple.",
  counter: () => "dominant-and-recessive-pea-parents",
  claimHolds: i => i.dominance !== "complete" && cross(i.p1, i.p2).flat().some(c => c === "Aa"),
  repair: () => "Every AA by aa offspring is Aa and shows purple flowers, not pale purple. The white allele is hidden, not blended away.",
});

const variation = focus({
  inputs: z.object({ traits: z.array(z.object({ trait: name, cause: z.enum(["inherited", "environment"]) }).strict()).length(2), target: z.number().int().min(0).max(1), offspring: z.array(name).min(1).max(3) }).strict(),
  scenarios: {
    "parent-and-offspring-pea-trait-table": { title: "Pea parents and seedlings", subject: "the pea family", inputs: { traits: [{ trait: "Purple flowers", cause: "inherited" }, { trait: "Bent stem from wind", cause: "environment" }], target: 0, offspring: ["Purple flowers", "Straight stem"] } },
    "inherited-seed-color-and-acquired-leaf-damage": { title: "Seed color and hail-torn leaves", subject: "the hail-torn plant", inputs: { traits: [{ trait: "Yellow seeds", cause: "inherited" }, { trait: "Leaves torn by hail", cause: "environment" }], target: 1, offspring: ["Yellow seeds", "Whole leaves"] } },
    "kitten-fur-pattern-and-trimmed-fur": { title: "A cat's fur pattern and trimmed fur", subject: "the cat family", inputs: { traits: [{ trait: "Striped fur", cause: "inherited" }, { trait: "Fur trimmed short", cause: "environment" }], target: 0, offspring: ["Striped fur", "Long fur"] } },
  },
  ask: () => "trait_source",
  solve: (i, band) => {
    const t = i.traits[i.target]!, answer = t.cause === "inherited" ? band === "prek2" ? "From its parents" : "Inherited from parents" : band === "prek2" ? "From what happened to it" : "Caused by the environment";
    return { answer, givens: [...i.traits.map(x => ({ label: "Parent trait", value: x.trait })), { label: "Offspring show", value: i.offspring.join(", ") }], results: [{ label: t.trait, value: answer }] };
  },
  prompt: i => `Where does the trait “${i.traits[i.target]!.trait.toLowerCase()}” come from?`,
  wrong: (i, s, band) => others(band === "prek2" ? ["From its parents", "From what happened to it", "Chosen by the living thing"] : ["Inherited from parents", "Caused by the environment", "Chosen by the organism"], s.answer, x => /Chosen/.test(x) ? "Living things cannot choose their traits by wanting them." : /parents/.test(x) ? `The offspring show ${i.offspring.join(" and ").toLowerCase()}, so ${i.traits[i.target]!.trait.toLowerCase()} was not passed on.` : `The offspring also show ${i.traits[i.target]!.trait.toLowerCase()}, so it was passed on from the parents.`),
  hints: i => ["Compare each parent trait with what the offspring show.", `Check whether the offspring list includes ${i.traits[i.target]!.trait.toLowerCase()}.`],
  right: (i, s) => `The trait “${i.traits[i.target]!.trait.toLowerCase()}” is ${s.answer.toLowerCase()}; the offspring show ${i.offspring.join(" and ").toLowerCase()}.`,
  model: (_i, _s, band) => [band === "prek2" ? "Young living things look like their parents in many ways." : "Some traits are inherited and some come from the environment.", "Only inherited traits show up again in the offspring."],
  why: i => `A trait seen again in the offspring, such as ${i.offspring[0]!.toLowerCase()}, was passed on; a change from injury or trimming was not.`,
  claim: "acquired_inherited", claimText: () => "A leaf torn by hail is passed on as torn leaves to the plant's seedlings.",
  counter: () => "inherited-seed-color-and-acquired-leaf-damage",
  claimHolds: i => i.traits.some(t => t.cause === "environment" && i.offspring.includes(t.trait)),
  repair: () => "The hail-torn parent's seedlings have whole leaves and yellow seeds. Damage during a lifetime is not inherited.",
});

const selection = focus({
  inputs: z.object({ start: z.tuple([z.number().int().positive(), z.number().int().positive()]), survivalPct: z.tuple([z.number().int().min(0).max(100), z.number().int().min(0).max(100)]), ground: name }).strict(),
  scenarios: {
    "light-and-dark-beetle-population-counts": { title: "Beetles on dark soil", subject: "the dark-soil beetles", inputs: { start: [50, 50], survivalPct: [20, 80], ground: "dark soil" } },
    "beetles-on-pale-sand": { title: "Beetles on pale sand", subject: "the pale-sand beetles", inputs: { start: [50, 50], survivalPct: [80, 30], ground: "pale sand" } },
    "beetles-with-no-color-advantage": { title: "Beetles in a dark cave", subject: "the cave beetles", inputs: { start: [60, 40], survivalPct: [50, 50], ground: "a dark cave" } },
  },
  ask: () => "share_increased",
  solve: i => {
    const after = i.start.map((c, j) => c * i.survivalPct[j]! / 100);
    if (after.some(x => !Number.isInteger(x)) || after[0]! + after[1]! === 0) throw new Error("Whole survivors only");
    const before = i.start[0] / (i.start[0] + i.start[1]), now = after[0]! / (after[0]! + after[1]!);
    const answer = now > before ? "Light beetles" : now < before ? "Dark beetles" : "Neither share changed";
    return { answer, givens: [{ label: "Start", value: `${i.start[0]} light, ${i.start[1]} dark` }, { label: "Survival", value: `light ${i.survivalPct[0]}%, dark ${i.survivalPct[1]}%` }], results: [{ label: "Survivors", value: `${after[0]} light, ${after[1]} dark` }, { label: "Share that grew", value: answer }],
      extras: { bars: [0, 1].flatMap(j => [{ label: j ? "Dark" : "Light", phase: "before" as const, x: 40 + 140 * j, y: 150 - i.start[j]!, width: 40, height: i.start[j]!, value: i.start[j]! }, { label: j ? "Dark" : "Light", phase: "after" as const, x: 90 + 140 * j, y: 150 - after[j]!, width: 40, height: after[j]!, value: after[j]! }]) } };
  },
  prompt: i => `After predators hunt on ${i.ground}, which color's share of the population grows?`,
  wrong: (i, s) => others(["Light beetles", "Dark beetles", "Neither share changed"], s.answer, x => x === "Neither share changed" ? `Light beetles survive at ${i.survivalPct[0]}% and dark at ${i.survivalPct[1]}%, so the shares do change.` : s.answer === "Neither share changed" ? `Both colors survive at ${i.survivalPct[0]}%, so neither share grows.` : `${x.split(" ")[0]} beetles survive at ${x.startsWith("Light") ? i.survivalPct[0] : i.survivalPct[1]}%, the lower rate on ${i.ground}.`),
  hints: i => [`Multiply each starting count by its survival percent.`, `Compare the light share before (${i.start[0]} of ${i.start[0] + i.start[1]}) with after.`],
  right: (i, s) => `On ${i.ground} the survivors are ${i.start[0] * i.survivalPct[0] / 100} light and ${i.start[1] * i.survivalPct[1] / 100} dark, so the answer is: ${s.answer.toLowerCase()}.`,
  model: i => [`${i.start[0]} light and ${i.start[1]} dark beetles live on ${i.ground}.`, "Survivors pass their color to offspring, so survival rates shift the shares."],
  why: i => `Color is inherited, so the better-hidden beetles on ${i.ground} leave more offspring and their share rises.`,
  claim: "need_causes_change", claimText: () => "Each beetle turns dark during its life because it needs to hide.",
  counter: () => "light-and-dark-beetle-population-counts",
  claimHolds: i => i.start[0] * i.survivalPct[0] / 100 + i.start[1] * i.survivalPct[1] / 100 > i.start[0] + i.start[1],
  repair: () => "On dark soil, 10 of 50 light beetles and 40 of 50 dark beetles survive. No beetle changes color; the population changes because survivors differ.",
});

const CODONS: Record<string, string> = { AUG: "Met", UUU: "Phe", GGC: "Gly", AAA: "Lys", GCU: "Ala", UGG: "Trp", CAU: "His", UUG: "Leu", CCG: "Pro" };
const PAIR: Record<string, string> = { T: "A", A: "U", C: "G", G: "C" };
const translate = (dna: string) => (dna.match(/.{3}/g) ?? []).map(t => { const codon = [...t].map(b => PAIR[b]!).join(""); const aa = CODONS[codon]; if (!aa) throw new Error("Codon outside the model table"); return { codon, aa }; });
const gene = focus({
  inputs: z.object({ dna: z.string().regex(/^(?:[ACGT]{3}){3}$/), mutant: z.string().regex(/^(?:[ACGT]{3}){3}$/) }).strict(),
  scenarios: {
    "model-dna-to-protein-sequence": { title: "A model gene to protein", subject: "the model gene", inputs: { dna: "TACAAACCG", mutant: "TACAACCCG" } },
    "second-model-gene": { title: "A second model gene", subject: "the second gene", inputs: { dna: "TACTTTCGA", mutant: "TACTTTGGC" } },
    "third-model-gene": { title: "A third model gene", subject: "the third gene", inputs: { dna: "TACACCGTA", mutant: "TACACCAAA" } },
  },
  ask: () => "protein",
  solve: i => {
    const codons = translate(i.dna), answer = codons.map(c => c.aa).join("-");
    return { answer, givens: [{ label: "DNA template", value: i.dna.match(/.{3}/g)!.join(" ") }, { label: "Codon table", value: Object.entries(CODONS).map(([k, v]) => `${k}=${v}`).join(", ") }], results: [{ label: "mRNA", value: codons.map(c => c.codon).join(" ") }, { label: "Amino acids", value: answer }], extras: chain(["DNA", "mRNA", "Protein"], -1, "copied then read") };
  },
  prompt: () => "Which amino acid chain does this gene code for?",
  wrong: (i, s) => { const aa = s.answer.split("-"); return [{ label: [...aa].reverse().join("-"), feedback: "That chain reads the codons backward; ribosomes read from the start codon forward." }, { label: aa.slice(1).join("-"), feedback: `That skips ${aa[0]}, the amino acid for the first codon of ${i.dna.slice(0, 3)}.` }]; },
  hints: () => ["Pair each DNA base: T to A, A to U, C to G and G to C.", "Read the mRNA three bases at a time in the codon table."],
  right: (_i, s) => `The mRNA codons translate in order to ${s.answer}; the DNA sequence sets the protein's amino acid order.`,
  model: i => [`The template strand reads ${i.dna.match(/.{3}/g)!.join(" ")}.`, "DNA is copied into mRNA, and each mRNA codon names one amino acid."],
  why: () => "The order of bases decides the order of amino acids, which decides how the protein folds and works.",
  claim: "mutation_no_effect", claimText: () => "Changing one DNA letter can never change the protein.",
  counter: () => "model-dna-to-protein-sequence",
  claimHolds: i => translate(i.dna).map(c => c.aa).join("-") === translate(i.mutant).map(c => c.aa).join("-"),
  repair: () => "Changing AAA to AAC in the model gene turns the codon UUU into UUG, so Phe becomes Leu. One letter changed the protein.",
});

const ancestry = focus({
  inputs: z.object({ traitNames: z.array(name).length(4), taxa: z.array(z.object({ name, traits: z.array(z.boolean()).length(4) }).strict()).length(4), lookalike: name }).strict(),
  scenarios: {
    "shared-trait-matrix-for-four-vertebrates": { title: "Four vertebrates compared with a mouse", subject: "the mouse comparison", inputs: { traitNames: ["Backbone", "Four limbs", "Amniotic egg", "Hair"], taxa: [{ name: "Mouse", traits: [true, true, true, true] }, { name: "Lizard", traits: [true, true, true, false] }, { name: "Frog", traits: [true, true, false, false] }, { name: "Trout", traits: [true, false, false, false] }], lookalike: "Lizard" } },
    "bird-crocodile-lizard-trait-matrix": { title: "Relatives of a bird", subject: "the bird comparison", inputs: { traitNames: ["Backbone", "Amniotic egg", "Gizzard", "Four-chambered heart"], taxa: [{ name: "Bird", traits: [true, true, true, true] }, { name: "Crocodile", traits: [true, true, true, true] }, { name: "Lizard", traits: [true, true, false, false] }, { name: "Salmon", traits: [true, false, false, false] }], lookalike: "Lizard" } },
    "whale-cow-shark-trait-matrix": { title: "Relatives of a whale", subject: "the whale comparison", inputs: { traitNames: ["Backbone", "Lungs", "Hair at some stage", "Milk for young"], taxa: [{ name: "Whale", traits: [true, true, true, true] }, { name: "Shark", traits: [true, false, false, false] }, { name: "Cow", traits: [true, true, true, true] }, { name: "Frog", traits: [true, true, false, false] }], lookalike: "Shark" } },
  },
  ask: () => "closest",
  solve: i => {
    const ref = i.taxa[0]!, scores = i.taxa.slice(1).map(t => ({ name: t.name, shared: t.traits.filter((v, j) => v && ref.traits[j]).length }));
    const best = Math.max(...scores.map(s => s.shared)), top = scores.filter(s => s.shared === best);
    if (top.length !== 1) throw new Error("Closest relative must be unique");
    return { answer: top[0]!.name, givens: i.taxa.map(t => ({ label: t.name, value: i.traitNames.filter((_, j) => t.traits[j]).join(", ") })), results: scores.map(s => ({ label: `Traits shared with the ${ref.name.toLowerCase()}`, value: `${s.name}: ${s.shared}` })),
      extras: { grid: { rowLabels: i.taxa.map(t => t.name), colLabels: i.traitNames, cells: i.taxa.map(t => t.traits.map(v => v ? "yes" : "no")), secret: false } } };
  },
  prompt: i => `Which animal is the closest relative of the ${i.taxa[0]!.name.toLowerCase()}?`,
  wrong: (i, s) => i.taxa.slice(1).filter(t => t.name !== s.answer).slice(0, 2).map(t => ({ label: t.name, feedback: `The ${t.name.toLowerCase()} shares ${t.traits.filter((v, j) => v && i.taxa[0]!.traits[j]).length} of the listed traits, fewer than the ${s.answer.toLowerCase()}.` })),
  hints: i => [`Go across each row and count yes marks the ${i.taxa[0]!.name.toLowerCase()} also has.`, "The relative sharing the most derived traits shares the most recent ancestor."],
  right: (i, s) => `The ${s.answer.toLowerCase()} shares the most traits with the ${i.taxa[0]!.name.toLowerCase()}, so they share the most recent common ancestor.`,
  model: i => [`The table compares ${i.traitNames.length} traits.`, "Shared inherited traits are clues to common ancestry."],
  why: i => `More shared inherited features with the ${i.taxa[0]!.name.toLowerCase()} mean a more recent common ancestor.`,
  claim: "looks_means_related", claimText: () => "The animal with the most similar body shape is always the closest relative.",
  counter: () => "whale-cow-shark-trait-matrix",
  claimHolds: i => { const ref = i.taxa[0]!, score = (t: { traits: boolean[] }) => t.traits.filter((v, j) => v && ref.traits[j]).length; const look = i.taxa.find(t => t.name === i.lookalike)!; return i.taxa.slice(1).every(t => score(look) >= score(t)); },
  repair: () => "The shark is shaped like a whale but shares only a backbone; the cow shares all four traits. Body shape alone can mislead.",
});

const artificial = focus({
  inputs: z.object({ values: z.tuple([z.number().positive(), z.number().positive(), z.number().positive()]), unit: z.enum(["mm", "g", "cm"]), crop: name }).strict(),
  scenarios: {
    "model-seed-size-selection-over-three-generations": { title: "Choosing the biggest bean seeds", subject: "the bean seed record", inputs: { values: [8, 9.5, 11], unit: "mm", crop: "bean seed" } },
    "model-tomato-mass-selection": { title: "Choosing the heaviest tomatoes", subject: "the tomato record", inputs: { values: [60, 66, 72], unit: "g", crop: "tomato" } },
    "model-corn-ear-length-selection": { title: "Choosing the longest corn ears", subject: "the corn record", inputs: { values: [12, 13, 14], unit: "cm", crop: "corn ear" } },
  },
  ask: () => "change_per_generation",
  solve: i => {
    const tenth = i.values.map(v => Math.round(v * 10)), step = tenth[1]! - tenth[0]!;
    if (tenth.some((v, j) => Math.abs(v - i.values[j]! * 10) > 1e-9) || tenth[2]! - tenth[1]! !== step) throw new Error("Steady tenth steps only");
    const fmt = (t: number) => i.unit === "mm" ? (t / 10).toFixed(1) : String(t / 10), answer = `${fmt(step)} ${i.unit} per generation`;
    return { answer, givens: i.values.map((v, j) => ({ label: `Generation ${j + 1} average`, value: `${i.unit === "mm" ? v.toFixed(1) : v} ${i.unit}` })), results: [{ label: "Change per generation", value: answer }],
      extras: { graph: { xLabel: "Generation", yLabel: `Average ${i.crop} size`, points: i.values.map((v, j) => ({ x: 40 + 100 * j, y: 150 - Math.round(v * 100 / Math.max(...i.values)), label: `${v} ${i.unit}` })) } } };
  },
  prompt: () => "By how much does the average change each generation?",
  wrong: (i, s) => { const t = i.values.map(v => Math.round(v * 10)), fmt = (x: number) => i.unit === "mm" ? (x / 10).toFixed(1) : String(x / 10); return [{ label: `${fmt(t[2]! - t[0]!)} ${i.unit} per generation`, feedback: `${fmt(t[2]! - t[0]!)} ${i.unit} is the total change across two generations, not each one.` }, { label: `${fmt(t[2]!)} ${i.unit} per generation`, feedback: `${fmt(t[2]!)} ${i.unit} is the final average, not a change.` }].filter(c => c.label !== s.answer); },
  hints: () => ["Subtract each generation's average from the next one.", "Check that both steps give the same change."],
  right: (i, s) => `Each round of choosing the largest ${i.crop}s raised the average by ${s.answer.replace(" per generation", "")}.`,
  model: i => [`Growers keep the largest ${i.crop}s to plant next.`, "Selected traits are inherited, so the average shifts each generation."],
  why: i => `Only inherited size differences respond to choosing parents, so the ${i.crop} average climbs step by step.`,
  claim: "one_round_enough", claimText: () => "One round of choosing is enough to reach the final size.",
  counter: () => "model-seed-size-selection-over-three-generations",
  claimHolds: i => i.values[1] === i.values[2],
  repair: () => "The bean average rose from 8.0 mm to 9.5 mm and then to 11.0 mm. It took repeated rounds of choosing, not one.",
});

export const INHERITANCE_FOCUSES = { punnett, variation, selection, gene_expression: gene, ancestry, artificial_selection: artificial };
export const inheritanceKit = fieldKit("inheritance_lab", INHERITANCE_FOCUSES, ["recessive_share", "trait_source", "share_increased", "protein", "closest", "change_per_generation"]);
