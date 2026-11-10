import { z } from "zod";
import { chain, fieldKit, focus } from "./spark-field-kit.js";

const name = z.string().min(1).max(60);
const others = (all: readonly string[], answer: string, why: (label: string) => string) => all.filter(x => x !== answer).slice(0, 2).map(label => ({ label, feedback: why(label) }));

const weathering = focus({
  inputs: z.object({ rock: name, mmPer10Years: z.number().int().nonnegative().max(50), years: z.number().int().nonnegative().max(1000), days: z.number().int().positive() }).strict(),
  scenarios: {
    "sandstone-surface-loss-over-model-time": { title: "A sandstone wall wearing away", subject: "the sandstone wall", inputs: { rock: "sandstone", mmPer10Years: 2, years: 50, days: 18250 } },
    "limestone-statue-under-rain": { title: "A limestone statue in the rain", subject: "the limestone statue", bands: ["35", "68", "912"], inputs: { rock: "limestone", mmPer10Years: 3, years: 40, days: 14600 } },
    "granite-step-wearing-away": { title: "A granite step wearing away", subject: "the granite step", bands: ["35", "68", "912"], inputs: { rock: "granite", mmPer10Years: 1, years: 50, days: 18250 } },
    "landslide-moves-a-hillside-in-a-day": { title: "A landslide on a hillside", subject: "the landslide", bands: ["prek2"], inputs: { rock: "hillside soil", mmPer10Years: 0, years: 0, days: 1 } },
    "flood-washes-away-a-sandbar": { title: "A flood and a sandbar", subject: "the sandbar", bands: ["prek2"], inputs: { rock: "sandbar", mmPer10Years: 0, years: 0, days: 2 } },
  },
  ask: (_i, band) => band === "prek2" ? "speed" : "surface_loss",
  solve: (i, band) => {
    if (band === "prek2") { const answer = i.days <= 7 ? "Fast" : "Slow"; return { answer, givens: [{ label: "What changed", value: i.rock }, { label: "Time it took", value: i.days <= 7 ? `${i.days} ${i.days === 1 ? "day" : "days"}` : `${Math.round(i.days / 365)} years` }], results: [{ label: "Kind of change", value: answer }] }; }
    if (i.years === 0 || i.mmPer10Years === 0) throw new Error("A wearing rate is required");
    const loss = i.mmPer10Years * i.years / 10;
    if (!Number.isInteger(loss)) throw new Error("Whole millimetres only");
    return { answer: `${loss} mm`, givens: [{ label: "Rate", value: `${i.mmPer10Years} mm every 10 years` }, { label: "Time", value: `${i.years} years` }], results: [{ label: "Surface lost", value: `${loss} mm` }],
      extras: { layers: [{ label: "Rock remaining", y: 20 + loss, height: 120 - loss }, { label: "Worn away", y: 20, height: Math.max(loss, 1) }] } };
  },
  prompt: (i, _s, band) => band === "prek2" ? `Was the change to the ${i.rock} fast or slow?` : `How much of the ${i.rock} surface wears away?`,
  wrong: (i, s, band) => band === "prek2" ? others(["Fast", "Slow", "It did not change"], s.answer, x => x === "It did not change" ? `The ${i.rock} did change; look at before and after.` : x === "Fast" ? "That change took years, which is slow." : "That change happened in a day or two, which is fast.") : [{ label: `${i.mmPer10Years * i.years} mm`, feedback: `The rate is per 10 years, so ${i.years} years is ${i.years / 10} lots of ${i.mmPer10Years} mm.` }, { label: `${i.mmPer10Years} mm`, feedback: `${i.mmPer10Years} mm is the loss for only 10 years.` }].filter(c => c.label !== s.answer),
  hints: (i, _s, band) => band === "prek2" ? ["Look at how long the change took.", "Hours or days is fast; many years is slow."] : [`Find how many 10-year blocks fit in ${i.years} years.`, `Multiply that by ${i.mmPer10Years} mm.`],
  right: (i, s, band) => band === "prek2" ? `The ${i.rock} change was ${s.answer.toLowerCase()}.` : `${i.years / 10} blocks of 10 years at ${i.mmPer10Years} mm each wear away ${s.answer} of ${i.rock}.`,
  model: (_i, _s, band) => [band === "prek2" ? "Some Earth changes are quick and some take a very long time." : "Water, ice and wind wear rock away a little at a time.", band === "prek2" ? "Compare how long each change took." : "A steady rate times the time gives the total loss."],
  why: (i, _s, band) => band === "prek2" ? "Knowing the speed of a change helps people get ready for it." : `Tiny yearly losses from the ${i.rock} add up over decades into a visible change.`,
  claim: "rock_never_changes", claimText: () => "Solid rock never wears away.",
  counter: () => "sandstone-surface-loss-over-model-time",
  claimHolds: i => i.mmPer10Years === 0,
  repair: () => "The sandstone wall loses 2 mm every 10 years, which adds up to 10 mm in 50 years. Rock wears slowly, but it does wear.",
});

