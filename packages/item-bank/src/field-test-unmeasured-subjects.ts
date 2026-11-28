/**
 * LJ WS6 — Field-Test Uncalibrated Baseline Item Candidates for the 9 Unmeasured Subjects.
 *
 * Covers every platform subject previously lacking baseline/field-test items:
 *   geography, coding, world_languages, stem_engineering, executive_function,
 *   music, creative_arts, pe_health, life_skills.
 *
 * Governance rule:
 *   - Every item is marked `calibrationStatus: "uncalibrated"`,
 *     `reviewStatus: "pending_human_review"`, `approvedBy: null`, and
 *     `fieldTestOnly: true` (variant `status: "experimental"`, `cohortWeight: 0`).
 *   - Kept completely separate from `production.ts` so serving production
 *     calibration counts and `production-manifest.test.ts` remain untouched.
 */
import type { Item } from "./types.js";

export const UNMEASURED_BASELINE_SUBJECTS = [
  "geography",
  "coding",
  "world_languages",
  "stem_engineering",
  "executive_function",
  "music",
  "creative_arts",
  "pe_health",
  "life_skills",
] as const;
export type UnmeasuredBaselineSubject = (typeof UNMEASURED_BASELINE_SUBJECTS)[number];

export interface FieldTestItemCandidate extends Item {
  subject: UnmeasuredBaselineSubject;
  gradeBand: "3-5" | "6-8" | "9-12";
  calibrationStatus: "uncalibrated";
  reviewStatus: "pending_human_review";
  approvedBy: null;
  fieldTestOnly: true;
}

interface CandidateSeed {
  id: string;
  subject: UnmeasuredBaselineSubject;
  gradeBand: "3-5" | "6-8" | "9-12";
  skillId: string;
  stem: string;
  choices: readonly string[];
  correctIndex: number;
}

