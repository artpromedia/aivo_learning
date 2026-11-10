import { z } from "zod";
import { chain, fieldKit, focus, plural } from "./spark-field-kit.js";

const name = z.string().min(1).max(60);
const others = (all: readonly string[], answer: string, why: (label: string) => string) => all.filter(x => x !== answer).slice(0, 2).map(label => ({ label, feedback: why(label) }));

const mutualism = focus({
  inputs: z.object({ animal: name, plant: name, animalGets: name, plantGets: name }).strict(),
  scenarios: {
    "model-bee-and-flowering-plant-interaction": { title: "A bee visits a flower", subject: "the bee and flower", inputs: { animal: "bee", plant: "flower", animalGets: "Nectar to eat", plantGets: "Pollen carried to another flower" } },
    "bird-and-berry-bush": { title: "A bird eats berries", subject: "the bird and berry bush", inputs: { animal: "bird", plant: "berry bush", animalGets: "Berries to eat", plantGets: "Seeds dropped in new places" } },
    "squirrel-and-oak-acorns": { title: "A squirrel buries acorns", subject: "the squirrel and oak", inputs: { animal: "squirrel", plant: "oak tree", animalGets: "Acorns to eat in winter", plantGets: "Forgotten acorns planted in soil" } },
  },
  ask: () => "plant_gets",
  solve: i => ({ answer: i.plantGets, givens: [{ label: `The ${i.animal} gets`, value: i.animalGets }], results: [{ label: `The ${i.plant} gets`, value: i.plantGets }], extras: chain([i.animal.replace(/^./, c => c.toUpperCase()), i.plant.replace(/^./, c => c.toUpperCase())], 1, "helps") }),
  prompt: i => `What does the ${i.plant} get from the ${i.animal}?`,
  wrong: i => [{ label: i.animalGets, feedback: `${i.animalGets} is what the ${i.animal} gets, not the ${i.plant}.` }, { label: "Nothing at all", feedback: `The ${i.plant} does get help: ${i.plantGets.toLowerCase()}.` }],
  hints: i => [`Think about what the ${i.animal} carries or leaves behind.`, `Ask how the ${i.plant} makes new plants.`],
  right: i => `The ${i.plant} gets ${i.plantGets.toLowerCase()}, and the ${i.animal} gets ${i.animalGets.toLowerCase()}; both are helped.`,
  model: i => [`The ${i.animal} visits the ${i.plant}.`, "When two living things help each other, each one gets something."],
  why: i => `The ${i.animal} moves pollen or seeds while feeding, which helps the ${i.plant} make new plants.`,
  claim: "only_animal_benefits", claimText: () => "Only the animal gets something from the visit.",
  counter: () => "model-bee-and-flowering-plant-interaction",
  claimHolds: i => i.plantGets === "Nothing at all",
  repair: () => "The bee gets nectar, and the flower gets its pollen carried to another flower so it can make seeds.",
});

