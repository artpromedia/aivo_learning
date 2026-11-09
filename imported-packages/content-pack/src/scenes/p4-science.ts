import type { SceneSpecInput, SceneBandActivity } from "../scene-spec.js";
import { deriveBandValues } from "../science-engine.js";

type Density = "prek2" | "g35" | "g68" | "g912";
type Tutor = "spark" | "forge";
type Scenario = {
  tutor: Tutor;
  subdomain: string;
  density: Density;
  topic: string;
  code: string;
  activity: SceneBandActivity;
  expected: Record<string, number>;
  solution: unknown;
};

const GRAPH_SKILL: Record<string, string> = {
  "K-PS2-1": "ngss.K-PS2-1",
  "K-PS3-1": "ngss.K-PS3-1",
  "3-PS2-1": "ngss.3-PS2-1",
  "3-LS1-1": "ngss.3-LS1-1",
  "4-ESS2-1": "ngss.4-ESS2-1",
  "2-PS1-4": "ngss.2-PS1-4",
  "K-2-ETS1-1": "ngss.engineering.K.ETS1",
  "K-2-ETS1-2": "ngss.engineering.1.ETS1",
  "K-2-ETS1-3": "ngss.engineering.2.ETS1",
  "3-5-ETS1-1": "ngss.eng.3-5.ETS1-1",
  "3-5-ETS1-2": "ngss.eng.3-5.ETS1-2",
  "3-5-ETS1-3": "ngss.eng.3-5.ETS1-3.test",
  "MS-ETS1-1": "ngss.MS-ETS1-1",
  "MS-ETS1-2": "ngss.MS-ETS1-2",
  "MS-ETS1-3": "ngss.MS-ETS1-3",
  "MS-ETS1-4": "ngss.MS-ETS1-4",
  "HS-ETS1-1": "ngss.HS-ETS1-1.stem",
  "HS-ETS1-2": "ngss.HS-ETS1-2.stem",
  "HS-ETS1-3": "ngss.HS-ETS1-3.stem",
  "HS-ETS1-4": "ngss.HS-ETS1-4.stem",
};

