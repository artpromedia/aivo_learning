/**
 * All-tutors six-stage lesson templates — built from the design-approved
 * content in `@aivo/content-pack/lessons` (Adaptive Lesson Shell design
 * package, `all-tutors-data.js`), completing the canonical
 * Ready → Learn → Guided → Practice → Show → Reflect path for every tutor:
 *
 *   Ready    `welcome` + `checkin`      lesson meta + shared check-in chips
 *   Learn    `teach` (1 idea per chunk) tutor teach card + vocab chips
 *   Guided   we-try-together item       design `guidedShow[slug].guided`
 *   Practice signature scene            seeded SceneSpec (`scenes/all-tutors.ts`)
 *   Show     check (1.5× weight)        design `guidedShow[slug].show`
 *   Reflect  `exit` confidence chips    shared reflect chips
 *
 * Credit ladder stays with the scorer: base 8, Show checks 12 (`isCheck`),
 * first Show hint free (`noHintPenalty`). Items with `kind: "exit"` have no
 * wrong answers (Muse: reflection replaces scoring), so they carry neither
 * `isCheck` nor a correct choice.
 */
import { getSeedScene } from "@aivo/content-pack/scenes";
import {
  ALL_TUTORS_CHECKIN,
  ALL_TUTORS_LESSON_CONTENT,
  ALL_TUTORS_REFLECT,
  type AllTutorsLessonContent,
  type AllTutorsMcqItem,
} from "@aivo/content-pack/lessons";
import { sceneToStep } from "../scene-steps.js";
import { stepSchema, type LessonTemplate, type Step } from "../types.js";
import { generateTeachingSegment } from "../teaching-generators.js";

/**
 * BX01: the skill-graph ids each all-tutors entry lesson gives evidence for.
 * First id = the K-band graph skill the lesson's copy actually exercises;
 * second = the tutor's PreK-foundations skill, which is the planner's first
 * K target (09 report Appendix A), so a K learner's first session binds.
 */
const ALL_TUTORS_GRAPH_SKILLS: Record<string, string[]> = {
  nova: ["ccss-math.K.CC.A.1", "prek.math.notice-quantity"],
  sage: ["ccss-ela.K.RF.3", "prek.ela.listen-respond"],
  spark: ["ngss.K-PS2-2", "prek.science.observe"],
  chrono: ["c3.k2.D2.His.1", "prek.social-studies.community-role"],
  pixel: ["csta.1A.AP.10", "prek.coding.sequence"],
  echo: ["asha.early.artic.initial", "prek.speech.take-turn"],
  harmony: ["casel.k2.self_awareness.feelings", "prek.sel.name-feeling"],
  atlas: ["ncge.k2.S1.1", "prek.geography.place"],
  cadence: ["ncas.music.k2.perform.steady_beat", "prek.music.keep-beat"],
  vigor: ["shape.k2.s1.balance", "prek.pe-health.move-safely"],
  lingua: ["actfl.world-languages.1.communication", "prek.world-languages.greeting"],
  forge: ["ngss.engineering.1.ETS1", "prek.stem-engineering.build-test"],
  compass: ["executive-function.K.sequence", "prek.executive-function.follow-routine"],
  muse: ["ncas.arts.k2.create.draft", "prek.creative-arts.explore-material"],
};

function itemStep(
  id: string,
  stage: "guided" | "show",
  item: AllTutorsMcqItem,
): Step {
  const exit = item.kind === "exit";
  const isCheck = stage === "show" && !exit;
  return stepSchema.parse({
    id,
    stage,
    kind: exit ? "exit" : stage === "guided" ? "guided" : "mcq",
    prompt: item.prompt,
    choices: item.choices.map((c) => ({
      t: c.t,
      ...(c.e ? { e: c.e } : {}),
      ...(c.correct ? { correct: true } : {}),
    })),
    ...(item.reduced ? { reduced: item.reduced } : {}),
    hints: item.hints,
    ...(item.anotherWay ? { anotherWay: item.anotherWay } : {}),
    ...(item.feedback ? { feedbackRight: item.feedback } : {}),
    // Design credit ladder: base 8, Show checks 12 (1.5×). Authored
    // explicitly so the machine's mastery scaling sees the same totals the
    // scorer awards. Exit items stay unscored (no delta).
    ...(exit ? {} : { masteryDelta: stage === "show" ? 12 : 8 }),
    ...(isCheck ? { isCheck: true, noHintPenalty: true } : {}),
  });
}

