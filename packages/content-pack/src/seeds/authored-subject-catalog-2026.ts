/**
 * Authored subject catalog — Fall 2026.
 *
 * Individually authored packs for the subject/grade-band slices beyond the
 * per-grade "fall-2026" seeds. Each pack follows a notice → apply → check →
 * explain arc, but every prompt, correct answer, and distractor is authored
 * for ITS subject — the retired `authoredPack()` template (identical
 * "Observe, explain, then choose" choices in every subject) is gone, and
 * `validateContentPack` now rejects those scaffold strings outright.
 *
 * Every pack here is sealed with a code-reviewed review block
 * (`sealAuthoredPack` computes the content digest at module load) and must
 * clear `validateAuthoredPackFloor`, like every other seed.
 */
import type { AdaptationProfile, ContentPack, PackReview } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const PUBLISHED_AT = "2026-09-01T00:00:00Z";

const CATALOG_DEFAULT_ADAPTATIONS: AdaptationProfile = {
  extraThinkingTimeMs: 8000,
  forceSubtitles: true,
  reducedMotion: true,
  functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
};

/** Shared metadata boilerplate — content stays authored per pack. */
function catalogPack(
  pack: Omit<
    ContentPack,
    "version" | "schemaVersion" | "publisher" | "license" | "publishedAt" | "review"
  >,
  review: Pick<PackReview, "standards" | "releaseNotes">,
): ContentPack {
  return sealAuthoredPack(
    {
      ...pack,
      version: "1.0.0",
      schemaVersion: 1,
      publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivo.local" },
      license: "CC-BY-4.0",
      publishedAt: PUBLISHED_AT,
    },
    {
      reviewerId: "curriculum@aivo.local",
      reviewerName: "AIVO Curriculum Team",
      reviewedAt: PUBLISHED_AT,
      ...review,
    },
  );
}

export const scienceK2Fall2026 = catalogPack(
  {
    id: "science-k2-fall-2026",
    title: "Science - K-2 - Fall 2026",
    subject: "science",
    gradeBand: "K",
    skillGraphRefs: ["ngss-k2-physical-science"],
    assets: [],
    activities: [
      {
        id: "science-k2-notice",
        title: "Notice pushes and pulls",
        skillId: "ngss.K-PS2-1",
        type: "narration",
        prompt: "Notice what changes when you gently push or pull an object.",
        difficulty: "intro",
      },
      {
        id: "science-k2-push-direction",
        title: "Which way does it roll?",
        skillId: "ngss.K-PS2-1",
        type: "multiple_choice",
        prompt: "You push a toy car away from you. Which way does it roll?",
        choices: [
          { id: "away", label: "Away from you", correct: true },
          { id: "toward", label: "Back toward you", correct: false },
          { id: "still", label: "It stays still", correct: false },
        ],
        difficulty: "core",
      },
      {
        id: "science-k2-choose",
        title: "Plan a sunlight test",
        skillId: "ngss.K-PS3-1",
        type: "multiple_choice",
        prompt: "Which approach helps us learn whether sunlight warms an object?",
        choices: [
          {
            id: "compare",
            label: "Put one rock in the sun and one in the shade, then feel both",
            correct: true,
          },
          { id: "one-rock", label: "Feel one rock only after it sat in the sun", correct: false },
          { id: "guess", label: "Ask a friend to guess which rock is warmer", correct: false },
        ],
        difficulty: "core",
      },
      {
        id: "science-k2-explain",
        title: "Explain your observation",
        skillId: "ngss.K-PS3-2",
        type: "voice",
        prompt: "Describe one observation and one question about light, heat, or motion.",
        // Open-ended science talk — explicitly non-assessed practice.
        freeForm: true,
        difficulty: "stretch",
      },
    ],
    defaultAdaptations: CATALOG_DEFAULT_ADAPTATIONS,
  },
  {
    standards: ["ngss.K-PS2-1", "ngss.K-PS3-1", "ngss.K-PS3-2"],
    releaseNotes:
      "Initial reviewed release: authored K-2 physical-science activities (push/pull motion and sunlight warming), serving all five functioning levels.",
  },
);