function scene(input: Scenario): SceneSpecInput {
  const derived = deriveBandValues(input.activity, input.solution);
  if (!derived || Object.entries(input.expected).some(([key, value]) => derived[key] !== value)) {
    throw new Error(`P4 expected/solution mismatch for ${input.topic}`);
  }
  const slug = (value: string) => value.toLowerCase().replaceAll(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return {
    sceneId: `p4-${input.tutor}-${slug(input.subdomain)}-${input.density}-${slug(input.topic)}-${input.code.toLowerCase()}`,
    tutor: input.tutor,
    band: input.density === "prek2" || input.density === "g35" ? "k5" : input.density === "g68" ? "6-8" : "9-12",
    theme: input.tutor === "spark" ? "spark-world" : "forge-world",
    skill: GRAPH_SKILL[input.code] ?? input.code,
    title: `${input.tutor === "spark" ? "Science" : "Engineering"} · ${input.topic}`,
    primitive: "manipulate",
    bandActivity: input.activity,
    prompt: `Use the ${input.topic.toLowerCase()} model and compare the evidence.`,
    greet: "Explore one setting at a time.",
    nudge: "Compare the model output with your prediction.",
    another: "Change a setting and check the evidence again.",
    oops: "Try another setting and compare what the model shows.",
    win: "Use the model evidence to explain what you noticed.",
    answer: { kind: "values", expected: input.expected, solution: input.solution },
    scaffolds: [],
  };
}

const SCENARIOS: Scenario[] = [
  {
    tutor: "spark", subdomain: "physical", density: "prek2", topic: "Push and pull on a ramp", code: "K-PS2-1",
    activity: { kind: "forces", mass: 2, maxForce: 6, step: 1, ask: "dir" },
    solution: { left: 0, right: 3 }, expected: { net: 3, dir: 1, balanced: 0, accel: 1.5 },
  },
  {
    tutor: "spark", subdomain: "practices", density: "prek2", topic: "Sun and shade thermometer", code: "K-PS3-1",
    activity: { kind: "fairtest", variables: [
      { id: "place", label: "Place", options: ["shade", "sun"], control: 0 },
      { id: "cup", label: "Cup", options: ["blue", "red"], control: 0 },
    ], testVariable: "place", outcomeLabel: "Temperature", unit: "degrees", outcomes: [
      { when: { place: 0, cup: 0 }, value: 18 }, { when: { place: 1, cup: 0 }, value: 24 },
    ], claims: ["Sunlight warmed the cup.", "Both settings changed."], maxTrials: 4 },
    solution: { trials: [{ place: 0, cup: 0 }, { place: 1, cup: 0 }], claim: 0 },
    expected: { fair: 1, claim: 0 },
  },
  {
    tutor: "spark", subdomain: "physical", density: "prek2", topic: "Sound vibration loud and soft", code: "1-PS4-1",
    activity: { kind: "wave", maxAmplitude: 3, maxWavelength: 4 },
    solution: { amplitude: 2, wavelength: 2 }, expected: { amplitude: 2, wavelength: 2 },
  },
  {
    tutor: "spark", subdomain: "life", density: "prek2", topic: "Animal needs and habitat", code: "K-LS1-1",
    activity: { kind: "linkdiagram", mode: "link", nodes: [
      { id: "rabbit", label: "Rabbit" }, { id: "meadow", label: "Meadow" }, { id: "water", label: "Water" },
    ], directed: true, maxLinks: 4 },
    solution: { links: [{ from: "rabbit", to: "meadow" }, { from: "rabbit", to: "water" }] },
    expected: { "rabbit>meadow": 1, "rabbit>water": 1, count: 2 },
  },
  {
    tutor: "spark", subdomain: "life", density: "prek2", topic: "Magnifier observation card", code: "1-LS1-1",
    activity: { kind: "observe", glyph: "leaf", zoomLevels: [1, 2, 4], parts: [
      { id: "leaf", hint: "broad green part" }, { id: "vein", hint: "thin lines" },
    ], labels: ["leaf blade", "vein", "root"] },
    solution: { labels: { leaf: 0, vein: 1 }, zoom: 2 }, expected: { leaf: 0, vein: 1 },
  },
  {
    tutor: "spark", subdomain: "earth-space", density: "prek2", topic: "Season pattern orbit", code: "1-ESS1-2",
    activity: { kind: "orbit", mode: "seasons" }, solution: { position: 2 },
    expected: { season: 2 },
  },
  {
    tutor: "spark", subdomain: "practices", density: "g35", topic: "Collision speed and distance", code: "4-PS3-3",
    activity: { kind: "fairtest", variables: [
      { id: "speed", label: "Cart speed", options: ["slow", "medium", "fast"], control: 0 },
      { id: "cart", label: "Cart", options: ["A", "B"], control: 0 },
    ], testVariable: "speed", outcomeLabel: "Distance", unit: "cm", outcomes: [
      { when: { speed: 0, cart: 0 }, value: 4 }, { when: { speed: 2, cart: 0 }, value: 12 },
    ], claims: ["Faster carts moved the target farther.", "The cart color caused the change."], maxTrials: 4 },
    solution: { trials: [{ speed: 0, cart: 0 }, { speed: 2, cart: 0 }], claim: 0 }, expected: { fair: 1, claim: 0 },
  },
  {
    tutor: "spark", subdomain: "physical", density: "g35", topic: "Balanced and unbalanced forces", code: "3-PS2-1",
    activity: { kind: "forces", mass: 3, maxForce: 10, step: 1, ask: "balance" },
    solution: { left: 4, right: 1 }, expected: { net: -3, dir: -1, balanced: 0, accel: -1 },
  },
  {
    tutor: "spark", subdomain: "physical", density: "g35", topic: "Closed series circuit", code: "4-PS3-2",
    activity: { kind: "circuit", layout: "series", slots: 4, palette: ["battery", "wire", "bulb", "gap"] },
    solution: { parts: ["battery", "wire", "bulb", "wire"], switchesClosed: true },
    expected: { closed: 1, lit: 1, sound: 0 },
  },
  {
    tutor: "spark", subdomain: "physical", density: "g35", topic: "Amplitude and wavelength", code: "4-PS4-1",
    activity: { kind: "wave", maxAmplitude: 6, maxWavelength: 8 },
    solution: { amplitude: 4, wavelength: 6 }, expected: { amplitude: 4, wavelength: 6 },
  },
  {
    tutor: "spark", subdomain: "life", density: "g35", topic: "Traits and variation labels", code: "3-LS3-2",
    activity: { kind: "labeldiagram", parts: [
      { id: "fur", hint: "fur texture" }, { id: "beak", hint: "beak shape" },
    ], labels: ["short", "long", "round"] },
    solution: { labels: { fur: 1, beak: 2 } }, expected: { fur: 1, beak: 2 },
  },
  {
    tutor: "spark", subdomain: "life", density: "g35", topic: "Food web", code: "5-LS2-1",
    activity: { kind: "linkdiagram", mode: "link", nodes: [
      { id: "grass", label: "Grass" }, { id: "rabbit", label: "Rabbit" }, { id: "fox", label: "Fox" },
    ], directed: true, maxLinks: 4 },
    solution: { links: [{ from: "grass", to: "rabbit" }, { from: "rabbit", to: "fox" }] },
    expected: { "grass>rabbit": 1, "rabbit>fox": 1, count: 2 },
  },
  {
    tutor: "spark", subdomain: "earth-space", density: "g35", topic: "Slope and stream-table erosion", code: "4-ESS2-1",
    activity: { kind: "fairtest", variables: [
      { id: "slope", label: "Slope", options: ["low", "high"], control: 0 },
      { id: "water", label: "Water volume", options: ["small", "large"], control: 0 },
    ], testVariable: "slope", outcomeLabel: "Sand moved", unit: "g", outcomes: [
      { when: { slope: 0, water: 0 }, value: 2 }, { when: { slope: 1, water: 0 }, value: 7 },
    ], claims: ["Steeper slope moved more sand.", "The tray color moved the sand."], maxTrials: 4 },
    solution: { trials: [{ slope: 0, water: 0 }, { slope: 1, water: 0 }], claim: 0 }, expected: { fair: 1, claim: 0 },
  },
  {
    tutor: "spark", subdomain: "practices", density: "g68", topic: "Three-variable controlled lab", code: "MS-PS3-4",
    activity: { kind: "fairtest", variables: [
      { id: "height", label: "Ramp height", options: ["low", "high"], control: 0 },
      { id: "mass", label: "Cart mass", options: ["light", "heavy"], control: 0 },
      { id: "surface", label: "Surface", options: ["smooth", "rough"], control: 0 },
    ], testVariable: "height", outcomeLabel: "Travel distance", unit: "cm", outcomes: [
      { when: { height: 0, mass: 0, surface: 0 }, value: 20 },
      { when: { height: 1, mass: 0, surface: 0 }, value: 35 },
    ], claims: ["Changing height changed the distance.", "All three settings changed."], maxTrials: 5 },
    solution: { trials: [{ height: 0, mass: 0, surface: 0 }, { height: 1, mass: 0, surface: 0 }], claim: 0 },
    expected: { fair: 1, claim: 0 },
  },
  {
    tutor: "spark", subdomain: "physical", density: "g68", topic: "States of matter", code: "MS-PS1-4",
    activity: { kind: "particles", mode: "states", meltAt: 0, boilAt: 100, min: -20, max: 120, step: 10, start: -10 },
    solution: { temp: 30 }, expected: { temp: 30, state: 1 },
  },
  {
    tutor: "spark", subdomain: "physical", density: "g68", topic: "Conserving atoms in water formation", code: "MS-PS1-5",
    activity: { kind: "atoms", reactants: [
      { label: "H₂", atoms: { H: 2 } }, { label: "O₂", atoms: { O: 2 } },
    ], products: [{ label: "H₂O", atoms: { H: 2, O: 1 } }], maxCoef: 6 },
    solution: { coefs: [2, 1, 2] }, expected: { balanced: 1, totalAtomsLeft: 6 },
  },
  {
    tutor: "spark", subdomain: "physical", density: "g68", topic: "Force, mass, and acceleration", code: "MS-PS2-2",
    activity: { kind: "forces", mass: 4, maxForce: 12, step: 1, ask: "accel" },
    solution: { left: 2, right: 10 }, expected: { net: 8, dir: 1, balanced: 0, accel: 2 },
  },
  {
    tutor: "spark", subdomain: "physical", density: "g68", topic: "Kinetic potential and thermal energy", code: "MS-PS3-4",
    activity: { kind: "fairtest", variables: [
      { id: "height", label: "Drop height", options: ["low", "high"], control: 0 },
      { id: "mass", label: "Ball mass", options: ["small", "large"], control: 0 },
    ], testVariable: "height", outcomeLabel: "Thermal rise", unit: "°C", outcomes: [
      { when: { height: 0, mass: 0 }, value: 1 }, { when: { height: 1, mass: 0 }, value: 3 },
    ], claims: ["More starting height increased the energy transfer.", "Mass was changed in both trials."], maxTrials: 4 },
    solution: { trials: [{ height: 0, mass: 0 }, { height: 1, mass: 0 }], claim: 0 }, expected: { fair: 1, claim: 0 },
  },
  {
    tutor: "spark", subdomain: "life", density: "g68", topic: "Cell explorer organelle labels", code: "MS-LS1-1",
    activity: { kind: "observe", glyph: "cell", zoomLevels: [1, 2, 4, 6], parts: [
      { id: "membrane" }, { id: "nucleus" }, { id: "cytoplasm" },
    ], labels: ["membrane", "nucleus", "cytoplasm", "wall"] },
    solution: { labels: { membrane: 0, nucleus: 1, cytoplasm: 2 }, zoom: 4 },
    expected: { membrane: 0, nucleus: 1, cytoplasm: 2 },
  },
  {
    tutor: "spark", subdomain: "life", density: "g68", topic: "Interacting body systems", code: "MS-LS1-3",
    activity: { kind: "linkdiagram", mode: "link", nodes: [
      { id: "lungs", label: "Lungs" }, { id: "blood", label: "Circulatory system" }, { id: "muscles", label: "Muscles" },
    ], directed: true, maxLinks: 4 },
    solution: { links: [{ from: "lungs", to: "blood" }, { from: "blood", to: "muscles" }] },
    expected: { "lungs>blood": 1, "blood>muscles": 1, count: 2 },
  },
  {
    tutor: "spark", subdomain: "life", density: "g68", topic: "Ecosystem disruption fair test", code: "MS-LS2-4",
    activity: { kind: "fairtest", variables: [
      { id: "predators", label: "Predators", options: ["present", "absent"], control: 0 },
      { id: "rain", label: "Rainfall", options: ["steady", "low"], control: 0 },
    ], testVariable: "predators", outcomeLabel: "Herbivore population", unit: "animals", outcomes: [
      { when: { predators: 0, rain: 0 }, value: 12 }, { when: { predators: 1, rain: 0 }, value: 19 },
    ], claims: ["Removing predators changed the population.", "Rainfall changed between trials."], maxTrials: 4 },
    solution: { trials: [{ predators: 0, rain: 0 }, { predators: 1, rain: 0 }], claim: 0 }, expected: { fair: 1, claim: 0 },
  },
  {
    tutor: "spark", subdomain: "life", density: "g68", topic: "Punnett square inheritance", code: "MS-LS3-2",
    activity: { kind: "punnett", parentA: ["A", "a"], parentB: ["A", "a"], dominant: "A" },
    solution: { cells: ["AA", "Aa", "aA", "aa"] }, expected: { filled: 1, dominantCount: 3 },
  },
  {
    tutor: "spark", subdomain: "life", density: "g68", topic: "Background and moth survival", code: "MS-LS4-4",
    activity: { kind: "fairtest", variables: [
      { id: "background", label: "Background", options: ["light", "dark"], control: 0 },
      { id: "time", label: "Selection time", options: ["short", "long"], control: 0 },
    ], testVariable: "background", outcomeLabel: "Dark moth share", unit: "%", outcomes: [
      { when: { background: 0, time: 0 }, value: 20 }, { when: { background: 1, time: 0 }, value: 75 },
    ], claims: ["Moth share changed with background.", "Both test settings changed."], maxTrials: 4 },
    solution: { trials: [{ background: 0, time: 0 }, { background: 1, time: 0 }], claim: 0 }, expected: { fair: 1, claim: 0 },
  },
  {
    tutor: "spark", subdomain: "earth-space", density: "g68", topic: "Moon phases and eclipses", code: "MS-ESS1-1",
    activity: { kind: "orbit", mode: "eclipse" }, solution: { position: 0, aligned: true }, expected: { eclipse: 1 },
  },
  {
    tutor: "spark", subdomain: "earth-space", density: "g68", topic: "Moon-phase cycle", code: "MS-ESS1-1",
    activity: { kind: "orbit", mode: "phases" }, solution: { position: 5 }, expected: { phase: 5 },
  },
  {
    tutor: "spark", subdomain: "earth-space", density: "g68", topic: "Rock-cycle connections", code: "MS-ESS2-1",
    activity: { kind: "linkdiagram", mode: "link", nodes: [
      { id: "magma", label: "Magma" }, { id: "igneous", label: "Igneous rock" },
      { id: "sediment", label: "Sediment" }, { id: "metamorphic", label: "Metamorphic rock" },
    ], directed: true, maxLinks: 6 },
    solution: { links: [{ from: "magma", to: "igneous" }, { from: "igneous", to: "sediment" }, { from: "sediment", to: "metamorphic" }] },
    expected: { "magma>igneous": 1, "igneous>sediment": 1, "sediment>metamorphic": 1, count: 3 },
  },
  {
    tutor: "forge", subdomain: "defining-problems", density: "prek2", topic: "Magnet bridge picture choices", code: "K-2-ETS1-1",
    activity: { kind: "design", metrics: [{ id: "hold", label: "Magnets held", unit: "magnets" }, { id: "pieces", label: "Pieces", unit: "pieces" }],
      criteria: [{ id: "hold", label: "Hold two magnets", metric: "hold", min: 2 }], constraints: [{ id: "pieces", label: "Use few pieces", metric: "pieces", max: 3 }],
      choices: [{ id: "shape", label: "Picture shape", options: [{ label: "Triangle picture", metrics: { hold: 3, pieces: 3 } }, { label: "Square picture", metrics: { hold: 1, pieces: 2 } }] }], maxTests: 2 },
    solution: { tests: [[0]] }, expected: { tests: 1, meets: 1, improved: 0, best: 1 },
  },
  {
    tutor: "forge", subdomain: "defining-problems", density: "g35", topic: "Carrier criteria and constraints", code: "3-5-ETS1-1",
    activity: { kind: "design", metrics: [{ id: "capacity", label: "Load", unit: "blocks" }, { id: "length", label: "Length", unit: "cm" }],
      criteria: [{ id: "capacity", label: "Carry the load", metric: "capacity", min: 4 }], constraints: [{ id: "length", label: "Fit the shelf", metric: "length", max: 12 }],
      choices: [{ id: "frame", label: "Carrier frame", options: [{ label: "Wide frame", metrics: { capacity: 5, length: 10 } }, { label: "Narrow frame", metrics: { capacity: 2, length: 8 } }] }], maxTests: 2 },
    solution: { tests: [[0]] }, expected: { tests: 1, meets: 1, improved: 0, best: 1 },
  },
  {
    tutor: "forge", subdomain: "defining-problems", density: "g68", topic: "Weighted bridge decision matrix", code: "MS-ETS1-1",
    activity: { kind: "design", metrics: [{ id: "strength", label: "Strength", unit: "load" }, { id: "cost", label: "Cost", unit: "pieces" }],
      criteria: [{ id: "strength", label: "Hold the target load", metric: "strength", min: 7 }], constraints: [{ id: "cost", label: "Stay in budget", metric: "cost", max: 7 }],
      choices: [{ id: "material", label: "Material", options: [{ label: "Reinforced", metrics: { strength: 4, cost: 3 } }, { label: "Light", metrics: { strength: 2, cost: 1 } }] },
        { id: "shape", label: "Shape", options: [{ label: "Truss", metrics: { strength: 3, cost: 3 } }, { label: "Beam", metrics: { strength: 1, cost: 1 } }] }],
      weights: { strength: 4, cost: -1 }, maxTests: 3 },
    solution: { tests: [[0, 0]] }, expected: { tests: 1, meets: 1, improved: 0, best: 1 },
  },
  {
    tutor: "forge", subdomain: "defining-problems", density: "g912", topic: "Truss tradeoffs under load", code: "HS-ETS1-1",
    activity: { kind: "design", metrics: [{ id: "capacity", label: "Capacity", unit: "kN" }, { id: "cost", label: "Material cost", unit: "credits" }],
      criteria: [{ id: "capacity", label: "Meet load target", metric: "capacity", min: 10 }], constraints: [{ id: "cost", label: "Stay within budget", metric: "cost", max: 8 }],
      choices: [{ id: "material", label: "Material", options: [{ label: "Alloy", metrics: { capacity: 5, cost: 4 } }, { label: "Timber", metrics: { capacity: 2, cost: 2 } }] },
        { id: "geometry", label: "Geometry", options: [{ label: "Triangulated truss", metrics: { capacity: 5, cost: 3 } }, { label: "Box frame", metrics: { capacity: 1, cost: 1 } }] }],
      weights: { capacity: 3, cost: -1 }, maxTests: 4 },
    solution: { tests: [[0, 0]] }, expected: { tests: 1, meets: 1, improved: 0, best: 1 },
  },
  {
    tutor: "forge", subdomain: "developing-solutions", density: "prek2", topic: "Choose a shape for a magnet path", code: "K-2-ETS1-2",
    activity: { kind: "design", metrics: [{ id: "reach", label: "Reach", unit: "steps" }, { id: "pieces", label: "Pieces", unit: "pieces" }],
      criteria: [{ id: "reach", label: "Reach the toy", metric: "reach", min: 3 }], constraints: [{ id: "pieces", label: "Use at most three pieces", metric: "pieces", max: 3 }],
      choices: [{ id: "path", label: "Picture path", options: [{ label: "Curved path picture", metrics: { reach: 4, pieces: 3 } }, { label: "Short path picture", metrics: { reach: 1, pieces: 2 } }] }], maxTests: 2 },
    solution: { tests: [[0]] }, expected: { tests: 1, meets: 1, improved: 0, best: 1 },
  },
  {
    tutor: "forge", subdomain: "developing-solutions", density: "g35", topic: "Pulley platform solution", code: "3-5-ETS1-2",
    activity: { kind: "design", metrics: [{ id: "lift", label: "Lifted load", unit: "blocks" }, { id: "rope", label: "Rope length", unit: "cm" }],
      criteria: [{ id: "lift", label: "Lift three blocks", metric: "lift", min: 3 }], constraints: [{ id: "rope", label: "Use short rope", metric: "rope", max: 10 }],
      choices: [{ id: "pulley", label: "Pulley plan", options: [{ label: "Fixed pulley", metrics: { lift: 4, rope: 8 } }, { label: "Loose knot", metrics: { lift: 1, rope: 6 } }] }], maxTests: 2 },
    solution: { tests: [[0]] }, expected: { tests: 1, meets: 1, improved: 0, best: 1 },
  },
  {
    tutor: "forge", subdomain: "developing-solutions", density: "g68", topic: "Select a tested filter solution", code: "MS-ETS1-2",
    activity: { kind: "design", metrics: [{ id: "clarity", label: "Water clarity", unit: "score" }, { id: "time", label: "Filter time", unit: "min" }],
      criteria: [{ id: "clarity", label: "Reach clarity target", metric: "clarity", min: 8 }], constraints: [{ id: "time", label: "Finish quickly", metric: "time", max: 6 }],
      choices: [{ id: "mesh", label: "Mesh", options: [{ label: "Fine mesh", metrics: { clarity: 5, time: 3 } }, { label: "Coarse mesh", metrics: { clarity: 2, time: 2 } }] },
        { id: "layer", label: "Filter layer", options: [{ label: "Sand and gravel", metrics: { clarity: 4, time: 2 } }, { label: "Gravel only", metrics: { clarity: 1, time: 1 } }] }],
      weights: { clarity: 2, time: -1 }, maxTests: 3 },
    solution: { tests: [[0, 0]] }, expected: { tests: 1, meets: 1, improved: 0, best: 1 },
  },
  {
    tutor: "forge", subdomain: "developing-solutions", density: "g912", topic: "Optimize truss material choice", code: "HS-ETS1-2",
    activity: { kind: "design", metrics: [{ id: "stiffness", label: "Stiffness", unit: "N/mm" }, { id: "mass", label: "Mass", unit: "kg" }],
      criteria: [{ id: "stiffness", label: "Meet stiffness target", metric: "stiffness", min: 9 }], constraints: [{ id: "mass", label: "Limit mass", metric: "mass", max: 8 }],
      choices: [{ id: "alloy", label: "Alloy", options: [{ label: "High strength", metrics: { stiffness: 6, mass: 4 } }, { label: "Low density", metrics: { stiffness: 2, mass: 2 } }] },
        { id: "joint", label: "Joint", options: [{ label: "Gusseted", metrics: { stiffness: 4, mass: 3 } }, { label: "Simple", metrics: { stiffness: 1, mass: 1 } }] }],
      weights: { stiffness: 2, mass: -1 }, maxTests: 3 },
    solution: { tests: [[0, 0]] }, expected: { tests: 1, meets: 1, improved: 0, best: 1 },
  },
  {
    tutor: "forge", subdomain: "testing-optimizing", density: "prek2", topic: "Test and improve a magnet holder", code: "K-2-ETS1-3",
    activity: { kind: "design", metrics: [{ id: "hold", label: "Magnets held", unit: "magnets" }, { id: "parts", label: "Parts", unit: "pieces" }],
      criteria: [{ id: "hold", label: "Hold two magnets", metric: "hold", min: 2 }], constraints: [{ id: "parts", label: "Stay within parts", metric: "parts", max: 3 }],
      choices: [{ id: "base", label: "Base", options: [{ label: "Wide base", metrics: { hold: 3, parts: 3 } }, { label: "Narrow base", metrics: { hold: 1, parts: 2 } }] }], maxTests: 2 },
    solution: { tests: [[1], [0]] }, expected: { tests: 2, meets: 1, improved: 1, best: 1 },
  },
  {
    tutor: "forge", subdomain: "testing-optimizing", density: "g35", topic: "Test a paper bridge", code: "3-5-ETS1-3",
    activity: { kind: "design", metrics: [{ id: "load", label: "Load held", unit: "coins" }, { id: "paper", label: "Paper sheets", unit: "sheets" }],
      criteria: [{ id: "load", label: "Hold five coins", metric: "load", min: 5 }], constraints: [{ id: "paper", label: "Use limited paper", metric: "paper", max: 4 }],
      choices: [{ id: "fold", label: "Fold", options: [{ label: "Folded", metrics: { load: 6, paper: 3 } }, { label: "Flat", metrics: { load: 2, paper: 2 } }] }], maxTests: 2 },
    solution: { tests: [[1], [0]] }, expected: { tests: 2, meets: 1, improved: 1, best: 1 },
  },
  {
    tutor: "forge", subdomain: "testing-optimizing", density: "g68", topic: "Compare prototype performance", code: "MS-ETS1-3",
    activity: { kind: "design", metrics: [{ id: "load", label: "Load held", unit: "N" }, { id: "cost", label: "Cost", unit: "credits" }],
      criteria: [{ id: "load", label: "Meet load target", metric: "load", min: 8 }], constraints: [{ id: "cost", label: "Stay within budget", metric: "cost", max: 7 }],
      choices: [{ id: "joint", label: "Joint", options: [{ label: "Braced", metrics: { load: 8, cost: 5 } }, { label: "Unbraced", metrics: { load: 3, cost: 2 } }] }], maxTests: 3 },
    solution: { tests: [[1], [0]] }, expected: { tests: 2, meets: 1, improved: 1, best: 1 },
  },
  {
    tutor: "forge", subdomain: "testing-optimizing", density: "g912", topic: "Evaluate a structural prototype", code: "HS-ETS1-3",
    activity: { kind: "design", metrics: [{ id: "deflection", label: "Deflection", unit: "mm" }, { id: "mass", label: "Mass", unit: "kg" }],
      criteria: [{ id: "deflection", label: "Limit deflection", metric: "deflection", max: 4 }], constraints: [{ id: "mass", label: "Limit mass", metric: "mass", max: 9 }],
      choices: [{ id: "member", label: "Member", options: [{ label: "Stiffened", metrics: { deflection: 3, mass: 8 } }, { label: "Flexible", metrics: { deflection: 8, mass: 5 } }] }], maxTests: 3 },
    solution: { tests: [[1], [0]] }, expected: { tests: 2, meets: 1, improved: 1, best: 1 },
  },
  {
    tutor: "forge", subdomain: "structures", density: "prek2", topic: "Strongest shape for a shelter", code: "K-2-ETS1-2",
    activity: { kind: "design", metrics: [{ id: "blocks", label: "Blocks held", unit: "blocks" }, { id: "pieces", label: "Pieces", unit: "pieces" }],
      criteria: [{ id: "blocks", label: "Hold four blocks", metric: "blocks", min: 4 }], constraints: [{ id: "pieces", label: "Use few pieces", metric: "pieces", max: 4 }],
      choices: [{ id: "shape", label: "Shape", options: [{ label: "Triangle frame", metrics: { blocks: 5, pieces: 4 } }, { label: "Flat frame", metrics: { blocks: 2, pieces: 3 } }] }], maxTests: 2 },
    solution: { tests: [[0]] }, expected: { tests: 1, meets: 1, improved: 0, best: 1 },
  },
  {
    tutor: "forge", subdomain: "structures", density: "g35", topic: "Stable classroom tower", code: "3-5-ETS1-2",
    activity: { kind: "design", metrics: [{ id: "height", label: "Height", unit: "cm" }, { id: "wobble", label: "Wobble", unit: "cm" }],
      criteria: [{ id: "height", label: "Reach target height", metric: "height", min: 20 }], constraints: [{ id: "wobble", label: "Limit wobble", metric: "wobble", max: 4 }],
      choices: [{ id: "base", label: "Base", options: [{ label: "Wide base", metrics: { height: 24, wobble: 3 } }, { label: "Narrow base", metrics: { height: 24, wobble: 8 } }] }], maxTests: 2 },
    solution: { tests: [[0]] }, expected: { tests: 1, meets: 1, improved: 0, best: 1 },
  },
  {
    tutor: "forge", subdomain: "structures", density: "g68", topic: "Bridge structure with weighted criteria", code: "MS-ETS1-4",
    activity: { kind: "design", metrics: [{ id: "strength", label: "Strength", unit: "N" }, { id: "cost", label: "Cost", unit: "credits" }],
      criteria: [{ id: "strength", label: "Meet load target", metric: "strength", min: 8 }], constraints: [{ id: "cost", label: "Stay in budget", metric: "cost", max: 7 }],
      choices: [{ id: "material", label: "Material", options: [{ label: "Composite", metrics: { strength: 5, cost: 4 } }, { label: "Timber", metrics: { strength: 2, cost: 2 } }] },
        { id: "shape", label: "Shape", options: [{ label: "Truss", metrics: { strength: 3, cost: 2 } }, { label: "Beam", metrics: { strength: 1, cost: 1 } }] }],
      weights: { strength: 3, cost: -1 }, maxTests: 3 },
    solution: { tests: [[0, 0]] }, expected: { tests: 1, meets: 1, improved: 0, best: 1 },
  },
  {
    tutor: "forge", subdomain: "structures", density: "g912", topic: "Truss design tradeoff model", code: "HS-ETS1-4",
    activity: { kind: "design", metrics: [{ id: "capacity", label: "Capacity", unit: "kN" }, { id: "mass", label: "Mass", unit: "kg" }],
      criteria: [{ id: "capacity", label: "Meet load target", metric: "capacity", min: 9 }], constraints: [{ id: "mass", label: "Limit mass", metric: "mass", max: 9 }],
      choices: [{ id: "member", label: "Member", options: [{ label: "Steel diagonal", metrics: { capacity: 9, mass: 7 } }, { label: "Single beam", metrics: { capacity: 4, mass: 5 } }] }], maxTests: 3 },
    solution: { tests: [[0]] }, expected: { tests: 1, meets: 1, improved: 0, best: 1 },
  },
  {
    tutor: "forge", subdomain: "simple-machines", density: "prek2", topic: "Lever lifts a toy", code: "K-2-ETS1-2",
    activity: { kind: "lever", positions: 5, loads: [{ pos: 0, weight: 2 }], effortMax: 5 },
    solution: { pos: 4, weight: 2 }, expected: { torque: 0, balanced: 1 },
  },
  {
    tutor: "forge", subdomain: "simple-machines", density: "g35", topic: "Pulley and lever balance", code: "3-5-ETS1-2",
    activity: { kind: "lever", positions: 7, loads: [{ pos: 1, weight: 2 }], effortMax: 6 },
    solution: { pos: 5, weight: 2 }, expected: { torque: 0, balanced: 1 },
  },
  {
    tutor: "forge", subdomain: "simple-machines", density: "g68", topic: "Lever torque and mechanical advantage", code: "MS-ETS1-2",
    activity: { kind: "lever", positions: 9, loads: [{ pos: 2, weight: 3 }], effortMax: 8 },
    solution: { pos: 6, weight: 3 }, expected: { torque: 0, balanced: 1 },
  },
  {
    tutor: "forge", subdomain: "simple-machines", density: "g912", topic: "Torque tradeoff for a long lever", code: "HS-ETS1-2",
    activity: { kind: "lever", positions: 9, loads: [{ pos: 1, weight: 2 }], effortMax: 8 },
    solution: { pos: 7, weight: 2 }, expected: { torque: 0, balanced: 1 },
  },
  {
    tutor: "forge", subdomain: "circuits", density: "prek2", topic: "Picture-choice battery and bulb loop", code: "K-2-ETS1-2",
    activity: { kind: "circuit", layout: "series", slots: 4, palette: ["battery", "wire", "bulb", "gap"] },
    solution: { parts: ["battery", "wire", "bulb", "wire"], switchesClosed: true }, expected: { closed: 1, lit: 1, sound: 0 },
  },
  {
    tutor: "forge", subdomain: "circuits", density: "g35", topic: "Circuit with a working switch", code: "3-5-ETS1-2",
    activity: { kind: "circuit", layout: "series", slots: 5, palette: ["battery", "wire", "bulb", "switch", "gap"] },
    solution: { parts: ["battery", "wire", "switch", "bulb", "wire"], switchesClosed: true }, expected: { closed: 1, lit: 1, sound: 0 },
  },
  {
    tutor: "forge", subdomain: "circuits", density: "g68", topic: "Parallel circuit with two lit bulbs", code: "MS-ETS1-4",
    activity: { kind: "circuit", layout: "parallel", slots: 3, palette: ["battery", "wire", "bulb", "gap"] },
    solution: { parts: { main: ["battery", "wire", "wire"], a: ["bulb", "wire", "wire"], b: ["bulb", "wire", "wire"] }, switchesClosed: true },
    expected: { closed: 1, lit: 2, sound: 0 },
  },
  {
    tutor: "forge", subdomain: "circuits", density: "g912", topic: "Parallel branches in an alarm system", code: "HS-ETS1-4",
    activity: { kind: "circuit", layout: "parallel", slots: 4, palette: ["battery", "wire", "bulb", "buzzer", "gap"] },
    solution: { parts: { main: ["battery", "wire", "wire", "wire"], a: ["bulb", "wire", "wire", "wire"], b: ["buzzer", "wire", "wire", "wire"] }, switchesClosed: true },
    expected: { closed: 1, lit: 1, sound: 1 },
  },
  {
    tutor: "forge", subdomain: "systems", density: "prek2", topic: "Toy wheel and axle system", code: "K-2-ETS1-2",
    activity: { kind: "linkdiagram", mode: "link", nodes: [{ id: "toy", label: "Toy" }, { id: "wheel", label: "Wheel" }, { id: "axle", label: "Axle" }], directed: true, maxLinks: 4 },
    solution: { links: [{ from: "toy", to: "wheel" }, { from: "wheel", to: "axle" }] },
    expected: { "toy>wheel": 1, "wheel>axle": 1, count: 2 },
  },
  {
    tutor: "forge", subdomain: "systems", density: "g35", topic: "Pulley input and output system", code: "3-5-ETS1-2",
    activity: { kind: "linkdiagram", mode: "link", nodes: [{ id: "pull", label: "Pull" }, { id: "rope", label: "Rope" }, { id: "load", label: "Load" }], directed: true, maxLinks: 4 },
    solution: { links: [{ from: "pull", to: "rope" }, { from: "rope", to: "load" }] },
    expected: { "pull>rope": 1, "rope>load": 1, count: 2 },
  },
  {
    tutor: "forge", subdomain: "systems", density: "g68", topic: "Water-filter system model", code: "MS-ETS1-2",
    activity: { kind: "linkdiagram", mode: "link", nodes: [{ id: "dirty", label: "Dirty water" }, { id: "filter", label: "Filter" }, { id: "clean", label: "Clean water" }], directed: true, maxLinks: 4 },
    solution: { links: [{ from: "dirty", to: "filter" }, { from: "filter", to: "clean" }] },
    expected: { "dirty>filter": 1, "filter>clean": 1, count: 2 },
  },
  {
    tutor: "forge", subdomain: "systems", density: "g912", topic: "Sensor-controlled truss system", code: "HS-ETS1-2",
    activity: { kind: "linkdiagram", mode: "link", nodes: [{ id: "sensor", label: "Sensor" }, { id: "controller", label: "Controller" }, { id: "actuator", label: "Actuator" }], directed: true, maxLinks: 4 },
    solution: { links: [{ from: "sensor", to: "controller" }, { from: "controller", to: "actuator" }] },
    expected: { "sensor>controller": 1, "controller>actuator": 1, count: 2 },
  },
];

export const P4_SCENE_GALLERY_INPUTS = SCENARIOS.map((input) => ({
  density: input.density,
  code: input.code,
  scene: scene(input),
}));

export const P4_SCENE_INPUTS: SceneSpecInput[] = P4_SCENE_GALLERY_INPUTS.map(({ scene: input }) => input);
