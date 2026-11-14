/**
 * studio-practice/v1: a compiled practice lesson that makes one teaching
 * studio reachable for one mapped skill.
 *
 * What it is. The tutor's own studio for the skill (demonstration, a guided
 * try and a fresh try, all inside the studio) wrapped in the six lesson
 * stages. The studio is attached at composition by the same topic map,
 * generator and answer guard as for any authored lesson.
 *
 * What it is not. It is not an assessment. No qualified independent item
 * exists for these skills, so nothing in the lesson is graded: every step
 * outside the studio is a check-in, a try-it card or a self-report on which
 * every choice is accepted. The
 * template is `practice_only`, so a completion records no skill-graph
 * evidence and moves no level. When a qualified item is authored for a
 * skill, an authored lesson with a real check should replace its row.
 *
 * How it is reached. Only by objective: the planner (or topic intake) names
 * the exact skill and no authored lesson teaches that skill or a bridge to
 * it. It never enters band selection, and it is offered once: a learner who
 * has just done it is not handed the same practice again. The one exception
 * is a grade range where the tutor has no authored lesson at all: there the
 * tutor's practice lessons for the range are what it serves, in rotation
 * (`selectStudioPracticeForEmptyGrade`). The whole set is behind a
 * per-tenant gate, default on (see `select.ts`).
 *
 * A pinned studio. A row with `pinnedStudio` (only Nova's `finance_ledger`
 * and `logic_graph`, whose kinds are the topic-map kind of no serving skill)
 * carries its studio segment on the model step from compile time, generated
 * from the row's fixed spec against the lesson's own scored answers. Compose
 * then serves it through the authored-segment path (`authored_step_model`,
 * `modelSource: "authored"`) and never consults the skill's topic row, so
 * the skill's own studio is unchanged everywhere else. A pinned spec that
 * does not produce a valid segment owned by the tutor, of the row's kind,
 * fails closed: the row is not compiled, so no practice lesson is offered
 * for it and selection serves exactly what it would with the gate off.
 *
 * Same precedent as the compiled homework studio (`homework-program.ts`):
 * deterministic, versioned, practice-only.
 */
import type { TutorKey } from "@aivo/billing-entitlements";
import { getTutorShell } from "./registry.js";
import { generateTeachingSegment, scoredAnswerTokens } from "./teaching-generators.js";
import { TEACHING_STUDIOS, teachingSegmentSchema, type TeachingSegment } from "./teaching-segment.js";
import { STUDIO_PRACTICE_MANIFEST, type StudioPracticeEntry } from "./templates/studio-practice-manifest.js";
import type { Lesson, LessonTemplate, Step } from "./types.js";

export const STUDIO_PRACTICE_VERSION = 1;

/** The template id for a manifest row. */
export function studioPracticeTemplateId(entry: Pick<StudioPracticeEntry, "tutor" | "kind">): string {
  return `${entry.tutor}.studio-practice.${entry.kind}.v${STUDIO_PRACTICE_VERSION}`;
}

/** "I can sort shapes." → "Sort shapes." (the skill's own statement, as an objective). */
function objectiveFrom(description: string): string {
  const stripped = description.trim().replace(/^I can\s+/i, "");
  return stripped ? stripped.charAt(0).toUpperCase() + stripped.slice(1) : description.trim();
}

/** Compile the practice lesson for one manifest row. Pure and deterministic. Throws for a pinned studio that cannot be served. */
export function compileStudioPracticeTemplate(entry: StudioPracticeEntry): LessonTemplate {
  const template = compileWith(entry, getTutorShell(entry.tutor)?.name ?? "Your tutor");
  if (!entry.pinnedStudio) return template;
  const steps = template.lesson.steps.map((step) =>
    step.id === "sp-model" ? { ...step, teaching: pinnedStudioSegment(entry, template.lesson.steps) } : step,
  );
  return { ...template, lesson: { ...template.lesson, steps } };
}