export const geographyK2Fall2026 = catalogPack(
  {
    id: "geography-k2-fall-2026",
    title: "Geography - K-2 - Fall 2026",
    subject: "geography",
    gradeBand: "K",
    skillGraphRefs: ["ncge-geography-k2"],
    assets: [],
    activities: [
      {
        id: "geography-k2-notice",
        title: "Notice landmarks",
        skillId: "ncge.k2.S1.1",
        type: "narration",
        prompt: "Notice landmarks that help you describe a familiar place.",
        difficulty: "intro",
      },
      {
        id: "geography-k2-choose",
        title: "Use the map key",
        skillId: "ncge.k2.S2.1",
        type: "multiple_choice",
        prompt: "Which approach helps you use a map to find a place?",
        choices: [
          {
            id: "key",
            label: "Find the symbol in the map key, then look for it on the map",
            correct: true,
          },
          { id: "color", label: "Color the map before reading it", correct: false },
          { id: "back", label: "Turn the map over and read the blank back", correct: false },
        ],
        difficulty: "core",
      },
      {
        id: "geography-k2-symbol",
        title: "What does the symbol mean?",
        skillId: "ncge.k2.S2.1",
        type: "multiple_choice",
        prompt: "A wavy blue line runs across the map. What does it usually show?",
        choices: [
          { id: "river", label: "A river", correct: true },
          { id: "road", label: "A paved road", correct: false },
          { id: "fence", label: "A fence", correct: false },
        ],
        difficulty: "core",
      },
      {
        id: "geography-k2-explain",
        title: "Describe a route",
        skillId: "ncge.k2.S3.1",
        type: "voice",
        prompt: "Describe a route using location words such as near, beside, or across.",
        // Open-ended route description — non-assessed practice.
        freeForm: true,
        difficulty: "stretch",
      },
    ],
    defaultAdaptations: CATALOG_DEFAULT_ADAPTATIONS,
  },
  {
    standards: ["ncge.k2.S1.1", "ncge.k2.S2.1", "ncge.k2.S3.1"],
    releaseNotes:
      "Initial reviewed release: authored K-2 geography activities (landmarks, map keys and symbols, location words), serving all five functioning levels.",
  },
);

export const history35Fall2026 = catalogPack(
  {
    id: "history-3-5-fall-2026",
    title: "History - Grades 3-5 - Fall 2026",
    subject: "social_studies",
    gradeBand: "3",
    skillGraphRefs: ["c3-social-studies-3-8"],
    assets: [],
    activities: [
      {
        id: "history-3-5-notice",
        title: "How historians work",
        skillId: "c3.3.D1.Q1",
        type: "narration",
        prompt: "Historians begin with a question and look for evidence from more than one source.",
        difficulty: "intro",
      },
      {
        id: "history-3-5-choose",
        title: "Compare two accounts",
        skillId: "c3.3.D2.His.1",
        type: "multiple_choice",
        prompt: "Which approach helps compare two accounts of the same event?",
        choices: [
          {
            id: "agree-disagree",
            label: "Read both accounts and note where they agree and disagree",
            correct: true,
          },
          {
            id: "longer",
            label: "Trust the longer account because longer means more accurate",
            correct: false,
          },
          {
            id: "newest",
            label: "Use only the account that was written most recently",
            correct: false,
          },
        ],
        difficulty: "core",
      },
      {
        id: "history-3-5-source",
        title: "Pick the primary source",
        skillId: "c3.3.D2.His.1",
        type: "multiple_choice",
        prompt: "Which of these is a PRIMARY source about a school opening in 1900?",
        choices: [
          { id: "diary", label: "A diary written by a student who was there", correct: true },
          { id: "textbook", label: "A textbook chapter written last year", correct: false },
          { id: "movie", label: "A cartoon movie set in the year 1900", correct: false },
        ],
        difficulty: "stretch",
      },
      {
        id: "history-3-5-explain",
        title: "Explain your evidence",
        skillId: "c3.3.D2.Civ.6",
        type: "voice",
        prompt: "Explain how one source supports or changes your understanding of an event.",
        // Open-ended evidence talk — non-assessed practice.
        freeForm: true,
        difficulty: "stretch",
      },
    ],
    defaultAdaptations: CATALOG_DEFAULT_ADAPTATIONS,
  },
  {
    standards: ["c3.3.D1.Q1", "c3.3.D2.His.1", "c3.3.D2.Civ.6"],
    releaseNotes:
      "Initial reviewed release: authored grades 3-5 history activities (questions, comparing accounts, primary sources), serving all five functioning levels.",
  },
);

