/**
 * Nova — Understand unit fractions (CCSS 3.NF.A.1, `ccss-math.3.NF.A.1`).
 *
 * The mandatory vertical slice of the teaching-first engine: one whole →
 * four equal parts → one part highlighted → named 1/4, with the reasoning in
 * every beat; a guided one-of-three; an unequal-parts misconception check
 * that branches to a DIFFERENT model (lay the pieces on top of each other,
 * then re-cut) and a fresh supported item; building 3/4 from fourths; a
 * say-it-with-me rehearsal that is participation only; and a fresh,
 * never-demonstrated independent item (1/6).
 *
 * Why this exists: the registered "Comparing fractions" deep script is bound
 * to the same graph skill (3.NF.A.3 has no node in the planner graph), so a
 * learner whose target was "Understand unit fractions" was being served a
 * comparison lesson that assumed equal parts, naming and equivalence
 * (the recording's 3/6 = 1/2 item) without teaching them. This program
 * teaches the target itself; comparing is the NEXT objective, not a silent
 * substitute.
 *
 * The program is the neutral core. Each realization below is a different
 * qualified context — not a recolor: its own whole, its own action (cutting
 * a cargo panel into equal sections, slicing an orange into equal segments),
 * its own narration, examples and reteach — over the SAME semantic states,
 * which the compiler checks (equal parts, label = count, same-size wholes).
 * Trains are drawn as ONE cargo panel (an area whole), never as four
 * separate cars (a set-of-objects construct this objective does not teach).
 */
import { equalParts } from "../area-fraction.js";
import type { CoreState, TeachingProgram, TeachingRealization } from "../program.js";

const uncut: CoreState = { model: "area_fraction", wholeSize: 1, parts: null, shaded: [], label: null };
const cut = (n: number, shaded: number[] = [], label: string | null = null): CoreState => ({
  model: "area_fraction",
  wholeSize: 1,
  parts: equalParts(n),
  shaded,
  label,
});
/** A deliberately UNEQUAL cut — only ever drawn unlabeled (misconception material). */
const unequalFour: CoreState = {
  model: "area_fraction",
  wholeSize: 1,
  parts: [0.4, 0.3, 0.2, 0.1],
  shaded: [3],
  label: null,
};
const unequalThree: CoreState = {
  model: "area_fraction",
  wholeSize: 1,
  parts: [0.5, 0.3, 0.2],
  shaded: [],
  label: null,
};

export const NOVA_UNIT_FRACTIONS_PROGRAM: TeachingProgram = {
  schema: "teaching-program/v1",
  id: "nova.unit-fractions",
  version: 1,
  tutorSlug: "nova",
  domain: "math",
  subdomain: "fractions-decimals",
  objective: {
    targetSkillId: "ccss-math.3.NF.A.1",
    standardCode: "3.NF.A.1",
    construct: "area_part_whole",
    allowedShapes: ["bar", "circle"],
  },
  instructionalLevel: "3",
  gradeBand: "3",
  instructionLanguage: "en",
  // Equal shares (ccss-math.2.G.A.3) lives in another graph; it is CHECKED
  // with a novice route, never asserted as known.
  prerequisites: [{ id: "equal-shares", skillId: "ccss-math.2.G.A.3" }],
  nodes: [
    { id: "uf-orient", role: "orient", objectiveRole: "target" },
    { id: "uf-check", role: "prerequisite_check", objectiveRole: "target", prerequisiteId: "equal-shares", offersNoviceRoute: true },
    { id: "uf-explain", role: "explain", objectiveRole: "target" },
    {
      id: "uf-model",
      role: "model",
      objectiveRole: "target",
      representation: "partition_sequence",
      beats: [
        { id: "uf-b1", action: "show_whole", pre: uncut, post: uncut, focus: ["whole"], facts: ["whole=1"] },
        { id: "uf-b2", action: "partition", pre: uncut, post: cut(4), focus: ["whole", "parts"], facts: ["parts=4", "parts_equal"] },
        { id: "uf-b3", action: "highlight", pre: cut(4), post: cut(4, [0]), focus: ["part:0"], facts: ["shaded=1", "parts=4"] },
        { id: "uf-b4", action: "name", pre: cut(4, [0]), post: cut(4, [0], "1/4"), focus: ["label", "part:0"], facts: ["unit=1/4"] },
      ],
    },
    {
      id: "uf-guided-1",
      role: "guided",
      objectiveRole: "target",
      item: {
        id: "uf-g1",
        stimulus: [cut(3, [0])],
        choices: [
          { key: "1/3", correct: true },
          { key: "3/1", misconceptionId: "inverted_notation" },
          { key: "1/2", misconceptionId: "part_to_part" },
        ],
        answerFingerprint: "eq:1/3",
      },
    },
    {
      id: "uf-guided-2",
      role: "guided",
      objectiveRole: "target",
      item: {
        id: "uf-g2",
        stimulus: [unequalFour],
        choices: [
          { key: "yes", misconceptionId: "unequal_parts_ok" },
          { key: "no", correct: true },
          { key: "1/3", misconceptionId: "part_to_part" },
        ],
        answerFingerprint: "equal-parts-check:4",
      },
      reteach: {
        misconceptionId: "unequal_parts_ok",
        representation: "overlay_recut",
        beats: [
          { id: "uf-r1", action: "overlay", pre: unequalFour, post: unequalFour, focus: ["part:0", "part:3"], facts: ["parts_unequal"] },
          { id: "uf-r2", action: "recut", pre: unequalFour, post: cut(4), focus: ["parts"], facts: ["parts=4", "parts_equal"] },
          { id: "uf-r3", action: "name", pre: cut(4), post: cut(4, [0], "1/4"), focus: ["label", "part:0"], facts: ["unit=1/4"] },
        ],
        followUp: {
          id: "uf-g2-followup",
          stimulus: [unequalThree, cut(3)],
          choices: [{ key: "A" }, { key: "B", correct: true }],
          answerFingerprint: "pick-equal-cut:3",
        },
      },
    },
    {
      id: "uf-build",
      role: "transfer",
      objectiveRole: "target",
      item: {
        id: "uf-t1",
        stimulus: [cut(4, [0, 1, 2])],
        choices: [
          { key: "3/4", correct: true },
          { key: "1/4", misconceptionId: "counts_one_part" },
          { key: "4/3", misconceptionId: "inverted_notation" },
        ],
        answerFingerprint: "eq:3/4",
      },
    },
    { id: "uf-say", role: "rehearsal", objectiveRole: "target" },
    {
      id: "uf-show",
      role: "independent",
      objectiveRole: "target",
      item: {
        id: "uf-i1",
        stimulus: [cut(6, [0])],
        choices: [
          { key: "1/6", correct: true },
          { key: "6/1", misconceptionId: "inverted_notation" },
          { key: "1/5", misconceptionId: "part_to_part" },
        ],
        answerFingerprint: "eq:1/6",
      },
    },
    { id: "uf-reflect", role: "reflect", objectiveRole: "target" },
  ],
  exemptions: [],
  nextObjective: { skillId: null, label: "Comparing unit fractions" },
};