const sampling = focus({
  inputs: z.object({ counts: z.array(z.number().int().nonnegative()).length(4), squareM2: z.number().int().positive(), fieldM2: z.number().int().positive(), plant: name }).strict(),
  scenarios: {
    "four-meadow-quadrat-plant-counts": { title: "Daisies in four meadow squares", subject: "the meadow squares", inputs: { counts: [6, 8, 5, 9], squareM2: 1, fieldM2: 100, plant: "daisy" } },
    "four-lawn-quadrat-clover-counts": { title: "Clover in four lawn squares", subject: "the lawn squares", inputs: { counts: [3, 5, 4, 4], squareM2: 1, fieldM2: 100, plant: "clover plant" } },
    "four-dune-quadrat-grass-counts": { title: "Dune grass in four squares", subject: "the dune squares", inputs: { counts: [10, 12, 9, 13], squareM2: 1, fieldM2: 100, plant: "dune grass clump" } },
  },
  ask: (_i, band) => band === "prek2" ? "most_square" : "estimate",
  solve: (i, band) => {
    const total = i.counts.reduce((a, b) => a + b, 0), best = Math.max(...i.counts);
    if (total % 4 || i.counts.filter(c => c === best).length !== 1) throw new Error("Whole averages and one busiest square only");
    const estimate = total / 4 / i.squareM2 * i.fieldM2;
    const answer = band === "prek2" ? `Square ${i.counts.indexOf(best) + 1}` : plural(estimate, i.plant, `${i.plant}s`);
    return { answer, givens: i.counts.map((c, j) => ({ label: `Square ${j + 1}`, value: plural(c, i.plant, `${i.plant}s`) })).concat(band === "prek2" ? [] : [{ label: "Whole field", value: `${i.fieldM2} squares of ${i.squareM2} m²` }]), results: [{ label: band === "prek2" ? "Square with the most" : "Field estimate", value: answer }] };
  },
  prompt: (i, _s, band) => band === "prek2" ? `Which square has the most ${i.plant}s?` : `About how many ${i.plant}s grow in the whole field?`,
  wrong: (i, s, band) => {
    if (band === "prek2") { const order = i.counts.map((c, j) => ({ c, j })).sort((a, b) => b.c - a.c); return order.slice(1, 3).map(o => ({ label: `Square ${o.j + 1}`, feedback: `Square ${o.j + 1} has ${o.c}, fewer than ${s.answer.toLowerCase()}.` })); }
    const total = i.counts.reduce((a, b) => a + b, 0);
    return [{ label: plural(total, i.plant, `${i.plant}s`), feedback: `${total} is the count in the four sample squares only, not the whole field.` }, { label: plural(i.counts[0]! * i.fieldM2, i.plant, `${i.plant}s`), feedback: `That scales up square 1 alone; average all four squares first.` }].filter(c => c.label !== s.answer);
  },
  hints: (i, _s, band) => band === "prek2" ? ["Count the plants in each square.", "Look for the biggest number."] : [`Add the four counts: ${i.counts.join(" + ")}.`, `Divide by 4, then multiply by the ${i.fieldM2} squares in the field.`],
  right: (i, s, band) => band === "prek2" ? `${s.answer} has ${Math.max(...i.counts)} ${i.plant}s, the most of the four squares.` : `The squares average ${i.counts.reduce((a, b) => a + b, 0) / 4} per square, so the field holds about ${s.answer}.`,
  model: (_i, _s, band) => [band === "prek2" ? "We count plants in four small squares." : "Sample squares let us estimate a whole population.", band === "prek2" ? "Different squares can have different numbers of plants." : "Average the samples, then scale up to the whole area."],
  why: (_i, _s, band) => band === "prek2" ? "Counting each square shows where these plants grow best." : "Averaging several squares evens out patchy spots, so the estimate fits the whole field better.",
  claim: "one_sample_enough", claimText: () => "Counting one square gives the same answer as using all four squares.",
  counter: () => "four-meadow-quadrat-plant-counts",
  claimHolds: i => i.counts[0]! * 4 === i.counts.reduce((a, b) => a + b, 0),
  repair: () => "Square 1 has 6 daisies, but the four squares average 7. One square can be unusually sparse or crowded.",
});