export const lifeSkills6PlusFall2026 = catalogPack(
  {
    id: "life-skills-6-plus-fall-2026",
    title: "Life Skills - Grade 6+ - Fall 2026",
    subject: "life_skills",
    gradeBand: "6",
    skillGraphRefs: ["cec-life-skills-6-plus"],
    assets: [],
    activities: [
      {
        id: "life-skills-6-plus-notice",
        title: "What makes a plan useful",
        skillId: "cec.ls.6.ef.plan",
        type: "narration",
        prompt: "A useful plan names the goal, the first step, and the support you can ask for.",
        difficulty: "intro",
      },
      {
        id: "life-skills-6-plus-choose",
        title: "Make the routine stick",
        skillId: "cec.ls.6.daily.routine",
        type: "multiple_choice",
        prompt: "Which approach makes a daily routine easier to complete?",
        choices: [
          {
            id: "checklist",
            label: "Break it into small steps and check each one off",
            correct: true,
          },
          {
            id: "memory",
            label: "Keep every step in your head, even the ones you forget",
            correct: false,
          },
          { id: "hardest-last", label: "Save the hardest step for when you are most tired", correct: false },
        ],
        difficulty: "core",
      },
      {
        id: "life-skills-6-plus-first-step",
        title: "Choose the first step",
        skillId: "cec.ls.6.ef.plan",
        type: "multiple_choice",
        prompt: "Your goal is to pack your own lunch. What is the best FIRST step?",
        choices: [
          { id: "list", label: "List what you need: bag, food, drink", correct: true },
          { id: "eat", label: "Eat a snack so you are not hungry later", correct: false },
          { id: "wait", label: "Wait for someone to pack it with you", correct: false },
        ],
        difficulty: "core",
      },
      {
        id: "life-skills-6-plus-explain",
        title: "Ask for what you need",
        skillId: "cec.ls.6.advocacy.request",
        type: "voice",
        prompt: "Practise a clear, respectful request for help or an accommodation.",
        // Open-ended self-advocacy rehearsal — non-assessed practice.
        freeForm: true,
        difficulty: "stretch",
      },
    ],
    defaultAdaptations: CATALOG_DEFAULT_ADAPTATIONS,
  },
  {
    standards: ["cec.ls.6.ef.plan", "cec.ls.6.daily.routine", "cec.ls.6.advocacy.request"],
    releaseNotes:
      "Initial reviewed release: authored grade 6+ life-skills activities (planning, routines, self-advocacy), serving all five functioning levels.",
  },
);