const SEEDS: readonly CandidateSeed[] = [
  // geography
  {
    id: "ft-geo-35-01",
    subject: "geography",
    gradeBand: "3-5",
    skillId: "GEO.35.MAP.1",
    stem: "On a standard map with North at the top, which direction do you travel from the left side to the right side?",
    choices: ["East", "West", "North", "South"],
    correctIndex: 0,
  },
  {
    id: "ft-geo-68-02",
    subject: "geography",
    gradeBand: "6-8",
    skillId: "GEO.68.CLIM.1",
    stem: "Why do coastal cities usually have milder winter temperatures than inland cities at the same latitude?",
    choices: [
      "Ocean water stores and releases heat more slowly than land",
      "Coastal cities are always closer to the equator",
      "Inland cities receive no sunlight in winter",
      "Oceans block all wind currents",
    ],
    correctIndex: 0,
  },
  // coding
  {
    id: "ft-cod-35-01",
    subject: "coding",
    gradeBand: "3-5",
    skillId: "CS.35.LOOP.1",
    stem: "A robot runs: repeat 3 times { move forward 2 steps }. How many steps forward does it move in total?",
    choices: ["6 steps", "5 steps", "2 steps", "9 steps"],
    correctIndex: 0,
  },
  {
    id: "ft-cod-68-02",
    subject: "coding",
    gradeBand: "6-8",
    skillId: "CS.68.COND.1",
    stem: "If x = 7, what does `if (x > 5) print('A') else print('B')` output?",
    choices: ["A", "B", "7", "AB"],
    correctIndex: 0,
  },
  // world_languages
  {
    id: "ft-wl-35-01",
    subject: "world_languages",
    gradeBand: "3-5",
    skillId: "WL.ES.GREET.1",
    stem: "In Spanish, which greeting is most appropriate in the morning?",
    choices: ["Buenos días", "Buenas noches", "Hasta mañana", "Adiós"],
    correctIndex: 0,
  },
  {
    id: "ft-wl-68-02",
    subject: "world_languages",
    gradeBand: "6-8",
    skillId: "WL.ES.CONV.2",
    stem: "Choose the sentence that means 'We study science on Tuesday.'",
    choices: [
      "Estudiamos ciencias el martes.",
      "Estudio música el viernes.",
      "Comemos frutas el lunes.",
      "Escriben cartas el domingo.",
    ],
    correctIndex: 0,
  },
  // stem_engineering
  {
    id: "ft-eng-35-01",
    subject: "stem_engineering",
    gradeBand: "3-5",
    skillId: "ENG.35.DES.1",
    stem: "After testing a paper bridge prototype that bends in the middle, what is the best next engineering step?",
    choices: [
      "Identify why it bent, fold or reinforce the deck, and test again",
      "Stop testing and change the rules",
      "Throw away the test notes",
      "Guess the weight it holds without testing",
    ],
    correctIndex: 0,
  },
  {
    id: "ft-eng-68-02",
    subject: "stem_engineering",
    gradeBand: "6-8",
    skillId: "ENG.68.CONSTR.2",
    stem: "Why do engineers test one design change at a time when comparing prototypes?",
    choices: [
      "So they can tell which specific change caused the performance difference",
      "Because two changes cannot fit on paper",
      "To make testing take longer",
      "So results cannot be measured",
    ],
    correctIndex: 0,
  },
  // executive_function
  {
    id: "ft-ef-35-01",
    subject: "executive_function",
    gradeBand: "3-5",
    skillId: "EF.35.PLAN.1",
    stem: "You have a science poster due in 4 days. Which plan helps you finish without rushing?",
    choices: [
      "Split it into 4 small daily tasks: research, sketch, build, and check",
      "Wait until the morning it is due",
      "Start all four parts at once without a list",
      "Skip reading the project directions",
    ],
    correctIndex: 0,
  },
  {
    id: "ft-ef-68-02",
    subject: "executive_function",
    gradeBand: "6-8",
    skillId: "EF.68.PRIO.2",
    stem: "You have 30 minutes tonight: a math quiz tomorrow and an optional club flyer due next Friday. Which should you tackle first?",
    choices: [
      "Review for tomorrow's math quiz first",
      "Design next week's optional flyer first",
      "Reorganize old folders from last semester",
      "Do neither and hope for extra time",
    ],
    correctIndex: 0,
  },
  // music
  {
    id: "ft-mus-35-01",
    subject: "music",
    gradeBand: "3-5",
    skillId: "MUS.35.RHY.1",
    stem: "In 4/4 time, how many quarter-note beats fill one complete measure?",
    choices: ["4 beats", "2 beats", "3 beats", "8 beats"],
    correctIndex: 0,
  },
  {
    id: "ft-mus-68-02",
    subject: "music",
    gradeBand: "6-8",
    skillId: "MUS.68.DYN.2",
    stem: "What does the dynamic marking `piano` (p) instruct a musician to play?",
    choices: ["Softly", "Very loudly", "Faster", "With a sudden stop"],
    correctIndex: 0,
  },
  // creative_arts
  {
    id: "ft-art-35-01",
    subject: "creative_arts",
    gradeBand: "3-5",
    skillId: "ART.35.COL.1",
    stem: "Which pair of primary colors mixes to make green?",
    choices: ["Blue and yellow", "Red and blue", "Red and yellow", "Black and white"],
    correctIndex: 0,
  },
  {
    id: "ft-art-68-02",
    subject: "creative_arts",
    gradeBand: "6-8",
    skillId: "ART.68.COMP.2",
    stem: "How does high light-dark value contrast guide a viewer's eye in a drawing?",
    choices: [
      "It draws attention to the focal point",
      "It makes every area blend equally",
      "It removes all sense of depth",
      "It prevents shapes from being seen",
    ],
    correctIndex: 0,
  },
  // pe_health
  {
    id: "ft-pe-35-01",
    subject: "pe_health",
    gradeBand: "3-5",
    skillId: "PE.35.WARM.1",
    stem: "Why is a gentle 3-minute warm-up helpful before vigorous running or sports?",
    choices: [
      "It gradually raises heart rate and prepares muscles and joints to move safely",
      "It makes you too tired to play",
      "It replaces drinking water",
      "It stops your heart from beating faster",
    ],
    correctIndex: 0,
  },
  {
    id: "ft-pe-68-02",
    subject: "pe_health",
    gradeBand: "6-8",
    skillId: "PE.68.HYDR.2",
    stem: "During a warm afternoon soccer practice, which habit best supports safe hydration?",
    choices: [
      "Taking small water breaks before, during, and after activity",
      "Waiting until after practice ends to drink any water",
      "Drinking only sugary soda",
      "Skipping rest breaks in hot weather",
    ],
    correctIndex: 0,
  },
  // life_skills
  {
    id: "ft-ls-35-01",
    subject: "life_skills",
    gradeBand: "3-5",
    skillId: "LS.35.SAFE.1",
    stem: "Before crossing a street at a crosswalk, what is the safest routine?",
    choices: [
      "Stop at the curb, look left-right-left, and wait for vehicles to stop",
      "Run across while looking down at a backpack",
      "Cross between parked cars without looking",
      "Assume cars always see you",
    ],
    correctIndex: 0,
  },
  {
    id: "ft-ls-68-02",
    subject: "life_skills",
    gradeBand: "6-8",
    skillId: "LS.68.BUDG.2",
    stem: "You earn $20 mowing a lawn and want to save 25% before spending the rest. How much goes into savings?",
    choices: ["$5", "$2", "$10", "$15"],
    correctIndex: 0,
  },
];

export const UNMEASURED_SUBJECT_FIELD_TEST_ITEMS: readonly FieldTestItemCandidate[] = SEEDS.map((s) => ({
  id: s.id,
  skillId: s.skillId,
  subject: s.subject,
  gradeBand: s.gradeBand,
  calibrationStatus: "uncalibrated" as const,
  reviewStatus: "pending_human_review" as const,
  approvedBy: null,
  fieldTestOnly: true as const,
  authoringMeta: {
    dataOrigin: "synthetic",
    calibrationStatus: "uncalibrated",
    reviewStatus: "pending_human_review",
    subject: s.subject,
    gradeBand: s.gradeBand,
  },
  variants: [
    {
      id: `${s.id}@0.1.0-fieldtest`,
      itemId: s.id,
      version: "0.1.0-fieldtest",
      status: "experimental" as const,
      cohortWeight: 0,
      publishedAt: "2026-11-28T00:00:00Z",
      defectCount: 0,
      surfaceType: "choice_grid" as const,
      body: {
        stem: s.stem,
        choices: [...s.choices],
        correctIndex: s.correctIndex,
        calibrationStatus: "uncalibrated",
        fieldTestOnly: true,
      },
    },
  ],
}));
