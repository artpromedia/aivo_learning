import { z } from "zod";
import { chain, fieldKit, focus, plural } from "./spark-field-kit.js";

const name = z.string().min(1).max(60);
const others = (all: readonly string[], answer: string, why: (label: string) => string) => all.filter(x => x !== answer).slice(0, 2).map(label => ({ label, feedback: why(label) }));

const reservoirsInputs = z.union([
    z.object({ path: z.array(name).min(3).max(4), from: z.number().int().nonnegative() }).strict(),
    z.object({ store: name, unit: z.enum(["mm", "units"]), start: z.number().int().nonnegative(), inflow: z.tuple([name, z.number().int().nonnegative()]), outflow: z.tuple([name, z.number().int().nonnegative()]) }).strict(),
  ]);
const reservoirs = focus<typeof reservoirsInputs>({
  inputs: reservoirsInputs,
  scenarios: {
    "water-flow-from-cloud-to-stream-to-ocean": { title: "Rain from a cloud to the ocean", subject: "the rain's path", inputs: { path: ["Cloud", "Rain", "Stream", "Ocean"], from: 2 } },
    "puddle-dries-into-the-air": { title: "A puddle drying up", subject: "the puddle", inputs: { path: ["Puddle", "Water vapor in the air", "Cloud", "Rain"], from: 0 } },
    "snow-melts-into-a-river": { title: "Snow melting into a river", subject: "the melting snow", inputs: { path: ["Snow on a mountain", "Meltwater", "River", "Lake"], from: 1 } },
    "forest-water-air-and-soil-model": { title: "Water in forest soil", subject: "the forest soil", bands: ["35", "68", "912"], inputs: { store: "Forest soil water", unit: "mm", start: 50, inflow: ["Rain soaking in", 30], outflow: ["Taken up by trees", 20] } },
    "lake-water-budget": { title: "A lake's water budget", subject: "the lake", bands: ["35", "68", "912"], inputs: { store: "Lake water", unit: "units", start: 200, inflow: ["River inflow", 40], outflow: ["Evaporation and outflow", 60] } },
    "field-soil-water-budget": { title: "Water in a dry field", subject: "the dry field", bands: ["35", "68", "912"], inputs: { store: "Field soil water", unit: "mm", start: 40, inflow: ["Light rain", 10], outflow: ["Evaporation", 25] } },
  },
  ask: i => "path" in i ? "next_place" : "end_amount",
  solve: i => {
    if ("path" in i) { if (i.from >= i.path.length - 1) throw new Error("No next place"); return { answer: i.path[i.from + 1]!, givens: [{ label: "Water is now at", value: i.path[i.from]! }], results: [{ label: "Goes next to", value: i.path[i.from + 1]! }], extras: chain(i.path, i.from + 1, "water moves") }; }
    const end = i.start + i.inflow[1] - i.outflow[1];
    if (end < 0) throw new Error("Stores cannot go negative");
    return { answer: `${end} ${i.unit}`, givens: [{ label: "Start", value: `${i.start} ${i.unit}` }, { label: `In: ${i.inflow[0].toLowerCase()}`, value: `${i.inflow[1]} ${i.unit}` }, { label: `Out: ${i.outflow[0].toLowerCase()}`, value: `${i.outflow[1]} ${i.unit}` }], results: [{ label: "End", value: `${end} ${i.unit}` }],
      extras: { bars: [{ label: "Start", phase: "before", x: 40, y: 150 - i.start / 2, width: 50, height: i.start / 2, value: i.start }, { label: "End", phase: "after", x: 200, y: 150 - end / 2, width: 50, height: end / 2, value: end }] } };
  },
  prompt: i => "path" in i ? `Where does the water go after the ${i.path[i.from]!.toLowerCase()}?` : `How much water is in the ${i.store.toLowerCase()} at the end?`,
  wrong: (i, s) => "path" in i ? i.path.filter((x, j) => x !== s.answer && j !== i.from).slice(0, 2).map(x => ({ label: x, feedback: `${x} is not the very next place after the ${i.path[i.from]!.toLowerCase()}.` })) : [{ label: `${i.start + i.inflow[1] + i.outflow[1]} ${i.unit}`, feedback: `${i.outflow[0]} removes water, so subtract ${i.outflow[1]} instead of adding it.` }, { label: `${i.start} ${i.unit}`, feedback: `${i.start} ${i.unit} is the starting amount before any water moved.` }].filter(c => c.label !== s.answer),
  hints: i => "path" in i ? [`Find the ${i.path[i.from]!.toLowerCase()} on the path.`, "Follow one arrow along."] : [`Start with ${i.start} ${i.unit}.`, `Add what comes in, then subtract what goes out.`],
  right: (i, s) => "path" in i ? `Water moves from the ${i.path[i.from]!.toLowerCase()} to the ${s.answer.toLowerCase()}; it keeps cycling.` : `${i.start} + ${i.inflow[1]} − ${i.outflow[1]} leaves ${s.answer}; the water that left went to another part of the system.`,
  model: i => "path" in i ? [`Water starts as ${i.path[0]!.toLowerCase()}.`, "Water moves from place to place on Earth and is never used up."] : [`The ${i.store.toLowerCase()} starts with ${i.start} ${i.unit}.`, "Earth's water stores change by what flows in and out."],
  why: i => "path" in i ? `Each step moves the same water onward, so ${i.path[i.path.length - 1]!.toLowerCase()} water can later rise again.` : `Water leaving by ${i.outflow[0].toLowerCase()} enters another store, so the whole system keeps its water.`,
  claim: "water_used_up", claimText: () => "Water that leaves one place is gone from Earth for good.",
  counter: ask => ask === "next_place" ? "water-flow-from-cloud-to-stream-to-ocean" : "forest-water-air-and-soil-model",
  claimHolds: i => "path" in i ? i.path.length < 2 : i.start + i.inflow[1] - i.outflow[1] + i.outflow[1] !== i.start + i.inflow[1],
  repair: i => "path" in i ? "Rain flows into the stream and on to the ocean, where it can evaporate back into clouds. The water is not destroyed." : "The forest soil ends with 60 mm, and the 20 mm trees took up returns to the air as vapor. The water moved; it was not destroyed.",
});