const layers = focus({
  inputs: z.object({ layers: z.array(name).min(2).max(5), feature: name, cutsThrough: z.number().int().nonnegative() }).strict(),
  scenarios: {
    "three-sediment-layers-cut-by-an-intrusion": { title: "Three layers cut by a dike", subject: "the dike outcrop", inputs: { layers: ["Sandstone", "Shale", "Limestone"], feature: "Basalt dike", cutsThrough: 2 } },
    "four-layers-with-a-buried-fault": { title: "Four layers over a buried fault", subject: "the fault outcrop", inputs: { layers: ["Conglomerate", "Sandstone", "Shale", "Siltstone"], feature: "Fault", cutsThrough: 1 } },
    "canyon-wall-with-a-buried-dike": { title: "A canyon wall with a buried dike", subject: "the canyon wall", inputs: { layers: ["Granite", "Sandstone", "Mudstone"], feature: "Quartz vein", cutsThrough: 0 } },
  },
  ask: () => "youngest",
  solve: i => {
    if (i.cutsThrough >= i.layers.length) throw new Error("Feature must cut existing layers");
    const answer = i.cutsThrough === i.layers.length - 1 ? i.feature : i.layers[i.layers.length - 1]!;
    return { answer, givens: [{ label: "Bottom to top", value: i.layers.join(", ") }, { label: `${i.feature} cuts`, value: i.layers.slice(0, i.cutsThrough + 1).join(", ") }], results: [{ label: "Youngest", value: answer }],
      extras: { layers: i.layers.map((label, j) => ({ label, y: 150 - 30 * (j + 1), height: 30 })), nodes: [{ id: "f", label: i.feature, x: 160, y: 150 - 15 * (i.cutsThrough + 1), secret: false }] } };
  },
  prompt: () => "Which rock unit formed last?",
  wrong: (i, s) => [i.layers[0]!, i.cutsThrough === i.layers.length - 1 ? i.layers[i.layers.length - 1]! : i.feature].filter(x => x !== s.answer).map(x => ({ label: x, feedback: x === i.layers[0] ? `The ${x.toLowerCase()} is at the bottom, so it formed first.` : x === i.feature ? `The ${x.toLowerCase()} is covered by the ${i.layers[i.layers.length - 1]!.toLowerCase()}, which formed after it.` : `The ${i.feature.toLowerCase()} cuts through the ${x.toLowerCase()}, so the ${i.feature.toLowerCase()} is younger.` })),
  hints: i => ["Lower layers formed before the layers above them.", `Check which layers the ${i.feature.toLowerCase()} cuts and which cover it.`],
  right: (i, s) => `The ${s.answer.toLowerCase()} formed last: layers stack from the bottom up, and anything that cuts a layer is younger than it.`,
  model: i => [`The layers from bottom to top are ${i.layers.join(", ").toLowerCase()}.`, "Undisturbed layers stack oldest at the bottom; a cutting feature is younger than what it cuts."],
  why: i => `The ${i.feature.toLowerCase()} can only cut rock that already existed, so it fixes the order of events.`,
  claim: "top_formed_first", claimText: () => "The top layer of rock formed first.",
  counter: () => "three-sediment-layers-cut-by-an-intrusion",
  claimHolds: i => i.layers.length === 1,
  repair: () => "Sandstone at the bottom formed first, then shale, then limestone. The basalt dike that cuts all three came last.",
});