export const creativeArtsK2Fall2026 = catalogPack(
  {
    id: "creative-arts-k2-fall-2026",
    title: "Creative Arts - K-2 - Fall 2026",
    subject: "creative_arts",
    gradeBand: "K",
    skillGraphRefs: ["ncas-creative-arts-k2"],
    assets: [],
    activities: [
      {
        id: "creative-arts-k2-notice",
        title: "Artists notice first",
        skillId: "ncas.arts.k2.create.imagine",
        type: "narration",
        prompt:
          "Artists notice colors, shapes, sounds, and movement, then turn an idea into something new.",
        difficulty: "intro",
      },
      {
        id: "creative-arts-k2-choose",
        title: "Improve a first draft",
        skillId: "ncas.arts.k2.create.draft",
        type: "multiple_choice",
        prompt: "Which approach helps an artist improve a first draft?",
        choices: [
          {
            id: "one-change",
            label: "Look at the draft, pick one part to change, and try it",
            correct: true,
          },
          {
            id: "restart",
            label: "Throw the draft away and start from nothing every time",
            correct: false,
          },
          { id: "copy", label: "Copy a classmate's finished artwork instead", correct: false },
        ],
        difficulty: "core",
      },
      {
        id: "creative-arts-k2-warm-cool",
        title: "Warm or cool colors",
        skillId: "ncas.arts.k2.create.imagine",
        type: "multiple_choice",
        prompt: "You want your painting of the sun to feel WARM. Which colors fit best?",
        choices: [
          { id: "warm", label: "Red, orange, and yellow", correct: true },
          { id: "cool", label: "Blue, green, and purple", correct: false },
          { id: "none", label: "Only black and gray", correct: false },
        ],
        difficulty: "core",
      },
      {
        id: "creative-arts-k2-explain",
        title: "Talk about your choice",
        skillId: "ncas.arts.k2.respond.connect",
        type: "voice",
        prompt: "Describe one choice you made and what you want the audience to notice.",
        // Open-ended artist talk — non-assessed practice.
        freeForm: true,
        difficulty: "stretch",
      },
    ],
    defaultAdaptations: CATALOG_DEFAULT_ADAPTATIONS,
  },
  {
    standards: [
      "ncas.arts.k2.create.imagine",
      "ncas.arts.k2.create.draft",
      "ncas.arts.k2.respond.connect",
    ],
    releaseNotes:
      "Initial reviewed release: authored K-2 creative-arts activities (imagining, drafting and revising, responding), serving all five functioning levels.",
  },
);

export const selK2Fall2026 = catalogPack(
  {
    id: "sel-k2-fall-2026",
    title: "Social-Emotional Learning - K-2 - Fall 2026",
    subject: "sel",
    gradeBand: "K",
    skillGraphRefs: ["casel-sel-k2"],
    assets: [],
    activities: [
      {
        id: "sel-k2-notice",
        title: "Notice the feeling",
        skillId: "casel.k2.self_awareness.feelings",
        type: "narration",
        prompt: "Notice a feeling and where it shows up in your body.",
        difficulty: "intro",
      },
      {
        id: "sel-k2-choose",
        title: "Ready to learn",
        skillId: "casel.k2.self_management.calm",
        type: "multiple_choice",
        prompt: "Which approach can help your body feel ready to learn?",
        choices: [
          { id: "breaths", label: "Take three slow belly breaths", correct: true },
          {
            id: "hold",
            label: "Hold your breath until the feeling goes away",
            correct: false,
          },
          { id: "shout", label: "Run around the room shouting", correct: false },
        ],
        difficulty: "core",
      },
      {
        id: "sel-k2-body-clues",
        title: "Body clues",
        skillId: "casel.k2.self_awareness.feelings",
        type: "multiple_choice",
        prompt: "Your shoulders are tight and your tummy feels fluttery. What might that mean?",
        choices: [
          { id: "nervous", label: "You may be feeling nervous", correct: true },
          { id: "sleepy", label: "You are definitely just sleepy", correct: false },
          { id: "nothing", label: "Bodies never give clues about feelings", correct: false },
        ],
        difficulty: "core",
      },
      {
        id: "sel-k2-explain",
        title: "Words that work",
        skillId: "casel.k2.relationship.share",
        type: "voice",
        prompt: "Practise words you can use to share, join, or ask for space.",
        // Open-ended social rehearsal — non-assessed practice.
        freeForm: true,
        difficulty: "stretch",
      },
    ],
    defaultAdaptations: CATALOG_DEFAULT_ADAPTATIONS,
  },
  {
    standards: [
      "casel.k2.self_awareness.feelings",
      "casel.k2.self_management.calm",
      "casel.k2.relationship.share",
    ],
    releaseNotes:
      "Initial reviewed release: authored K-2 SEL activities (naming feelings, calming strategies, relationship words), serving all five functioning levels.",
  },
);