// ---------------------------------------------------------------------------
// Realizations
// ---------------------------------------------------------------------------

const REFLECT_CHOICES = ["Watching it get cut", "Trying one together", "The hints", "Saying it out loud"];

/** Plain bar — the neutral, age-neutral core every learner can get. */
const NEUTRAL_BAR: TeachingRealization = {
  contextId: "neutral.bar",
  interestSlugs: [],
  registers: ["early", "child", "teen"],
  quiet: true,
  shape: "bar",
  status: "qualified",
  version: 1,
  lexicon: ["bar", "strip"],
  skin: { wholeNoun: "bar", partNoun: "part", art: "plain" },
  lesson: {
    title: "Understand unit fractions",
    why: "Fractions name parts of one whole: a share, a measure, a piece of a recipe.",
    byEnd: "You'll show and name one part of a whole cut into equal parts, like 1/4.",
    welcomeCheck: "We'll check equal parts together first, then build up to naming one part.",
  },
  orient: { prompt: "Today we'll take one whole and see what one equal part of it is called." },
  prerequisiteCheck: {
    prompt: "Before we start: have you seen a whole cut into equal parts before? Any answer is fine — it just tells me where to begin.",
    choices: ["Yes, I have", "A little", "I'm new — teach me"],
    brainWhy: "This only helps me choose how much to show first. It is not a test.",
  },
  explain: {
    title: "One whole, equal parts",
    prompt: "Here's the big idea for today.",
    chunks: [
      "A fraction is about ONE whole. We cut that whole into parts.",
      "For a fraction, every part must be the same size. Equal parts.",
      "The bottom number says how many equal parts the whole has. The top number says how many we're talking about.",
    ],
    vocab: ["whole — the one thing we cut", "equal parts — same-size pieces", "unit fraction — one equal part, like 1/4"],
  },
  models: {
    "uf-model": { title: "Watch: one whole into fourths", prompt: "Watch each step. Use Back or Replay any time." },
    "uf-guided-2.reteach": { title: "Let's check the parts another way", prompt: "Let's test whether the parts are really equal." },
  },
  beats: {
    "uf-b1": {
      narration: "Here is one whole bar. Right now it is not cut at all — it is one whole.",
      caption: "One whole bar.",
      why: "A fraction always starts from one whole.",
      staticEquivalent: "A single bar, not divided.",
    },
    "uf-b2": {
      narration: "Now I cut the bar into 4 equal parts. Every part is the same size.",
      caption: "4 equal parts.",
      why: "Equal parts are what let us name a fraction.",
      staticEquivalent: "The bar divided into 4 equal parts.",
    },
    "uf-b3": {
      narration: "I shade just 1 of the 4 equal parts.",
      caption: "1 part of 4 is shaded.",
      why: "We are looking at one part out of the four equal parts.",
      staticEquivalent: "The bar in 4 equal parts with 1 part shaded.",
    },
    "uf-b4": {
      narration: "One part out of 4 equal parts is called one fourth. We write it 1/4: the 4 counts the equal parts, the 1 counts the part we shaded.",
      caption: "1 of 4 equal parts = 1/4",
      why: "The bottom number names the size of the part; the top number counts parts.",
      staticEquivalent: "The bar in 4 equal parts, 1 shaded, labeled 1/4.",
    },
    "uf-r1": {
      narration: "Let's lay the biggest part on top of the smallest part. They don't match — the parts are not equal sizes.",
      caption: "These parts are not equal.",
      why: "If the parts are different sizes, one part is not a fourth.",
      staticEquivalent: "A bar cut into 4 parts of different sizes; the biggest and smallest are compared.",
    },
    "uf-r2": {
      narration: "Now I re-cut the bar into 4 equal parts. Lay any part on another and they match exactly.",
      caption: "Re-cut: 4 equal parts.",
      why: "Only equal parts can be named as fourths.",
      staticEquivalent: "The same bar re-cut into 4 equal parts.",
    },
    "uf-r3": {
      narration: "Now 1 of these 4 equal parts really is one fourth, 1/4.",
      caption: "1 of 4 equal parts = 1/4",
      why: "Equal parts first, then we name one part.",
      staticEquivalent: "The bar in 4 equal parts, 1 shaded, labeled 1/4.",
    },
  },
  items: {
    "uf-g1": {
      prompt: "Your turn, with me. This bar is cut into 3 equal parts and 1 part is shaded. Which fraction names the shaded part?",
      simplePrompt: "3 equal parts, 1 shaded. Which fraction?",
      hints: ["Count all the equal parts. That number goes on the bottom.", "1 part is shaded. That number goes on top."],
      anotherWay: "The whole bar has 3 equal parts. We are looking at 1 of them: 1 on top, 3 on the bottom.",
      feedbackRight: "Yes! 1 of 3 equal parts is 1/3.",
      stimulusText: ["A bar cut into 3 equal parts with 1 part shaded."],
    },
    "uf-g2": {
      prompt: "Someone cut this bar into 4 parts. Is the shaded part one fourth of the bar?",
      simplePrompt: "Is the shaded part 1/4?",
      hints: ["Look at the sizes. Are all 4 parts the same size?", "Fourths must be 4 EQUAL parts."],
      anotherWay: "The parts are different sizes, so the shaded part is not one fourth. Fourths need 4 equal parts.",
      feedbackRight: "Right — the parts aren't equal, so it isn't a fourth.",
      stimulusText: ["A bar cut into 4 parts of different sizes, with the smallest part shaded."],
      choiceText: { yes: "Yes, it's 1/4", no: "No — the parts aren't equal" , "1/3": "No — it's 1/3: 1 part next to 3 parts" },
    },
    "uf-g2-followup": {
      prompt: "Let's try a new one together. Which bar is cut into thirds — 3 equal parts?",
      simplePrompt: "Which bar has 3 equal parts?",
      hints: ["Check whether each bar's parts are the same size.", "Only one bar has parts that would match exactly."],
      anotherWay: "Bar A's parts are different sizes. Bar B's 3 parts are all the same size, so Bar B shows thirds.",
      feedbackRight: "Yes — equal parts make thirds.",
      stimulusText: ["Bar A: cut into 3 parts of different sizes.", "Bar B: cut into 3 parts, each the same width as the others."],
      choiceText: { A: "Bar A", B: "Bar B" },
    },
    "uf-t1": {
      prompt: "This bar has 4 equal parts and 3 of them are shaded. Each part is one fourth. What fraction is shaded?",
      simplePrompt: "Each part is 1/4. How much is shaded?",
      hints: ["Each shaded part is one fourth. How many are shaded?", "Count the shaded fourths for the top number."],
      anotherWay: "1/4 and 1/4 and 1/4 make 3 fourths, written 3/4.",
      feedbackRight: "Yes! Three parts of size 1/4 make 3/4.",
      stimulusText: ["A bar cut into 4 equal parts with 3 parts shaded."],
    },
    "uf-i1": {
      prompt: "On your own: this bar is cut into equal parts and one part is shaded. Which fraction names the shaded part?",
      simplePrompt: "Which fraction names the shaded part?",
      hints: ["Count all the equal parts first."],
      anotherWay: "Count the equal parts for the bottom number and the shaded parts for the top number.",
      feedbackRight: "Yes — you named one equal part on your own.",
      stimulusText: ["A bar cut into 6 equal parts with 1 part shaded."],
    },
  },
  rehearsal: {
    prompt: "Say it with me (practice — not a test): one part of 4 equal parts is one fourth.",
    modeledLine: "One part of four equal parts is one fourth.",
  },
  reflect: { prompt: "What helped you most today?", choices: REFLECT_CHOICES },
};