const weatherInputs = z.union([
    z.object({ days: z.array(z.enum(["Sunny", "Rainy", "Cloudy"])).length(7) }).strict(),
    z.object({ highs: z.array(z.number().int()).length(7), normal: z.number().int() }).strict(),
  ]);
const weather = focus<typeof weatherInputs>({
  inputs: weatherInputs,
  scenarios: {
    "one-week-of-cloud-and-rain-records": { title: "A sunny week's weather chart", subject: "the sunny week", bands: ["prek2", "35", "68"], inputs: { days: ["Sunny", "Rainy", "Sunny", "Cloudy", "Sunny", "Rainy", "Sunny"] } },
    "rainy-week-records": { title: "A rainy week's weather chart", subject: "the rainy week", bands: ["prek2", "35", "68"], inputs: { days: ["Rainy", "Rainy", "Cloudy", "Rainy", "Sunny", "Rainy", "Cloudy"] } },
    "cloudy-week-records": { title: "A cloudy week's weather chart", subject: "the cloudy week", bands: ["prek2", "35", "68"], inputs: { days: ["Cloudy", "Cloudy", "Sunny", "Cloudy", "Rainy", "Cloudy", "Sunny"] } },
    "daily-temperatures-and-30-year-means": { title: "A warm week against the long-term average", subject: "the warm week", bands: ["35", "68", "912"], inputs: { highs: [16, 18, 20, 22, 19, 17, 21], normal: 17 } },
    "cool-week-and-30-year-average": { title: "A cool week against the long-term average", subject: "the cool week", bands: ["35", "68", "912"], inputs: { highs: [10, 12, 11, 9, 13, 12, 10], normal: 14 } },
    "typical-week-and-30-year-average": { title: "A typical week against the long-term average", subject: "the typical week", bands: ["35", "68", "912"], inputs: { highs: [20, 21, 19, 20, 22, 18, 20], normal: 20 } },
  },
  ask: i => "days" in i ? "most_common" : "anomaly",
  solve: i => {
    if ("days" in i) {
      const counts = (["Sunny", "Rainy", "Cloudy"] as const).map(k => [k, i.days.filter(d => d === k).length] as const), best = Math.max(...counts.map(c => c[1])), top = counts.filter(c => c[1] === best);
      if (top.length !== 1) throw new Error("One most common weather only");
      return { answer: top[0]![0], givens: i.days.map((d, j) => ({ label: `Day ${j + 1}`, value: d })), results: counts.map(([k, c]) => ({ label: k, value: `${c} days` })) };
    }
    const total = i.highs.reduce((a, b) => a + b, 0);
    if (total % 7) throw new Error("Whole-degree weekly averages only");
    const diff = total / 7 - i.normal, answer = diff > 0 ? `${diff} °C warmer` : diff < 0 ? `${-diff} °C cooler` : "Same as the 30-year average";
    return { answer, givens: [...i.highs.map((h, j) => ({ label: `Day ${j + 1} high`, value: `${h} °C` })), { label: "30-year average high", value: `${i.normal} °C` }], results: [{ label: "This week's average high", value: `${total / 7} °C` }, { label: "Compared with climate", value: answer }],
      extras: { graph: { xLabel: "Day", yLabel: "High temperature", points: i.highs.map((h, j) => ({ x: 30 + 40 * j, y: 150 - h * 5, label: `${h} °C` })) } } };
  },
  prompt: i => "days" in i ? "Which kind of weather happened most this week?" : "How does this week's average high compare with the 30-year average?",
  wrong: (i, s) => {
    if ("days" in i) return (["Sunny", "Rainy", "Cloudy"] as const).filter(k => k !== s.answer).map(k => ({ label: k, feedback: `${k} happened on ${plural(i.days.filter(d => d === k).length, "day", "days")}, not the most.` }));
    const total = i.highs.reduce((a, b) => a + b, 0), diff = total / 7 - i.normal, first = i.highs[0]! - i.normal;
    const opposite = diff > 0 ? `${diff} °C cooler` : diff < 0 ? `${-diff} °C warmer` : "2 °C warmer";
    const single = first > 0 ? `${first} °C warmer` : first < 0 ? `${-first} °C cooler` : "1 °C cooler";
    return [{ label: opposite, feedback: diff === 0 ? `The week averages exactly ${i.normal} °C, so it is not warmer.` : "Check the direction: compare the week's average with the 30-year average." }, { label: single === s.answer || single === opposite ? "4 °C warmer" : single, feedback: `That compares one day with the 30-year average; use all seven days.` }].filter(c => c.label !== s.answer);
  },
  hints: i => "days" in i ? ["Count the days of each kind of weather.", "Pick the kind with the biggest count."] : [`Add the seven highs and divide by 7.`, `Compare that average with ${i.normal} °C.`],
  right: (i, s) => "days" in i ? `${s.answer} happened on ${i.days.filter(d => d === s.answer).length} of 7 days; that is this week's weather, not the climate.` : `The week averages ${i.highs.reduce((a, b) => a + b, 0) / 7} °C against ${i.normal} °C: ${s.answer.toLowerCase()}. One week is weather; 30 years is climate.`,
  model: i => "days" in i ? ["We mark the weather each day for a week.", "Weather is what the sky does today; it changes from day to day."] : ["Each day's high temperature is weather.", "Climate is the long-term average, here over 30 years."],
  why: i => "days" in i ? "Tallying days shows a weather pattern for this week; climate needs many years of records." : "Comparing a short record with a 30-year average shows whether the week was unusual, without changing the climate itself.",
  claim: "weather_is_climate", claimText: () => "This week's weather is the same thing as the area's climate.",
  counter: ask => ask === "most_common" ? "one-week-of-cloud-and-rain-records" : "cool-week-and-30-year-average",
  claimHolds: i => "days" in i ? i.days.every(d => d === i.days[0]) : i.highs.reduce((a, b) => a + b, 0) / 7 === i.normal,
  repair: i => "days" in i ? "The sunny week still had 2 rainy days and 1 cloudy day. Climate comes from many years of records, not one week." : "The cool week averages 11 °C, but the 30-year average stays 14 °C. One week is weather; climate is the long-term pattern.",
});