export const musicK2Fall2026 = catalogPack(
  {
    id: "music-k2-fall-2026",
    title: "Music - K-2 - Fall 2026",
    subject: "music",
    gradeBand: "K",
    skillGraphRefs: ["ncas-music-k2"],
    assets: [],
    activities: [
      {
        id: "music-k2-notice",
        title: "Listen for the beat",
        skillId: "ncas.music.k2.respond.fast_slow",
        type: "narration",
        prompt: "Listen for a steady beat and notice whether the music feels fast or slow.",
        difficulty: "intro",
      },
      {
        id: "music-k2-choose",
        title: "Keep the beat together",
        skillId: "ncas.music.k2.perform.steady_beat",
        type: "multiple_choice",
        prompt: "Which approach helps a group keep the same beat?",
        choices: [
          {
            id: "leader",
            label: "Watch the leader and clap together on each count",
            correct: true,
          },
          { id: "own-speed", label: "Everyone claps at their own speed", correct: false },
          { id: "fastest", label: "Clap as fast as you can to finish first", correct: false },
        ],
        difficulty: "core",
      },
      {
        id: "music-k2-fast-slow",
        title: "Fast or slow?",
        skillId: "ncas.music.k2.respond.fast_slow",
        type: "multiple_choice",
        prompt: "A lullaby helps a baby fall asleep. How does its beat usually feel?",
        choices: [
          { id: "slow", label: "Slow and gentle", correct: true },
          { id: "fast", label: "Fast like a race", correct: false },
          { id: "random", label: "It jumps between speeds at random", correct: false },
        ],
        difficulty: "core",
      },
      {
        id: "music-k2-explain",
        title: "Make a rhythm",
        skillId: "ncas.music.k2.create.idea",
        type: "voice",
        prompt: "Clap or describe a short rhythm, then explain how it changes.",
        // Open-ended rhythm creation — non-assessed practice.
        freeForm: true,
        difficulty: "stretch",
      },
    ],
    defaultAdaptations: CATALOG_DEFAULT_ADAPTATIONS,
  },
  {
    standards: [
      "ncas.music.k2.create.idea",
      "ncas.music.k2.perform.steady_beat",
      "ncas.music.k2.respond.fast_slow",
    ],
    releaseNotes:
      "Initial reviewed release: authored K-2 music activities (steady beat, fast/slow listening, rhythm creation), serving all five functioning levels.",
  },
);

export const peHealthK2Fall2026 = catalogPack(
  {
    id: "pe-health-k2-fall-2026",
    title: "PE and Health - K-2 - Fall 2026",
    subject: "pe_health",
    gradeBand: "K",
    skillGraphRefs: ["shape-pe-health-k2"],
    assets: [],
    activities: [
      {
        id: "pe-health-k2-notice",
        title: "Safe movement starts with noticing",
        skillId: "shape.k2.s1.locomotor",
        type: "narration",
        prompt: "Safe movement starts by noticing your space, your body, and the people nearby.",
        difficulty: "intro",
      },
      {
        id: "pe-health-k2-choose",
        title: "Warm up first",
        skillId: "shape.k2.s3.warmup",
        type: "multiple_choice",
        prompt: "Which approach prepares your body before active play?",
        choices: [
          {
            id: "warmup",
            label: "March in place and stretch your arms and legs",
            correct: true,
          },
          { id: "sprint", label: "Sprint as fast as you can right away", correct: false },
          { id: "sit", label: "Sit very still with your eyes closed", correct: false },
        ],
        difficulty: "core",
      },
      {
        id: "pe-health-k2-healthy-choice",
        title: "Thirsty after play",
        skillId: "shape.k2.health.choose",
        type: "multiple_choice",
        prompt: "You are thirsty after running at recess. Which drink helps your body most?",
        choices: [
          { id: "water", label: "Water", correct: true },
          { id: "soda", label: "A fizzy soda", correct: false },
          { id: "nothing", label: "Nothing until dinner", correct: false },
        ],
        difficulty: "core",
      },
      {
        id: "pe-health-k2-explain",
        title: "Show a safe move",
        skillId: "shape.k2.health.choose",
        type: "voice",
        prompt: "Describe or demonstrate one safe movement and one healthy choice.",
        // Open-ended demonstration — non-assessed practice.
        freeForm: true,
        difficulty: "stretch",
      },
    ],
    defaultAdaptations: CATALOG_DEFAULT_ADAPTATIONS,
  },
  {
    standards: ["shape.k2.s1.locomotor", "shape.k2.s3.warmup", "shape.k2.health.choose"],
    releaseNotes:
      "Initial reviewed release: authored K-2 PE and health activities (spatial awareness, warm-ups, healthy choices), serving all five functioning levels.",
  },
);