type Link = [string, string];
const effect = (links: Link[], removed: string, ask: string) => links.some(([prey, eater]) => prey === ask && eater === removed) ? "Increases at first" : links.some(([prey, eater]) => prey === removed && eater === ask) ? "Decreases at first" : "No direct change";
const removal = focus({
  inputs: z.object({ links: z.array(z.tuple([name, name])).min(2).max(5), removed: name, ask: name }).strict(),
  scenarios: {
    "pond-web-with-fewer-dragonfly-larvae": { title: "A pond web with fewer dragonfly nymphs", subject: "the pond web", inputs: { links: [["Algae", "Mayfly nymph"], ["Mayfly nymph", "Dragonfly nymph"], ["Dragonfly nymph", "Trout"]], removed: "Dragonfly nymph", ask: "Mayfly nymph" } },
    "grassland-web-after-a-drought": { title: "A grassland web after a drought", subject: "the grassland web", inputs: { links: [["Grass", "Grasshopper"], ["Grasshopper", "Meadowlark"], ["Grass", "Rabbit"], ["Rabbit", "Hawk"]], removed: "Grass", ask: "Rabbit" } },
    "forest-web-with-fewer-owls": { title: "A forest web with fewer owls", subject: "the forest web", inputs: { links: [["Acorns", "Mouse"], ["Mouse", "Owl"], ["Acorns", "Deer"]], removed: "Owl", ask: "Deer" } },
  },
  ask: () => "population_effect",
  solve: i => {
    const species = [...new Set(i.links.flat())];
    if (!species.includes(i.removed) || !species.includes(i.ask) || i.removed === i.ask) throw new Error("Unknown species");
    const answer = effect(i.links, i.removed, i.ask);
    return { answer, givens: i.links.map(([prey, eater]) => ({ label: `${eater} eats`, value: prey })).concat([{ label: "Population falls", value: i.removed }]), results: [{ label: `${i.ask} population`, value: answer }],
      extras: { nodes: species.map((s, j) => ({ id: `n${j}`, label: s, x: 40 + (j % 3) * 120, y: 150 - Math.floor(j / 3) * 60 - (j % 2) * 30, secret: false })), links: i.links.map(([prey, eater]) => ({ from: `n${species.indexOf(prey)}`, to: `n${species.indexOf(eater)}`, label: "eaten by" })) } };
  },
  prompt: i => `If the ${i.removed.toLowerCase()} population falls, what happens to the ${i.ask.toLowerCase()} at first?`,
  wrong: (i, s) => others(["Increases at first", "Decreases at first", "No direct change"], s.answer, x => x === "No direct change" ? `The ${i.ask.toLowerCase()} is directly linked to the ${i.removed.toLowerCase()} by an eating arrow.` : s.answer === "No direct change" ? `No arrow joins the ${i.ask.toLowerCase()} and the ${i.removed.toLowerCase()} directly.` : x.startsWith("Inc") ? `The ${i.ask.toLowerCase()} eats the ${i.removed.toLowerCase()}, so losing food lowers its numbers.` : `The ${i.removed.toLowerCase()} eats the ${i.ask.toLowerCase()}, so fewer eaters let it rise.`),
  hints: i => [`Find the arrows that touch the ${i.removed.toLowerCase()}.`, `Ask whether the ${i.ask.toLowerCase()} is food for it, eats it, or neither.`],
  right: (i, s) => `If the ${i.removed.toLowerCase()} population falls, the ${i.ask.toLowerCase()} population ${s.answer === "No direct change" ? "shows no direct change, because no eating arrow joins them" : `${s.answer.toLowerCase()}, because of the eating arrow between them`}.`,
  model: i => [`Arrows show who eats whom, starting from ${i.links[0]![0].toLowerCase()}.`, "A change in one population moves through its feeding links."],
  why: i => `The ${i.removed.toLowerCase()} is food for some species and an eater of others, so its loss pushes neighbors in opposite directions.`,
  claim: "removal_no_effect", claimText: () => "Losing one species never changes the others in a food web.",
  counter: () => "pond-web-with-fewer-dragonfly-larvae",
  claimHolds: i => [...new Set(i.links.flat())].filter(s => s !== i.removed).every(s => effect(i.links, i.removed, s) === "No direct change"),
  repair: () => "With fewer dragonfly nymphs, mayfly nymphs are eaten less and increase, while trout lose food. One loss changes several populations.",
});