const hazard = focus({
  inputs: z.object({ hazard: name, counts: z.tuple([z.number().int().nonnegative(), z.number().int().nonnegative(), z.number().int().nonnegative()]) }).strict(),
  scenarios: {
    "flood-counts-over-three-decades": { title: "Floods over three decades", subject: "the flood record", inputs: { hazard: "flood", counts: [4, 6, 9] } },
    "wildfire-counts-over-three-decades": { title: "Wildfires over three decades", subject: "the wildfire record", inputs: { hazard: "wildfire", counts: [8, 5, 3] } },
    "storm-counts-over-three-decades": { title: "Big storms over three decades", subject: "the storm record", inputs: { hazard: "big storm", counts: [5, 5, 5] } },
  },
  ask: () => "trend",
  solve: (i, band) => {
    const [a, b, c] = i.counts, up = a < b && b < c, down = a > b && b > c, flat = a === b && b === c;
    if (!up && !down && !flat) throw new Error("Steady trends only");
    const answer = band === "prek2" ? up ? "Going up" : down ? "Going down" : "Staying the same" : up ? "Increasing" : down ? "Decreasing" : "No change";
    return { answer, givens: i.counts.map((n, j) => ({ label: `Decade ${j + 1}`, value: `${n} ${i.hazard}s` })), results: [{ label: "Trend", value: answer }],
      extras: { bars: i.counts.map((n, j) => ({ label: `Decade ${j + 1}`, phase: "before" as const, x: 40 + 90 * j, y: 150 - 10 * n, width: 40, height: 10 * n, value: n })) } };
  },
  prompt: i => `What is the pattern in ${i.hazard} counts?`,
  wrong: (i, s, band) => others(band === "prek2" ? ["Going up", "Going down", "Staying the same"] : ["Increasing", "Decreasing", "No change"], s.answer, x => `The counts go ${i.counts.join(", then ")}, which does not match “${x.toLowerCase()}”.`),
  hints: i => [`Read the three decade counts for ${i.hazard}s.`, "Check whether each count is bigger, smaller or the same as the last."],
  right: (i, s) => `The ${i.hazard} counts go ${i.counts.join(", ")}, so the pattern is: ${s.answer.toLowerCase()}.`,
  model: i => [`People counted ${i.hazard}s in each of three decades.`, "Records over many years show patterns that help communities plan."],
  why: i => `A clear pattern in ${i.hazard} records tells planners whether to strengthen defenses or warnings.`,
  claim: "records_tell_nothing", claimText: () => "Past hazard records tell us nothing useful for planning.",
  counter: () => "flood-counts-over-three-decades",
  claimHolds: i => !(i.counts[0] < i.counts[1] && i.counts[1] < i.counts[2]) && !(i.counts[0] > i.counts[1] && i.counts[1] > i.counts[2]) && !(i.counts[0] === i.counts[1] && i.counts[1] === i.counts[2]),
  repair: () => "Floods rose from 4 to 6 to 9 per decade. That steady rise tells planners to prepare for more flooding.",
});