/** The segment id of a pinned studio (at most 80 characters, the schema's limit). */
export function pinnedStudioSegmentId(entry: Pick<StudioPracticeEntry, "tutor" | "kind">): string {
  return `${studioPracticeTemplateId(entry)}#sp-model/pinned`.slice(0, 80);
}

/**
 * The studio segment a pinned row's model step carries. Generated from the
 * row's spec, avoiding the lesson's own scored answers (the server's later
 * answer-isolation re-check returns an authored segment untouched, so the
 * guard is applied here). Refused unless it is a valid segment, owned by the
 * row's tutor, of the row's kind.
 */
function pinnedStudioSegment(entry: StudioPracticeEntry, steps: Step[]): TeachingSegment {
  const pinned = entry.pinnedStudio!;
  const where = `${entry.tutor}/${entry.kind} (${pinned.source})`;
  if (pinned.spec.kind !== entry.kind) throw new Error(`studio practice ${where}: the pinned spec is ${pinned.spec.kind}, not ${entry.kind}`);
  const segment = generateTeachingSegment(pinned.spec, {
    segmentId: pinnedStudioSegmentId(entry),
    avoid: scoredAnswerTokens({ steps } as Lesson),
  });
  if (!segment) throw new Error(`studio practice ${where}: the pinned spec produced no studio segment`);
  const parsed = teachingSegmentSchema.safeParse(segment);
  if (!parsed.success) throw new Error(`studio practice ${where}: the pinned studio segment is not valid`);
  if (TEACHING_STUDIOS[parsed.data.domain].tutor !== entry.tutor || parsed.data.model.kind !== entry.kind) {
    throw new Error(`studio practice ${where}: the pinned studio is ${TEACHING_STUDIOS[parsed.data.domain].tutor}/${parsed.data.model.kind}`);
  }
  return segment;
}

/**
 * Compile a set of manifest rows by tutor. A row that cannot be compiled (a
 * pinned studio that is not servable) is left out and reported, so no
 * practice lesson is offered for it: never a lesson that mounts some other
 * studio in its place.
 */
export function compileStudioPracticeSet(entries: readonly StudioPracticeEntry[]): { byTutor: Map<string, LessonTemplate[]>; refused: { entry: StudioPracticeEntry; reason: string }[] } {
  const out = new Map<string, LessonTemplate[]>();
  const refused: { entry: StudioPracticeEntry; reason: string }[] = [];
  for (const entry of entries) {
    let template: LessonTemplate;
    try {
      template = compileStudioPracticeTemplate(entry);
    } catch (err) {
      refused.push({ entry, reason: err instanceof Error ? err.message : String(err) });
      continue;
    }
    const list = out.get(entry.tutor) ?? [];
    list.push(template);
    out.set(entry.tutor, list);
  }
  return { byTutor: out, refused };
}