const adaptation = focus({
  inputs: z.object({ organism: name, survival: z.array(z.tuple([name, z.number().int().min(0).max(10)])).length(3) }).strict(),
  scenarios: {
    "desert-and-wetland-organism-survival-table": { title: "Cactus survival in three habitats", subject: "the cactus table", inputs: { organism: "cactus", survival: [["Desert", 9], ["Wetland", 2], ["Arctic tundra", 0]] } },
    "cattail-survival-in-three-habitats": { title: "Cattail survival in three habitats", subject: "the cattail table", inputs: { organism: "cattail", survival: [["Desert", 1], ["Wetland", 9], ["Arctic tundra", 2]] } },
    "arctic-moss-survival-in-three-habitats": { title: "Arctic moss survival in three habitats", subject: "the moss table", inputs: { organism: "arctic moss", survival: [["Desert", 0], ["Wetland", 4], ["Arctic tundra", 8]] } },
  },
  ask: () => "best_habitat",
  solve: i => {
    const best = Math.max(...i.survival.map(s => s[1])), top = i.survival.filter(s => s[1] === best);
    if (top.length !== 1) throw new Error("One best habitat only");
    return { answer: top[0]![0], givens: i.survival.map(([h, n]) => ({ label: h, value: `${n} of 10 survive` })), results: [{ label: "Best habitat", value: top[0]![0] }] };
  },
  prompt: i => `Where does the ${i.organism} survive best?`,
  wrong: (i, s) => i.survival.filter(x => x[0] !== s.answer).map(([h, n]) => ({ label: h, feedback: `Only ${n} of 10 survive in the ${h.toLowerCase()}, fewer than in the ${s.answer.toLowerCase()}.` })),
  hints: () => ["Read how many of 10 survive in each habitat.", "Choose the habitat with the largest number."],
  right: (i, s) => `${Math.max(...i.survival.map(x => x[1]))} of 10 survive in the ${s.answer.toLowerCase()}, so the ${i.organism}'s traits suit that habitat best.`,
  model: i => [`Ten ${i.organism} plants are placed in each of three habitats.`, "Traits that suit a habitat raise survival there."],
  why: i => `The ${i.organism}'s inherited traits match one habitat's water and temperature, so survival is highest there.`,
  claim: "survives_anywhere", claimText: () => "A cactus survives equally well in any habitat.",
  counter: () => "desert-and-wetland-organism-survival-table",
  claimHolds: i => i.survival.every(s => s[1] === i.survival[0]![1]),
  repair: () => "9 of 10 cactus plants survive in the desert, 2 in the wetland and none in the tundra. Its traits fit dry places.",
});

const web = focus({
  inputs: z.object({ chain: z.array(name).length(3), energyKj: z.number().int().positive() }).strict(),
  scenarios: {
    "grass-rabbit-fox-food-web": { title: "Grass, rabbit and fox", subject: "the grass chain", inputs: { chain: ["Grass", "Rabbit", "Fox"], energyKj: 10000 } },
    "algae-zooplankton-fish-food-chain": { title: "Algae, zooplankton and small fish", subject: "the pond chain", inputs: { chain: ["Algae", "Zooplankton", "Small fish"], energyKj: 20000 } },
    "seeds-mouse-snake-food-chain": { title: "Seeds, mouse and snake", subject: "the field chain", inputs: { chain: ["Seeds", "Mouse", "Snake"], energyKj: 5000 } },
  },
  ask: (_i, band) => band === "35" ? "eater" : "top_energy",
  solve: (i, band) => {
    const top = i.energyKj / 100;
    if (!Number.isInteger(top)) throw new Error("Whole kilojoules only");
    const answer = band === "35" ? i.chain[2]! : `${top} kJ`;
    return { answer, givens: band === "35" ? [{ label: "Producer", value: i.chain[0]! }] : [{ label: `${i.chain[0]} energy`, value: `${i.energyKj} kJ` }, { label: "Passed to each next level", value: "about 10%" }], results: [{ label: band === "35" ? `Eats the ${i.chain[1]!.toLowerCase()}` : `${i.chain[2]} receives`, value: answer }], extras: chain(i.chain, band === "35" ? 2 : -1, "eaten by") };
  },
  prompt: (i, _s, band) => band === "35" ? `Which living thing gets matter by eating the ${i.chain[1]!.toLowerCase()}?` : `About how much of the ${i.chain[0]!.toLowerCase()}'s energy reaches the ${i.chain[2]!.toLowerCase()}?`,
  wrong: (i, s, band) => band === "35" ? [{ label: i.chain[0]!, feedback: `The ${i.chain[0]!.toLowerCase()} is eaten by the ${i.chain[1]!.toLowerCase()}; it does not eat it.` }, { label: "The soil", feedback: "Soil gets matter back later from decomposers, not by eating." }] : [{ label: `${i.energyKj / 10} kJ`, feedback: `${i.energyKj / 10} kJ reaches the ${i.chain[1]!.toLowerCase()}, one level down; take 10% again.` }, { label: `${i.energyKj} kJ`, feedback: "Most energy is used or lost as heat at each level, so it cannot all pass up." }].filter(c => c.label !== s.answer),
  hints: (i, _s, band) => band === "35" ? ["Follow the arrows from the producer.", `Find the arrow leaving the ${i.chain[1]!.toLowerCase()}.`] : ["Take 10% to go up one level.", `Do it twice: ${i.chain[0]!.toLowerCase()} to ${i.chain[1]!.toLowerCase()}, then to ${i.chain[2]!.toLowerCase()}.`],
  right: (i, s, band) => band === "35" ? `The ${s.answer.toLowerCase()} eats the ${i.chain[1]!.toLowerCase()}, so matter moves up the chain.` : `10% of 10% of ${i.energyKj} kJ is ${s.answer}; the rest is used or lost as heat.`,
  model: i => [`The ${i.chain[0]!.toLowerCase()} is the producer at the bottom.`, "Matter and energy move up a food chain when organisms are eaten."],
  why: (_i, _s, band) => band === "35" ? "Eating moves the matter in food into the eater's body." : "Organisms use most energy to live and lose it as heat, so only a small share passes upward.",
  claim: "all_energy_passes", claimText: () => "All the food energy in the grass ends up in the fox.",
  counter: () => "grass-rabbit-fox-food-web",
  claimHolds: i => i.energyKj / 100 === i.energyKj,
  repair: () => "Of 10000 kJ in the grass, only about 1000 kJ reaches rabbits and about 100 kJ reaches the fox. The rest is used or lost as heat.",
});

