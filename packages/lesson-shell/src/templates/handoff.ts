/**
 * Learner Stage handoff lessons — the 14 authored lesson scripts from
 * `design_handoff_learner_stage/designs/AivoLessonShell.dc.html`
 * (`LESSONS()`), ported as data with the child-facing copy preserved
 * verbatim (it is design-approved language — do not reword casually).
 *
 * Structural mapping (design dialect → repo schema):
 *   - the shared check-in / reflect / exit steps become `checkin` /
 *     `reflect` / `exit` steps; the exit confidence chips are the design's
 *     😌 / 🙂 / 🌟 set on every lesson;
 *   - design steps marked "any answer counts" (`any: true`) become
 *     `checkin` steps at their designed stage — visually incapable of
 *     being wrong;
 *   - the one-line `v:` visuals render through the `scene` visual;
 *   - show-stage checks carry `isCheck` + `noHintPenalty` (the ladder is
 *     free there, and the badge says so);
 *   - Vigor's frog jumps use the `move` kind (`moves: 3`) — learner-paced,
 *     no timer, no failure state;
 *   - Cadence's beat echo keeps its per-pick `tones` (SPECS §4 pads).
 */
import { getSeedScene } from "@aivo/content-pack/scenes";
import type { LessonTemplate, Step } from "../types.js";
import { generateTeachingSegment } from "../teaching-generators.js";

const CHECKIN: Step = {
  id: "hs-checkin", stage: "ready", kind: "checkin",
  prompt: "Quick check-in: how’s your energy right now?",
  choices: [{ t: "Ready", e: "⚡" }, { t: "Okay", e: "🙂" }, { t: "Slow start", e: "😴" }],
  hints: [],
};

const EXIT: Step = {
  id: "hs-exit", stage: "reflect", kind: "exit",
  prompt: "Last thing: how does this feel now?",
  choices: [{ t: "Still shaky", e: "😌" }, { t: "Getting it", e: "🙂" }, { t: "I own this", e: "🌟" }],
  hints: [],
};

function welcome(): Step {
  return { id: "hs0", stage: "ready", kind: "welcome", prompt: "", hints: [] };
}

function reflect(prompt: string, options: string[]): Step {
  return {
    id: "hs-reflect", stage: "reflect", kind: "reflect",
    prompt,
    choices: options.map((t) => ({ t })),
    hints: [],
  };
}

interface HandoffLessonInput {
  tutorSlug: LessonTemplate["tutorSlug"];
  topic: string;
  skillCode: string;
  /** BX01: skill-graph ids this lesson gives evidence for (first = primary). */
  graphSkillIds: string[];
  objective: string;
  why: string;
  already: string[];
  byEnd: string;
  nextUp: string;
  steps: Step[];
}

function handoffTemplate(input: HandoffLessonInput): LessonTemplate {
  const steps = [welcome(), ...input.steps].map((s, i) => ({ ...s, id: `hs${i}-${input.tutorSlug}` }));
  return {
    id: `${input.tutorSlug}.stage-handoff.v1`,
    tutorSlug: input.tutorSlug,
    version: 1,
    skillCode: input.skillCode,
    graphSkillIds: input.graphSkillIds,
    difficultyBand: "on_grade",
    // Every Stage handoff is early-elementary intro content (Make 5, blend
    // "sun", sink-or-float…), whatever grade the learner is enrolled in.
    gradeBand: "K-2",
    lesson: {
      title: input.topic,
      objective: input.objective,
      why: input.why,
      already: input.already,
      byEnd: input.byEnd,
      skillCode: input.skillCode,
      steps,
      nextUp: input.nextUp,
      homeworkTie: null,
    },
  };
}

