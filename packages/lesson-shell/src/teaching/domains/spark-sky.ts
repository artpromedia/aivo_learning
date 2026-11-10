import { z } from "zod";
import { fieldKit, focus } from "./spark-field-kit.js";
import { decimalFraction, fractionFixed, multiplyFractions } from "./spark-physics.js";

const name = z.string().min(1).max(60);
const others = (all: readonly string[], answer: string, why: (label: string) => string) => all.filter(x => x !== answer).slice(0, 2).map(label => ({ label, feedback: why(label) }));
const PHASES = ["New moon", "Waxing crescent", "First quarter", "Waxing gibbous", "Full moon", "Waning gibbous", "Third quarter", "Waning crescent"];

const moon = focus({
  inputs: z.object({ angle: z.number().int().min(0).max(315) }).strict(),
  scenarios: {
    "moon-at-90-degrees-from-new": { title: "The Moon a quarter orbit past new", subject: "the quarter-orbit Moon", inputs: { angle: 90 } },
    "moon-opposite-the-sun": { title: "The Moon opposite the Sun", subject: "the opposite Moon", inputs: { angle: 180 } },
    "moon-three-quarters-past-new": { title: "The Moon three quarters past new", subject: "the late-orbit Moon", inputs: { angle: 270 } },
  },
  ask: () => "phase",
  solve: i => {
    if (i.angle % 45) throw new Error("Eighth-orbit positions only");
    const phase = PHASES[i.angle / 45]!, rad = i.angle * Math.PI / 180;
    return { answer: phase, givens: [{ label: "Moon's position", value: `${i.angle}° past new moon` }, { label: "Sunlight", value: "always lights the Moon's Sun-facing half" }], results: [{ label: "Phase seen from Earth", value: phase }],
      extras: { bodies: [{ label: "Sun", x: 30, y: 90, radius: 18 }, { label: "Earth", x: 180, y: 90, radius: 12 }, { label: "Moon", x: 180 - Math.round(60 * Math.cos(rad)), y: 90 - Math.round(60 * Math.sin(rad)), radius: 6 }] } };
  },
  prompt: () => "Which phase do we see from Earth?",
  wrong: (i, s) => [PHASES[(i.angle / 45 + 1) % 8]!, PHASES[(i.angle / 45 + 4) % 8]!].filter(x => x !== s.answer).map(x => ({ label: x, feedback: `${x} happens at ${PHASES.indexOf(x) * 45}° past new moon, not ${i.angle}°.` })),
  hints: () => ["The half of the Moon facing the Sun is always lit.", "Ask how much of that lit half faces Earth from this position."],
  right: (i, s) => `At ${i.angle}° past new moon, we see the ${s.answer.toLowerCase()} because part of the lit half faces Earth.`,
  model: (_i, _s, band) => [band === "prek2" ? "The Sun always lights half of the Moon." : "Sunlight lights half of the Moon at every point in its orbit.", "As the Moon orbits, we see different amounts of its lit half."],
  why: () => "The phase depends on the Sun–Earth–Moon angle, so it repeats in the same order each orbit.",
  claim: "earth_shadow_phases", claimText: () => "Moon phases happen because Earth's shadow covers part of the Moon.",
  counter: () => "moon-at-90-degrees-from-new",
  claimHolds: i => i.angle === 180 && PHASES[i.angle / 45] !== "Full moon",
  repair: () => "At first quarter Earth's shadow points away from the Moon, yet half the face is dark. Phases come from viewing angle, not shadow.",
});

const seasons = focus({
  inputs: z.object({ month: name, northHours: z.number().int().min(0).max(24), southHours: z.number().int().min(0).max(24), sunDistanceMkm: z.number().positive() }).strict(),
  scenarios: {
    "june-in-two-hemispheres": { title: "Daylight in June", subject: "June daylight", inputs: { month: "June", northHours: 15, southHours: 9, sunDistanceMkm: 152.1 } },
    "december-in-two-hemispheres": { title: "Daylight in December", subject: "December daylight", inputs: { month: "December", northHours: 9, southHours: 15, sunDistanceMkm: 147.1 } },
    "march-in-two-hemispheres": { title: "Daylight in March", subject: "March daylight", inputs: { month: "March", northHours: 12, southHours: 12, sunDistanceMkm: 148.9 } },
  },
  ask: () => "longer_day",
  solve: i => { const answer = i.northHours > i.southHours ? "Northern city" : i.northHours < i.southHours ? "Southern city" : "Same daylight"; return { answer, givens: [{ label: "Month", value: i.month }, { label: "Northern city", value: `${i.northHours} hours of daylight` }, { label: "Southern city", value: `${i.southHours} hours of daylight` }], results: [{ label: "Longer daylight", value: answer }] }; },
  prompt: i => `Which city has more daylight in ${i.month}?`,
  wrong: (i, s) => others(["Northern city", "Southern city", "Same daylight"], s.answer, x => x === "Same daylight" ? `${i.northHours} hours and ${i.southHours} hours are different.` : `That city has ${x.startsWith("North") ? i.northHours : i.southHours} hours of daylight, not the most.`),
  hints: () => ["Read the hours of daylight for each city.", "Compare the two numbers."],
  right: (i, s) => `In ${i.month} the answer is: ${s.answer.toLowerCase()}, with ${Math.max(i.northHours, i.southHours)} hours of daylight.`,
  model: () => ["Earth is tilted as it goes around the Sun.", "The half tilted toward the Sun gets longer days."],
  why: i => `In ${i.month} the tilt decides which half of Earth leans toward the Sun, so daylight hours differ.`,
  claim: "closest_means_summer", claimText: () => "Summer happens when Earth is closest to the Sun.",
  counter: () => "june-in-two-hemispheres",
  claimHolds: i => i.northHours > i.southHours && i.sunDistanceMkm < 148,
  repair: () => "In June the north has long summer days while Earth is 152.1 million km from the Sun, farther than in December. Tilt, not distance, makes seasons.",
});