/** Trains, child register: one long cargo panel cut into equal sections. Quiet: no sound words or effects. */
const TRAINS_CARGO_PANEL: TeachingRealization = {
  contextId: "trains.cargo-panel",
  interestSlugs: ["trains"],
  registers: ["early", "child"],
  quiet: true,
  shape: "bar",
  status: "qualified",
  version: 1,
  lexicon: ["train", "cargo", "panel", "section", "freight"],
  skin: { wholeNoun: "cargo panel", partNoun: "section", art: "cargo_panel" },
  lesson: {
    title: "Unit fractions on the freight train",
    why: "Train crews split one long cargo space into equal sections so every load gets a fair share.",
    byEnd: "You'll show and name one equal section of a cargo panel, like 1/4.",
    welcomeCheck: "We'll check equal sections together first, then name one section.",
  },
  orient: { prompt: "Today we're loading one long freight car. Let's see what one equal section of its cargo panel is called." },
  prerequisiteCheck: {
    prompt: "Before we load: have you seen something split into equal sections before? Any answer is fine — it just tells me where to start.",
    choices: ["Yes, I have", "A little", "I'm new — teach me"],
    brainWhy: "This only helps me choose how much to show first. It is not a test.",
  },
  explain: {
    title: "One cargo panel, equal sections",
    prompt: "Here's how the train crew thinks about it.",
    chunks: [
      "The freight car has ONE long cargo panel. That panel is our whole.",
      "The crew marks the panel into sections that are all the same length, so every section holds the same amount.",
      "The bottom number says how many equal sections the panel has. The top number says how many sections we're loading.",
    ],
    vocab: ["whole — the one cargo panel", "equal sections — same-size spaces", "unit fraction — one equal section, like 1/4"],
  },
  models: {
    "uf-model": { title: "Watch the crew mark the cargo panel", prompt: "Watch each step. Use Back or Replay any time." },
    "uf-guided-2.reteach": { title: "Let's measure the sections", prompt: "The crew checks sections with a measuring tape before loading." },
  },
  beats: {
    "uf-b1": {
      narration: "Here is the freight car's cargo panel — one whole panel, with no marks on it yet.",
      caption: "One whole cargo panel.",
      why: "The train crew always starts from one whole panel.",
      staticEquivalent: "One long cargo panel on a freight car, not divided.",
    },
    "uf-b2": {
      narration: "The crew marks the panel into 4 equal sections. Every section is the same length, so each holds the same cargo.",
      caption: "4 equal sections.",
      why: "Equal sections are what make the shares fair — and what let us name a fraction.",
      staticEquivalent: "The cargo panel divided into 4 equal sections.",
    },
    "uf-b3": {
      narration: "We load cargo into just 1 of the 4 equal sections.",
      caption: "1 section of 4 is loaded.",
      why: "We're looking at one section out of the four equal sections.",
      staticEquivalent: "The cargo panel in 4 equal sections with 1 section loaded.",
    },
    "uf-b4": {
      narration: "One section out of 4 equal sections is one fourth of the panel. We write 1/4: the 4 counts the equal sections, the 1 counts the loaded section.",
      caption: "1 of 4 equal sections = 1/4",
      why: "The bottom number names the size of each section; the top number counts the sections we loaded.",
      staticEquivalent: "The cargo panel in 4 equal sections, 1 loaded, labeled 1/4.",
    },
    "uf-r1": {
      narration: "Let's hold the measuring tape against the biggest section and the smallest section. They're different lengths — these sections are not equal.",
      caption: "These sections are not equal.",
      why: "If the sections are different sizes, one section is not a fourth of the panel.",
      staticEquivalent: "A cargo panel marked into 4 sections of different lengths; the longest and shortest are measured.",
    },
    "uf-r2": {
      narration: "The crew re-marks the panel into 4 equal sections. Now the tape shows every section is the same length.",
      caption: "Re-marked: 4 equal sections.",
      why: "Only equal sections can be named as fourths.",
      staticEquivalent: "The same cargo panel re-marked into 4 equal sections.",
    },
    "uf-r3": {
      narration: "Now 1 of these 4 equal sections really is one fourth of the panel, 1/4.",
      caption: "1 of 4 equal sections = 1/4",
      why: "Equal sections first, then we name one section.",
      staticEquivalent: "The cargo panel in 4 equal sections, 1 loaded, labeled 1/4.",
    },
  },
  items: {
    "uf-g1": {
      prompt: "Your turn, with me. This cargo panel has 3 equal sections and 1 section is loaded. Which fraction names the loaded section?",
      simplePrompt: "3 equal sections, 1 loaded. Which fraction?",
      hints: ["Count all the equal sections on the panel. That number goes on the bottom.", "1 section is loaded. That number goes on top."],
      anotherWay: "The whole panel has 3 equal sections. We loaded 1 of them: 1 on top, 3 on the bottom.",
      feedbackRight: "Yes! 1 of 3 equal sections is 1/3 of the cargo panel.",
      stimulusText: ["A cargo panel marked into 3 equal sections with 1 section loaded."],
    },
    "uf-g2": {
      prompt: "A new crew member marked this cargo panel into 4 sections. Is the loaded section one fourth of the panel?",
      simplePrompt: "Is the loaded section 1/4?",
      hints: ["Look at the section lengths. Are all 4 the same?", "Fourths of the panel must be 4 EQUAL sections."],
      anotherWay: "The sections are different lengths, so the loaded one is not a fourth. Fourths need 4 equal sections.",
      feedbackRight: "Right — the sections aren't equal, so it isn't a fourth.",
      stimulusText: ["A cargo panel marked into 4 sections of different lengths, with the shortest section loaded."],
      choiceText: { yes: "Yes, it's 1/4", no: "No — the sections aren't equal" , "1/3": "No — it's 1/3: 1 part next to 3 parts" },
    },
    "uf-g2-followup": {
      prompt: "Let's check a new train together. Which cargo panel is marked into thirds — 3 equal sections?",
      simplePrompt: "Which panel has 3 equal sections?",
      hints: ["Measure each panel's sections. Are they the same length?", "Only one panel has sections that would match exactly."],
      anotherWay: "Panel A's sections are different lengths. Panel B's 3 sections are all the same length, so Panel B shows thirds.",
      feedbackRight: "Yes — equal sections make thirds.",
      stimulusText: ["Panel A: marked into 3 sections of different lengths.", "Panel B: marked into 3 sections, each the same length as the others."],
      choiceText: { A: "Panel A", B: "Panel B" },
    },
    "uf-t1": {
      prompt: "This cargo panel has 4 equal sections and 3 of them are loaded. Each section is one fourth. What fraction of the panel is loaded?",
      simplePrompt: "Each section is 1/4. How much is loaded?",
      hints: ["Each loaded section is one fourth. How many are loaded?", "Count the loaded fourths for the top number."],
      anotherWay: "One fourth, another fourth and another fourth of the panel make 3 fourths, written 3/4.",
      feedbackRight: "Yes! Three sections of size 1/4 make 3/4 of the panel.",
      stimulusText: ["A cargo panel marked into 4 equal sections with 3 sections loaded."],
    },
    "uf-i1": {
      prompt: "On your own: this cargo panel is marked into equal sections and one section is loaded. Which fraction names the loaded section?",
      simplePrompt: "Which fraction names the loaded section?",
      hints: ["Count all the equal sections first."],
      anotherWay: "Count the equal sections for the bottom number and the loaded sections for the top number.",
      feedbackRight: "Yes — you named one equal section on your own.",
      stimulusText: ["A cargo panel marked into 6 equal sections with 1 section loaded."],
    },
  },
  rehearsal: {
    prompt: "Say it with me (practice — not a test): one section of 4 equal sections is one fourth of the panel.",
    modeledLine: "One section of four equal sections is one fourth of the panel.",
  },
  reflect: { prompt: "What helped you most today?", choices: ["Watching the crew mark the panel", "Trying one together", "The hints", "Saying it out loud"] },
};