export const speechEarlyFall2026 = catalogPack(
  {
    id: "speech-early-fall-2026",
    title: "Speech and Communication - Early Years - Fall 2026",
    subject: "speech",
    gradeBand: "PRE_K",
    skillGraphRefs: ["asha-speech-early"],
    assets: [],
    activities: [
      {
        id: "speech-early-notice",
        title: "Many ways to communicate",
        skillId: "asha.early.artic.initial",
        type: "narration",
        prompt: "Communication can use speech, sounds, signs, gestures, pictures, or AAC.",
        difficulty: "intro",
      },
      {
        id: "speech-early-choose",
        title: "Help your partner understand",
        skillId: "asha.early.aac.request",
        type: "multiple_choice",
        prompt: "Which approach helps a communication partner understand your request?",
        choices: [
          {
            id: "point-look",
            label: "Point to the picture or say the word while looking at your partner",
            correct: true,
          },
          { id: "whisper-away", label: "Whisper the word while facing away", correct: false },
          {
            id: "wait-guess",
            label: "Stay silent and wait for your partner to guess",
            correct: false,
          },
        ],
        difficulty: "core",
      },
      {
        id: "speech-early-more",
        title: "Ask for more",
        skillId: "asha.early.aac.request",
        type: "multiple_choice",
        prompt: "Snack time! You want another cracker. Which message asks for it?",
        choices: [
          { id: "more-please", label: "“More, please” or the MORE symbol", correct: true },
          { id: "all-done", label: "“All done” or the ALL-DONE symbol", correct: false },
          { id: "no", label: "“No” while pushing the plate away", correct: false },
        ],
        difficulty: "core",
      },
      {
        id: "speech-early-explain",
        title: "Take your turn",
        skillId: "asha.early.convo.turn",
        type: "voice",
        prompt: "Take a communication turn in the way that works best for you.",
        // Any modality counts — explicitly non-assessed practice.
        freeForm: true,
        difficulty: "stretch",
      },
    ],
    defaultAdaptations: CATALOG_DEFAULT_ADAPTATIONS,
  },
  {
    standards: ["asha.early.artic.initial", "asha.early.aac.request", "asha.early.convo.turn"],
    releaseNotes:
      "Initial reviewed release: authored early-years speech and AAC activities (requesting, turn-taking, multimodal communication), serving all five functioning levels.",
  },
);

export const stemEngineering35Fall2026 = catalogPack(
  {
    id: "stem-engineering-3-5-fall-2026",
    title: "STEM Engineering - Grades 3-5 - Fall 2026",
    subject: "stem_engineering",
    gradeBand: "3",
    skillGraphRefs: ["ngss-engineering-design-3-5"],
    assets: [],
    activities: [
      {
        id: "stem-engineering-3-5-notice",
        title: "How engineers start",
        skillId: "ngss.eng.3-5.ETS1-1",
        type: "narration",
        prompt: "Engineers define the problem, identify constraints, and test more than one idea.",
        difficulty: "intro",
      },
      {
        id: "stem-engineering-3-5-choose",
        title: "Get useful evidence",
        skillId: "ngss.eng.3-5.ETS1-2",
        type: "multiple_choice",
        prompt: "Which approach produces useful evidence during a design test?",
        choices: [
          {
            id: "one-variable",
            label: "Change one thing at a time and record what happens",
            correct: true,
          },
          {
            id: "all-at-once",
            label: "Change everything at once so the test goes faster",
            correct: false,
          },
          { id: "eyeball", label: "Skip measuring and rely on how it looked", correct: false },
        ],
        difficulty: "core",
      },
      {
        id: "stem-engineering-3-5-constraint",
        title: "Spot the constraint",
        skillId: "ngss.eng.3-5.ETS1-1",
        type: "multiple_choice",
        prompt:
          "Your bridge must hold 10 marbles and use only 20 straws. Which of these is a CONSTRAINT?",
        choices: [
          { id: "straws", label: "Using no more than 20 straws", correct: true },
          { id: "color", label: "Choosing your favorite color of straw", correct: false },
          { id: "name", label: "Giving the bridge a cool name", correct: false },
        ],
        difficulty: "core",
      },
      {
        id: "stem-engineering-3-5-explain",
        title: "Iterate out loud",
        skillId: "ngss.eng.3-5.ETS1-3.iterate",
        type: "voice",
        prompt: "Explain one design change you would make after a test.",
        // Open-ended iteration talk — non-assessed practice.
        freeForm: true,
        difficulty: "stretch",
      },
    ],
    defaultAdaptations: CATALOG_DEFAULT_ADAPTATIONS,
  },
  {
    standards: ["ngss.eng.3-5.ETS1-1", "ngss.eng.3-5.ETS1-2", "ngss.eng.3-5.ETS1-3.iterate"],
    releaseNotes:
      "Initial reviewed release: authored grades 3-5 engineering-design activities (problems and constraints, fair tests, iteration), serving all five functioning levels.",
  },
);