const brightness = focus({
  inputs: z.object({ distances: z.tuple([z.number().int().positive(), z.number().int().positive()]), luminosity: z.tuple([z.number().positive(), z.number().positive()]) }).strict(),
  scenarios: {
    "equal-luminosity-stars-at-two-distances": { title: "Twin stars at different distances", subject: "the twin stars", inputs: { distances: [10, 20], luminosity: [1, 1] } },
    "far-star-and-near-star": { title: "A far star and a near star", subject: "the far and near stars", inputs: { distances: [30, 10], luminosity: [1, 1] } },
    "matched-stars-at-one-distance": { title: "Matched stars at one distance", subject: "the matched stars", inputs: { distances: [15, 15], luminosity: [1, 1] } },
  },
  ask: () => "brighter",
  solve: (i, band) => {
    const [a, b] = i.distances.map((d, j) => i.luminosity[j]! / (d * d)) as [number, number], ratio = a > b ? (i.distances[1] / i.distances[0]) ** 2 : (i.distances[0] / i.distances[1]) ** 2;
    if (i.luminosity[0] !== i.luminosity[1] || !Number.isInteger(ratio)) throw new Error("Equal stars and whole ratios only");
    const star = a > b ? "Star A" : a < b ? "Star B" : "Equally bright", answer = star === "Equally bright" || band !== "912" ? star : `${star}, ${ratio} times brighter`;
    return { answer, givens: [{ label: "Star A distance", value: `${i.distances[0]} light-years` }, { label: "Star B distance", value: `${i.distances[1]} light-years` }, { label: "Light given off", value: "the same for both" }], results: [{ label: "Looks brighter", value: answer }],
      extras: { bodies: [{ label: "Star A", x: 300 - i.distances[0] * 8, y: 60, radius: 8 }, { label: "Star B", x: 300 - i.distances[1] * 8, y: 120, radius: 8 }, { label: "Earth", x: 300, y: 90, radius: 5 }] } };
  },
  prompt: () => "Which star looks brighter from Earth?",
  wrong: (i, s, band) => {
    const near = i.distances[0] < i.distances[1] ? "Star A" : "Star B", far = near === "Star A" ? "Star B" : "Star A", lin = Math.max(...i.distances) / Math.min(...i.distances);
    if (band !== "912") return others(["Star A", "Star B", "Equally bright"], s.answer, x => x === "Equally bright" ? "The stars give off the same light but sit at different distances." : s.answer === "Equally bright" ? "Both stars are the same distance away and give off the same light." : `${x} is farther away, so its light spreads out more.`);
    if (s.answer === "Equally bright") return [{ label: "Star A, 2 times brighter", feedback: "Equal light at equal distance looks equally bright." }, { label: "Star B, 2 times brighter", feedback: "Neither star is closer, so neither looks brighter." }];
    return [{ label: `${near}, ${lin} times brighter`, feedback: `Brightness falls with distance squared, so ${lin} times closer is ${lin * lin} times brighter.` }, { label: `${far}, ${lin * lin} times brighter`, feedback: `${far} is farther away, so it looks dimmer, not brighter.` }];
  },
  hints: () => ["Both stars give off the same light.", "Light spreads out, so apparent brightness falls with distance squared."],
  right: (i, s) => `With equal light output at ${i.distances[0]} and ${i.distances[1]} light-years, the answer is ${s.answer}.`,
  model: () => ["These two stars give off the same amount of light.", "The nearer star's light is less spread out when it reaches us."],
  why: () => "Light spreads over a larger sphere with distance, so apparent brightness drops with the distance squared.",
  claim: "brighter_means_more_light", claimText: () => "The star that looks brighter must give off more light.",
  counter: () => "equal-luminosity-stars-at-two-distances",
  claimHolds: i => i.luminosity[0] !== i.luminosity[1],
  repair: () => "Star A and Star B give off the same light, yet Star A looks 4 times brighter because it is half as far away.",
});