const energy = focus({
  inputs: z.object({ incoming: z.number().int().positive(), outgoing: z.number().int().nonnegative() }).strict(),
  scenarios: {
    "incoming-340-and-outgoing-338-w-per-square-m": { title: "Earth gaining a little energy", subject: "the gaining Earth model", inputs: { incoming: 340, outgoing: 338 } },
    "incoming-and-outgoing-in-balance": { title: "Earth's energy in balance", subject: "the balanced Earth model", inputs: { incoming: 340, outgoing: 340 } },
    "outgoing-above-incoming": { title: "Earth losing a little energy", subject: "the losing Earth model", inputs: { incoming: 340, outgoing: 341 } },
  },
  ask: () => "energy_budget",
  solve: i => { const net = i.incoming - i.outgoing, answer = net > 0 ? "Earth gains energy" : net < 0 ? "Earth loses energy" : "Energy is balanced"; return { answer, givens: [{ label: "Sunlight absorbed", value: `${i.incoming} W per m²` }, { label: "Energy given off to space", value: `${i.outgoing} W per m²` }], results: [{ label: "Net", value: `${net} W per m²` }, { label: "Result", value: answer }],
    extras: { arrows: [{ label: `In ${i.incoming}`, x1: 40, y1: 40, x2: 150, y2: 90, head: "end" }, { label: `Out ${i.outgoing}`, x1: 170, y1: 90, x2: 280, y2: 40, head: "end" }] } }; },
  prompt: () => "What happens to Earth's energy overall?",
  wrong: (i, s) => others(["Earth gains energy", "Earth loses energy", "Energy is balanced"], s.answer, x => `${i.incoming} in and ${i.outgoing} out does not give “${x.toLowerCase()}”.`),
  hints: () => ["Compare energy coming in with energy going out.", "Subtract out from in."],
  right: (i, s) => `${i.incoming} in minus ${i.outgoing} out is ${i.incoming - i.outgoing} W per m², so ${s.answer.toLowerCase()}.`,
  model: () => ["Sunlight brings energy into Earth's system.", "Earth also gives off energy to space; the difference decides warming or cooling."],
  why: () => "When more energy comes in than goes out, the extra energy warms the oceans, land and air.",
  claim: "no_energy_out", claimText: () => "Earth gives off no energy to space.",
  counter: () => "incoming-340-and-outgoing-338-w-per-square-m",
  claimHolds: i => i.outgoing === 0,
  repair: () => "Earth gives off 338 W per m² to space while absorbing 340. Energy goes out all the time; the small gap is what matters.",
});