/** Trains, teen register: rail-logistics capacity planning. Quiet and age-respectful. */
const TRAINS_RAIL_LOGISTICS: TeachingRealization = {
  ...TRAINS_CARGO_PANEL,
  contextId: "trains.rail-logistics",
  registers: ["teen"],
  lexicon: ["rail", "freight", "deck", "capacity", "zone"],
  skin: { wholeNoun: "flatcar deck", partNoun: "loading zone", art: "cargo_panel" },
  lesson: {
    title: "Unit fractions in rail freight planning",
    why: "Rail planners divide one flatcar deck into equal loading zones to balance weight and schedule cargo.",
    byEnd: "You'll identify and name one equal loading zone of a deck as a unit fraction, like 1/4.",
    welcomeCheck: "We'll confirm what equal zones look like first, then name one zone.",
  },
  orient: { prompt: "A rail planner is laying out one flatcar deck. We'll name what one equal loading zone of it is." },
  prerequisiteCheck: {
    prompt: "Quick check before we start: have you worked with a whole split into equal parts? Any answer is fine — it only sets the starting point.",
    choices: ["Yes", "Somewhat", "New to me — show me"],
    brainWhy: "This only sets how much we model first. It isn't scored.",
  },
  explain: {
    title: "One deck, equal loading zones",
    prompt: "Here's the planning rule.",
    chunks: [
      "The flatcar deck is ONE whole. The planner divides that deck into loading zones.",
      "For a fraction, every zone must have equal area — otherwise the shares aren't comparable and the load isn't balanced.",
      "The denominator is how many equal zones the deck has. The numerator is how many zones we're assigning.",
    ],
    vocab: ["whole — the one flatcar deck", "equal zones — same-area sections", "unit fraction — one equal zone, like 1/4"],
  },
  models: {
    "uf-model": { title: "The planner divides the deck", prompt: "Step through the layout. Back and Replay are always available." },
    "uf-guided-2.reteach": { title: "Audit the zone layout", prompt: "A planner audits a layout before cargo is assigned." },
  },
  beats: {
    "uf-b1": {
      narration: "This is one flatcar deck, the whole we'll divide. No zones are marked yet.",
      caption: "One whole deck.",
      why: "Every fraction refers back to one whole.",
      staticEquivalent: "One flatcar deck, not divided.",
    },
    "uf-b2": {
      narration: "The planner divides the deck into 4 equal loading zones — each zone has the same area.",
      caption: "4 equal zones.",
      why: "Equal zones make the shares comparable, which is what lets us name a fraction.",
      staticEquivalent: "The deck divided into 4 equal loading zones.",
    },
    "uf-b3": {
      narration: "One container is assigned to just 1 of the 4 equal zones.",
      caption: "1 zone of 4 is assigned.",
      why: "We're describing one zone out of the four equal zones.",
      staticEquivalent: "The deck in 4 equal zones with 1 zone assigned.",
    },
    "uf-b4": {
      narration: "One of 4 equal zones is one fourth of the deck, written 1/4. The denominator 4 counts equal zones; the numerator 1 counts assigned zones.",
      caption: "1 of 4 equal zones = 1/4",
      why: "The denominator sets the size of each zone; the numerator counts zones.",
      staticEquivalent: "The deck in 4 equal zones, 1 assigned, labeled 1/4.",
    },
    "uf-r1": {
      narration: "Overlay the largest zone on the smallest: the areas don't match. These zones are not equal.",
      caption: "These zones are not equal.",
      why: "Unequal zones mean one zone is not a fourth of the deck.",
      staticEquivalent: "A deck marked into 4 zones of different sizes; the largest and smallest are overlaid.",
    },
    "uf-r2": {
      narration: "The planner redraws the layout as 4 equal zones. Any zone overlaid on another now matches exactly.",
      caption: "Redrawn: 4 equal zones.",
      why: "Only equal zones can be called fourths.",
      staticEquivalent: "The same deck redrawn as 4 equal zones.",
    },
    "uf-r3": {
      narration: "Now 1 of these 4 equal zones is genuinely one fourth of the deck, 1/4.",
      caption: "1 of 4 equal zones = 1/4",
      why: "Equal zones first, then name one zone.",
      staticEquivalent: "The deck in 4 equal zones, 1 assigned, labeled 1/4.",
    },
  },
  items: {
    "uf-g1": {
      prompt: "Work this one with me. The deck has 3 equal zones and 1 is assigned. Which fraction names the assigned zone?",
      simplePrompt: "3 equal zones, 1 assigned. Which fraction?",
      hints: ["Count all the equal zones — that's the denominator.", "1 zone is assigned — that's the numerator."],
      anotherWay: "The deck is 3 equal zones. We're describing 1 of them: numerator 1, denominator 3.",
      feedbackRight: "Correct — 1 of 3 equal zones is 1/3 of the deck.",
      stimulusText: ["A deck in 3 equal zones with 1 zone assigned."],
    },
    "uf-g2": {
      prompt: "A draft layout splits this deck into 4 zones. Is the assigned zone one fourth of the deck?",
      simplePrompt: "Is the assigned zone 1/4?",
      hints: ["Compare the zone areas. Are all 4 the same?", "Fourths require 4 EQUAL zones."],
      anotherWay: "The zones have different areas, so the assigned zone isn't a fourth. Fourths need 4 equal zones.",
      feedbackRight: "Right — unequal zones, so it isn't a fourth.",
      stimulusText: ["A deck split into 4 zones of different sizes, with the smallest zone assigned."],
      choiceText: { yes: "Yes, it's 1/4", no: "No — the zones aren't equal" , "1/3": "No — it's 1/3: 1 part next to 3 parts" },
    },
    "uf-g2-followup": {
      prompt: "Review two draft layouts with me. Which deck is divided into thirds — 3 equal zones?",
      simplePrompt: "Which deck has 3 equal zones?",
      hints: ["Compare the zone sizes on each deck.", "Only one layout has zones that would overlay exactly."],
      anotherWay: "Layout A's zones differ in size. Layout B's 3 zones are equal, so Layout B shows thirds.",
      feedbackRight: "Correct — equal zones make thirds.",
      stimulusText: ["Layout A: 3 zones of different sizes.", "Layout B: 3 zones, each the same area as the others."],
      choiceText: { A: "Layout A", B: "Layout B" },
    },
    "uf-t1": {
      prompt: "The deck has 4 equal zones and 3 are assigned. Each zone is one fourth. What fraction of the deck is assigned?",
      simplePrompt: "Each zone is 1/4. How much is assigned?",
      hints: ["Each assigned zone is one fourth. How many are assigned?", "That count is the numerator."],
      anotherWay: "One fourth plus one fourth plus one fourth of the deck is 3 fourths, written 3/4.",
      feedbackRight: "Correct — three zones of size 1/4 make 3/4 of the deck.",
      stimulusText: ["A deck in 4 equal zones with 3 zones assigned."],
    },
    "uf-i1": {
      prompt: "On your own: this deck is divided into equal zones and one zone is assigned. Which fraction names the assigned zone?",
      simplePrompt: "Which fraction names the assigned zone?",
      hints: ["Count all the equal zones first."],
      anotherWay: "Count equal zones for the denominator and assigned zones for the numerator.",
      feedbackRight: "Correct — you named one equal zone on your own.",
      stimulusText: ["A deck divided into 6 equal zones with 1 zone assigned."],
    },
  },
  rehearsal: {
    prompt: "Rehearse the rule (practice — not scored): one zone of 4 equal zones is one fourth of the deck.",
    modeledLine: "One zone of four equal zones is one fourth of the deck.",
  },
  reflect: { prompt: "What helped most today?", choices: ["Stepping through the layout", "Working one together", "The hints", "Saying the rule"] },
};