const topo = focus({
  inputs: z.object({ contours: z.array(z.number().int().nonnegative()).min(3).max(5), spacingM: z.tuple([z.number().int().positive(), z.number().int().positive()]) }).strict(),
  scenarios: {
    "hill-with-20-m-contour-intervals": { title: "A hill on a contour map", subject: "the hill map", inputs: { contours: [100, 120, 140, 160], spacingM: [50, 200] } },
    "ridge-with-50-m-contours": { title: "A ridge on a contour map", subject: "the ridge map", inputs: { contours: [200, 250, 300], spacingM: [100, 400] } },
    "mound-with-10-m-contours": { title: "A low mound on a contour map", subject: "the mound map", inputs: { contours: [30, 40, 50, 60], spacingM: [20, 80] } },
  },
  ask: () => "contour_interval",
  solve: i => {
    const steps = i.contours.slice(1).map((c, j) => c - i.contours[j]!);
    if (steps.some(s => s !== steps[0] || s <= 0)) throw new Error("Even contour intervals only");
    return { answer: `${steps[0]} m`, givens: i.contours.map((c, j) => ({ label: `Line ${j + 1}`, value: `${c} m` })), results: [{ label: "Contour interval", value: `${steps[0]} m` }],
      extras: { nodes: i.contours.map((c, j) => ({ id: `c${j}`, label: `${c} m`, x: 160, y: 150 - 30 * j, secret: false })) } };
  },
  prompt: () => "What is the height change between neighboring contour lines?",
  wrong: (i, s) => [{ label: `${i.contours[i.contours.length - 1]} m`, feedback: `${i.contours[i.contours.length - 1]} m is the height of the top line, not the gap between lines.` }, { label: `${i.contours.length} m`, feedback: `There are ${i.contours.length} lines, but the interval is a height difference.` }].filter(c => c.label !== s.answer),
  hints: i => [`Subtract line 1 from line 2: ${i.contours[1]} − ${i.contours[0]}.`, "Check that every neighboring pair differs by the same amount."],
  right: (i, s) => `Each line is ${s.answer} higher than the one below, from ${i.contours[0]} m up to ${i.contours[i.contours.length - 1]} m.`,
  model: i => [`The lines are labeled from ${i.contours[0]} m upward.`, "Each contour joins points of equal height; neighbors differ by one interval."],
  why: i => `Lines ${i.spacingM[0]} m apart on one side and ${i.spacingM[1]} m on the other show where the land is steeper.`,
  claim: "close_lines_gentle", claimText: () => "Closely spaced contour lines show a gentle slope.",
  counter: () => "hill-with-20-m-contour-intervals",
  claimHolds: i => { const d = i.contours[1]! - i.contours[0]!; return (d / i.spacingM[0] < d / i.spacingM[1]) === (i.spacingM[0] < i.spacingM[1]); },
  repair: () => "On the hill, 20 m of rise over 50 m is steeper than 20 m over 200 m. Close lines mean a steep slope.",
});

