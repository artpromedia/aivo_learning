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
    }),
    itemStep(`at3-${slug}`, "guided", content.guided),
    practice,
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
    difficultyBand: "on_grade",
    // Early-entry lessons: K-2 content, except Harmony's early SEL (carries
    // through grade 5) and Lingua's novice language (any beginner through
    // middle school) — the measured coverage-reality judgements.
    gradeSpan:
      slug === "harmony" ? { min: "K", max: "5" }
      : slug === "lingua" ? { min: "K", max: "8" }
      : { min: "K", max: "2" },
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