/** Oranges: one orange cut into equal segments (circle area model). */
const ORANGES_SECTORS: TeachingRealization = {
  contextId: "oranges.sectors",
  interestSlugs: ["oranges", "fruit"],
  registers: ["early", "child"],
  quiet: true,
  shape: "circle",
  status: "qualified",
  version: 1,
  lexicon: ["orange", "slice", "wedge", "snack"],
  skin: { wholeNoun: "orange", partNoun: "wedge", art: "orange" },
  lesson: {
    title: "Unit fractions with an orange",
    why: "Cutting one orange into equal wedges means everyone at snack time gets a fair share.",
    byEnd: "You'll show and name one equal wedge of an orange, like 1/4.",
    welcomeCheck: "We'll check equal wedges together first, then name one wedge.",
  },
  orient: { prompt: "It's snack time and we have one orange. Let's find out what one equal wedge of it is called." },
  prerequisiteCheck: {
    prompt: "Before we slice: have you seen food cut into equal pieces before? Any answer is fine — it just tells me where to start.",
    choices: ["Yes, I have", "A little", "I'm new — teach me"],
    brainWhy: "This only helps me choose how much to show first. It is not a test.",
  },
  explain: {
    title: "One orange, equal wedges",
    prompt: "Here's the snack-time rule.",
    chunks: [
      "We start with ONE whole orange. That orange is our whole.",
      "To share fairly, we slice it into wedges that are all the same size. Equal wedges.",
      "The bottom number says how many equal wedges the orange has. The top number says how many wedges we're taking.",
    ],
    vocab: ["whole — the one orange", "equal wedges — same-size slices", "unit fraction — one equal wedge, like 1/4"],
  },
  models: {
    "uf-model": { title: "Watch the orange get sliced", prompt: "Watch each step. Use Back or Replay any time." },
    "uf-guided-2.reteach": { title: "Let's stack the wedges", prompt: "Let's stack the wedges on top of each other to compare them." },
  },
  beats: {
    "uf-b1": {
      narration: "Here is one whole orange, seen from the top. It isn't sliced yet — it's one whole.",
      caption: "One whole orange.",
      why: "Every fraction starts from one whole orange.",
      staticEquivalent: "One whole orange seen from the top, not cut.",
    },
    "uf-b2": {
      narration: "I slice the orange through the middle, both ways, into 4 equal wedges. Every wedge is the same size.",
      caption: "4 equal wedges.",
      why: "Equal wedges are fair shares — and they let us name a fraction.",
      staticEquivalent: "The orange cut into 4 equal wedges.",
    },
    "uf-b3": {
      narration: "I lift out just 1 of the 4 equal wedges for my snack.",
      caption: "1 wedge of 4 is taken.",
      why: "We're looking at one wedge out of the four equal wedges.",
      staticEquivalent: "The orange in 4 equal wedges with 1 wedge highlighted.",
    },
    "uf-b4": {
      narration: "One wedge out of 4 equal wedges is one fourth of the orange. We write 1/4: the 4 counts the equal wedges, the 1 counts the wedge I took.",
      caption: "1 of 4 equal wedges = 1/4",
      why: "The bottom number names the size of each wedge; the top number counts wedges.",
      staticEquivalent: "The orange in 4 equal wedges, 1 highlighted, labeled 1/4.",
    },
    "uf-r1": {
      narration: "Let's stack the biggest wedge on the smallest wedge. The big one sticks out all around — these wedges are not equal.",
      caption: "These wedges are not equal.",
      why: "If the wedges are different sizes, one wedge is not a fourth of the orange.",
      staticEquivalent: "An orange cut into 4 wedges of different sizes; the biggest and smallest are stacked.",
    },
    "uf-r2": {
      narration: "I start again and slice a fresh orange into 4 equal wedges. Stack any two and they match exactly.",
      caption: "Re-sliced: 4 equal wedges.",
      why: "Only equal wedges can be named as fourths.",
      staticEquivalent: "An orange re-sliced into 4 equal wedges.",
    },
    "uf-r3": {
      narration: "Now 1 of these 4 equal wedges really is one fourth of the orange, 1/4.",
      caption: "1 of 4 equal wedges = 1/4",
      why: "Equal wedges first, then we name one wedge.",
      staticEquivalent: "The orange in 4 equal wedges, 1 highlighted, labeled 1/4.",
    },
  },
  items: {
    "uf-g1": {
      prompt: "Your turn, with me. This orange is sliced into 3 equal wedges and 1 wedge is highlighted. Which fraction names that wedge?",
      simplePrompt: "3 equal wedges, 1 highlighted. Which fraction?",
      hints: ["Count all the equal wedges. That number goes on the bottom.", "1 wedge is highlighted. That number goes on top."],
      anotherWay: "The orange has 3 equal wedges. We took 1 of them: 1 on top, 3 on the bottom.",
      feedbackRight: "Yes! 1 of 3 equal wedges is 1/3 of the orange.",
      stimulusText: ["An orange sliced into 3 equal wedges with 1 wedge highlighted."],
    },
    "uf-g2": {
      prompt: "My friend sliced this orange into 4 wedges. Is the highlighted wedge one fourth of the orange?",
      simplePrompt: "Is the highlighted wedge 1/4?",
      hints: ["Look at the wedge sizes. Are all 4 the same?", "Fourths of an orange must be 4 EQUAL wedges."],
      anotherWay: "The wedges are different sizes, so the highlighted wedge is not a fourth. Fourths need 4 equal wedges.",
      feedbackRight: "Right — the wedges aren't equal, so it isn't a fourth.",
      stimulusText: ["An orange sliced into 4 wedges of different sizes, with the smallest wedge highlighted."],
      choiceText: { yes: "Yes, it's 1/4", no: "No — the wedges aren't equal" , "1/3": "No — it's 1/3: 1 part next to 3 parts" },
    },
    "uf-g2-followup": {
      prompt: "Let's try a new snack together. Which orange is sliced into thirds — 3 equal wedges?",
      simplePrompt: "Which orange has 3 equal wedges?",
      hints: ["Compare the wedges in each orange. Are they the same size?", "Only one orange has wedges that would stack exactly."],
      anotherWay: "Orange A's wedges are different sizes. Orange B's 3 wedges are all the same size, so Orange B shows thirds.",
      feedbackRight: "Yes — equal wedges make thirds.",
      stimulusText: ["Orange A: sliced into 3 wedges of different sizes.", "Orange B: sliced into 3 wedges, each the same size as the others."],
      choiceText: { A: "Orange A", B: "Orange B" },
    },
    "uf-t1": {
      prompt: "This orange has 4 equal wedges and 3 of them are highlighted. Each wedge is one fourth. What fraction of the orange is highlighted?",
      simplePrompt: "Each wedge is 1/4. How much is highlighted?",
      hints: ["Each highlighted wedge is one fourth. How many are highlighted?", "Count the highlighted fourths for the top number."],
      anotherWay: "One fourth, another fourth and another fourth of the orange make 3 fourths, written 3/4.",
      feedbackRight: "Yes! Three wedges of size 1/4 make 3/4 of the orange.",
      stimulusText: ["An orange sliced into 4 equal wedges with 3 wedges highlighted."],
    },
    "uf-i1": {
      prompt: "On your own: this orange is sliced into equal wedges and one wedge is highlighted. Which fraction names that wedge?",
      simplePrompt: "Which fraction names the highlighted wedge?",
      hints: ["Count all the equal wedges first."],
      anotherWay: "Count the equal wedges for the bottom number and the highlighted wedges for the top number.",
      feedbackRight: "Yes — you named one equal wedge on your own.",
      stimulusText: ["An orange sliced into 6 equal wedges with 1 wedge highlighted."],
    },
  },
  rehearsal: {
    prompt: "Say it with me (practice — not a test): one wedge of 4 equal wedges is one fourth of the orange.",
    modeledLine: "One wedge of four equal wedges is one fourth of the orange.",
  },
  reflect: { prompt: "What helped you most today?", choices: ["Watching the orange get sliced", "Trying one together", "The hints", "Saying it out loud"] },
};