function compileWith(entry: StudioPracticeEntry, tutor: string): LessonTemplate {
  const unscored = "This is practice. Nothing here is scored.";
  const steps: Step[] = [
    { id: "sp-ready", stage: "ready", kind: "welcome", prompt: "", hints: [] },
    {
      id: "sp-checkin", stage: "ready", kind: "checkin", purpose: "entry_check",
      prompt: "Before we start, how does this one feel?",
      choices: [{ t: "Ready to try", e: "💪" }, { t: "A little unsure", e: "🤔" }, { t: "Brand new to me", e: "🌱" }],
      hints: [],
      brainWhy: `Any answer is fine. It helps ${tutor} choose where to start.`,
    },
    {
      // The tutor's studio for `entry.skillId` attaches here at composition.
      // The chunks are what a client shows if it cannot mount the studio.
      id: "sp-model", stage: "learn", kind: "teach", purpose: "teaching", objectiveRole: "target",
      title: entry.title,
      prompt: `Watch ${tutor} work one through. Then you try one together.`,
      chunks: [
        entry.description,
        `First ${tutor} shows one example, a step at a time.`,
        "Then you try one with help, and one more by yourself.",
      ],
      hints: [],
      brainWhy: "Seeing it done first makes your own try easier.",
    },
    {
      id: "sp-together", stage: "guided", kind: "checkin", purpose: "reflection",
      prompt: `You tried one with ${tutor}. How did it go?`,
      choices: [{ t: "I did it", e: "✅" }, { t: "I used a hint", e: "💡" }, { t: "I want to see it again", e: "🔁" }],
      hints: [],
      brainWhy: unscored,
    },
    {
      id: "sp-try", stage: "practice", kind: "teach", purpose: "practice", objectiveRole: "target",
      title: "Your turn, your way",
      prompt: "Now try it once more, your own way.",
      chunks: [
        entry.description,
        "You can use paper, objects, your voice or the screen.",
        "Take your time. Ask for help if you want it.",
      ],
      hints: [],
      brainWhy: "Trying it your own way is how it starts to stick.",
    },
    {
      id: "sp-show", stage: "show", kind: "checkin", purpose: "reflection",
      prompt: "How did your own try go?",
      choices: [{ t: "It worked", e: "🌟" }, { t: "Part of it worked", e: "🧩" }, { t: "I'd like another go", e: "🔁" }],
      hints: [],
      brainWhy: unscored,
    },
    {
      // The lesson schema requires one step of a scored kind. This is an
      // exit ticket on which EVERY choice is accepted (the compiled homework
      // studio closes the same way): it is a self-report, it can never be
      // marked wrong, and with `masteryDelta: 0` on a practice-only template
      // it moves nothing.
      id: "sp-reflect", stage: "reflect", kind: "exit", purpose: "reflection",
      prompt: "What would help most next time?",
      choices: [
        { t: "Another one like this", e: "🔁", correct: true },
        { t: "Something a bit harder", e: "⛰️", correct: true },
        { t: "A slower walk-through", e: "🐢", correct: true },
      ],
      hints: [],
      masteryDelta: 0,
      feedbackRight: `Thanks. ${tutor} will use that to plan what comes next.`,
      brainWhy: `${tutor} uses your answer to plan what comes next.`,
    },
  ];
  return {
    id: studioPracticeTemplateId(entry),
    tutorSlug: entry.tutor,
    version: STUDIO_PRACTICE_VERSION,
    // Adult-facing code. Deliberately not a curriculum code: a practice-only
    // completion folds under this key and never under a graph skill.
    skillCode: `SP.${entry.kind}`,
    // Declared so objective-first selection can bind the exact skill and the
    // studio resolves for it. `practice_only` keeps it out of graph evidence.
    graphSkillIds: [entry.skillId],
    evidenceRole: "practice_only",
    difficultyBand: "on_grade",
    gradeBand: entry.gradeBand === "PRE_K" ? "K" : entry.gradeBand,
    studioPractice: { kind: entry.kind, version: STUDIO_PRACTICE_VERSION },
    lesson: {
      title: entry.title,
      objective: objectiveFrom(entry.description),
      why: `${tutor} shows it first, so you always know how to start.`,
      already: [],
      byEnd: "You'll have watched one, tried one together and tried one your own way.",
      skillCode: `SP.${entry.kind}`,
      steps,
      nextUp: "More practice like this, whenever you're ready",
      homeworkTie: null,
    },
  };
}

/**
 * The fixed lesson frame every studio practice lesson shares, as the words a
 * learner meets: the lesson card and each step's prompt, chunks, choices and
 * feedback. `{tutor}`, `{title}` and `{description}` stand where a lesson's
 * own words go. Produced by the compiler itself, so it cannot drift from what
 * is served. This is what a human reviewer signs off once for all lessons
 * (content review kind `studio_practice_wrapper`).
 */
