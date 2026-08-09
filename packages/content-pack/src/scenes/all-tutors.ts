/**
 * The 31 K–5 topic scenes from the design handoff
 * (`design_handoff_learner_stage/designs/AivoStageAllTutors.dc.html`,
 * `DATA()`), migrated from the design dialect into SceneSpec v1 seeds.
 * Copy is preserved VERBATIM — it is design-approved child-facing
 * language. Nothing stays hardcoded in the design dialect.
 *
 * Dialect mapping (Session 3 §1):
 *   type place (variant ring/bin/tile) → primitive "manipulate";
 *   src {l,cat,txt,pre} → sources {label,category,text,prePlaced};
 *   slots {a,cap,e,label,bin,sub} → zones {accepts,capacity,emoji,label,
 *   bin,sublabel}; the optional choices block → a follow-up choice answer,
 *   otherwise placement completes the scene. code → "code" (goal), speech
 *   → "speak", feelings → "checkin", rhythm → "pads" (echo), move →
 *   "move" (count), canvas → "ink". `theme` carries the tutor's world key
 *   (per-tutor world art; not one of the three swappable packs).
 *
 * Lingua locale follow-up: the two Spanish scenes mark their word chips
 * `lang: "es"` and carry `targetVoice: "es-ES"` — those words are target
 * language, so the Stage renders them with an HTML `lang` attribute and
 * always speaks them in the target-language voice, whatever the UI locale
 * is. (The per-locale lesson-script copy payload is a separate contract.)
 */
import type { SceneSpecInput } from "../scene-spec.js";