const carbon = focus({
  inputs: z.object({ flows: z.array(z.tuple([name, z.number().int()])).min(2).max(5) }).strict(),
  scenarios: {
    "carbon-flows-between-air-plants-and-soil": { title: "Carbon flows in a farmed valley", subject: "the valley ledger", inputs: { flows: [["Photosynthesis", -12], ["Plant respiration", 6], ["Decomposition", 5], ["Burning fuel", 3]] } },
    "forest-regrowth-carbon-ledger": { title: "Carbon flows in a regrowing forest", subject: "the regrowing forest", inputs: { flows: [["Photosynthesis", -15], ["Plant respiration", 7], ["Decomposition", 5]] } },
    "balanced-grassland-carbon-ledger": { title: "Carbon flows in a steady grassland", subject: "the grassland ledger", inputs: { flows: [["Photosynthesis", -10], ["Plant respiration", 5], ["Decomposition", 5]] } },
  },
  ask: () => "air_change",
  solve: i => { const net = i.flows.reduce((a, f) => a + f[1], 0), answer = net > 0 ? `Air gains ${net} units` : net < 0 ? `Air loses ${-net} units` : "Air carbon unchanged";
    return { answer, givens: i.flows.map(([label, v]) => ({ label, value: `${v > 0 ? "+" : ""}${v} units to the air` })), results: [{ label: "Change in air carbon", value: answer }], extras: { ledger: i.flows.map(([label, v]) => ({ label, before: v < 0 ? -v : 0, after: v > 0 ? v : 0 })) } }; },
  prompt: () => "How does the carbon in the air change overall?",
  wrong: (i, s) => { const into = i.flows.filter(f => f[1] > 0).reduce((a, f) => a + f[1], 0), out = -i.flows.filter(f => f[1] < 0).reduce((a, f) => a + f[1], 0); return [{ label: `Air gains ${into} units`, feedback: `${into} counts only carbon going into the air; photosynthesis takes ${out} back out.` }, { label: `Air loses ${out} units`, feedback: `${out} counts only the carbon plants take in; add what returns to the air.` }].filter(c => c.label !== s.answer); },
  hints: () => ["Add every flow, keeping the signs.", "Positive flows add carbon to the air; negative flows remove it."],
  right: (i, s) => `The flows add to ${i.flows.reduce((a, f) => a + f[1], 0)} units, so: ${s.answer.toLowerCase()}. Carbon moved between stores; none was created or destroyed.`,
  model: () => ["Carbon moves between the air, plants and soil.", "A carbon ledger adds flows in and out of the air."],
  why: () => "Carbon taken from the air enters plants and soil, so a change in the air is balanced by other stores.",
  claim: "carbon_destroyed", claimText: () => "Carbon taken in by plants disappears from Earth.",
  counter: () => "carbon-flows-between-air-plants-and-soil",
  claimHolds: i => i.flows.reduce((a, f) => a + f[1], 0) + -i.flows.reduce((a, f) => a + f[1], 0) !== 0,
  repair: () => "Plants take 12 units from the air and store them; respiration and decomposition return 11. The carbon moves between stores and does not vanish.",
});