const plates = focus({
  inputs: z.object({ boundary: name, cmPerYear: z.number().nonnegative().max(20), years: z.number().int().positive() }).strict(),
  scenarios: {
    "two-model-plates-at-a-divergent-boundary": { title: "Plates spreading at a ridge", subject: "the spreading ridge", inputs: { boundary: "divergent", cmPerYear: 2.5, years: 1000000 } },
    "plates-meeting-at-a-convergent-boundary": { title: "Plates closing at a trench", subject: "the trench", inputs: { boundary: "convergent", cmPerYear: 4, years: 500000 } },
    "plates-sliding-at-a-transform-fault": { title: "Plates sliding past a fault", subject: "the transform fault", inputs: { boundary: "transform", cmPerYear: 5, years: 200000 } },
  },
  ask: () => "distance",
  solve: i => {
    const cm = Math.round(i.cmPerYear * 10) * i.years / 10, km = cm / 100000;
    if (!Number.isInteger(km) || km === 0) throw new Error("Whole kilometres only");
    return { answer: `${km} km`, givens: [{ label: "Boundary", value: i.boundary }, { label: "Rate", value: `${i.cmPerYear} cm per year` }, { label: "Time", value: `${i.years.toLocaleString("en-US")} years` }, { label: "1 km", value: "100,000 cm" }], results: [{ label: "Distance moved", value: `${km} km` }],
      extras: { arrows: [{ label: "Plate A", x1: 150, y1: 90, x2: 60, y2: 90, head: "end" }, { label: "Plate B", x1: 170, y1: 90, x2: 260, y2: 90, head: "end" }] } };
  },
  prompt: () => "How far do the plates move in that time?",
  wrong: (i, s) => { const cm = Math.round(i.cmPerYear * 10) * i.years / 10; return [{ label: `${(cm / 100).toLocaleString("en-US")} km`, feedback: `Dividing by 100 gives metres, not kilometres; 1 km is 100,000 cm.` }, { label: `${i.cmPerYear} km`, feedback: `${i.cmPerYear} cm is one year of motion, and it is centimetres, not kilometres.` }].filter(c => c.label !== s.answer); },
  hints: i => [`Multiply ${i.cmPerYear} cm by ${i.years.toLocaleString("en-US")} years.`, "Divide centimetres by 100,000 to get kilometres."],
  right: (i, s) => `${i.cmPerYear} cm a year for ${i.years.toLocaleString("en-US")} years is ${s.answer}; slow motion adds up over geologic time.`,
  model: i => [`The plates move about ${i.cmPerYear} cm each year.`, "Plates creep slowly, but the motion adds up over huge spans of time."],
  why: i => `At a ${i.boundary} boundary that steady motion builds or moves landforms over millions of years.`,
  claim: "plates_fixed", claimText: () => "Earth's plates stay fixed in one place.",
  counter: () => "two-model-plates-at-a-divergent-boundary",
  claimHolds: i => i.cmPerYear === 0,
  repair: () => "The ridge plates spread about 2.5 cm a year, which is 25 km in a million years. Plates move slowly, not never.",
});

const PROCESS: Record<string, string> = { "igneous>sediment": "Weathering and erosion", "sediment>sedimentary": "Compaction and cementation", "sedimentary>metamorphic": "Heat and pressure", "metamorphic>magma": "Melting", "magma>igneous": "Cooling" };
const rockCycle = focus({
  inputs: z.object({ fromRock: name, toRock: name, from: z.enum(["igneous", "sediment", "sedimentary", "metamorphic", "magma"]), to: z.enum(["igneous", "sediment", "sedimentary", "metamorphic", "magma"]) }).strict(),
  scenarios: {
    "granite-weathering-to-sediment": { title: "Granite breaking into sand", subject: "the granite", inputs: { fromRock: "Granite", toRock: "Sand", from: "igneous", to: "sediment" } },
    "sand-layers-to-sandstone": { title: "Sand layers becoming sandstone", subject: "the sand layers", inputs: { fromRock: "Sand", toRock: "Sandstone", from: "sediment", to: "sedimentary" } },
    "shale-to-slate": { title: "Shale becoming slate", subject: "the shale", inputs: { fromRock: "Shale", toRock: "Slate", from: "sedimentary", to: "metamorphic" } },
  },
  ask: () => "process",
  solve: i => { const p = PROCESS[`${i.from}>${i.to}`]; if (!p) throw new Error("Unknown rock cycle step"); return { answer: p, givens: [{ label: "Starting material", value: `${i.fromRock} (${i.from})` }, { label: "Ending material", value: `${i.toRock} (${i.to})` }], results: [{ label: "Process", value: p }], extras: chain([i.fromRock, i.toRock], -1, "") }; },
  prompt: i => `Which process turns ${i.fromRock.toLowerCase()} into ${i.toRock.toLowerCase()}?`,
  wrong: (i, s) => Object.values(PROCESS).filter(p => p !== s.answer && p !== "Cooling").slice(0, 2).map(p => ({ label: p, feedback: `${p} acts on ${Object.keys(PROCESS).find(k => PROCESS[k] === p)!.split(">")[0]} material, but ${i.fromRock.toLowerCase()} is ${i.from}.` })),
  hints: i => [`Name the rock type of ${i.fromRock.toLowerCase()} and of ${i.toRock.toLowerCase()}.`, "Match the pair to the rock cycle arrow between them."],
  right: (i, s) => `${s.answer} turns ${i.from} ${i.fromRock.toLowerCase()} into ${i.to} ${i.toRock.toLowerCase()}.`,
  model: () => ["Rock material moves around the rock cycle.", "Each arrow in the cycle is a different process."],
  why: i => `${i.fromRock} changes only through the process that links ${i.from} material to ${i.to} material.`,
  claim: "must_melt_first", claimText: () => "Rock must melt before it can become a different rock.",
  counter: () => "granite-weathering-to-sediment",
  claimHolds: i => PROCESS[`${i.from}>${i.to}`] === "Melting",
  repair: () => "Granite breaks into sand by weathering and erosion, with no melting. Many rock cycle paths skip melting.",
});

