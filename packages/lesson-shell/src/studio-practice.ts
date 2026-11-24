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
 * The learner's own try (studio-practice-turn/v1). The try-it card
 * (`sp-try`) can take the learner's own work: a draft, a short explanation,
 * a directed action or an adult's observation, as a learner-work/v1 envelope
 * through the draft and answer routes that already carry one. The runtime
 * hands the work back with one cue. The card keeps its explicit ways out
 * (done away from the screen, not now, and the plain acknowledgement), and
 * the steps after it are a self-rating and a closing preference. None of
 * them holds a key, so none can be recorded as a checked attempt, and the
 * try leads to no check: a fresh check belongs to a lesson with its own
 * eligible objective and evidence rules. `studioPracticeGuaranteeProblems`
 * is the list of what a compiled lesson must never carry; a row that would
 * break it is not compiled.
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
import { STUDIO_PRACTICE_STEP_IDS, independentTryTurn, selfReportTurn, studioPracticeTurnSchema } from "./studio-practice-turn.js";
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
  const frame = compileWith(entry, getTutorShell(entry.tutor)?.name ?? "Your tutor");
  const template = entry.pinnedStudio
    ? {
        ...frame,
        lesson: {
          ...frame.lesson,
          steps: frame.lesson.steps.map((step) => (step.id === "sp-model" ? { ...step, teaching: pinnedStudioSegment(entry, frame.lesson.steps) } : step)),
        },
      }
    : frame;
  // A lesson that is not unscored practice is never compiled (see below).
  const problems = studioPracticeGuaranteeProblems(template);
  if (problems.length > 0) throw new Error(`studio practice ${entry.tutor}/${entry.kind}: ${problems.join("; ")}`);
  return template;
}

/**
 * What a compiled practice lesson must never carry, as a list of what is
 * wrong with one (empty when it holds). This is the line between unscored
 * practice and scored teaching: a lesson that crosses it is not compiled
 * (`compileStudioPracticeSet` reports the row and offers nothing for it), so
 * a studio cannot become scored teaching by an edit to the frame alone.
 *   - the template is `practice_only`;
 *   - no step holds a key (a keyed choice, an expected value, a scene, a
 *     banked item), a mastery weight, a check flag, or another response
 *     contract with its own scoring;
 *   - every step that asks how something went, or for a try, is a practice
 *     turn of a known role. There is exactly one independent try: an
 *     acknowledgeable card that offers both ways out and leads to no check;
 *   - the self-ratings and the closing preference each serve at least two
 *     choices, so a learner always has an explicit control to finish with.
 */
export function studioPracticeGuaranteeProblems(template: Pick<LessonTemplate, "evidenceRole" | "lesson">): string[] {
  const problems: string[] = [];
  if (template.evidenceRole !== "practice_only") problems.push("the template is not practice_only");
  const steps = template.lesson.steps;
  const untouched: readonly string[] = [STUDIO_PRACTICE_STEP_IDS.ready, STUDIO_PRACTICE_STEP_IDS.checkin, STUDIO_PRACTICE_STEP_IDS.model];
  for (const step of steps) {
    const at = (what: string) => problems.push(`${step.id} ${what}`);
    if ((step.choices ?? []).some((choice) => choice.correct !== undefined || choice.misconception !== undefined)) at("holds a keyed choice");
    if (step.answer !== undefined || step.scene !== undefined || step.domainTask !== undefined) at("holds a keyed response");
    if ((step.masteryDelta ?? 0) !== 0) at("carries a mastery weight");
    if (step.isCheck) at("is marked as a check");
    if (step.activity !== undefined || step.studioTask !== undefined || step.homework !== undefined) at("carries another response contract");
    if (step.practiceTurn && !studioPracticeTurnSchema.safeParse(step.practiceTurn).success) at("carries a practice turn that is not valid");
    if (!untouched.includes(step.id) && !step.practiceTurn) at("takes a response and is not a practice turn");
    if (step.practiceTurn && step.practiceTurn.role !== "independent_try" && (step.choices?.length ?? 0) < 2) at("is a self-report with no explicit choice to finish on");
  }
  const tries = steps.filter((step) => step.practiceTurn?.role === "independent_try");
  if (tries.length !== 1) problems.push(`the lesson has ${tries.length} independent tries, not 1`);
  for (const step of tries) {
    if (step.kind !== "teach") problems.push(`${step.id} is not an acknowledgeable card`);
    if (step.practiceTurn!.work?.actions.options.length !== 2) problems.push(`${step.id} does not offer both ways out`);
  }
  if (!steps.some((step) => step.practiceTurn?.role === "exit_preference" && step.stage === "reflect")) problems.push("the lesson has no closing preference");
  return problems;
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
      // The learner's word for how the guided try went. Never a check.
      practiceTurn: selfReportTurn("self_rating"),
    },
    {
      // The learner's own try. It can take their work (a draft, a short
      // explanation, a directed action, an adult's observation) as a
      // learner-work/v1 envelope; a client that sends none acknowledges it
      // exactly as before. It can always be passed, and it leads to no check.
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
      practiceTurn: independentTryTurn(STUDIO_PRACTICE_STEP_IDS.try),
    },
    {
      id: "sp-show", stage: "show", kind: "checkin", purpose: "reflection",
      prompt: "How did your own try go?",
      choices: [{ t: "It worked", e: "🌟" }, { t: "Part of it worked", e: "🧩" }, { t: "I'd like another go", e: "🔁" }],
      hints: [],
      brainWhy: unscored,
      // A self-rating of the learner's own try. Never a check, whatever was sent on the try.
      practiceTurn: selfReportTurn("self_rating"),
    },
    {
      // The lesson schema requires one step of a scored kind. This is an
      // exit ticket that holds NO key: an exit whose choices are unkeyed is a
      // check-in, so every choice is accepted, none can be marked wrong, and
      // the preference is never recorded as a correct answer. (Before
      // studio-practice-turn/v1 every choice was keyed correct instead, and a
      // preference was recorded as a correct, first-try answer.)
      id: "sp-reflect", stage: "reflect", kind: "exit", purpose: "reflection",
      prompt: "What would help most next time?",
      choices: [
        { t: "Another one like this", e: "🔁" },
        { t: "Something a bit harder", e: "⛰️" },
        { t: "A slower walk-through", e: "🐢" },
      ],
      hints: [],
      masteryDelta: 0,
      practiceTurn: selfReportTurn("exit_preference"),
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