const dayNight = focus({
  inputs: z.object({ observers: z.tuple([z.number().int().min(0).max(359), z.number().int().min(0).max(359)]), sunFixed: z.boolean() }).strict(),
  scenarios: {
    "two-observers-on-a-rotating-earth": { title: "Two observers on a turning Earth", subject: "the two observers", inputs: { observers: [30, 200], sunFixed: true } },
    "observers-after-half-a-turn": { title: "Two observers after half a turn", subject: "the half-turn observers", inputs: { observers: [210, 20], sunFixed: true } },
    "observers-near-the-sunlit-side": { title: "Two observers on the sunlit side", subject: "the sunlit observers", inputs: { observers: [60, 315], sunFixed: true } },
  },
  ask: () => "daytime",
  solve: i => {
    const day = i.observers.map(a => Math.min(a, 360 - a) < 90), answer = day[0] && day[1] ? "Both observers" : day[0] ? "Observer A" : day[1] ? "Observer B" : "Neither observer";
    if (i.observers.some(a => Math.min(a, 360 - a) === 90)) throw new Error("No sunrise edge cases");
    return { answer, givens: [{ label: "Observer A", value: `${i.observers[0]}° from the Sun-facing point` }, { label: "Observer B", value: `${i.observers[1]}° from the Sun-facing point` }], results: [{ label: "In daytime", value: answer }],
      extras: { bodies: [{ label: "Sun", x: 290, y: 90, radius: 18 }, { label: "Earth", x: 140, y: 90, radius: 50 }, ...i.observers.map((a, j) => ({ label: j ? "Observer B" : "Observer A", x: 140 + Math.round(50 * Math.cos(a * Math.PI / 180)), y: 90 - Math.round(50 * Math.sin(a * Math.PI / 180)), radius: 4 }))] } };
  },
  prompt: () => "Who is having daytime right now?",
  wrong: (_i, s) => others(["Observer A", "Observer B", "Both observers"], s.answer, x => `${x === "Both observers" ? "One observer is" : `${x} is`} on the half turned away from the Sun.`),
  hints: () => ["The half of Earth facing the Sun has day.", "Check if each observer is less than 90° from the Sun-facing point."],
  right: (_i, s) => `${s.answer} ${s.answer === "Both observers" ? "are" : "is"} on the sunlit half; Earth's spin carries each place into and out of daylight.`,
  model: () => ["The Sun lights the half of Earth that faces it.", "Earth spins once a day, carrying places from night into day."],
  why: () => "Earth's rotation, not a moving Sun, makes each place pass through day and night every 24 hours.",
  claim: "sun_circles_earth", claimText: () => "Day and night happen because the Sun circles Earth each day.",
  counter: () => "two-observers-on-a-rotating-earth",
  claimHolds: i => !i.sunFixed,
  repair: () => "In the model the Sun stays put while Earth turns; Observer A is in daylight and Observer B in darkness until the spin carries them around.",
});

const orbit = focus({
  inputs: z.object({ au: z.number().int().positive().max(100), massRatio: z.number().positive() }).strict(),
  scenarios: {
    "two-circular-orbits-around-the-sun": { title: "A planet orbiting at 4 AU", subject: "the 4 AU planet", inputs: { au: 4, massRatio: 2 } },
    "planet-orbiting-at-nine-au": { title: "A planet orbiting at nine AU", subject: "the nine AU planet", inputs: { au: 9, massRatio: 3 } },
    "planet-orbiting-at-sixteen-au": { title: "A planet orbiting at sixteen AU", subject: "the sixteen AU planet", inputs: { au: 16, massRatio: 5 } },
  },
  ask: () => "period",
  solve: i => {
    const years = Math.sqrt(i.au ** 3);
    if (!Number.isInteger(years)) throw new Error("Whole-year periods only");
    return { answer: `${years} years`, givens: [{ label: "Distance from the Sun", value: `${i.au} AU` }, { label: "Earth", value: "1 AU, 1 year" }, { label: "Pattern", value: "period squared equals distance cubed" }], results: [{ label: "Orbital period", value: `${years} years` }],
      extras: { bodies: [{ label: "Sun", x: 160, y: 90, radius: 12 }, { label: "Earth", x: 175, y: 90, radius: 3 }, { label: "Planet", x: 160 + Math.round(70 * i.au / 16), y: 90, radius: 5 }] } };
  },
  prompt: () => "How long does one orbit take?",
  wrong: (i, s) => [{ label: `${i.au} years`, feedback: `Period does not grow in step with distance; ${i.au} cubed is ${i.au ** 3}.` }, { label: `${i.au * i.au} years`, feedback: `${i.au * i.au} is the distance squared; the period squared must equal the distance cubed.` }].filter(c => c.label !== s.answer),
  hints: i => [`Cube the distance: ${i.au} × ${i.au} × ${i.au}.`, "Find the number whose square equals that result."],
  right: (i, s) => `${i.au} cubed is ${i.au ** 3}, and ${s.answer.split(" ")[0]} squared is ${i.au ** 3}, so one orbit takes ${s.answer}.`,
  model: i => [`The planet circles the Sun at ${i.au} AU.`, "The Sun's gravity pulls farther planets more weakly, so they orbit more slowly."],
  why: () => "Farther planets travel a longer path at lower speed, so their periods grow faster than their distances.",
  claim: "heavier_slower", claimText: () => "A heavier planet at the same distance takes much longer to orbit.",
  counter: () => "two-circular-orbits-around-the-sun",
  claimHolds: i => Math.sqrt(i.au ** 3) !== Math.sqrt(i.au ** 3) * (i.massRatio / i.massRatio),
  repair: () => "A planet twice as heavy at 4 AU still takes 8 years. The period depends on the distance and the Sun's mass, not the planet's mass.",
});