/** Apples: one round apple tart cut into equal slices (circle area model). */
const APPLES_TART: TeachingRealization = {
  ...ORANGES_SECTORS,
  contextId: "apples.tart",
  interestSlugs: ["apples"],
  lexicon: ["apple", "tart", "slice", "bake"],
  skin: { wholeNoun: "apple tart", partNoun: "slice", art: "apple" },
  lesson: {
    title: "Unit fractions with an apple tart",
    why: "Bakers cut one round apple tart into equal slices so every plate gets the same amount.",
    byEnd: "You'll show and name one equal slice of an apple tart, like 1/4.",
    welcomeCheck: "We'll check equal slices together first, then name one slice.",
  },
  orient: { prompt: "We baked one round apple tart. Let's find out what one equal slice of it is called." },
  prerequisiteCheck: {
    prompt: "Before we cut: have you seen something round cut into equal slices before? Any answer is fine — it just tells me where to start.",
    choices: ["Yes, I have", "A little", "I'm new — teach me"],
    brainWhy: "This only helps me choose how much to show first. It is not a test.",
  },
  explain: {
    title: "One tart, equal slices",
    prompt: "Here's the baker's rule.",
    chunks: [
      "We start with ONE whole apple tart. The tart is our whole.",
      "The baker cuts slices that are all the same size, so every plate is fair. Equal slices.",
      "The bottom number says how many equal slices the tart has. The top number says how many slices we serve.",
    ],
    vocab: ["whole — the one apple tart", "equal slices — same-size pieces", "unit fraction — one equal slice, like 1/4"],
  },
  models: {
    "uf-model": { title: "Watch the baker cut the tart", prompt: "Watch each step. Use Back or Replay any time." },
    "uf-guided-2.reteach": { title: "Let's lay the slices on a plate", prompt: "Let's lay one slice on top of another to compare them." },
  },
  beats: {
    "uf-b1": {
      narration: "Here is one whole apple tart, fresh from the oven. It isn't cut yet — it's one whole.",
      caption: "One whole apple tart.",
      why: "Every fraction starts from one whole tart.",
      staticEquivalent: "One round apple tart, not cut.",
    },
    "uf-b2": {
      narration: "The baker cuts the tart through the center into 4 equal slices. Every slice is the same size.",
      caption: "4 equal slices.",
      why: "Equal slices are fair plates — and they let us name a fraction.",
      staticEquivalent: "The apple tart cut into 4 equal slices.",
    },
    "uf-b3": {
      narration: "We serve just 1 of the 4 equal slices onto a plate.",
      caption: "1 slice of 4 is served.",
      why: "We're looking at one slice out of the four equal slices.",
      staticEquivalent: "The apple tart in 4 equal slices with 1 slice highlighted.",
    },
    "uf-b4": {
      narration: "One slice out of 4 equal slices is one fourth of the tart. We write 1/4: the 4 counts the equal slices, the 1 counts the slice we served.",
      caption: "1 of 4 equal slices = 1/4",
      why: "The bottom number names the size of each slice; the top number counts slices.",
      staticEquivalent: "The apple tart in 4 equal slices, 1 highlighted, labeled 1/4.",
    },
    "uf-r1": {
      narration: "Let's lay the biggest slice on top of the smallest slice. The big one hangs over the edge — these slices are not equal.",
      caption: "These slices are not equal.",
      why: "If the slices are different sizes, one slice is not a fourth of the tart.",
      staticEquivalent: "An apple tart cut into 4 slices of different sizes; the biggest and smallest are compared.",
    },
    "uf-r2": {
      narration: "The baker cuts a new tart into 4 equal slices. Lay any slice on another and they match exactly.",
      caption: "Re-cut: 4 equal slices.",
      why: "Only equal slices can be named as fourths.",
      staticEquivalent: "An apple tart cut into 4 equal slices.",
    },
    "uf-r3": {
      narration: "Now 1 of these 4 equal slices really is one fourth of the tart, 1/4.",
      caption: "1 of 4 equal slices = 1/4",
      why: "Equal slices first, then we name one slice.",
      staticEquivalent: "The apple tart in 4 equal slices, 1 highlighted, labeled 1/4.",
    },
  },
  items: {
    "uf-g1": {
      prompt: "Your turn, with me. This tart is cut into 3 equal slices and 1 slice is highlighted. Which fraction names that slice?",
      simplePrompt: "3 equal slices, 1 highlighted. Which fraction?",
      hints: ["Count all the equal slices. That number goes on the bottom.", "1 slice is highlighted. That number goes on top."],
      anotherWay: "The tart has 3 equal slices. We served 1 of them: 1 on top, 3 on the bottom.",
      feedbackRight: "Yes! 1 of 3 equal slices is 1/3 of the tart.",
      stimulusText: ["An apple tart cut into 3 equal slices with 1 slice highlighted."],
    },
    "uf-g2": {
      prompt: "A helper cut this tart into 4 slices. Is the highlighted slice one fourth of the tart?",
      simplePrompt: "Is the highlighted slice 1/4?",
      hints: ["Look at the slice sizes. Are all 4 the same?", "Fourths of a tart must be 4 EQUAL slices."],
      anotherWay: "The slices are different sizes, so the highlighted slice is not a fourth. Fourths need 4 equal slices.",
      feedbackRight: "Right — the slices aren't equal, so it isn't a fourth.",
      stimulusText: ["An apple tart cut into 4 slices of different sizes, with the smallest slice highlighted."],
      choiceText: { yes: "Yes, it's 1/4", no: "No — the slices aren't equal" , "1/3": "No — it's 1/3: 1 part next to 3 parts" },
    },
    "uf-g2-followup": {
      prompt: "Let's check two new tarts together. Which tart is cut into thirds — 3 equal slices?",
      simplePrompt: "Which tart has 3 equal slices?",
      hints: ["Compare the slices in each tart. Are they the same size?", "Only one tart has slices that would match exactly."],
      anotherWay: "Tart A's slices are different sizes. Tart B's 3 slices are all the same size, so Tart B shows thirds.",
      feedbackRight: "Yes — equal slices make thirds.",
      stimulusText: ["Tart A: cut into 3 slices of different sizes.", "Tart B: cut into 3 slices, each the same size as the others."],
      choiceText: { A: "Tart A", B: "Tart B" },
    },
    "uf-t1": {
      prompt: "This tart has 4 equal slices and 3 of them are highlighted. Each slice is one fourth. What fraction of the tart is highlighted?",
      simplePrompt: "Each slice is 1/4. How much is highlighted?",
      hints: ["Each highlighted slice is one fourth. How many are highlighted?", "Count the highlighted fourths for the top number."],
      anotherWay: "One fourth, another fourth and another fourth of the tart make 3 fourths, written 3/4.",
      feedbackRight: "Yes! Three slices of size 1/4 make 3/4 of the tart.",
      stimulusText: ["An apple tart cut into 4 equal slices with 3 slices highlighted."],
    },
    "uf-i1": {
      prompt: "On your own: this tart is cut into equal slices and one slice is highlighted. Which fraction names that slice?",
      simplePrompt: "Which fraction names the highlighted slice?",
      hints: ["Count all the equal slices first."],
      anotherWay: "Count the equal slices for the bottom number and the highlighted slices for the top number.",
      feedbackRight: "Yes — you named one equal slice on your own.",
      stimulusText: ["An apple tart cut into 6 equal slices with 1 slice highlighted."],
    },
  },
  rehearsal: {
    prompt: "Say it with me (practice — not a test): one slice of 4 equal slices is one fourth of the tart.",
    modeledLine: "One slice of four equal slices is one fourth of the tart.",
  },
  reflect: { prompt: "What helped you most today?", choices: ["Watching the tart get cut", "Trying one together", "The hints", "Saying it out loud"] },
};

export const NOVA_UNIT_FRACTIONS_REALIZATIONS: readonly TeachingRealization[] = [
  NEUTRAL_BAR,
  TRAINS_CARGO_PANEL,
  TRAINS_RAIL_LOGISTICS,
  ORANGES_SECTORS,
  APPLES_TART,
];
