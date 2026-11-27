/**
 * All-tutors six-stage lesson content — the design-approved copy from the
 * Adaptive Lesson Shell design package (`Lesson_shell_architecture_review`,
 * `all-tutors-data.js`). One canonical entry lesson per tutor, completing
 * the Ready → Learn → Guided → Practice → Show → Reflect path around the
 * signature scenes already seeded in `scenes/all-tutors.ts`.
 *
 * Copy is preserved VERBATIM — it is design-approved child-facing language
 * (do not reword casually). The design dialect is normalized here once:
 *   `ok: 1` → `correct: true`; `another` → `anotherWay`; `fb`/`accept` →
 *   `feedback`; guided/show items with `kind: "exit"` have no wrong
 *   answers (acceptance copy only — Muse never grades art).
 *
 * The lesson-shell template builder (`templates/all-tutors.ts`) turns each
 * entry into a full `LessonTemplate`; this module stays dependency-light
 * plain data so the content contract lives with the other pack content.
 */
import type { SceneTutor } from "../scene-spec.js";

export interface AllTutorsChip {
  /** Learner-facing chip label. */
  t: string;
  /** Decorating emoji (aria-hidden in renderers). */
  e?: string;
}

export interface AllTutorsChoice extends AllTutorsChip {
  correct?: boolean;
}

/**
 * Guided / Show item (design MCQ shape). `kind: "exit"` marks a
 * no-wrong-answers item: every choice is accepted and `feedback` carries
 * the acceptance copy.
 */
export interface AllTutorsMcqItem {
  kind?: "exit";
  prompt: string;
  choices: AllTutorsChoice[];
  hints: string[];
  anotherWay?: string;
  feedback?: string;
  /** Index subset rendered under the reducedChoices flag (correct + one). */
  reduced?: number[];
}

export interface AllTutorsLessonMeta {
  title: string;
  objective: string;
  /** Adult-facing skill line (e.g. "Counting & cardinality · K"). */
  skill: string;
  why: string;
  already: string[];
  byEnd: string;
  nextUp: string;
}

export interface AllTutorsTeach {
  title: string;
  chunks: string[];
  vocab: string[];
}

export interface AllTutorsLessonContent {
  tutor: SceneTutor;
  /** Signature Practice scene (seeded in `scenes/all-tutors.ts`). */
  sceneId: string;
  /** Learner-safe "Made for you" line for this tutor. */
  brainLine: string;
  lesson: AllTutorsLessonMeta;
  teach: AllTutorsTeach;
  guided: AllTutorsMcqItem;
  show: AllTutorsMcqItem;
}

/** Ready-stage feelings check-in (shared across tutors). */
export const ALL_TUTORS_CHECKIN = {
  prompt: "Before we start — how are you feeling?",
  chips: [
    { e: "🚀", t: "Ready to go!" },
    { e: "🙂", t: "Okay" },
    { e: "😴", t: "Tired today" },
    { e: "😟", t: "A little nervous" },
  ] as AllTutorsChip[],
} as const;

/** Reflect-stage exit check-in (shared across tutors). */
export const ALL_TUTORS_REFLECT = {
  prompt: "You did it! How did that feel?",
  chips: [
    { e: "😄", t: "Easy peasy" },
    { e: "🙂", t: "Just right" },
    { e: "💪", t: "Tricky — but I did it" },
  ] as AllTutorsChip[],
} as const;

/** The six-stage roadmap plan copy (design `stagePlan`). */
export const ALL_TUTORS_STAGE_PLAN = [
  { key: "ready", label: "Ready", plan: "Welcome + feelings check-in" },
  { key: "learn", label: "Learn", plan: "Teach card — one idea at a time" },
  { key: "guided", label: "Guided", plan: "We try one together" },
  { key: "practice", label: "Practice", plan: "Signature activity" },
  { key: "show", label: "Show", plan: "Show what you know (no-penalty first hint)" },
  { key: "reflect", label: "Reflect", plan: "How did it feel + what's next" },
] as const;

