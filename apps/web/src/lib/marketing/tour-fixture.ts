import type { AnswerReveal, Lesson, RenderProfile, Step, TutorShellIdentity } from "@aivo/lesson-shell/client";

/**
 * The product tour's synthetic learner (D02).
 *
 * Shapes are the REAL product contracts — `RenderProfile`, `Lesson`/`Step`,
 * `AnswerReveal`, `TutorShellIdentity` — so the tour cannot claim a field the
 * backend lacks. Every learner-facing string lives in
 * `marketing.gtm.tour.walkthrough.data` and arrives through `t`, which is why
 * the fixture is built by a function: the same fixture renders in all ten
 * locales. The lesson is authored key-free (A06): no `choices[].correct`, no
 * `answer`, no `masteryDelta`. The right answer exists only as `TOUR_REVEAL`,
 * a separate object handed to the renderer the way a solve-together verdict
 * hands `AnswerResponse.reveal` to the live shell.
 */

/** Where a profile row came from. Never conflated: a reported preference is not a result. */
export type TourProvenance = "observed" | "adult_reported" | "not_assessed";
/** How a session-summary row was earned. Supported work is never reported as mastery. */
export type TourWorkOutcome = "independent" | "supported" | "not_assessed";
/** The two support configurations the tour switches between. */
export type TourSupportConfig = "focus" | "aac";

export interface TourProfileRow {
  id: "numbersTo20" | "stories" | "twoStep";
  provenance: TourProvenance;
  text: string;
}

export interface TourSummaryRow {
  id: "ordered" | "shared" | "twoStep";
  outcome: TourWorkOutcome;
  text: string;
}

export interface TourFixture {
  learnerName: string;
  tutor: TutorShellIdentity;
  profile: TourProfileRow[];
  /** Adult-facing rationale for the next activity, derived from the profile rows. */
  reason: string;
  renderProfiles: Record<TourSupportConfig, RenderProfile>;
  lesson: Lesson;
  /** Index into `lesson.steps` of the mcq step the tour renders through the real ChoiceGrid. */
  demoStepIndex: number;
  summary: TourSummaryRow[];
  facts: typeof TOUR_FACTS;
}

/** Translator scoped to `marketing.gtm.tour.walkthrough.data`. */
export type TourTranslate = (key: string) => string;

export const TOUR_SUPPORT_CONFIGS: readonly TourSupportConfig[] = ["focus", "aac"];

export const TOUR_DEMO_STEP_ID = "tour-practice-share";

/**
 * The server-authorized reveal for the demo step: "3 snacks" is choice index
 * 1. This is the ONLY place the tour knows the answer, and it never travels
 * on the step.
 */
export const TOUR_REVEAL: AnswerReveal = { choiceIndexes: [1] };

/**
 * Capabilities the tour may state. Syllabus / weekly-plan alignment is stated
 * only as the product supports it today: a supported LMS connection where
 * available, or syllabus and weekly-plan uploads (the same wording the
 * discovery and continuity copy carry).
 */
export const TOUR_FACTS = { syllabusAlignmentSupported: true } as const;

/** Nova's shell identity, mirrored from the lesson-shell registry (asserted equal in the fixture test). */
export const TOUR_TUTOR: TutorShellIdentity = {
  slug: "nova",
  name: "Nova",
  emoji: "🔢",
  subject: "Math",
  color: "#7C3AED",
  tint: "#F5F3FF",
  border: "#DDD6FE",
  promise: "We take math one small step at a time.",
  shell: "Math workspace",
  shellName: "Math workspace",
};

/** Learner-friendly support chips per configuration; each id is a catalog key under `renderProfiles.<cfg>.supports`. */
const SUPPORT_CHIPS: Record<TourSupportConfig, readonly string[]> = {
  focus: ["readAloud", "onePrompt", "breaks"],
  aac: ["switchScan", "twoChoices", "largeText", "extraWait"],
};

/**
 * The render flags of each configuration. Only the fields on the real
 * `RenderProfile` exist here, so a flag the shell does not consume cannot be
 * demonstrated.
 */