const resources = focus({
  inputs: z.object({ resource: name, clue: name, origin: name, layers: z.array(z.tuple([name, z.boolean()])).min(2).max(4) }).strict(),
  scenarios: {
    "coal-seam-and-former-swamp-layer-model": { title: "A coal seam in rock layers", subject: "the coal layers", inputs: { resource: "Coal", clue: "fossil leaves and roots", origin: "Buried swamp plants", layers: [["Sandstone", false], ["Coal seam", true], ["Shale", false]] } },
    "oil-in-buried-marine-mud": { title: "Oil in buried sea mud", subject: "the oil layers", inputs: { resource: "Oil", clue: "tiny fossil sea plankton", origin: "Buried ocean plankton", layers: [["Limestone", false], ["Organic mudstone", true], ["Sandstone", false]] } },
    "salt-layer-from-evaporated-sea": { title: "A thick salt layer", subject: "the salt layers", inputs: { resource: "Rock salt", clue: "salt crystals over sea mud", origin: "An evaporated shallow sea", layers: [["Mudstone", false], ["Salt bed", true], ["Siltstone", false]] } },
  },
  ask: () => "origin",
  solve: i => ({ answer: i.origin, givens: [{ label: "Resource", value: i.resource }, { label: "Clue in the layer", value: i.clue }], results: [{ label: "Formed from", value: i.origin }], extras: { layers: i.layers.map(([label], j) => ({ label, y: 150 - 35 * (j + 1), height: 35 })) } }),
  prompt: i => `What does the clue tell us ${i.resource.toLowerCase()} formed from?`,
  wrong: (i, s) => ["Buried swamp plants", "Buried ocean plankton", "An evaporated shallow sea"].filter(x => x !== s.answer).map(x => ({ label: x, feedback: `That would leave different clues; this layer holds ${i.clue}.` })),
  hints: i => [`Read the clue: ${i.clue}.`, "Ask which past environment leaves that clue behind."],
  right: (i, s) => `${i.clue.replace(/^./, c => c.toUpperCase())} show the ${i.resource.toLowerCase()} formed from ${s.answer.toLowerCase()}.`,
  model: i => [`${i.resource} sits in one layer, not all of them.`, "Resources form only where past conditions were right."],
  why: i => `Because ${i.resource.toLowerCase()} needed special past conditions, it is found only in certain layers and places.`,
  claim: "resources_everywhere", claimText: () => "Coal forms equally in every rock layer.",
  counter: () => "coal-seam-and-former-swamp-layer-model",
  claimHolds: i => i.layers.every(l => l[1]),
  repair: () => "Only the coal seam holds coal; the sandstone and shale do not. Coal formed where swamp plants were buried.",
});

export const GEOLOGY_FOCUSES = { weathering, layers, topo, plate_motion: plates, rock_cycle: rockCycle, resource_formation: resources };
export const geologyKit = fieldKit("rock_record", GEOLOGY_FOCUSES, ["speed", "surface_loss", "youngest", "contour_interval", "distance", "process", "origin"]);