export const ALL_TUTORS_SCENE_INPUTS: SceneSpecInput[] = [
  // ---- Nova · Math -------------------------------------------------------
  {
    sceneId: "nova-add-within-5", tutor: "nova", band: "k5", theme: "nova-world",
    skill: "Counting & cardinality · K", title: "Add within 5",
    primitive: "manipulate", variant: "ring",
    prompt: "3 astronauts are on the Moon. 2 more just landed. How many astronauts altogether?",
    greet: "Tap an astronaut, then tap a cargo slot. Load them all!",
    nudge: "Tap an astronaut, then tap any empty slot.",
    oops: "That slot is taken — try an empty one.",
    win: "5 astronauts — counted like a captain!",
    sources: [
      { label: "🧑‍🚀", category: "a" }, { label: "🧑‍🚀", category: "a" }, { label: "🧑‍🚀", category: "a" },
      { label: "🧑‍🚀", category: "a" }, { label: "🧑‍🚀", category: "a" },
    ],
    zones: [{ accepts: "*" }, { accepts: "*" }, { accepts: "*" }, { accepts: "*" }, { accepts: "*" }],
    answer: { kind: "choice", options: [4, 5, 6], correct: 5, question: "How many altogether?", reduced: [1, 2] },
    scaffolds: ["ten-frame"],
  },
  {
    sceneId: "nova-make-10", tutor: "nova", band: "k5", theme: "nova-world",
    skill: "Number bonds · Grade 1", title: "Make 10",
    primitive: "manipulate", variant: "ring",
    prompt: "The ten frame already holds 6 stars. Add stars until you make 10.",
    greet: "Six are in. Fill every empty space to make 10!",
    nudge: "Count the empty spaces — that is how many more you need.",
    oops: "That space is taken — find an empty one.",
    win: "6 and 4 make 10 — you found the missing part!",
    sources: [
      { label: "⭐", category: "a", prePlaced: 0 }, { label: "⭐", category: "a", prePlaced: 1 },
      { label: "⭐", category: "a", prePlaced: 2 }, { label: "⭐", category: "a", prePlaced: 3 },
      { label: "⭐", category: "a", prePlaced: 4 }, { label: "⭐", category: "a", prePlaced: 5 },
      { label: "⭐", category: "a" }, { label: "⭐", category: "a" }, { label: "⭐", category: "a" }, { label: "⭐", category: "a" },
    ],
    zones: [
      { accepts: "*" }, { accepts: "*" }, { accepts: "*" }, { accepts: "*" }, { accepts: "*" },
      { accepts: "*" }, { accepts: "*" }, { accepts: "*" }, { accepts: "*" }, { accepts: "*" },
    ],
    answer: { kind: "choice", options: [3, 4, 5], correct: 4, question: "How many stars did YOU add?" },
    scaffolds: ["ten-frame"],
  },
  {
    sceneId: "nova-sort-by-shape", tutor: "nova", band: "k5", theme: "nova-world",
    skill: "Geometry · K", title: "Sort by shape",
    primitive: "manipulate", variant: "bin",
    prompt: "Shapes hide inside everyday things. Sort each thing by its shape.",
    greet: "Look at the outline of each thing. Triangle or circle?",
    nudge: "Trace the edge with your eyes — does it have corners?",
    oops: "Trace its edge — corners or no corners?",
    win: "Shapes hide everywhere — you spotted them all!",
    sources: [
      { label: "🍕", category: "t" }, { label: "🎡", category: "c" },
      { label: "⛺", category: "t" }, { label: "🍪", category: "c" },
    ],
    zones: [
      { accepts: "t", capacity: 2, emoji: "🔺", label: "Triangles", bin: true },
      { accepts: "c", capacity: 2, emoji: "⚫", label: "Circles", bin: true },
    ],
    answer: { kind: "placement" },
    scaffolds: [],
  },

  // ---- Sage · ELA --------------------------------------------------------
  {
    sceneId: "sage-build-a-word", tutor: "sage", band: "k5", theme: "sage-world",
    skill: "Phonics · K", title: "Build a word",
    primitive: "manipulate", variant: "tile",
    prompt: "This word names the bright thing in the sky. Build it, sound by sound: s… u… n.",
    greet: "Which letter makes the sss sound? Tap it, then tap the first box.",
    nudge: "Say it slowly: sss… uuu… nnn. First sound first.",
    oops: "Hmm — say the word slowly. Which sound comes next?",
    win: "s-u-n — sun! You built a whole word.",
    sources: [
      { label: "s", category: "s", text: true }, { label: "u", category: "u", text: true },
      { label: "n", category: "n", text: true }, { label: "a", category: "x", text: true },
      { label: "t", category: "x", text: true },
    ],
    zones: [
      { accepts: "s", sublabel: "first" }, { accepts: "u", sublabel: "next" }, { accepts: "n", sublabel: "last" },
    ],
    answer: { kind: "placement" },
    scaffolds: [],
  },
  {
    sceneId: "sage-rhyme-time", tutor: "sage", band: "k5", theme: "sage-world",
    skill: "Phonological awareness · K", title: "Rhyme time",
    primitive: "manipulate", variant: "bin",
    prompt: "Say each word out loud. Does it rhyme with cat, or with sun?",
    greet: "Rhymes share their ending sound. Hat… cat — hear it?",
    nudge: "Say the endings: -at, -at. -un, -un. Match the twins!",
    oops: "Say them together — do the endings twin?",
    win: "hat, bat… run, bun — your ears found every rhyme!",
    sources: [
      { label: "hat", category: "at", text: true }, { label: "run", category: "un", text: true },
      { label: "bat", category: "at", text: true }, { label: "bun", category: "un", text: true },
    ],
    zones: [
      { accepts: "at", capacity: 2, emoji: "🐱", label: "rhymes with cat", bin: true },
      { accepts: "un", capacity: 2, emoji: "☀️", label: "rhymes with sun", bin: true },
    ],
    answer: { kind: "placement" },
    scaffolds: [],
  },
  {
    sceneId: "sage-story-order", tutor: "sage", band: "k5", theme: "sage-world",
    skill: "Comprehension · Grade 1", title: "Story order",
    primitive: "manipulate", variant: "tile",
    prompt: "Remember Goldilocks? Put the story in order: beginning, middle, end.",
    greet: "Every story has an order. What happened first?",
    nudge: "First she walks in. Then she eats. Then the bears come home!",
    oops: "Hmm — could that happen before the other part?",
    win: "Beginning, middle, end — you rebuilt the whole story!",
    sources: [
      { label: "🚪", category: "b" }, { label: "🥣", category: "m" }, { label: "🐻", category: "e" },
    ],
    zones: [
      { accepts: "b", sublabel: "beginning" }, { accepts: "m", sublabel: "middle" }, { accepts: "e", sublabel: "end" },
    ],
    answer: { kind: "placement" },
    scaffolds: [],
  },

  // ---- Spark · Science ---------------------------------------------------
  {
    sceneId: "spark-sink-or-float", tutor: "spark", band: "k5", theme: "spark-world",
    skill: "Physical science · K", title: "Sink or float",
    primitive: "manipulate", variant: "bin",
    prompt: "Which things float in water? Which sink? Guess like a scientist, then sort.",
    greet: "Make a guess first — that is what scientists do!",
    nudge: "Is it light like air, or heavy like stone?",
    oops: "Careful — is it light, or heavy?",
    win: "Sorted! Light things float, heavy things sink.",
    sources: [
      { label: "🪶", category: "f" }, { label: "🪨", category: "s" },
      { label: "🍃", category: "f" }, { label: "🗝️", category: "s" },
    ],
    zones: [
      { accepts: "f", capacity: 2, emoji: "🫧", label: "Float", bin: true },
      { accepts: "s", capacity: 2, emoji: "⚓", label: "Sink", bin: true },
    ],
    answer: { kind: "placement" },
    scaffolds: [],
  },
  {
    sceneId: "spark-butterfly-life", tutor: "spark", band: "k5", theme: "spark-world",
    skill: "Life science · Grade 1", title: "Butterfly life",
    primitive: "manipulate", variant: "tile",
    prompt: "Every butterfly starts small. Put its life in the right order.",
    greet: "What does a butterfly hatch from? That goes first!",
    nudge: "Egg… then the hungry caterpillar… then wings!",
    oops: "Almost — what does it turn into next?",
    win: "Egg, caterpillar, butterfly — a whole life in three steps!",
    sources: [
      { label: "🥚", category: "l1" }, { label: "🐛", category: "l2" }, { label: "🦋", category: "l3" },
    ],
    zones: [
      { accepts: "l1", sublabel: "first" }, { accepts: "l2", sublabel: "next" }, { accepts: "l3", sublabel: "last" },
    ],
    answer: { kind: "placement" },
    scaffolds: [],
  },
  {
    sceneId: "spark-living-or-not", tutor: "spark", band: "k5", theme: "spark-world",
    skill: "Life science · K", title: "Living or not?",
    primitive: "manipulate", variant: "bin",
    prompt: "Living things grow, eat, and change. Sort: living, or not living?",
    greet: "Does it grow? Does it eat? Then it is living!",
    nudge: "A robot moves… but does it grow bigger?",
    oops: "Does it grow and eat? Think again!",
    win: "You sorted life itself — a true scientist!",
    sources: [
      { label: "🐟", category: "l" }, { label: "🤖", category: "n" },
      { label: "🌳", category: "l" }, { label: "⚽", category: "n" },
    ],
    zones: [
      { accepts: "l", capacity: 2, emoji: "🌱", label: "Living", bin: true },
      { accepts: "n", capacity: 2, emoji: "🪨", label: "Not living", bin: true },
    ],
    answer: { kind: "placement" },
    scaffolds: [],
  },

  // ---- Chrono · History --------------------------------------------------
  {
    sceneId: "chrono-writing-through-time", tutor: "chrono", band: "k5", theme: "chrono-world",
    skill: "Change over time · Grade 1", title: "Writing through time",
    primitive: "manipulate", variant: "tile",
    prompt: "How did people write across time? Put the pictures in order on the timeline.",
    greet: "Long ago comes first. What did people write on before paper?",
    nudge: "Stone came before scrolls. Screens came last.",
    oops: "Almost — which came before that one?",
    win: "Stone, scroll, screen — you read time like a historian!",
    sources: [
      { label: "🗿", category: "e1" }, { label: "📜", category: "e2" }, { label: "💻", category: "e3" },
    ],
    zones: [
      { accepts: "e1", sublabel: "long ago" }, { accepts: "e2", sublabel: "later" }, { accepts: "e3", sublabel: "now" },
    ],
    answer: { kind: "placement" },
    scaffolds: [],
  },
  {
    sceneId: "chrono-long-ago-or-today", tutor: "chrono", band: "k5", theme: "chrono-world",
    skill: "Then & now · K", title: "Long ago or today?",
    primitive: "manipulate", variant: "bin",
    prompt: "Some things belong to long ago, some to today. Sort them in time.",
    greet: "Imagine a home 200 years ago — what would you see?",
    nudge: "Before electricity, how did people light the dark?",
    oops: "Would you find that in a castle, or in your house?",
    win: "You sorted the past from the present!",
    sources: [
      { label: "🕯️", category: "o" }, { label: "💡", category: "n" },
      { label: "🐎", category: "o" }, { label: "🚗", category: "n" },
    ],
    zones: [
      { accepts: "o", capacity: 2, emoji: "🏰", label: "Long ago", bin: true },
      { accepts: "n", capacity: 2, emoji: "🏙️", label: "Today", bin: true },
    ],
    answer: { kind: "placement" },
    scaffolds: [],
  },

  // ---- Pixel · Coding ----------------------------------------------------
  {
    sceneId: "pixel-program-the-robot", tutor: "pixel", band: "k5", theme: "pixel-world",
    skill: "Sequencing · Grade 1", title: "Program the robot",
    primitive: "code",
    // Design board (all-tutors-data.js): 4×4, Robo bottom-left, star up-right.
    code: { grid: { w: 4, h: 4, start: [0, 3], goal: [2, 1] } },
    prompt: "Give Robo directions to reach the star. Tap arrows to make a plan, then press Go.",
    greet: "Robo only does exactly what your plan says. Build it, then Go!",
    nudge: "Robo needs to go up and to the right. Count the squares.",
    oops: "Robo followed your plan exactly — it just needs a new plan. Try again!",
    win: "Your program worked. That is real coding!",
    answer: { kind: "goal" },
    scaffolds: [],
  },
  {
    sceneId: "pixel-fix-the-bug", tutor: "pixel", band: "k5", theme: "pixel-world",
    skill: "Debugging · Grade 2", title: "Fix the bug",
    primitive: "code",
    code: { seed: ["u", "r", "d", "r", "r"] },
    prompt: "Robo already has a plan — but one arrow is wrong. Find the bug, remove it, add what is missing.",
    greet: "Press Go and watch the buggy plan first. Then fix it!",
    nudge: "The down arrow undoes the up arrow. Remove it — then Robo still needs one more up.",
    oops: "Not there yet — which step sends Robo the wrong way?",
    win: "You found the bug and fixed it — that is debugging!",
    answer: { kind: "goal" },
    scaffolds: [],
  },

  // ---- Echo · Speech -----------------------------------------------------
  {
    sceneId: "echo-say-it-sun", tutor: "echo", band: "k5", theme: "echo-world",
    skill: "Articulation · /s/", title: "Say it: sun",
    primitive: "speak",
    speech: {
      word: "sun", sound: "sss", chips: ["s", "u", "n"],
      hint: "smile, teeth close together, blow soft air — sss",
      freqs: [1400, 330, 220],
    },
    prompt: "Today we practice the sss sound. Listen first, then say the word sun with me.",
    greet: "Listen first. Then press My turn and say it loud and proud!",
    nudge: "Smile, put your teeth close together, and blow soft air: sss.",
    win: "I heard your strong sss! Your sound is growing.",
    answer: { kind: "none" },
    scaffolds: [],
  },
  {
    sceneId: "echo-hear-the-first-sound", tutor: "echo", band: "k5", theme: "echo-world",
    skill: "Phoneme ID · listening", title: "Hear the first sound",
    primitive: "manipulate", variant: "bin",
    prompt: "Say each picture name out loud. Which one starts with the sss sound?",
    greet: "Sock… cat… moon. Feel which one starts with sss!",
    nudge: "Stretch the first sound: sss-ock. C-c-cat. Mmm-oon.",
    oops: "Say it slowly — what is the very first sound?",
    win: "Sock — sss-ock! Your ears caught it.",
    sources: [
      { label: "🧦", category: "y" }, { label: "🐱", category: "x" }, { label: "🌙", category: "x" },
    ],
    zones: [{ accepts: "y", emoji: "👂", label: "starts with sss", bin: true }],
    answer: { kind: "placement" },
    scaffolds: [],
  },

  // ---- Harmony · SEL -----------------------------------------------------
  {
    sceneId: "harmony-inside-weather", tutor: "harmony", band: "k5", theme: "harmony-world",
    skill: "Self-awareness", title: "Inside weather",
    primitive: "checkin",
    // Design weather cards — every one is a right answer.
    cards: [
      { emoji: "☀️", label: "Sunny" },
      { emoji: "⛅", label: "Cloudy" },
      { emoji: "🌧️", label: "Rainy" },
      { emoji: "⛈️", label: "Stormy" },
    ],
    prompt: "How is your weather inside today? Tap the card that feels most true. There is no wrong answer.",
    greet: "Every feeling is allowed here. Which one is visiting you?",
    nudge: "Close your eyes for one breath. What do you notice in your body?",
    win: "Checking in with yourself is brave. I am proud of you.",
    answer: { kind: "none" },
    scaffolds: [],
  },
  {
    sceneId: "harmony-kind-or-try-again", tutor: "harmony", band: "k5", theme: "harmony-world",
    skill: "Social skills", title: "Kind or try again?",
    primitive: "manipulate", variant: "bin",
    prompt: "Some choices fill hearts up. Sort each one: kind, or try again?",
    greet: "Think how the OTHER kid feels. That is the secret.",
    nudge: "Would it make your friend smile — or shrink?",
    oops: "How would that feel if it happened to you?",
    win: "You know kindness when you see it. Use it today!",
    sources: [
      { label: "share blocks", category: "k", text: true }, { label: "grab the toy", category: "t", text: true },
      { label: "say hi first", category: "k", text: true }, { label: "push past", category: "t", text: true },
    ],
    zones: [
      { accepts: "k", capacity: 2, emoji: "💝", label: "Kind", bin: true },
      { accepts: "t", capacity: 2, emoji: "🔁", label: "Try again", bin: true },
    ],
    answer: { kind: "placement" },
    scaffolds: [],
  },

  // ---- Atlas · Geography -------------------------------------------------
  {
    sceneId: "atlas-animal-homes", tutor: "atlas", band: "k5", theme: "atlas-world",
    skill: "Habitats · K", title: "Animal homes",
    primitive: "manipulate", variant: "bin",
    prompt: "Every animal has a home place on Earth. Match each traveler to its land.",
    greet: "Where does each traveler belong? Tap an animal, then its home.",
    nudge: "Penguins love ice. Parrots love rainforests. Camels love sand.",
    oops: "Brrr… or too hot? Think about the weather there.",
    win: "Three lands, three friends home safe!",
    sources: [
      { label: "🐧", category: "ice" }, { label: "🦜", category: "jun" }, { label: "🐪", category: "des" },
    ],
    zones: [
      { accepts: "ice", emoji: "🧊", label: "Icy south", bin: true },
      { accepts: "jun", emoji: "🌴", label: "Rainforest", bin: true },
      { accepts: "des", emoji: "🏜️", label: "Desert", bin: true },
    ],
    answer: { kind: "placement" },
    scaffolds: [],
  },
  {
    sceneId: "atlas-land-or-water", tutor: "atlas", band: "k5", theme: "atlas-world",
    skill: "Earth features · K", title: "Land or water?",
    primitive: "manipulate", variant: "bin",
    prompt: "Earth is made of land and water. Where does each of these belong?",
    greet: "Could it roll on a road, or splash in the sea?",
    nudge: "Wheels need land. Fins and sails need water.",
    oops: "Would it sink there, or get stuck?",
    win: "Land and water sorted — Earth makes sense!",
    sources: [
      { label: "🐘", category: "la" }, { label: "🐳", category: "wa" },
      { label: "🚗", category: "la" }, { label: "⛵", category: "wa" },
    ],
    zones: [
      { accepts: "la", capacity: 2, emoji: "🏔️", label: "Land", bin: true },
      { accepts: "wa", capacity: 2, emoji: "🌊", label: "Water", bin: true },
    ],
    answer: { kind: "placement" },
    scaffolds: [],
  },

  // ---- Cadence · Music ---------------------------------------------------
  {
    sceneId: "cadence-echo-the-beat", tutor: "cadence", band: "k5", theme: "cadence-world",
    skill: "Rhythm & meter", title: "Echo the beat",
    primitive: "pads",
    prompt: "Listen to my four beats, then play the same beats back on the pads.",
    greet: "Press Hear the beat, then copy me — drum, clap, drum, bell!",
    nudge: "Watch which pads light up, in order. Then copy.",
    oops: "Close! Let me play it once more — listen for the order.",
    win: "You echoed the beat — that is rhythm!",
    // Pads 0/1/2 = drum/clap/bell (design pad voices): drum, clap, drum, bell.
    pads: [
      { emoji: "🥁", label: "drum", freq: 180 },
      { emoji: "👏", label: "clap", freq: 420 },
      { emoji: "🔔", label: "bell", freq: 880 },
    ],
    answer: { kind: "echo", pattern: [0, 1, 0, 2] },
    scaffolds: [],
  },
  {
    sceneId: "cadence-loud-or-quiet", tutor: "cadence", band: "k5", theme: "cadence-world",
    skill: "Dynamics", title: "Loud or quiet?",
    primitive: "manipulate", variant: "bin",
    prompt: "Music can shout or whisper. Sort each sound: loud, or quiet?",
    greet: "Imagine each sound in your ears. Big or tiny?",
    nudge: "A siren fills the street. Leaves barely whisper.",
    oops: "Imagine it right next to you — does it BOOM?",
    win: "Loud and quiet sorted — musicians call that dynamics!",
    sources: [
      { label: "🥁", category: "lo" }, { label: "🍃", category: "q" },
      { label: "🚒", category: "lo" }, { label: "😴", category: "q" },
    ],
    zones: [
      { accepts: "lo", capacity: 2, emoji: "📢", label: "Loud", bin: true },
      { accepts: "q", capacity: 2, emoji: "🤫", label: "Quiet", bin: true },
    ],
    answer: { kind: "placement" },
    scaffolds: [],
  },

  // ---- Vigor · PE & Health -----------------------------------------------
  {
    sceneId: "vigor-5-frog-jumps", tutor: "vigor", band: "k5", theme: "vigor-world",
    skill: "Gross motor", title: "5 frog jumps",
    primitive: "move",
    prompt: "Time to wake up our legs! Do 5 real frog jumps — tap the button after each one.",
    greet: "Bend your knees like a frog… and JUMP! Then tap.",
    nudge: "One jump, one tap. You choose the speed.",
    win: "5 jumps! Feel your heart go boom-boom? That is it getting stronger.",
    answer: { kind: "count", target: 5 },
    scaffolds: [],
  },
  {
    sceneId: "vigor-every-day-or-sometimes", tutor: "vigor", band: "k5", theme: "vigor-world",
    skill: "Nutrition", title: "Every day or sometimes?",
    primitive: "manipulate", variant: "bin",
    prompt: "Strong bodies run on every-day foods. Sort: every day, or sometimes?",
    greet: "Which foods give you go-power all day long?",
    nudge: "Grew from the ground or a tree? Probably every day!",
    oops: "Yummy, yes — but is it fuel, or a treat?",
    win: "Every-day foods fuel you. Treats are for sometimes — you got it!",
    sources: [
      { label: "🥦", category: "e" }, { label: "🍭", category: "s" },
      { label: "🍌", category: "e" }, { label: "🍟", category: "s" },
    ],
    zones: [
      { accepts: "e", capacity: 2, emoji: "🍎", label: "Every day", bin: true },
      { accepts: "s", capacity: 2, emoji: "🧁", label: "Sometimes", bin: true },
    ],
    answer: { kind: "placement" },
    scaffolds: [],
  },

  // ---- Lingua · Languages ------------------------------------------------
  {
    sceneId: "lingua-first-spanish-words", tutor: "lingua", band: "k5", theme: "lingua-world",
    skill: "Vocabulary · Spanish", title: "First Spanish words",
    primitive: "manipulate", variant: "bin",
    // The words are the target language; the prompt/greet/nudge copy is UI
    // locale (Lingua locale design: UI strings localize, target-language
    // words keep their own script AND their own voice).
    targetVoice: "es-ES",
    prompt: "These are Spanish words. Match each word to its picture. Say them out loud!",
    greet: "Gato… sol… agua. Which picture goes with gato?",
    nudge: "Gato purrs. Sol shines. Agua splashes.",
    oops: "Try saying it out loud — what does it sound like?",
    win: "¡Muy bien! Three Spanish words are yours now.",
    sources: [
      { label: "gato", category: "cat", text: true, lang: "es" },
      { label: "sol", category: "sun", text: true, lang: "es" },
      { label: "agua", category: "wat", text: true, lang: "es" },
    ],
    zones: [
      { accepts: "cat", emoji: "🐱", bin: true },
      { accepts: "sun", emoji: "☀️", bin: true },
      { accepts: "wat", emoji: "💧", bin: true },
    ],
    answer: { kind: "placement" },
    scaffolds: [],
  },
  {
    sceneId: "lingua-count-in-spanish", tutor: "lingua", band: "k5", theme: "lingua-world",
    skill: "Numbers · Spanish", title: "Count in Spanish",
    primitive: "manipulate", variant: "tile",
    targetVoice: "es-ES",
    prompt: "Spanish numbers have their own music: uno, dos, tres. Put them in counting order.",
    greet: "Uno means one! Where does it go?",
    nudge: "Uno-one, dos-two, tres-three. Count up!",
    oops: "Count on your fingers: uno… dos… tres.",
    win: "Uno, dos, tres — counting in two languages!",
    sources: [
      { label: "dos", category: "n2", text: true, lang: "es" },
      { label: "tres", category: "n3", text: true, lang: "es" },
      { label: "uno", category: "n1", text: true, lang: "es" },
    ],
    zones: [
      { accepts: "n1", sublabel: "1" }, { accepts: "n2", sublabel: "2" }, { accepts: "n3", sublabel: "3" },
    ],
    answer: { kind: "placement" },
    scaffolds: [],
  },

  // ---- Forge · STEM ------------------------------------------------------
  {
    sceneId: "forge-strongest-shape", tutor: "forge", band: "k5", theme: "forge-world",
    skill: "Engineering · shapes", title: "Strongest shape",
    primitive: "manipulate", variant: "ring",
    prompt: "Our bridge has a hole! Which shape will hold it up strong?",
    greet: "Engineers test shapes. Which one cannot be squished?",
    nudge: "Round things roll away. Point-y shapes push back.",
    oops: "That shape rolls or wobbles. Which shape cannot be squished?",
    win: "Triangles are the strongest shape — real bridges are full of them!",
    sources: [
      { label: "🔺", category: "tri" }, { label: "⚪", category: "x" }, { label: "🥚", category: "x" },
    ],
    zones: [{ accepts: "tri", sublabel: "the gap" }],
    answer: { kind: "placement" },
    scaffolds: [],
  },
  {
    sceneId: "forge-magnet-test", tutor: "forge", band: "k5", theme: "forge-world",
    skill: "Physical science · magnets", title: "Magnet test",
    primitive: "manipulate", variant: "bin",
    prompt: "A magnet grabs some things and ignores others. Predict, then sort!",
    greet: "Magnets love certain metals. Which will stick?",
    nudge: "Is it made of metal like a fridge door?",
    oops: "Squeeze it in your mind — metal, or soft?",
    win: "Metal sticks, soft stuff does not — you tested like an engineer!",
    sources: [
      // "ns" (not "x"): the non-stickers are a real category with their own
      // bin — every item must be sorted, none are distractors.
      { label: "📎", category: "m" }, { label: "🧸", category: "ns" },
      { label: "🔑", category: "m" }, { label: "🧦", category: "ns" },
    ],
    zones: [
      { accepts: "m", capacity: 2, emoji: "🧲", label: "Sticks", bin: true },
      { accepts: "ns", capacity: 2, emoji: "💨", label: "Does not stick", bin: true },
    ],
    answer: { kind: "placement" },
    scaffolds: [],
  },

  // ---- Compass · Life Skills ---------------------------------------------
  {
    sceneId: "compass-get-ready-for-school", tutor: "compass", band: "k5", theme: "compass-world",
    skill: "Routines", title: "Get ready for school",
    primitive: "manipulate", variant: "tile",
    prompt: "Getting ready for school has an order. What goes on first, next, and last?",
    greet: "Socks or shoes first? Think about what goes under what!",
    nudge: "Socks slide on first. Shoes go over socks. Backpack goes last.",
    oops: "Hmm — would that work? What has to happen first?",
    win: "Socks, shoes, backpack — ready to roll!",
    sources: [
      { label: "🧦", category: "s1" }, { label: "👟", category: "s2" }, { label: "🎒", category: "s3" },
    ],
    zones: [
      { accepts: "s1", sublabel: "first" }, { accepts: "s2", sublabel: "next" }, { accepts: "s3", sublabel: "last" },
    ],
    answer: { kind: "placement" },
    scaffolds: [],
  },
  {
    sceneId: "compass-wash-your-hands", tutor: "compass", band: "k5", theme: "compass-world",
    skill: "Self-care", title: "Wash your hands",
    primitive: "manipulate", variant: "tile",
    prompt: "Clean hands have four steps. Put them in order: wet, soap, scrub, dry.",
    greet: "What has to happen before the soap can bubble?",
    nudge: "Water first! Then soap, then scrub-scrub-scrub, then dry.",
    oops: "Would that work with dry hands? Check the order.",
    win: "Wet, soap, scrub, dry — germs don’t stand a chance!",
    sources: [
      { label: "💧", category: "w1" }, { label: "🧼", category: "w2" },
      { label: "🫧", category: "w3" }, { label: "🧻", category: "w4" },
    ],
    zones: [
      { accepts: "w1", sublabel: "first" }, { accepts: "w2", sublabel: "next" },
      { accepts: "w3", sublabel: "then" }, { accepts: "w4", sublabel: "last" },
    ],
    answer: { kind: "placement" },
    scaffolds: [],
  },

  // ---- Muse · Creative Arts ----------------------------------------------
  {
    sceneId: "muse-draw-the-wind", tutor: "muse", band: "k5", theme: "muse-world",
    skill: "Expression", title: "Draw the wind",
    primitive: "ink",
    prompt: "The wind is invisible. Draw what YOU think it looks like — swirls, zigzags, anything.",
    greet: "There is no wrong art. Pick a color and let your hand dance!",
    nudge: "Try a big swirl… now a tiny one. How does fast wind look?",
    win: "That wind is all yours — no one else could draw it.",
    answer: { kind: "none" },
    scaffolds: [],
  },
  {
    sceneId: "muse-warm-or-cool-colors", tutor: "muse", band: "k5", theme: "muse-world",
    skill: "Color theory", title: "Warm or cool colors?",
    primitive: "manipulate", variant: "bin",
    prompt: "Artists sort colors by feel. Warm like fire, or cool like the sea?",
    greet: "Which colors feel like sunshine? Which feel like deep water?",
    nudge: "Fire and sunsets are warm. Sea and sky are cool.",
    oops: "Imagine touching it — cozy, or chilly?",
    win: "Warm like fire, cool like sea — artists choose on purpose!",
    sources: [
      { label: "🟥", category: "w" }, { label: "🟦", category: "c" },
      { label: "🟧", category: "w" }, { label: "🟪", category: "c" },
    ],
    zones: [
      { accepts: "w", capacity: 2, emoji: "🔥", label: "Warm", bin: true },
      { accepts: "c", capacity: 2, emoji: "❄️", label: "Cool", bin: true },
    ],
    answer: { kind: "placement" },
    scaffolds: [],
  },
];