export const HANDOFF_TEMPLATES: LessonTemplate[] = [
  handoffTemplate({
    tutorSlug: "nova", topic: "Make 5", skillCode: "K.OA.A.5 — Make 5",
    graphSkillIds: ["ccss-math.K.OA.A.5", "prek.math.notice-quantity"],
    objective: "Compose 5 from two parts by counting on.",
    why: "Number bonds to 5 are the first stepping stone to all addition.",
    already: ["Counting to 5", "Pointing at things one by one"],
    byEnd: "You’ll make 5 from two smaller numbers, three different ways.",
    nextUp: "Make 10",
    steps: [
      CHECKIN,
      {
        id: "s", stage: "learn", kind: "teach", title: "5 is a little team",
        prompt: "3 and 2 make 5. Watch the frame fill: three dots come home, then two more.",
        chunks: ["3 and 2 make 5.", "Watch the frame fill: three dots come home, then two more."],
        visual: { type: "scene", emoji: "●●●○○ → ●●●●●", caption: "5 is a little team" },
        teaching: generateTeachingSegment({
          kind: "count_bond",
          total: 5,
          left: 4,
          right: 1,
          scored: { total: 5, left: 4, right: 1 },
        }, { segmentId: "nova.stage-handoff.v1#hs2-nova/auto" }) ?? undefined,
        hints: [],
      },
      {
        id: "s", stage: "guided", kind: "guided",
        prompt: "Let’s try one together: 4 + 1 = ?",
        simplePrompt: "4 + 1 = ?",
        choices: [{ t: "4" }, { t: "5", correct: true }, { t: "6" }],
        reduced: [0, 1],
        hints: ["Start at 4 and hop one: fiiive."], masteryDelta: 10,
      },
      {
        id: "s", stage: "practice", kind: "mcq",
        prompt: "Your turn: 2 + 3 = ?",
        simplePrompt: "2 + 3 = ?",
        choices: [{ t: "4" }, { t: "5", correct: true }, { t: "6" }],
        reduced: [0, 1],
        hints: ["Start at the bigger number and count on."], masteryDelta: 10,
      },
      {
        // The hero Stage scene (SPECS §2) played inside the lesson: the
        // Stage renders the vetted SceneSpec seed; correctness is the
        // scene's own deterministic answer rule.
        id: "s", stage: "practice", kind: "manipulate",
        prompt: "3 astronauts are on the Moon. 2 more just landed. How many astronauts go in the cargo bay?",
        simplePrompt: "3 astronauts. 2 more land. How many?",
        scene: getSeedScene("add-within-5-space-01")!,
        hints: [], masteryDelta: 10,
      },
      {
        id: "s", stage: "practice", kind: "order",
        prompt: "Count on: tap the numbers from 1 to 5.",
        simplePrompt: "Tap 1, 2, 3, 4, 5.",
        items: [{ t: "3" }, { t: "1" }, { t: "5" }, { t: "2" }, { t: "4" }],
        answer: [1,  3,  0,  4,  2],
        hints: ["Which number comes first when you count?", "1, 2, 3, 4, 5."],
        feedbackRight: "1, 2, 3, 4, 5. Counting on gets you to 5!",
        masteryDelta: 10,
      },
      {
        id: "s", stage: "show", kind: "mcq",
        prompt: "Show what you know: 1 + 4 = ?",
        simplePrompt: "1 + 4 = ?",
        choices: [{ t: "5", correct: true }, { t: "6" }, { t: "3" }],
        reduced: [0, 1],
        hints: ["Count on from 4: five."], masteryDelta: 12, isCheck: true, noHintPenalty: true,
      },
      reflect("What helped your brain most?", ["Counting on", "Seeing the frame", "Trying again"]),
      EXIT,
    ],
  }),
  handoffTemplate({
    tutorSlug: "sage", topic: "The word sun", skillCode: "RF.K.2 — Blend sounds: sun",
    graphSkillIds: ["ccss-ela.K.RF.2", "prek.ela.listen-respond"],
    objective: "Blend three sounds into a word and hear rhymes on -un.",
    why: "Blending sounds is the doorway into reading whole words.",
    already: ["Saying letter sounds", "Listening for first sounds"],
    byEnd: "You’ll build the word sun sound by sound — and rhyme it.",
    nextUp: "More -un family words",
    steps: [
      CHECKIN,
      {
        id: "s", stage: "learn", kind: "teach", title: "Three sounds hold hands",
        prompt: "sss… uuu… nnn. Blend them together and you get a whole word: sun.",
        chunks: ["sss… uuu… nnn.", "Blend them together and you get a whole word: sun."],
        visual: { type: "scene", emoji: "s · u · n → sun", caption: "Three sounds hold hands" },
        hints: [],
      },
      {
        id: "s", stage: "guided", kind: "guided",
        prompt: "Which word STARTS like sun?",
        simplePrompt: "Which starts with sss?",
        choices: [{ t: "sock", correct: true }, { t: "cat" }, { t: "moon" }],
        reduced: [0, 1],
        hints: ["Stretch the first sound: sss-ock."], masteryDelta: 10,
      },
      {
        id: "s", stage: "practice", kind: "order",
        prompt: "Build the word — tap the sounds in order.",
        simplePrompt: "Tap s, then u, then n.",
        items: [{ t: "s" }, { t: "u" }, { t: "n" }],
        answer: [0, 1, 2],
        hints: ["Say it slowly: sss… uuu… nnn. First sound first."], masteryDelta: 10,
      },
      {
        id: "s", stage: "practice", kind: "order",
        prompt: "Now a rhyme: build bun. Tap the sounds in order.",
        simplePrompt: "Tap b, then u, then n.",
        items: [{ t: "u" }, { t: "n" }, { t: "b" }],
        answer: [2,  0,  1],
        hints: ["Say it slowly: b… u… n.", "First sound first: b."],
        feedbackRight: "b-u-n, bun! It rhymes with sun.",
        masteryDelta: 10,
      },
      {
        id: "s", stage: "show", kind: "mcq",
        prompt: "Which word RHYMES with sun?",
        simplePrompt: "What rhymes with sun?",
        choices: [{ t: "bun", correct: true }, { t: "hat" }, { t: "fish" }],
        reduced: [0, 1],
        hints: ["Rhymes share their ending: -un."], masteryDelta: 12, isCheck: true, noHintPenalty: true,
      },
      reflect("Which trick is yours now?", ["Stretching sounds", "Building words", "Rhyming"]),
      EXIT,
    ],
  }),
  handoffTemplate({
    tutorSlug: "spark", topic: "Sink or float", skillCode: "K-PS2 — Sink or float",
    graphSkillIds: ["ngss.K-PS2-1", "prek.science.observe"],
    objective: "Predict and explain sinking and floating by weight-for-size.",
    why: "Predicting first is how scientists think — and predictions are never wrong.",
    already: ["Playing with things in water", "Guessing what happens next"],
    byEnd: "You’ll predict sink or float — and say why, like a scientist.",
    nextUp: "Testing predictions with real water",
    steps: [
      CHECKIN,
      {
        id: "s", stage: "learn", kind: "teach", title: "Scientists guess first",
        prompt: "Heavy-for-its-size sinks. Light-for-its-size floats. A guess is called a prediction — and a prediction can never be wrong.",
        chunks: ["Heavy-for-its-size sinks.", "Light-for-its-size floats.", "A guess is called a prediction — and a prediction can never be wrong."],
        visual: { type: "scene", emoji: "🪨 ↓ · 🪶 ↑", caption: "Scientists guess first" },
        hints: [],
      },
      {
        id: "s", stage: "guided", kind: "guided",
        prompt: "Predict together: the rock will…",
        simplePrompt: "The rock: sink or float?",
        choices: [{ t: "Sink to the bottom", correct: true }, { t: "Float on top" }, { t: "Float low in the water" }],
        hints: ["Feel its weight in your mind."], masteryDelta: 10,
      },
      {
        id: "s", stage: "practice", kind: "mcq",
        prompt: "The feather will…",
        choices: [{ t: "Float on top", correct: true }, { t: "Float low in the water" }, { t: "Sink to the bottom" }],
        hints: ["Light as air…"], masteryDelta: 10,
      },
      {
        id: "s", stage: "practice", kind: "order",
        prompt: "Test like a scientist: tap the steps in order.",
        simplePrompt: "Scientist steps, in order.",
        items: [{ t: "Test it in water" }, { t: "Predict: sink or float?" }, { t: "Say what you saw" }],
        answer: [1,  0,  2],
        hints: ["Guess before you test.", "Predict, test, then say what you saw."],
        feedbackRight: "Predict, test, tell. Just like a real scientist.",
        masteryDelta: 10,
      },
      {
        id: "s", stage: "practice", kind: "order",
        prompt: "The rock test: tap what happens in order.",
        simplePrompt: "Rock test, in order.",
        items: [{ t: "The rock drops to the bottom" }, { t: "Hold the rock over the water" }, { t: "Let go of the rock" }],
        answer: [1,  2,  0],
        hints: ["What do you do before you let go?", "Hold it, let go, then watch it drop."],
        feedbackRight: "Hold, let go, splash, down it goes!",
        masteryDelta: 10,
      },
      {
        id: "s", stage: "show", kind: "mcq",
        prompt: "A key sinks because it is…",
        simplePrompt: "Why does a key sink?",
        choices: [{ t: "Heavy for its size", correct: true }, { t: "Big" }, { t: "Shiny" }],
        reduced: [0, 1],
        hints: ["Size isn’t the secret — density is."], masteryDelta: 12, isCheck: true, noHintPenalty: true,
      },
      reflect("What did the water teach you?", ["Predicting is safe", "Heavy-for-size sinks", "Testing beats guessing"]),
      EXIT,
    ],
  }),
  handoffTemplate({
    tutorSlug: "chrono", topic: "Writing through time", skillCode: "SS1 — Change over time: writing",
    graphSkillIds: ["c3.k2.D2.His.1", "prek.social-studies.community-role"],
    objective: "Order writing technologies from oldest to newest on a timeline.",
    why: "Timelines are how historians keep the past in order.",
    already: ["Knowing some things are old and some are new"],
    byEnd: "You’ll read a timeline the way historians do — oldest first.",
    nextUp: "Then and now: home life",
    steps: [
      CHECKIN,
      {
        id: "s", stage: "learn", kind: "teach", title: "People always wrote",
        prompt: "First on stone, then on scrolls, now on screens. The timeline runs oldest to newest.",
        chunks: ["First on stone, then on scrolls, now on screens.", "The timeline runs oldest to newest."],
        visual: { type: "scene", emoji: "🗿 → 📜 → 💻", caption: "People always wrote" },
        hints: [],
      },
      {
        id: "s", stage: "guided", kind: "order",
        prompt: "Tap them oldest first.",
        simplePrompt: "Oldest first: stone, scroll, screen.",
        items: [{ t: "stone", e: "🗿" }, { t: "scroll", e: "📜" }, { t: "screen", e: "💻" }],
        answer: [0, 1, 2],
        hints: ["Long ago comes first. What did people write on before paper?"], masteryDelta: 10,
      },
      {
        id: "s", stage: "practice", kind: "mcq",
        prompt: "Which came BEFORE paper scrolls?",
        simplePrompt: "What came before paper?",
        choices: [{ t: "Stone carving", correct: true }, { t: "Screens" }, { t: "Phones" }],
        reduced: [0, 1],
        hints: ["What can’t tear, burn, or run out of battery?"], masteryDelta: 10,
      },
      {
        id: "s", stage: "show", kind: "mcq",
        prompt: "Timelines run…",
        choices: [{ t: "Oldest to newest", correct: true }, { t: "Backwards" }, { t: "In circles" }],
        reduced: [0, 1],
        hints: ["Time only walks one way."], masteryDelta: 12, isCheck: true, noHintPenalty: true,
      },
      reflect("Best part of time travel?", ["The order", "The stories", "What comes next"]),
      EXIT,
    ],
  }),
  handoffTemplate({
    tutorSlug: "pixel", topic: "Robo’s plan", skillCode: "CS1 — Sequencing: Robo’s plan",
    graphSkillIds: ["csta.1A.AP.8", "prek.coding.sequence"],
    objective: "Build and debug a step-by-step plan a robot can follow.",
    why: "Programs are just plans in order — and bugs are fixable plan problems.",
    already: ["Following steps in order", "Giving directions"],
    byEnd: "You’ll build Robo a plan — and know what a bug really is.",
    nextUp: "Loops: repeat ×3",
    steps: [
      CHECKIN,
      {
        id: "s", stage: "learn", kind: "teach", title: "Robots follow plans",
        prompt: "A program is steps in order. Robo does exactly what your plan says — nothing more, nothing less.",
        chunks: ["A program is steps in order.", "Robo does exactly what your plan says — nothing more, nothing less."],
        visual: { type: "scene", emoji: "⬆️ ➡️ ➡️ = a plan", caption: "Robots follow plans" },
        hints: [],
      },
      {
        id: "s", stage: "guided", kind: "order",
        prompt: "Get Robo to the star — tap the plan in order.",
        simplePrompt: "Tap: up, right, arrive.",
        items: [{ t: "up", e: "⬆️" }, { t: "right", e: "➡️" }, { t: "arrive", e: "⭐" }],
        answer: [0, 1, 2],
        hints: ["Robo needs to go up before it can go across."], masteryDelta: 10,
        runLine: "Robo: up… right… ⭐ arrived!",
      },
      {
        id: "s", stage: "practice", kind: "mcq",
        prompt: "Robo repeats step-step-step. Which block shortens that?",
        simplePrompt: "Which block repeats steps?",
        choices: [{ t: "repeat ×3", correct: true }, { t: "turn" }, { t: "wait" }],
        reduced: [0, 1],
        hints: ["One block that says “do it again.”"], masteryDelta: 10,
      },
      {
        id: "s", stage: "show", kind: "mcq",
        prompt: "A bug means…",
        choices: [{ t: "The plan has a wrong step", correct: true }, { t: "Robo is broken" }, { t: "You failed" }],
        reduced: [0, 1],
        hints: ["Robo always obeys — check the plan."], masteryDelta: 12, isCheck: true, noHintPenalty: true,
      },
      reflect("What clicked today?", ["Order matters", "Loops save work", "Bugs are fixable"]),
      EXIT,
    ],
  }),
  handoffTemplate({
    tutorSlug: "echo", topic: "The sss sound", skillCode: "SLP-/s/ — The sss sound",
    graphSkillIds: ["asha.early.artic.initial", "prek.speech.take-turn"],
    objective: "Shape and practice the /s/ sound in isolation and in “sun.”",
    why: "Feeling where a sound lives in your mouth makes it yours.",
    already: ["Making lots of sounds", "Listening to words"],
    byEnd: "You’ll say sss on purpose — alone, then inside a word.",
    nextUp: "sss at the start of more words",
    steps: [
      CHECKIN,
      {
        id: "s", stage: "learn", kind: "teach", title: "Meet sss",
        prompt: "Smile, teeth close together, blow soft air. Like a sneaky snake: sss. I always say it first — you never go alone.",
        chunks: ["Smile, teeth close together, blow soft air.", "Like a sneaky snake: sss.", "I always say it first — you never go alone."],
        visual: { type: "scene", emoji: "s… s… s…", caption: "Meet sss" },
        hints: [],
      },
      {
        id: "s", stage: "guided", kind: "speak",
        prompt: "Listen, then say it with me: sss.",
        simplePrompt: "Say: sss.",
        micSeed: "sss", micLabel: "My turn",
        hints: [], masteryDelta: 10,
      },
      {
        id: "s", stage: "practice", kind: "speak",
        prompt: "Now the whole word, nice and slow: sun.",
        micSeed: "sun", micLabel: "My turn",
        hints: [], masteryDelta: 10,
      },
      {
        id: "s", stage: "show", kind: "mcq",
        prompt: "Which picture starts with sss?",
        choices: [{ t: "sock", e: "🧦", correct: true }, { t: "moon", e: "🌙" }, { t: "cat", e: "🐱" }],
        reduced: [0, 1],
        hints: ["Stretch each first sound out loud."], masteryDelta: 12, isCheck: true, noHintPenalty: true,
      },
      reflect("How did your mouth feel?", ["Found the spot", "Getting closer", "Want more tries"]),
      EXIT,
    ],
  }),
  handoffTemplate({
    tutorSlug: "harmony", topic: "Inside weather", skillCode: "SEL1 — Inside weather",
    graphSkillIds: ["casel.k2.self_awareness.feelings", "prek.sel.name-feeling"],
    objective: "Name feelings as passing weather and practice one calming tool.",
    why: "Naming a feeling is how you open the door for it to move along.",
    already: ["Having feelings — everyone does", "Noticing your body"],
    byEnd: "You’ll name your inside weather and take one belly breath on purpose.",
    nextUp: "Tools for stormy days",
    steps: [
      {
        id: "s", stage: "ready", kind: "checkin",
        prompt: "What’s your weather inside right now? Every answer is a right answer.",
        choices: [{ t: "Sunny", e: "☀️" }, { t: "Breezy", e: "🍃" }, { t: "Stormy", e: "⛈️" }, { t: "Foggy", e: "🌫️" }],
        hints: [],
      },
      {
        id: "s", stage: "learn", kind: "teach", title: "All weather passes",
        prompt: "Feelings are like weather — they visit, and then they move along. Naming a feeling is how you open the door for it to move.",
        chunks: ["Feelings are like weather — they visit, and then they move along.", "Naming a feeling is how you open the door for it to move."],
        visual: { type: "scene", emoji: "⛈️ → 🌤️", caption: "All weather passes" },
        hints: [],
      },
      {
        id: "s", stage: "guided", kind: "checkin",
        prompt: "Try one slow belly breath with me… what did your shoulders do?",
        choices: [{ t: "Dropped a little" }, { t: "Stayed up" }, { t: "Not sure" }],
        hints: [],
      },
      {
        id: "s", stage: "practice", kind: "mcq",
        prompt: "A storm feeling shows up before a test. What helps FIRST?",
        simplePrompt: "A storm feeling comes. What helps first?",
        choices: [{ t: "Name it", correct: true }, { t: "Hide it" }, { t: "Rush through" }],
        reduced: [0, 1],
        hints: ["You can’t calm what you haven’t named."], masteryDelta: 10,
      },
      {
        id: "s", stage: "show", kind: "mcq",
        prompt: "Show what you know: in this room, all feelings are…",
        simplePrompt: "Here, all feelings are…",
        choices: [{ t: "Welcome here", correct: true }, { t: "Wrong" }, { t: "For hiding" }],
        reduced: [0, 1],
        hints: ["It’s the promise on the door: all feelings are welcome here."],
        masteryDelta: 12, isCheck: true, noHintPenalty: true,
      },
      reflect("Which tool goes in your pocket today?", ["Belly breath", "Naming it", "Asking for help"]),
      EXIT,
    ],
  }),
  handoffTemplate({
    tutorSlug: "atlas", topic: "Animal addresses", skillCode: "GEO1 — Animal addresses",
    graphSkillIds: ["ncge.k2.S1.1", "prek.geography.place"],
    objective: "Match animals to the habitats their bodies are built for.",
    why: "Homes and bodies always match — that’s how the whole planet fits together.",
    already: ["Knowing some animals", "Hot places and cold places"],
    byEnd: "You’ll match three travelers to their home lands — and say why.",
    nextUp: "Land or water?",
    steps: [
      CHECKIN,
      {
        id: "s", stage: "learn", kind: "teach", title: "Every animal has an address",
        prompt: "Ice, rainforest, desert — a home always matches the body that lives there.",
        chunks: ["Ice, rainforest, desert.", "A home always matches the body that lives there."],
        visual: { type: "scene", emoji: "🐧🧊 · 🦜🌴 · 🐪🏜️", caption: "Every animal has an address" },
        hints: [],
      },
      {
        id: "s", stage: "guided", kind: "guided",
        prompt: "Where does the penguin belong?",
        simplePrompt: "Penguin: ice or desert?",
        choices: [{ t: "Icy south", correct: true }, { t: "Desert" }, { t: "Rainforest" }],
        reduced: [0, 1],
        hints: ["Thick feathers love the cold."], masteryDelta: 10,
      },
      {
        id: "s", stage: "practice", kind: "mcq",
        prompt: "And the camel?",
        simplePrompt: "Camel: desert or ice?",
        choices: [{ t: "Desert", correct: true }, { t: "Ice" }, { t: "Coral reef" }],
        reduced: [0, 1],
        hints: ["Built to carry its own water."], masteryDelta: 10,
      },
      {
        id: "s", stage: "show", kind: "mcq",
        prompt: "Why do parrots live in rainforests?",
        choices: [{ t: "Food and shelter fit their body", correct: true }, { t: "They like green" }, { t: "No reason" }],
        reduced: [0, 1],
        hints: ["Match the body to the place."], masteryDelta: 12, isCheck: true, noHintPenalty: true,
      },
      reflect("Where would YOU explore first?", ["The ice", "The rainforest", "The desert"]),
      EXIT,
    ],
  }),
  handoffTemplate({
    tutorSlug: "cadence", topic: "Echo the beat", skillCode: "MU1 — Echo the beat",
    graphSkillIds: ["ncas.music.k2.perform.echo", "prek.music.keep-beat"],
    objective: "Hear a three-beat pattern and play it back in order.",
    why: "Patterns are the heartbeat of every song you know.",
    already: ["Clapping", "Hearing music you like"],
    byEnd: "You’ll echo a beat back — and spot patterns in music.",
    nextUp: "Loud or quiet?",
    steps: [
      CHECKIN,
      {
        id: "s", stage: "learn", kind: "teach", title: "Beats are patterns",
        prompt: "Drum, clap, bell — hear it, then be it. Sound off? The lights carry the beat for you.",
        chunks: ["Drum, clap, bell — hear it, then be it.", "Sound off? The lights carry the beat for you."],
        visual: { type: "scene", emoji: "🥁 👏 🔔", caption: "Beats are patterns" },
        hints: [],
      },
      {
        id: "s", stage: "guided", kind: "order",
        prompt: "Tap the beat back in order.",
        simplePrompt: "Copy the beat: drum, clap, bell.",
        items: [{ t: "drum", e: "🥁" }, { t: "clap", e: "👏" }, { t: "bell", e: "🔔" }],
        answer: [0, 1, 2],
        tones: [196, 330, 660],
        hints: ["Watch which pads light up, in order. Then copy."], masteryDelta: 10,
      },
      {
        id: "s", stage: "practice", kind: "mcq",
        prompt: "A lullaby is…",
        simplePrompt: "Lullaby: quiet or loud?",
        choices: [{ t: "Quiet", correct: true }, { t: "Loud" }],
        hints: ["It has to let someone sleep."], masteryDelta: 10,
      },
      {
        id: "s", stage: "show", kind: "mcq",
        prompt: "Drum-clap-drum-clap is a…",
        choices: [{ t: "Repeating pattern", correct: true }, { t: "Random mix" }, { t: "Solo" }],
        reduced: [0, 1],
        hints: ["It comes back around, again and again."], masteryDelta: 12, isCheck: true, noHintPenalty: true,
      },
      reflect("What did your ears catch?", ["The pattern", "Loud vs quiet", "The silence between"]),
      EXIT,
    ],
  }),
  handoffTemplate({
    tutorSlug: "vigor", topic: "Frog jumps", skillCode: "PE1 — Frog jumps",
    graphSkillIds: ["shape.k2.s1.locomotor", "prek.pe-health.move-safely"],
    objective: "Do three learner-paced frog jumps and notice the heart working.",
    why: "Moving wakes the body and the brain — at your pace, always.",
    already: ["Jumping", "Feeling your heartbeat"],
    byEnd: "You’ll do 3 frog jumps your way — and feel what your heart does.",
    nextUp: "Land soft like a feather",
    steps: [
      CHECKIN,
      {
        id: "s", stage: "learn", kind: "teach", title: "Wake the legs",
        prompt: "Bend like a frog, jump, land soft like a feather. Your pace — there is no timer on this mat, ever.",
        chunks: ["Bend like a frog, jump, land soft like a feather.", "Your pace — there is no timer on this mat, ever."],
        visual: { type: "scene", emoji: "🐸 × 3", caption: "Wake the legs" },
        hints: [],
      },
      {
        id: "s", stage: "guided", kind: "move",
        prompt: "Do 3 real frog jumps — tap the button after each one.",
        simplePrompt: "Jump 3 times. Tap after each one.",
        moves: 3,
        hints: [], masteryDelta: 10,
      },
      {
        id: "s", stage: "practice", kind: "mcq",
        prompt: "After jumping, your heart goes…",
        simplePrompt: "After jumps, your heart is…",
        choices: [{ t: "Boom-boom, faster", correct: true }, { t: "Slower" }, { t: "Silent" }],
        reduced: [0, 1],
        hints: ["Put a hand on your chest."], masteryDelta: 10,
      },
      {
        id: "s", stage: "show", kind: "mcq",
        prompt: "Show what you know: on this mat, the timer is…",
        choices: [{ t: "Nowhere — there is no timer, ever", correct: true }, { t: "Counting down" }, { t: "About to buzz" }],
        reduced: [0, 1],
        hints: ["Your pace. Always."],
        masteryDelta: 12, isCheck: true, noHintPenalty: true,
      },
      reflect("Best part of moving?", ["The jumping", "Landing soft", "Resting after"]),
      EXIT,
    ],
  }),
  handoffTemplate({
    tutorSlug: "lingua", topic: "¡Hola!", skillCode: "WL1 — ¡Hola!",
    graphSkillIds: ["actfl.world-languages.K.communication", "prek.world-languages.greeting"],
    objective: "Say hola and meet two more first Spanish words.",
    why: "New words open new doors — and tapping counts too, always.",
    already: ["Saying hello in your language", "Being brave with new sounds"],
    byEnd: "You’ll greet a friend in Spanish — out loud or by tap.",
    nextUp: "Count in Spanish: uno, dos, tres",
    steps: [
      CHECKIN,
      {
        id: "s", stage: "learn", kind: "teach", title: "Your first Spanish word",
        prompt: "Hola means hello. Say it: OH-la. Speaking is brave — and tapping counts too, always.",
        chunks: ["Hola means hello. Say it: OH-la.", "Speaking is brave — and tapping counts too, always."],
        visual: { type: "scene", emoji: "👋 hola = hello", caption: "Your first Spanish word" },
        hints: [],
      },
      {
        id: "s", stage: "guided", kind: "speak",
        prompt: "Say it with me: hola.",
        simplePrompt: "Say: hola.",
        micSeed: "hola", micLabel: "My turn",
        // B05/F09: the modelled line is Spanish — TTS must not read it in
        // the UI-locale voice.
        speechTarget: { lang: "es-ES" },
        hints: [], masteryDelta: 10,
      },
      {
        id: "s", stage: "practice", kind: "mcq",
        prompt: "Gato means…",
        simplePrompt: "Gato = ?",
        choices: [{ t: "Cat", correct: true }, { t: "Dog" }, { t: "Sun" }],
        reduced: [0, 1],
        hints: ["It purrs."], masteryDelta: 10,
      },
      {
        id: "s", stage: "show", kind: "mcq",
        prompt: "To greet a friend in Spanish:",
        choices: [{ t: "¡Hola!", correct: true }, { t: "Adiós" }, { t: "Agua" }],
        reduced: [0, 1],
        hints: ["The very first word you learned today."], masteryDelta: 12, isCheck: true, noHintPenalty: true,
      },
      reflect("Which word is yours now?", ["Hola", "Gato", "Both!"]),
      EXIT,
    ],
  }),
  handoffTemplate({
    tutorSlug: "forge", topic: "Strong shapes", skillCode: "ENG1 — Strong shapes",
    graphSkillIds: ["ngss.engineering.K.ETS1", "prek.stem-engineering.build-test"],
    objective: "Test which shapes hold weight and treat sag as data.",
    why: "Testing is the whole job — when something sags, that’s data, not failure.",
    already: ["Building with blocks", "Knocking things down (testing!)"],
    byEnd: "You’ll know why bridges are full of triangles — and what to do when a build leans.",
    nextUp: "Magnet test",
    steps: [
      CHECKIN,
      {
        id: "s", stage: "learn", kind: "teach", title: "Engineers test",
        prompt: "Triangles push back. Circles roll away. Testing is the whole job — when something sags, that’s data, not failure.",
        chunks: ["Triangles push back. Circles roll away.", "Testing is the whole job — when something sags, that’s data, not failure."],
        visual: { type: "scene", emoji: "🔺 holds · ⚪ rolls", caption: "Engineers test" },
        hints: [],
      },
      {
        id: "s", stage: "guided", kind: "guided",
        prompt: "Which shape holds the bridge up?",
        simplePrompt: "Which holds: triangle or circle?",
        choices: [{ t: "Triangle", correct: true }, { t: "Circle" }, { t: "Egg" }],
        reduced: [0, 1],
        hints: ["Which one can’t be squished?"], masteryDelta: 10,
      },
      {
        id: "s", stage: "practice", kind: "mcq",
        prompt: "Your tower leans. An engineer says…",
        choices: [{ t: "Change one thing, test again", correct: true }, { t: "Give up" }, { t: "Hide it" }],
        reduced: [0, 1],
        hints: ["Iteration IS the job."], masteryDelta: 10,
      },
      {
        id: "s", stage: "show", kind: "mcq",
        prompt: "Show what you know: when something sags, that’s…",
        choices: [{ t: "Data, not failure", correct: true }, { t: "The end" }, { t: "Something to hide" }],
        reduced: [0, 1],
        hints: ["Testing is the whole job."],
        masteryDelta: 12, isCheck: true, noHintPenalty: true,
      },
      reflect("What will you build next?", ["A taller one", "A stronger one", "A weirder one"]),
      EXIT,
    ],
  }),
  handoffTemplate({
    tutorSlug: "compass", topic: "Getting ready", skillCode: "LS1 — Getting ready",
    graphSkillIds: ["executive-function.K.sequence", "prek.executive-function.follow-routine"],
    objective: "Sequence a school-morning routine: under before over, first things first.",
    why: "Every big thing is small steps in a row.",
    already: ["Getting dressed", "Packing a bag"],
    byEnd: "You’ll put a morning in order — and use the same trick on big projects.",
    nextUp: "Wash your hands: four steps",
    steps: [
      CHECKIN,
      {
        id: "s", stage: "learn", kind: "teach", title: "Order makes it easy",
        prompt: "Socks, then shoes, then backpack. Under before over — every big thing is small steps in a row.",
        chunks: ["Socks, then shoes, then backpack.", "Under before over — every big thing is small steps in a row."],
        visual: { type: "scene", emoji: "🧦 → 👟 → 🎒", caption: "Order makes it easy" },
        hints: [],
      },
      {
        id: "s", stage: "guided", kind: "order",
        prompt: "Tap the school-morning order.",
        simplePrompt: "Tap: socks, shoes, backpack.",
        items: [{ t: "socks", e: "🧦" }, { t: "shoes", e: "👟" }, { t: "backpack", e: "🎒" }],
        answer: [0, 1, 2],
        hints: ["Socks slide on first. What goes over them?"], masteryDelta: 10,
      },
      {
        id: "s", stage: "practice", kind: "mcq",
        prompt: "Big project due Friday. FIRST step?",
        simplePrompt: "Big project: what comes first?",
        choices: [{ t: "Break it into small steps", correct: true }, { t: "Panic on Thursday" }, { t: "Wait and see" }],
        reduced: [0, 1],
        hints: ["Small steps in a row."], masteryDelta: 10,
      },
      {
        id: "s", stage: "show", kind: "mcq",
        prompt: "What goes on first?",
        choices: [{ t: "Socks", correct: true }, { t: "Shoes" }, { t: "Backpack" }],
        reduced: [0, 1],
        hints: ["Under before over."], masteryDelta: 12, isCheck: true, noHintPenalty: true,
      },
      reflect("Your planning superpower?", ["Making the list", "First step first", "Checking it off"]),
      EXIT,
    ],
  }),
  handoffTemplate({
    tutorSlug: "muse", topic: "Draw the wind", skillCode: "ART1 — Draw the wind",
    graphSkillIds: ["ncas.arts.k2.create.imagine", "prek.creative-arts.explore-material"],
    objective: "Express an invisible thing with marks — no grades, ever.",
    why: "Artists draw what things FEEL like. There is no wrong wind.",
    already: ["Making marks", "Feeling the wind on your face"],
    byEnd: "You’ll show the wind your way — swirls, zigzags, anything.",
    nextUp: "Warm or cool colors?",
    steps: [
      CHECKIN,
      {
        id: "s", stage: "learn", kind: "teach", title: "Wind is invisible",
        prompt: "Artists draw what things FEEL like. Swirls, zigzags, soft waves — there is no wrong wind. Nothing in this room gets a grade.",
        chunks: ["Artists draw what things FEEL like.", "Swirls, zigzags, soft waves — there is no wrong wind.", "Nothing in this room gets a grade."],
        visual: { type: "scene", emoji: "〰️ 🌀 ⚡", caption: "Wind is invisible" },
        hints: [],
      },
      {
        id: "s", stage: "guided", kind: "checkin",
        prompt: "Fast wind might look like…",
        choices: [{ t: "Zigzags" }, { t: "Big swirls" }, { t: "Tiny dots" }],
        hints: [],
      },
      {
        id: "s", stage: "practice", kind: "mcq",
        prompt: "Warm colors feel like…",
        simplePrompt: "Warm colors: fire or sea?",
        choices: [{ t: "Fire and sun", correct: true }, { t: "Deep sea" }],
        hints: ["Think of a sunset."], masteryDelta: 10,
      },
      {
        id: "s", stage: "show", kind: "checkin",
        prompt: "Which wind is YOURS today?",
        choices: [{ t: "Swirly" }, { t: "Sharp" }, { t: "Soft" }],
        hints: [],
      },
      reflect("Tell me about your marks:", ["They moved fast", "They wandered", "They surprised me"]),
      EXIT,
    ],
  }),
];