const runoff = focus({
  inputs: z.object({ rainMm: z.number().int().positive(), sheds: z.tuple([z.tuple([name, z.number().int().min(0).max(100)]), z.tuple([name, z.number().int().min(0).max(100)])]) }).strict(),
  scenarios: {
    "two-virtual-watersheds-with-different-land-use": { title: "A forest watershed and a city watershed", subject: "the two watersheds", inputs: { rainMm: 100, sheds: [["Forest", 10], ["City", 70]] } },
    "farm-and-wetland-watersheds": { title: "A farm watershed and a wetland watershed", subject: "the farm and wetland", inputs: { rainMm: 100, sheds: [["Farm", 40], ["Wetland", 5]] } },
    "park-and-parking-lot-watersheds": { title: "A park and a parking lot", subject: "the park and lot", inputs: { rainMm: 80, sheds: [["Park", 15], ["Parking lot", 90]] } },
  },
  ask: () => "more_runoff",
  solve: i => { const r = i.sheds.map(([, pct]) => i.rainMm * pct / 100); if (r.some(x => !Number.isInteger(x)) || r[0] === r[1]) throw new Error("Whole, different runoff only"); const j = r[0]! > r[1]! ? 0 : 1, answer = `${i.sheds[j]![0]}, ${Math.abs(r[0]! - r[1]!)} mm more`;
    return { answer, givens: [{ label: "Rain on each", value: `${i.rainMm} mm` }, ...i.sheds.map(([n, pct]) => ({ label: `${n} runs off`, value: `${pct}%` }))], results: i.sheds.map(([n], k) => ({ label: `${n} runoff`, value: `${r[k]} mm` })).concat([{ label: "More runoff", value: answer }]) }; },
  prompt: () => "Which watershed sends more rain into streams, and by how much?",
  wrong: (i, s) => { const r = i.sheds.map(([, pct]) => i.rainMm * pct / 100), j = r[0]! > r[1]! ? 0 : 1, diff = Math.abs(r[0]! - r[1]!); return [{ label: `${i.sheds[1 - j]![0]}, ${diff} mm more`, feedback: `${i.sheds[1 - j]![0]} lets only ${i.sheds[1 - j]![1]}% run off, so it sends less.` }, { label: `${i.sheds[j]![0]}, ${r[j]} mm more`, feedback: `${r[j]} mm is that watershed's total runoff; subtract the other watershed's ${r[1 - j]} mm.` }]; },
  hints: i => [`Find ${i.sheds[0][1]}% and ${i.sheds[1][1]}% of ${i.rainMm} mm.`, "Subtract the smaller runoff from the larger."],
  right: (i, s) => `With ${i.rainMm} mm of rain, the answer is ${s.answer}; hard surfaces send water to streams instead of soaking it in.`,
  model: i => [`Both watersheds get ${i.rainMm} mm of rain.`, "Land use changes how much rain soaks in and how much runs off."],
  why: () => "Pavement and bare ground let less water soak in, so more rushes to streams and raises flood risk.",
  claim: "land_use_no_effect", claimText: () => "Paving land does not change how much rain runs off.",
  counter: () => "two-virtual-watersheds-with-different-land-use",
  claimHolds: i => i.sheds[0][1] === i.sheds[1][1],
  repair: () => "The forest sends 10 mm of 100 mm into streams, but the paved city sends 70 mm. Paving changes runoff a lot.",
});

export const EARTH_CYCLE_FOCUSES = { reservoirs, weather_vs_climate: weather, hazard, energy_balance: energy, carbon_ledger: carbon, human_impact: runoff };
export const earthCycleKit = fieldKit("earth_cycle", EARTH_CYCLE_FOCUSES, ["next_place", "end_amount", "most_common", "anomaly", "trend", "energy_budget", "air_change", "more_runoff"]);