export const worldLanguagesNoviceLowFall2026 = catalogPack(
  {
    id: "world-languages-novice-low-fall-2026",
    title: "World Languages - Novice Low - Fall 2026",
    subject: "world_languages",
    // ACTFL Novice Low anchors the middle-school entry point of the
    // `actfl-world-languages-novice-low` graph (grade band 6); the K-5
    // slice ships separately as world-languages-k-fall-2026.
    gradeBand: "6",
    skillGraphRefs: ["actfl-world-languages-novice-low"],
    assets: [],
    activities: [
      {
        id: "world-languages-novice-low-notice",
        title: "Listen for the greeting",
        skillId: "actfl.nl.com.greet",
        type: "narration",
        prompt:
          "Listen for a greeting, notice the sounds, and respond in a way that fits the context.",
        difficulty: "intro",
      },
      {
        id: "world-languages-novice-low-choose",
        title: "When a word is new",
        skillId: "actfl.nl.com.ask",
        type: "multiple_choice",
        prompt: "Which approach helps when you do not understand a new word?",
        choices: [
          {
            id: "ask-repeat",
            label: "Ask the speaker to repeat it slowly or show a gesture",
            correct: true,
          },
          {
            id: "pretend",
            label: "Pretend you understood and change the topic",
            correct: false,
          },
          {
            id: "give-up",
            label: "Stop listening for the rest of the conversation",
            correct: false,
          },
        ],
        difficulty: "core",
      },
      {
        id: "world-languages-novice-low-greeting-fit",
        title: "Match the greeting",
        skillId: "actfl.nl.com.greet",
        type: "multiple_choice",
        prompt: "You meet your teacher in the morning. Which greeting fits best?",
        choices: [
          { id: "formal", label: "A polite “good morning” greeting", correct: true },
          { id: "slang", label: "Slang you only use with close friends", correct: false },
          { id: "silence", label: "Walking past without responding", correct: false },
        ],
        difficulty: "core",
      },
      {
        id: "world-languages-novice-low-explain",
        title: "Compare languages",
        skillId: "actfl.nl.compare.languages",
        type: "voice",
        prompt:
          "Practise a greeting or simple question, then compare it with a language you know.",
        // Open-ended comparison — non-assessed practice.
        freeForm: true,
        difficulty: "stretch",
      },
    ],
    defaultAdaptations: CATALOG_DEFAULT_ADAPTATIONS,
  },
  {
    standards: ["actfl.nl.com.greet", "actfl.nl.com.ask", "actfl.nl.compare.languages"],
    releaseNotes:
      "Initial reviewed release: authored Novice Low world-languages activities (greetings, clarification strategies, language comparison), serving all five functioning levels.",
  },
);

export const AUTHORED_SUBJECT_PACKS = [
  scienceK2Fall2026,
  geographyK2Fall2026,
  history35Fall2026,
  lifeSkills6PlusFall2026,
  creativeArtsK2Fall2026,
  selK2Fall2026,
  musicK2Fall2026,
  peHealthK2Fall2026,
  speechEarlyFall2026,
  stemEngineering35Fall2026,
  worldLanguagesNoviceLowFall2026,
] as const;