/** LS4: a second production step for the core acceptance tutors, so the entry lesson meets the 40% rule. */
const ALL_TUTORS_EXTRA_ORDER: Partial<Record<string, Pick<Step, "prompt" | "simplePrompt" | "items" | "answer" | "hints" | "feedbackRight">>> = {
  nova: {
    prompt: "Count on: tap the numbers from 1 to 5.",
    simplePrompt: "Tap 1, 2, 3, 4, 5.",
    items: [{ t: "3" }, { t: "1" }, { t: "5" }, { t: "2" }, { t: "4" }],
    answer: [1, 3, 0, 4, 2],
    hints: ["Which number comes first when you count?", "1, 2, 3, 4, 5."],
    feedbackRight: "1, 2, 3, 4, 5. You counted all the way!",
  },
  sage: {
    prompt: "Build a new word: tap the sounds of sat in order.",
    simplePrompt: "Tap s, then a, then t.",
    items: [{ t: "a" }, { t: "t" }, { t: "s" }],
    answer: [2, 0, 1],
    hints: ["Say it slowly: sss… aaa… t.", "First sound first: sss."],
    feedbackRight: "s-a-t, sat! It starts just like sun.",
  },
  spark: {
    prompt: "Test like a scientist: tap the steps in order.",
    simplePrompt: "Scientist steps, in order.",
    items: [{ t: "Test it in water" }, { t: "Guess: sink or float?" }, { t: "Say what happened" }],
    answer: [1, 0, 2],
    hints: ["Scientists guess before they test.", "Guess, test, then say what happened."],
    feedbackRight: "Guess, test, tell. Just like a real scientist.",
  },
};

function buildTemplate(content: AllTutorsLessonContent): LessonTemplate {
  const slug = content.tutor;
  const scene = getSeedScene(content.sceneId);
  if (!scene) {
    // Fail loudly at module load — a template must never silently lose its
    // signature Practice scene (mirrors the seed-registry behaviour).
    throw new Error(`all-tutors template ${slug}: missing seed scene ${content.sceneId}`);
  }

  let practice = sceneToStep(scene, { id: `at4-${slug}`, stage: "practice" });
  practice = stepSchema.parse({
    ...practice,
    // Base practice credit, authored so machine scaling matches the scorer.
    masteryDelta: 8,
  });

  const steps: Step[] = [
    stepSchema.parse({ id: `at0-${slug}`, stage: "ready", kind: "welcome", prompt: "", hints: [] }),
    stepSchema.parse({
      id: `at1-${slug}`,
      stage: "ready",
      kind: "checkin",
      prompt: ALL_TUTORS_CHECKIN.prompt,
      choices: ALL_TUTORS_CHECKIN.chips.map((c) => ({ t: c.t, ...(c.e ? { e: c.e } : {}) })),
      hints: [],
      brainWhy: content.brainLine,
    }),
    stepSchema.parse({
      id: `at2-${slug}`,
      stage: "learn",
      kind: "teach",
      title: content.teach.title,
      prompt: content.teach.chunks.join(" "),
      chunks: content.teach.chunks,
      vocab: content.teach.vocab,
      hints: [],
      ...(slug === "nova" ? {
        teaching: generateTeachingSegment({
          kind: "count_bond",
          total: 5,
          left: 3,
          right: 2,
          // Mirrors the astronauts prompt in packages/content-pack/src/scenes/all-tutors.ts (3, then 2 more).
          scored: { total: 5, left: 3, right: 2 },
        }, { segmentId: "nova.all-tutors.v1#at2-nova/auto" }) ?? undefined,
      } : {}),
    }),
    itemStep(`at3-${slug}`, "guided", content.guided),
    practice,
    ...(ALL_TUTORS_EXTRA_ORDER[slug]
      ? [stepSchema.parse({ id: `at4o-${slug}`, stage: "practice", kind: "order", ...ALL_TUTORS_EXTRA_ORDER[slug], masteryDelta: 8 })]
      : []),
    itemStep(`at5-${slug}`, "show", content.show),
    stepSchema.parse({
      id: `at6-${slug}`,
      stage: "reflect",
      kind: "exit",
      prompt: ALL_TUTORS_REFLECT.prompt,
      choices: ALL_TUTORS_REFLECT.chips.map((c) => ({ t: c.t, ...(c.e ? { e: c.e } : {}) })),
      hints: [],
    }),
  ];

  return {
    id: `${slug}.all-tutors.v1`,
    tutorSlug: slug,
    version: 1,
    skillCode: content.lesson.skill,
    graphSkillIds: ALL_TUTORS_GRAPH_SKILLS[slug] ?? [],
    difficultyBand: "on_grade",
    // The all-tutors entry lessons are K/Grade-1 copy for every tutor
    // (content-pack lessons/all-tutors.ts) — B23/C2 grade guard metadata.
    gradeBand: "K-2",
    lesson: {
      title: content.lesson.title,
      objective: content.lesson.objective,
      why: content.lesson.why,
      already: content.lesson.already,
      byEnd: content.lesson.byEnd,
      skillCode: content.lesson.skill,
      steps,
      nextUp: content.lesson.nextUp,
      homeworkTie: null,
    },
  };
}

export const ALL_TUTORS_TEMPLATES: LessonTemplate[] = ALL_TUTORS_LESSON_CONTENT.map(buildTemplate);