const SUPPORT_FLAGS: Record<TourSupportConfig, Omit<RenderProfile, "supports" | "brainLine">> = {
  focus: {
    readAloudAuto: true,
    chunking: true,
    reducedChoices: false,
    largeText: false,
    visualsFirst: false,
    simplifiedCopy: false,
    breakReminders: true,
    confidenceGoal: true,
    voiceSupport: true,
    extraWaitTime: false,
    reducedMotion: false,
    highContrast: false,
    switchScan: false,
  },
  aac: {
    readAloudAuto: true,
    chunking: true,
    reducedChoices: true,
    largeText: true,
    visualsFirst: true,
    simplifiedCopy: true,
    breakReminders: true,
    confidenceGoal: true,
    voiceSupport: false,
    extraWaitTime: true,
    reducedMotion: true,
    highContrast: false,
    switchScan: true,
  },
};

const PROFILE_ROWS: ReadonlyArray<Pick<TourProfileRow, "id" | "provenance">> = [
  { id: "numbersTo20", provenance: "observed" },
  { id: "stories", provenance: "adult_reported" },
  { id: "twoStep", provenance: "not_assessed" },
];

const SUMMARY_ROWS: ReadonlyArray<Pick<TourSummaryRow, "id" | "outcome">> = [
  { id: "ordered", outcome: "independent" },
  { id: "shared", outcome: "supported" },
  { id: "twoStep", outcome: "not_assessed" },
];

function renderProfile(cfg: TourSupportConfig, t: TourTranslate): RenderProfile {
  return {
    ...SUPPORT_FLAGS[cfg],
    supports: SUPPORT_CHIPS[cfg].map((id) => t(`renderProfiles.${cfg}.supports.${id}`)),
    brainLine: t(`renderProfiles.${cfg}.brainLine`),
  };
}

/** The wire-shaped demo step: an mcq with hints and a reduced subset that keeps the revealed choice, and no key. */
function demoStep(t: TourTranslate): Step {
  return {
    id: TOUR_DEMO_STEP_ID,
    stage: "practice",
    kind: "mcq",
    prompt: t("lesson.demo.prompt"),
    simplePrompt: t("lesson.demo.simplePrompt"),
    choices: ["two", "three", "four", "six"].map((id) => ({ t: t(`lesson.demo.choices.${id}`), e: "🍪" })),
    // The 2-item field for switch scanning. It keeps index 1 (TOUR_REVEAL),
    // as the engine guarantees for a live reduced subset.
    reduced: [0, 1],
    hints: [t("lesson.demo.hints.piles"), t("lesson.demo.hints.dealOut")],
    anotherWay: t("lesson.demo.anotherWay"),
    brainWhy: t("lesson.demo.brainWhy"),
    difficultyTier: "core",
    noHintPenalty: true,
  };
}

function lesson(t: TourTranslate): Lesson {
  return {
    title: t("lesson.title"),
    objective: t("lesson.objective"),
    why: t("lesson.why"),
    already: [t("lesson.already.countTo20"), t("lesson.already.orderNumbers")],
    byEnd: t("lesson.byEnd"),
    skillCode: "MATH.K2.EQUAL-SHARING",
    steps: [
      { id: "tour-welcome", stage: "ready", kind: "welcome", prompt: t("lesson.welcome"), hints: [] },
      { id: "tour-learn", stage: "learn", kind: "teach", prompt: t("lesson.why"), hints: [] },
      demoStep(t),
      { id: "tour-reflect", stage: "reflect", kind: "reflect", prompt: t("lesson.reflect"), hints: [] },
    ],
    nextUp: t("lesson.nextUp"),
    homeworkTie: null,
  };
}

export function buildTourFixture(t: TourTranslate): TourFixture {
  return {
    learnerName: t("learner.name"),
    tutor: TOUR_TUTOR,
    profile: PROFILE_ROWS.map((row) => ({ ...row, text: t(`profile.rows.${row.id}`) })),
    reason: t("reason"),
    renderProfiles: { focus: renderProfile("focus", t), aac: renderProfile("aac", t) },
    lesson: lesson(t),
    demoStepIndex: 2,
    summary: SUMMARY_ROWS.map((row) => ({ ...row, text: t(`summary.rows.${row.id}`) })),
    facts: TOUR_FACTS,
  };
}