const flow = focus({
  inputs: z.object({ path: z.array(name).length(3) }).strict(),
  scenarios: {
    "sunlight-grass-rabbit-energy-path": { title: "Sunlight, grass and rabbit", subject: "the rabbit's food", inputs: { path: ["Sun", "Grass", "Rabbit"] } },
    "sunlight-corn-chicken-energy-path": { title: "Sunlight, corn and chicken", subject: "the chicken's food", inputs: { path: ["Sun", "Corn", "Chicken"] } },
    "sunlight-algae-fish-energy-path": { title: "Sunlight, algae and fish", subject: "the fish's food", inputs: { path: ["Sun", "Algae", "Fish"] } },
  },
  ask: () => "captures_sunlight",
  solve: i => ({ answer: i.path[1]!, givens: [{ label: "Energy source", value: i.path[0]! }, { label: "Eater", value: i.path[2]! }], results: [{ label: "Captures the sunlight", value: i.path[1]! }], extras: chain(i.path, 1, "energy to") }),
  prompt: i => `Which living thing captured the sunlight before the ${i.path[2]!.toLowerCase()} ate?`,
  wrong: i => [{ label: i.path[2]!, feedback: `The ${i.path[2]!.toLowerCase()} cannot use sunlight to make food; it eats to get energy.` }, { label: "The soil", feedback: `Soil gives water and minerals, but the ${i.path[1]!.toLowerCase()} gets its energy from sunlight.` }],
  hints: () => ["Look for the producer, the one that makes its own food.", "Producers use sunlight to make sugar."],
  right: i => `The ${i.path[1]!.toLowerCase()} captured sunlight to make food, and the ${i.path[2]!.toLowerCase()} got that energy by eating it.`,
  model: i => [`Energy in the ${i.path[2]!.toLowerCase()}'s food started as sunlight.`, "Plants and algae capture light energy and store it in food."],
  why: i => `Without the ${i.path[1]!.toLowerCase()} capturing light, the ${i.path[2]!.toLowerCase()} would have no food energy to eat.`,
  claim: "plants_get_energy_from_soil", claimText: () => "Grass gets its energy from the soil.",
  counter: () => "sunlight-grass-rabbit-energy-path",
  claimHolds: i => i.path[0] === "Soil",
  repair: () => "Grass uses energy from sunlight to make food. Soil supplies water and minerals, not the energy.",
});