export function studioPracticeFrameCopy() {
  const frame = compileWith(
    { tutor: "nova", kind: "frame", skillId: "frame", gradeBand: "K", title: "{title}", description: "{description}" } as StudioPracticeEntry,
    "{tutor}",
  );
  return {
    version: STUDIO_PRACTICE_VERSION,
    lesson: {
      title: frame.lesson.title,
      // The lesson's description with a leading "I can" removed.
      objective: frame.lesson.objective,
      why: frame.lesson.why,
      byEnd: frame.lesson.byEnd,
      nextUp: frame.lesson.nextUp,
    },
    steps: frame.lesson.steps.map((step) => ({
      id: step.id,
      stage: step.stage,
      kind: step.kind,
      ...(step.title ? { title: step.title } : {}),
      prompt: step.prompt,
      ...(step.chunks ? { chunks: step.chunks } : {}),
      ...(step.choices ? { choices: step.choices.map((choice) => choice.t) } : {}),
      ...(step.feedbackRight ? { feedbackRight: step.feedbackRight } : {}),
      ...(step.brainWhy ? { why: step.brainWhy } : {}),
    })),
  };
}

/**
 * One tutor's practice lessons as a reviewer reads them: the studio, the
 * skill, the grade and the two strings written for the lesson (content
 * review kind `studio_practice_lessons`, one item per tutor). Rows with a
 * pinned studio are NOT in this list: they are a separate review item
 * (`studioPracticePinnedLessonsCopy`), so a record against this list keeps
 * covering exactly the lessons it was made for.
 */
export function studioPracticeLessonsCopy(tutorSlug: TutorKey) {
  return STUDIO_PRACTICE_MANIFEST.filter((entry) => entry.tutor === tutorSlug && !entry.pinnedStudio).map((entry) => ({
    studio: entry.kind,
    skillId: entry.skillId,
    gradeBand: entry.gradeBand,
    title: entry.title,
    description: entry.description,
  }));
}

/**
 * One tutor's pinned-studio practice lessons as a reviewer reads them: the
 * same fields as `studioPracticeLessonsCopy`, plus the pinned studio itself
 * (where its values came from, the spec, and the segment the learner is
 * shown, captions included). Empty for a tutor with no such row.
 */
export function studioPracticePinnedLessonsCopy(tutorSlug: TutorKey) {
  return STUDIO_PRACTICE_MANIFEST.filter((entry) => entry.tutor === tutorSlug && entry.pinnedStudio).map((entry) => ({
    studio: entry.kind,
    skillId: entry.skillId,
    gradeBand: entry.gradeBand,
    title: entry.title,
    description: entry.description,
    pinnedStudio: {
      source: entry.pinnedStudio!.source,
      spec: entry.pinnedStudio!.spec,
      segment: compileStudioPracticeTemplate(entry).lesson.steps.find((step) => step.id === "sp-model")!.teaching!,
    },
  }));
}

let compiled: Map<string, LessonTemplate[]> | undefined;
function byTutor(): Map<string, LessonTemplate[]> {
  if (!compiled) {
    const set = compileStudioPracticeSet(STUDIO_PRACTICE_MANIFEST);
    for (const { reason } of set.refused) console.warn(`[lesson-shell] ${reason}; no practice lesson is offered for it`);
    compiled = set.byTutor;
  }
  return compiled;
}

/** A tutor's studio practice lessons (never part of the authored rotation). */
export function getStudioPracticeTemplates(tutorSlug: TutorKey): LessonTemplate[] {
  return byTutor().get(tutorSlug) ?? [];
}

export function getAllStudioPracticeTemplates(): LessonTemplate[] {
  return [...byTutor().values()].flat();
}

export function getStudioPracticeTemplateById(id: string): LessonTemplate | null {
  if (!id.includes(".studio-practice.")) return null;
  return getAllStudioPracticeTemplates().find((template) => template.id === id) ?? null;
}