export const ALL_TUTORS_LESSON_CONTENT: AllTutorsLessonContent[] = [
  {
    tutor: "nova",
    sceneId: "nova-add-within-5",
    brainLine: "Nova starts with things you can see and count.",
    lesson: {
      title: "Add within 5",
      objective: "Add two small groups by counting them all together.",
      skill: "Counting & cardinality · K",
      why: "Adding helps you count snacks, toys and friends — fast.",
      already: ["Counting to 5", "Tapping to place things"],
      byEnd: "By the end you'll add two groups and say how many altogether.",
      nextUp: "Make 10 with the ten frame",
    },
    teach: {
      title: "Two groups make one bigger group",
      chunks: [
        "When two groups come together, we count EVERYTHING to find how many altogether.",
        "Count on from the first group: 3… then 4, 5. No starting over!",
      ],
      vocab: ["altogether", "count on"],
    },
    guided: {
      prompt: "Let's try one together: 2 rockets are here, 1 more lands. How many altogether?",
      choices: [{ t: "3", correct: true }, { t: "2" }, { t: "4" }],
      reduced: [0, 1],
      hints: ["Count on from 2: two… THREE!"],
      anotherWay: "Hold up 2 fingers, then 1 more — count them all.",
      feedback: "3 altogether — you counted on, no starting over!",
    },
    show: {
      prompt: "Show what you know: 4 + 1 = ?",
      choices: [{ t: "5", correct: true }, { t: "4" }, { t: "6" }],
      reduced: [0, 1],
      hints: ["Start at 4 and count just one more."],
      anotherWay: "4 fingers up… now one more finger. Count them.",
      feedback: "5! That's adding — and it's all yours.",
    },
  },
  {
    tutor: "sage",
    sceneId: "sage-build-a-word",
    brainLine: "Sage pre-teaches the words it thinks are new to you.",
    lesson: {
      title: "Build a word",
      objective: "Build a word sound by sound: first, next, last.",
      skill: "Phonics · K",
      why: "When you can build a word, you can read it anywhere.",
      already: ["Letter sounds for s, u, n", "Saying words slowly"],
      byEnd: "By the end you'll build a whole word from its sounds.",
      nextUp: "Rhyme time: words that twin",
    },
    teach: {
      title: "Words are made of sounds",
      chunks: [
        "Every word is built from small sounds. Say it slowly and you can hear each one: sss… uuu… nnn.",
        "The FIRST sound goes in the first box. Then the next. Then the last.",
      ],
      vocab: ["sound", "first · next · last"],
    },
    guided: {
      prompt: "Together: which sound does 'sun' START with?",
      choices: [{ t: "sss", correct: true }, { t: "uuu" }, { t: "nnn" }],
      reduced: [0, 1],
      hints: ["Say it slow and stretchy: sss-un."],
      anotherWay: "Stretch the word like a rubber band and catch the first sound.",
      feedback: "sss — you caught the first sound!",
    },
    show: {
      prompt: "Which word did we build, sound by sound?",
      choices: [{ t: "sun", correct: true }, { t: "nut" }, { t: "bus" }],
      reduced: [0, 1],
      hints: ["Read the sounds in order: s… u… n."],
      anotherWay: "Touch each letter as you say its sound.",
      feedback: "sun — read like a reader!",
    },
  },
  {
    tutor: "spark",
    sceneId: "spark-sink-or-float",
    brainLine: "Spark asks you to guess first — predictions are never wrong.",
    lesson: {
      title: "Sink or float",
      objective: "Predict, then sort things that float or sink in water.",
      skill: "Physical science · K",
      why: "Scientists guess first, then test. You'll do both today.",
      already: ["Light things and heavy things", "Sorting into groups"],
      byEnd: "By the end you'll predict like a scientist and sort all four things.",
      nextUp: "Butterfly life: egg to wings",
    },
    teach: {
      title: "Float or sink?",
      chunks: [
        "Light-for-their-size things float — the water can hold them up.",
        "Heavy-for-their-size things sink — they push through the water.",
      ],
      vocab: ["float", "sink"],
    },
    guided: {
      prompt: "Scientists guess first. We drop a ROCK in water — your prediction?",
      choices: [{ t: "It sinks", correct: true }, { t: "It floats" }, { t: "It melts away" }],
      hints: ["Is a rock heavy for its size, like stone?"],
      anotherWay: "Picture the bathtub: what does a stone do?",
      feedback: "It sinks — and your guess was real science.",
    },
    show: {
      prompt: "Show what you know: which one FLOATS?",
      choices: [{ t: "feather", e: "🪶", correct: true }, { t: "key", e: "🗝️" }, { t: "rock", e: "🪨" }],
      reduced: [0, 1],
      hints: ["Light-for-their-size things float."],
      anotherWay: "Which one could ride on a breeze?",
      feedback: "The feather floats — light for its size!",
    },
  },
  {
    tutor: "chrono",
    sceneId: "chrono-writing-through-time",
    brainLine: "Chrono tells history as stories, one chunk at a time.",
    lesson: {
      title: "Writing through time",
      objective: "Put ways of writing in order from long ago to now.",
      skill: "Change over time · Grade 1",
      why: "Things change over time — timelines help us see the order.",
      already: ["Long ago vs. today", "Putting things in order"],
      byEnd: "By the end you'll build a timeline of how people wrote.",
      nextUp: "Long ago or today?",
    },
    teach: {
      title: "A timeline points from long ago to now",
      chunks: [
        "Long ago, people carved words into STONE. Later they wrote on rolled-up paper called scrolls.",
        "Today we type on screens. A timeline puts them in order: stone → scroll → screen.",
      ],
      vocab: ["timeline", "long ago"],
    },
    guided: {
      prompt: "Together: which way of writing came FIRST, long long ago?",
      choices: [{ t: "Stone", e: "🗿", correct: true }, { t: "Scrolls", e: "📜" }, { t: "Screens", e: "💻" }],
      reduced: [0, 1],
      hints: ["Before paper, people carved."],
      anotherWay: "Which one is hardest to carry? That's the oldest.",
      feedback: "Stone first — history detective!",
    },
    show: {
      prompt: "Which belongs at the END of the timeline — today?",
      choices: [{ t: "Screens", e: "💻", correct: true }, { t: "Stone", e: "🗿" }, { t: "Scrolls", e: "📜" }],
      reduced: [0, 1],
      hints: ["What do YOU write on today?"],
      anotherWay: "Think: what's in your classroom right now?",
      feedback: "Screens — timeline read start to end!",
    },
  },
  {
    tutor: "pixel",
    sceneId: "pixel-program-the-robot",
    brainLine: "Pixel grows your plans as your memory for steps grows.",
    lesson: {
      title: "Program the robot",
      objective: "Build a step-by-step plan that moves Robo to the star.",
      skill: "Sequencing · Grade 1",
      why: "Computers only do EXACTLY what the plan says — order matters.",
      already: ["Up, down, left, right", "Following steps in order"],
      byEnd: "By the end you'll write a program Robo can follow to the star.",
      nextUp: "Fix the bug in Robo's plan",
    },
    teach: {
      title: "A program is a plan",
      chunks: [
        "A program is a list of steps the computer follows IN ORDER, one at a time.",
        "Robo can't guess. If the plan is wrong, Robo just needs a NEW plan — that's not failing, that's coding.",
      ],
      vocab: ["program", "step"],
    },
    guided: {
      prompt: "Robo must move UP one square. Which step goes in the plan?",
      choices: [{ t: "⬆ Up", correct: true }, { t: "⬇ Down" }, { t: "➡ Right" }],
      reduced: [0, 1],
      hints: ["Up means toward the top of the grid."],
      anotherWay: "Point at the grid: which arrow points where Robo should go?",
      feedback: "⬆ — that's a real instruction!",
    },
    show: {
      prompt: "Show what you know: a program is…",
      choices: [{ t: "Steps the computer follows in order", correct: true }, { t: "A lucky guess" }, { t: "Magic words" }],
      reduced: [0, 1],
      hints: ["Remember: Robo does EXACTLY what the plan says."],
      anotherWay: "Think of a recipe — step by step, in order.",
      feedback: "Exactly — a plan of steps, in order.",
    },
  },
  {
    tutor: "echo",
    sceneId: "echo-say-it-sun",
    brainLine: "Echo always shows you first, and never times you.",
    lesson: {
      title: "Say it: sun",
      objective: "Practice the sss sound at the start of a word.",
      skill: "Articulation · /s/",
      why: "A strong sss makes lots of words easier to say.",
      already: ["Listening first", "Trying at your own speed"],
      byEnd: "By the end you'll say 'sun' with a strong sss sound.",
      nextUp: "Hear the first sound",
    },
    teach: {
      title: "The sss sound",
      chunks: [
        "Smile, put your teeth close together, and blow soft air: sss — like a sneaky snake.",
        "Listen first. Then it's your turn — as many tries as you want.",
      ],
      vocab: ["sss", "my turn"],
    },
    guided: {
      prompt: "Together: which one is the sneaky-snake sound?",
      choices: [{ t: "sss", correct: true }, { t: "mmm" }],
      hints: ["Teeth close together, soft air."],
      anotherWay: "Try both out loud — which one hisses?",
      feedback: "sss — your snake sound is ready!",
    },
    show: {
      prompt: "Which word STARTS with your sss sound?",
      choices: [{ t: "sun", correct: true }, { t: "moon" }, { t: "bug" }],
      reduced: [0, 1],
      hints: ["Say each word slowly and listen to the first sound."],
      anotherWay: "sss-un… mmm-oon… b-ug. Which begins with a hiss?",
      feedback: "sun — you heard it yourself!",
    },
  },
  {
    tutor: "harmony",
    sceneId: "harmony-inside-weather",
    brainLine: "With Harmony the goal can be confidence, not correctness.",
    lesson: {
      title: "Inside weather",
      objective: "Notice and name the feeling you have right now.",
      skill: "Self-awareness",
      why: "Naming a feeling is the first step to taking care of it.",
      already: ["Weather words: sunny, cloudy, stormy", "Noticing your body"],
      byEnd: "By the end you'll name your inside weather — any answer is right.",
      nextUp: "Kind or try again?",
    },
    teach: {
      title: "Feelings are like weather",
      chunks: [
        "Feelings visit and pass, just like weather. Sunny, cloudy, stormy — all of them are allowed.",
        "Take one slow breath. What do you notice in your body right now?",
      ],
      vocab: ["inside weather", "notice"],
    },
    guided: {
      prompt: "A friend's inside weather looks rainy. What's a kind thing to try?",
      choices: [{ t: "Ask: are you okay?", correct: true }, { t: "Say: hurry up!" }],
      hints: ["Kind words help rainy weather pass."],
      anotherWay: "What would feel good to hear if YOU were rainy inside?",
      feedback: "Asking is kind — you're a good weather friend.",
    },
    show: {
      prompt: "Feelings are like weather because…",
      choices: [{ t: "They visit and pass", correct: true }, { t: "They stay forever" }],
      hints: ["Even storms end."],
      anotherWay: "Think about yesterday's feeling — is it still here?",
      feedback: "They visit and pass — every one is allowed.",
    },
  },
  {
    tutor: "atlas",
    sceneId: "atlas-animal-homes",
    brainLine: "Atlas starts from places you know and grows the map outward.",
    lesson: {
      title: "Animal homes",
      objective: "Match each animal to the place on Earth where it lives.",
      skill: "Habitats · K",
      why: "Every animal fits its home place — ice, rainforest or desert.",
      already: ["Hot places and cold places", "Matching things that go together"],
      byEnd: "By the end you'll send three travelers to their home lands.",
      nextUp: "Land or water?",
    },
    teach: {
      title: "Homes all over the Earth",
      chunks: [
        "Earth has many kinds of places: icy lands, rainy green rainforests, hot sandy deserts.",
        "Animals fit their homes — thick feathers for ice, big humps for the desert.",
      ],
      vocab: ["habitat", "desert"],
    },
    guided: {
      prompt: "Together: where does a penguin feel at home?",
      choices: [{ t: "Icy south", e: "🧊", correct: true }, { t: "Desert", e: "🏜️" }],
      hints: ["Thick feathers love the cold."],
      anotherWay: "Brrr or hot? Penguins wear a puffy coat.",
      feedback: "Icy south — home sweet home!",
    },
    show: {
      prompt: "Which traveler belongs in the rainforest?",
      choices: [{ t: "Parrot", e: "🦜", correct: true }, { t: "Camel", e: "🐪" }, { t: "Penguin", e: "🐧" }],
      reduced: [0, 1],
      hints: ["Rainy, green, full of tall trees."],
      anotherWay: "Who likes wet leaves and loud jungle sounds?",
      feedback: "The parrot — matched like an explorer!",
    },
  },
  {
    tutor: "cadence",
    sceneId: "cadence-echo-the-beat",
    brainLine: "Cadence can go silent and show the beat instead.",
    lesson: {
      title: "Echo the beat",
      objective: "Listen to a four-beat pattern and play it back in order.",
      skill: "Rhythm & meter",
      why: "Rhythm is a pattern you can hear — and copy.",
      already: ["Clapping along", "Copying patterns"],
      byEnd: "By the end you'll echo a four-beat rhythm on the pads.",
      nextUp: "Loud or quiet?",
    },
    teach: {
      title: "A beat is a pattern",
      chunks: [
        "Music is made of beats in a row — a pattern for your ears.",
        "First listen. Then echo it back: same pads, same order.",
      ],
      vocab: ["beat", "echo"],
    },
    guided: {
      prompt: "Together: first we LISTEN to the beat. Then we…",
      choices: [{ t: "Echo it back", correct: true }, { t: "Shout a new one" }],
      hints: ["Echo means same pads, same order."],
      anotherWay: "Like a mirror for your ears — copy what you heard.",
      feedback: "Echo it back — that's the game!",
    },
    show: {
      prompt: "How many beats were in our pattern?",
      choices: [{ t: "4", correct: true }, { t: "2" }, { t: "7" }],
      reduced: [0, 1],
      hints: ["Drum, clap, drum, bell — count them."],
      anotherWay: "Tap the pattern on your knee and count.",
      feedback: "4 beats — you kept count!",
    },
  },
  {
    tutor: "vigor",
    sceneId: "vigor-5-frog-jumps",
    brainLine: "Vigor never times you — movement has no failure states.",
    lesson: {
      title: "5 frog jumps",
      objective: "Do five real frog jumps, at your own speed.",
      skill: "Gross motor",
      why: "Moving wakes up your legs AND your brain.",
      already: ["Bending your knees", "Counting to 5"],
      byEnd: "By the end you'll finish 5 frog jumps and feel your heart go boom-boom.",
      nextUp: "Every day or sometimes?",
    },
    teach: {
      title: "Jump like a frog",
      chunks: [
        "Bend your knees low… swing your arms… and JUMP! Land soft like a frog on a lily pad.",
        "One jump, one tap. You choose the speed — there is no timer.",
      ],
      vocab: ["frog jump", "land soft"],
    },
    guided: {
      prompt: "Together: before a frog jump, you…",
      choices: [{ t: "Bend your knees low", correct: true }, { t: "Keep legs straight as sticks" }],
      hints: ["Frogs crouch before they spring."],
      anotherWay: "Try it standing: which way lets you spring up?",
      feedback: "Bend low — that's where jump power lives!",
    },
    show: {
      prompt: "How does a good frog land?",
      choices: [{ t: "Soft, like on a lily pad", correct: true }, { t: "Stiff, like a board" }],
      hints: ["Soft landings keep knees happy."],
      anotherWay: "Picture the lily pad — splash or gentle?",
      feedback: "Soft landing — strong AND safe.",
    },
  },
  {
    tutor: "lingua",
    sceneId: "lingua-first-spanish-words",
    brainLine: "Lingua builds on words you already know at home.",
    lesson: {
      title: "First Spanish words",
      objective: "Match three Spanish words to their pictures.",
      skill: "Vocabulary · Spanish",
      why: "Three new words today — three new doors open.",
      already: ["Cat, sun and water in English", "Matching words to pictures"],
      byEnd: "By the end, gato, sol and agua will be YOUR words.",
      nextUp: "Count in Spanish: uno, dos, tres",
    },
    teach: {
      title: "Spanish words have music",
      chunks: [
        "Spanish is a language millions of kids speak. Its words have their own music: GA-to. SOL. A-gua.",
        "Say each word out loud as you match it — your mouth learns too.",
      ],
      vocab: ["gato", "sol", "agua"],
    },
    guided: {
      prompt: "Together: 'gato' means…",
      choices: [{ t: "cat", e: "🐱", correct: true }, { t: "sun", e: "☀️" }, { t: "water", e: "💧" }],
      reduced: [0, 1],
      hints: ["Gato purrs."],
      anotherWay: "Say it out loud — GA-to. What purrs?",
      feedback: "¡Sí! Gato is cat.",
    },
    show: {
      prompt: "Which word means WATER?",
      choices: [{ t: "agua", correct: true }, { t: "sol" }, { t: "gato" }],
      reduced: [0, 1],
      hints: ["A-gua splashes."],
      anotherWay: "Say all three out loud — which sounds like a splash?",
      feedback: "Agua — three words, all yours. ¡Muy bien!",
    },
  },
  {
    tutor: "forge",
    sceneId: "forge-strongest-shape",
    brainLine: "Forge sizes the challenge to you — sag is data, not failure.",
    lesson: {
      title: "Strongest shape",
      objective: "Test shapes and pick the one strong enough to hold a bridge.",
      skill: "Engineering · shapes",
      why: "Engineers test before they build — you will too.",
      already: ["Triangle, circle, oval", "Trying again when a build wobbles"],
      byEnd: "By the end you'll know which shape real bridges are full of.",
      nextUp: "Magnet test: predict, then sort",
    },
    teach: {
      title: "Engineers test shapes",
      chunks: [
        "Push on a circle — it rolls. Push on an egg — it wobbles. Push on a triangle — it pushes BACK.",
        "That's why bridges are full of triangles. Engineers test, then choose.",
      ],
      vocab: ["strong", "test"],
    },
    guided: {
      prompt: "Together: push a circle. What does it do?",
      choices: [{ t: "Rolls away", correct: true }, { t: "Pushes back" }],
      hints: ["Round things can't hold their ground."],
      anotherWay: "Picture a ball on a ramp.",
      feedback: "It rolls — that's why circles can't hold a bridge.",
    },
    show: {
      prompt: "Real bridges are full of…",
      choices: [{ t: "Triangles", e: "🔺", correct: true }, { t: "Circles", e: "⚪" }, { t: "Eggs", e: "🥚" }],
      reduced: [0, 1],
      hints: ["The shape that pushes BACK."],
      anotherWay: "Which shape couldn't you squish in the test?",
      feedback: "Triangles — tested and proven, engineer!",
    },
  },
  {
    tutor: "compass",
    sceneId: "compass-get-ready-for-school",
    brainLine: "Compass sizes each step to fit your plan.",
    lesson: {
      title: "Get ready for school",
      objective: "Put the get-ready steps in the right order.",
      skill: "Routines",
      why: "When steps have an order, mornings get easy.",
      already: ["Socks, shoes and backpack", "First, next, last"],
      byEnd: "By the end you'll order your whole get-ready routine.",
      nextUp: "Wash your hands: four steps",
    },
    teach: {
      title: "Routines have an order",
      chunks: [
        "A routine is steps in a row. Some steps must come first — socks slide on before shoes!",
        "First, next, last. Say it as you go and the order sticks.",
      ],
      vocab: ["routine", "first · next · last"],
    },
    guided: {
      prompt: "Together: what slides on BEFORE shoes?",
      choices: [{ t: "Socks", e: "🧦", correct: true }, { t: "Backpack", e: "🎒" }],
      hints: ["Think about what goes under what."],
      anotherWay: "Look at your feet: what touches skin first?",
      feedback: "Socks first — order matters!",
    },
    show: {
      prompt: "What goes LAST when getting ready?",
      choices: [{ t: "Backpack", e: "🎒", correct: true }, { t: "Socks", e: "🧦" }],
      hints: ["It goes on top of everything, on your back."],
      anotherWay: "First, next, last — say your routine out loud.",
      feedback: "Backpack last — ready to roll!",
    },
  },
  {
    tutor: "muse",
    sceneId: "muse-draw-the-wind",
    brainLine: "Muse never grades art — reflection replaces scoring.",
    lesson: {
      title: "Draw the wind",
      objective: "Draw your own picture of something invisible: the wind.",
      skill: "Expression",
      why: "Artists show things nobody can see — like wind, or feelings.",
      already: ["Swirls and zigzags", "Picking colors you like"],
      byEnd: "By the end you'll have a wind drawing only YOU could make.",
      nextUp: "Warm or cool colors?",
    },
    teach: {
      title: "Drawing the invisible",
      chunks: [
        "The wind is invisible — but you can draw what it DOES: swirls, zigzags, leaves flying.",
        "There is no wrong art. Fast lines feel windy. Slow curves feel breezy. You choose.",
      ],
      vocab: ["invisible", "swirl"],
    },
    guided: {
      kind: "exit",
      prompt: "How does the wind FEEL to you today? (Every answer is right.)",
      choices: [
        { t: "Fast and wild", e: "🌪️" },
        { t: "Soft and floaty", e: "🍃" },
      ],
      hints: [],
      anotherWay: "Close your eyes for one breath and listen for wind.",
      feedback: "That's YOUR wind — hold that feeling for your drawing.",
    },
    show: {
      kind: "exit",
      prompt: "Which lines will you use for your wind picture?",
      choices: [
        { t: "Big swirls", e: "🌀" },
        { t: "Quick zigzags", e: "⚡" },
      ],
      hints: [],
      feedback: "An artist's choice — no wrong art.",
    },
  },
];

export function getAllTutorsLessonContent(tutor: string): AllTutorsLessonContent | null {
  return ALL_TUTORS_LESSON_CONTENT.find((c) => c.tutor === tutor) ?? null;
}