const changeHabitat = focus({
  inputs: z.object({ animal: name, before: name, after: name }).strict(),
  scenarios: {
    "beaver-dam-and-pond-habitat-model": { title: "A beaver builds a dam", subject: "the beaver's stream", inputs: { animal: "beaver", before: "A fast stream", after: "A still pond" } },
    "earthworm-tunnels-in-soil": { title: "Earthworms dig tunnels", subject: "the earthworm soil", inputs: { animal: "earthworm", before: "Hard, packed soil", after: "Loose soil with air" } },
    "prairie-dog-burrows-in-a-field": { title: "Prairie dogs dig burrows", subject: "the prairie dog field", inputs: { animal: "prairie dog", before: "Flat grassy ground", after: "Mounds and tunnels" } },
  },
  ask: () => "habitat_change",
  solve: i => ({ answer: i.after, givens: [{ label: "Before", value: i.before }, { label: "Animal", value: i.animal }], results: [{ label: "After", value: i.after }], extras: chain([i.before, i.after], 1, `changed by the ${i.animal}`) }),
  prompt: i => `What did the place become after the ${i.animal} worked there?`,
  wrong: i => [{ label: i.before, feedback: `${i.before} is how it looked before the ${i.animal} changed it.` }, { label: "Bare rock", feedback: `The ${i.animal} did not make bare rock; look at the after picture.` }],
  hints: i => [`Look at the picture of the place before the ${i.animal}.`, "Now look at the after picture."],
  right: i => `The ${i.animal} turned ${i.before.toLowerCase()} into ${i.after.toLowerCase()}.`,
  model: i => [`A ${i.animal} needs a home and food.`, "Animals can change the place where they live."],
  why: i => `The ${i.animal} changed the place to meet its needs, and other living things are affected too.`,
  claim: "animals_never_change_places", claimText: () => "Animals never change the places where they live.",
  counter: () => "beaver-dam-and-pond-habitat-model",
  claimHolds: i => i.before === i.after,
  repair: () => "The beaver's dam turned a fast stream into a still pond. Animals do change their surroundings.",
});

const habitat = focus({
  inputs: z.object({ organism: name, needs: name, homes: z.array(z.tuple([name, name])).length(3) }).strict(),
  scenarios: {
    "pond-and-desert-organism-needs": { title: "Where a frog lives", subject: "the frog", inputs: { organism: "frog", needs: "wet skin and water to lay eggs", homes: [["Pond", "wet skin and water to lay eggs"], ["Desert", "dry ground and heat"], ["Snowy hill", "cold and snow"]] } },
    "lizard-habitat-needs": { title: "Where a desert lizard lives", subject: "the lizard", inputs: { organism: "desert lizard", needs: "dry ground and heat", homes: [["Pond", "wet skin and water to lay eggs"], ["Desert", "dry ground and heat"], ["Snowy hill", "cold and snow"]] } },
    "snowshoe-hare-habitat-needs": { title: "Where a snowshoe hare lives", subject: "the hare", inputs: { organism: "snowshoe hare", needs: "cold and snow", homes: [["Pond", "wet skin and water to lay eggs"], ["Desert", "dry ground and heat"], ["Snowy hill", "cold and snow"]] } },
  },
  ask: () => "home",
  solve: i => { const home = i.homes.filter(h => h[1] === i.needs); if (home.length !== 1) throw new Error("One home only"); return { answer: home[0]![0], givens: [{ label: "Needs", value: i.needs }, ...i.homes.map(([h, v]) => ({ label: h, value: v }))], results: [{ label: "Best home", value: home[0]![0] }] }; },
  prompt: i => `Which place gives the ${i.organism} what it needs?`,
  wrong: (i, s) => i.homes.filter(h => h[0] !== s.answer).map(([h, v]) => ({ label: h, feedback: `The ${h.toLowerCase()} gives ${v}, but the ${i.organism} needs ${i.needs}.` })),
  hints: i => [`The ${i.organism} needs ${i.needs}.`, "Find the place that gives exactly that."],
  right: (i, s) => `The ${s.answer.toLowerCase()} gives the ${i.organism} ${i.needs}.`,
  model: () => ["Living things live where their needs are met.", "Each place gives different things, like water, heat or snow."],
  why: i => `The ${i.organism}'s body works best with ${i.needs}, so it lives where it finds that.`,
  claim: "lives_anywhere", claimText: () => "A frog can live well in any place.",
  counter: () => "pond-and-desert-organism-needs",
  claimHolds: i => i.homes.every(h => h[1] === i.needs),
  repair: () => "A frog needs wet skin and water for its eggs. A desert or a snowy hill does not give it that.",
});

export const ECOLOGY_FOCUSES = { mutualism, sampling, removal, adaptation, web, energy_flow: flow, habitat_change: changeHabitat, habitat };
export const ecologyKit = fieldKit("food_web", ECOLOGY_FOCUSES, ["plant_gets", "most_square", "estimate", "population_effect", "best_habitat", "eater", "top_energy", "captures_sunlight", "habitat_change", "home"]);