const scale = focus({
  inputs: z.object({ planet: name, au: z.number().positive().max(40), cmPerAu: z.number().int().positive() }).strict(),
  scenarios: {
    "earth-and-jupiter-orbit-distances-in-au": { title: "Jupiter in a hallway model", subject: "the Jupiter model", inputs: { planet: "Jupiter", au: 5.2, cmPerAu: 10 } },
    "mars-in-a-hallway-model": { title: "Mars in a hallway model", subject: "the Mars model", inputs: { planet: "Mars", au: 1.5, cmPerAu: 10 } },
    "saturn-in-a-hallway-model": { title: "Saturn in a hallway model", subject: "the Saturn model", inputs: { planet: "Saturn", au: 9.5, cmPerAu: 10 } },
  },
  ask: () => "model_distance",
  solve: i => {
    const cm = fractionFixed(multiplyFractions(decimalFraction(i.au), decimalFraction(i.cmPerAu)), 0);
    return { answer: `${cm} cm`, givens: [{ label: `${i.planet} distance`, value: `${i.au} AU` }, { label: "Scale", value: `1 AU = ${i.cmPerAu} cm` }, { label: "Earth", value: `${i.cmPerAu} cm from the Sun` }], results: [{ label: "Model distance", value: `${cm} cm` }],
      extras: { bodies: [{ label: "Sun", x: 20, y: 90, radius: 10 }, { label: "Earth", x: 20 + i.cmPerAu * 2, y: 90, radius: 3 }, { label: i.planet, x: 20 + Math.round(i.au * i.cmPerAu * 2), y: 90, radius: 5 }] } };
  },
  prompt: i => `How far from the model Sun does ${i.planet} go?`,
  wrong: (i, s) => [{ label: `${i.au} cm`, feedback: `${i.au} is in AU; each AU is ${i.cmPerAu} cm in this model.` }, { label: `${fractionFixed(multiplyFractions(decimalFraction(i.au), decimalFraction(i.cmPerAu * 10)), 0)} cm`, feedback: `That uses ${i.cmPerAu * 10} cm per AU, ten times the model scale.` }].filter(c => c.label !== s.answer),
  hints: i => [`Each AU becomes ${i.cmPerAu} cm.`, `Multiply ${i.au} by ${i.cmPerAu}.`],
  right: (i, s) => `${i.au} AU at ${i.cmPerAu} cm per AU puts ${i.planet} ${s.answer} from the model Sun.`,
  model: i => [`In this model, Earth is ${i.cmPerAu} cm from the Sun.`, "A scale model multiplies every real distance by the same factor."],
  why: i => `Using one scale keeps ${i.planet} and Earth in the right proportion, showing how spread out the planets are.`,
  claim: "planets_bunched", claimText: () => "In a true scale model, all the planets sit close together near the Sun.",
  counter: () => "earth-and-jupiter-orbit-distances-in-au",
  claimHolds: i => i.au * i.cmPerAu <= i.cmPerAu * 2,
  repair: () => "At 10 cm per AU, Earth sits 10 cm from the Sun but Jupiter sits 52 cm away. The outer planets are far apart.",
});

export const SKY_FOCUSES = { moon_phase: moon, seasons, brightness, day_night: dayNight, orbit, scale };
export const skyKit = fieldKit("sky_model", SKY_FOCUSES, ["phase", "longer_day", "brighter", "daytime", "period", "model_distance"]);
