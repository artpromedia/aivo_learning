/**
 * Deterministic Homework Teaching Studio Program Compiler (`homework-program/v2`).
 *
 * Compiles a learner's confirmed homework task (`taskText`, optional `choices`,
 * `visualSupports`, `prerequisiteBridge`, and permitted `interestTheme`) into a
 * real six-stage `LessonTemplate` for the matched subject tutor across all 16
 * canonical domains and 14 tutors:
 *   1. `ready` (`welcome`): Verbatim homework question preview + studio goal.
 *   2. `learn` (`teach`, optional `bridge`): Neutral prerequisite warm-up when
 *      the learner's placement/mastery indicates missing prior-grade foundations
 *      (never claims prior Aivo lessons unless `hasPriorTutorEvidence === true`).
 *   3. `learn` (`teach`): Concept explanation + worked model on a DISTINCT
 *      parallel example (never the learner's operands, and never an example
 *      whose result is a value the learner's own numbers produce; applies
 *      permitted learner interest only to the parallel model).
 *   4. `guided` (`guided`): Strategy handover connecting the parallel model to
 *      the structure of the learner's homework question.
 *   5. `practice` (`mcq` | `speak` | `move` | `reflect`): Learner's own attempt
 *      on their verbatim homework question. The evidence method comes from the
 *      task's CONSTRUCT (`classifyHomeworkTask`), not from the tutor: only an
 *      actual movement task is a `move` step; a written health question is a
 *      written or selected explanation with no repetition control. Preserves
 *      all choices; never fabricates a teacher answer key when unverified.
 *   6. `show` (`reflect`): The learner tests, annotates or revises ONE step of
 *      their own work, named by a confirmed work reference. Ungraded.
 *   7. `reflect` (`exit`): Plan for the rest of the assignment. Unkeyed.
 *
 * Every step of the learner's own homework carries `step.homework`
 * (homework-step/v1). The keyless written attempt and the step check each
 * serve an explicit finish-on-paper action.
 *
 * Versions. v1 closed with a keyed strategy choice ("how would you check?")
 * and a keyed exit, and sent every PE & Health task to a four-repetition
 * movement counter. A session prepared under v1 holds its compiled lesson and
 * keeps resuming and scoring from it exactly as stored: nothing here
 * recompiles a stored program. `homeworkProgramShapeOf` reads either shape.
 */
import type { TutorKey } from "@aivo/billing-entitlements";
import {
  HOMEWORK_PROGRAM_STEP_IDS,
  HOMEWORK_STEP_CONTRACT_VERSION,
  type HomeworkCheckAction,
  type HomeworkChoiceRole,
  type HomeworkEvidenceMethod,
  type HomeworkStep,
  type HomeworkTaskConstruct,
} from "./homework-step.js";
import {
  detectHomeworkTutor,
  HOMEWORK_DOMAIN_DESCRIPTORS,
  TUTOR_SHELLS,
  type HomeworkDomainKey,
} from "./registry.js";
import type { Choice, DifficultyBand, LessonTemplate, Step, StepVisual } from "./types.js";

/** The version this compiler emits. */
export const HOMEWORK_PROGRAM_VERSION = 2 as const;
/** Every version a stored session may hold. Older ones are read, never recompiled. */
export const HOMEWORK_PROGRAM_VERSIONS = [1, 2] as const;
export type HomeworkProgramVersion = (typeof HOMEWORK_PROGRAM_VERSIONS)[number];

const HOMEWORK_PROGRAM_ID = /^homework\.studio\.[a-z]+\.[a-z_]+\.v(\d+)$/;

/** The program version a template id names, or null when it is not a compiled homework program. */
export function homeworkProgramVersionOf(templateId: string | null | undefined): HomeworkProgramVersion | null {
  const match = typeof templateId === "string" ? HOMEWORK_PROGRAM_ID.exec(templateId) : null;
  const version = match ? Number(match[1]) : null;
  return version !== null && (HOMEWORK_PROGRAM_VERSIONS as readonly number[]).includes(version) ? (version as HomeworkProgramVersion) : null;
}

/** What a compiled program's closing steps are, read from the steps themselves. */
export interface HomeworkProgramShape {
  version: HomeworkProgramVersion;
  attemptStepId: string | null;
  checkStepId: string | null;
  /** v1: a keyed strategy choice. v2: one learner-authored step, ungraded. */
  check: "strategy_choice" | "learner_step" | null;
  /** v1 keyed every exit choice (any tap earned credit); v2 keys none. */
  exitKeyed: boolean;
}

/**
 * Read a stored compiled program in either shape. The steps decide, not the
 * template id: a v2 step carries `homework`, a v1 step never does. Null for a
 * lesson that is not a compiled homework program.
 */
export function homeworkProgramShapeOf(lesson: { steps: readonly Pick<Step, "id" | "kind" | "choices" | "homework">[] }): HomeworkProgramShape | null {
  const byId = (id: string) => lesson.steps.find((step) => step.id === id) ?? null;
  const attempt = byId(HOMEWORK_PROGRAM_STEP_IDS.attempt);
  const check = byId(HOMEWORK_PROGRAM_STEP_IDS.check);
  const exit = byId(HOMEWORK_PROGRAM_STEP_IDS.exit);
  if (!attempt || !byId(HOMEWORK_PROGRAM_STEP_IDS.ready)) return null;
  return {
    version: lesson.steps.some((step) => step.homework !== undefined) ? 2 : 1,
    attemptStepId: attempt.id,
    checkStepId: check?.id ?? null,
    check: !check ? null : check.homework?.role === "step_check" ? "learner_step" : "strategy_choice",
    exitKeyed: (exit?.choices ?? []).some((choice) => choice.correct === true),
  };
}

export interface HomeworkPrerequisiteBridgeItem {
  skillId: string;
  title: string;
  gradeBand?: string | null;
  standardCode?: string | null;
}

export interface HomeworkProgramInput {
  tutorSlug: TutorKey;
  /** Explicit canonical domain when known; inferred from tutorSlug + taskText otherwise. */
  domainKey?: HomeworkDomainKey | null;
  /** Verbatim confirmed homework task/question text (untrusted learner/OCR data). */
  taskText: string;
  /** Optional short assignment/question title. */
  title?: string | null;
  /** Original answer choices when the source item is multiple-choice (never truncated). */
  choices?: readonly string[] | null;
  /**
   * Server-verified 0-based index into `choices` ONLY when a deterministic
   * server answer key proved it. Null/omitted = unkeyed (never guessed).
   */
  verifiedCorrectChoiceIndex?: number | null;
  /** Preserved visual/diagram/equation annotations from the source worksheet. */
  visualSupports?: readonly string[] | null;
  /** Preserved accommodation notes for the homework item. */
  accommodationNotes?: readonly string[] | null;
  /** Bounded prerequisite warm-up skills (e.g., Grade 5 foundation before Grade 6 task). */
  prerequisiteBridge?: readonly HomeworkPrerequisiteBridgeItem[] | null;
  /** Permitted learner interest label (applied ONLY to the parallel worked example). */
  interestTheme?: string | null;
  /** True ONLY when durable session evidence proves prior Aivo lessons with this tutor. */
  hasPriorTutorEvidence?: boolean;
  /** Optional BCP-47 target language for World Languages (`lingua`), e.g. `"es-ES"`. */
  targetLanguage?: string | null;
  difficultyBand?: DifficultyBand;
  gradeBand?: string;
}

function sanitizeUntrustedText(raw: string, maxLen = 4000): string {
  return raw.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ").trim().slice(0, maxLen);
}

function sanitizeShortLabel(raw: string | null | undefined, maxLen = 60): string | null {
  if (!raw) return null;
  const cleaned = raw
    .replace(/[\u0000-\u001f\u007f<>`]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
  return cleaned.length >= 2 ? cleaned : null;
}

function extractNumbers(text: string): Set<number> {
  const matches = text.match(/-?\d+(?:\.\d+)?/g) ?? [];
  const out = new Set<number>();
  for (const token of matches) {
    const n = Number(token);
    if (Number.isFinite(n)) out.add(Math.abs(Math.trunc(n)));
  }
  return out;
}

function pickSafeNumber(preferred: readonly number[], forbidden: ReadonlySet<number>, fallbackStart = 3): number {
  for (const candidate of preferred) {
    if (!forbidden.has(candidate)) return candidate;
  }
  let current = fallbackStart;
  while (forbidden.has(current)) current += 1;
  return current;
}

/**
 * The task's own numbers plus every value two of them make with one
 * operation (sum, difference, product, exact quotient). A parallel example
 * that avoids only the operands can still land on the task's result ("What
 * is 2 × 6?" taught with 4 × 3 = 12): none of its numbers, and none of its
 * results, may be in this set. Bounded to the first eight numbers.
 */
function numbersAndOutcomes(taskNumbers: ReadonlySet<number>): Set<number> {
  const values = [...taskNumbers].slice(0, 8);
  const out = new Set<number>(taskNumbers);
  for (const a of values) {
    for (const b of values) {
      out.add(a + b);
      out.add(Math.abs(a - b));
      out.add(a * b);
      if (b !== 0 && a % b === 0) out.add(a / b);
    }
  }
  return out;
}

/**
 * Two example numbers whose every shown value (each number, their product
 * and their sum) is clear of `forbidden`. Deterministic: the first pair in
 * candidate order, then a bounded search upward.
 */
function pickSafePair(first: readonly number[], second: readonly number[], forbidden: ReadonlySet<number>): [number, number] {
  const clear = (a: number, b: number): boolean => a !== b && ![a, b, a * b, a + b].some((n) => forbidden.has(n));
  for (const a of first) for (const b of second) if (clear(a, b)) return [a, b];
  for (let a = 13; a < 60; a += 1) for (let b = 14; b < 60; b += 1) if (clear(a, b)) return [a, b];
  return [first[0]!, second[0]!];
}

/* ----------------------- Construct classification ------------------------ */

/** Why a task was read as its construct. A code for logs and tests, never the task. */
export type HomeworkConstructBasis =
  | "verified_key"
  | "speech_domain"
  | "world_language_domain"
  | "movement_directive"
  | "movement_named"
  | "sheet_choices"
  | "written_cue"
  | "calculation_cue"
  | "domain_default";

export interface HomeworkTaskClassification {
  domainKey: HomeworkDomainKey;
  construct: HomeworkTaskConstruct;
  evidence: HomeworkEvidenceMethod;
  basis: HomeworkConstructBasis;
}

const MOVEMENT_NOUN = String.raw`(?:jumping jacks?|star jumps?|push[- ]?ups?|press[- ]?ups?|sit[- ]?ups?|curl[- ]?ups?|squats?|lunges?|planks?|burpees?|stretch(?:es|ing)?|laps?|jog(?:s|ging)?|sprints?|skips?|skipping|hops?|hopping|gallops?|jump rope|rope jumps?|jumps?|toe touches|arm circles|high knees|wall sits?|balanc(?:e|es|ing)|dribbl(?:e|es|ing)|throws?|throwing|catch(?:es|ing)?|kicks?|kicking|yoga|poses?|danc(?:e|es|ing)|warm[- ]?ups?|cool[- ]?downs?|reps?|repetitions?|walk(?:s|ing)?|run(?:s|ning)?|bike ride|swim(?:s|ming)?|workout)`;
const MOVEMENT_VERB = String.raw`(?:run|jog|walk|skip|hop|jump|stretch|balance|dribble|throw|catch|kick|dance|swim|warm up|cool down)`;
/** The task opens by telling the learner to do something physical. */
const LEADING_MOVEMENT_VERB = new RegExp(String.raw`^\W*(?:please\s+)?${MOVEMENT_VERB}\b(?!\s+(?:through|over|into)\b)`, "i");
const LEADING_DO_VERB = /^\W*(?:please\s+)?(?:do|perform|complete|practice|practise|try|hold|repeat|go for)\b/i;
const NAMED_MOVEMENT = new RegExp(String.raw`\b${MOVEMENT_NOUN}\b`, "i");
/** The task asks for words: a question, or a verb that names writing or explaining. */
const WRITTEN_CUE =
  /\b(?:why|explain|describe|list|name|define|identify|compare|write|label|match|circle|what (?:is|are|does|do|happens|would|should|can)|which|how (?:does|do|can|should|many|much|often|long)|true or false|give (?:one|two|three|an?|\d+) (?:reasons?|examples?))\b|\?\s*$/i;
/** The task asks for a calculation or another result worked in steps. */
const CALCULATION_CUE =
  /\d\s*[+\-*/=÷×]\s*\d|\b(?:solve|calculate|compute|simplify|evaluate|find the (?:value|sum|total|difference|product|quotient|area|perimeter|volume|mean|median|slope|rate|missing)|trace|what is the output)\b/i;

/** The first clause of a task: what it tells the learner to do first. */
function firstClause(text: string): string {
  return text.split(/[.;!?]|,|\bthen\b|\band then\b/i)[0] ?? text;
}

/**
 * A PE & Health task is a movement task only when it asks the learner to
 * move: it opens with a physical directive, or it names a movement and asks
 * for no words. A health QUESTION that mentions exercise ("Explain why
 * stretching helps…") is a written explanation, and so is anything that
 * names no movement at all: the device never assigns repetitions the task
 * did not.
 */
function movementBasis(taskText: string, hasChoices: boolean): "movement_directive" | "movement_named" | null {
  if (hasChoices) return null;
  const lead = firstClause(taskText);
  if (LEADING_MOVEMENT_VERB.test(taskText)) return "movement_directive";
  if (LEADING_DO_VERB.test(taskText) && NAMED_MOVEMENT.test(lead)) return "movement_directive";
  if (WRITTEN_CUE.test(taskText)) return null;
  return NAMED_MOVEMENT.test(taskText) ? "movement_named" : null;
}

/**
 * Read a confirmed task's construct and choose its evidence method from it.
 * Deterministic patterns on the task text, the domain and whether the server
 * holds a verified key; no model. The tutor a task was routed to never
 * decides the method by itself.
 */
export function classifyHomeworkTask(
  input: Pick<HomeworkProgramInput, "tutorSlug" | "domainKey" | "taskText" | "choices" | "verifiedCorrectChoiceIndex">,
): HomeworkTaskClassification {
  const taskText = sanitizeUntrustedText(input.taskText, 4000);
  const domainKey = inferDomainForTutor(input.tutorSlug, input.domainKey ?? null, taskText);
  const choiceCount = (input.choices ?? []).filter((c) => String(c).trim().length > 0).length;
  const key = input.verifiedCorrectChoiceIndex;
  const as = (construct: HomeworkTaskConstruct, evidence: HomeworkEvidenceMethod, basis: HomeworkConstructBasis): HomeworkTaskClassification => ({
    domainKey,
    construct,
    evidence,
    basis,
  });
  if (choiceCount >= 2 && typeof key === "number" && Number.isInteger(key) && key >= 0 && key < choiceCount) {
    return as("keyed_selection", "keyed_choice", "verified_key");
  }
  if (domainKey === "SPEECH" || input.tutorSlug === "echo") return as("spoken_practice", "spoken_or_typed", "speech_domain");
  if (domainKey === "WORLD_LANGUAGES" || input.tutorSlug === "lingua") return as("target_language_response", "spoken_or_typed", "world_language_domain");
  if (domainKey === "PHYSICAL_EDUCATION" || input.tutorSlug === "vigor") {
    const movement = movementBasis(taskText, choiceCount > 0);
    if (movement) return as("movement_practice", "movement_participation", movement);
    return as("written_explanation", "learner_work", choiceCount > 0 ? "sheet_choices" : WRITTEN_CUE.test(taskText) ? "written_cue" : "domain_default");
  }
  // A task that opens by asking for an explanation is one, whatever numbers it quotes.
  if (/^\W*(?:explain|describe|why)\b/i.test(taskText)) return as("written_explanation", "learner_work", "written_cue");
  // "How many" asks for a calculation only when the task gives numbers to work with.
  if (CALCULATION_CUE.test(taskText) || (/\bhow (?:many|much)\b/i.test(taskText) && /\d/.test(taskText))) {
    return as("worked_solution", "learner_work", "calculation_cue");
  }
  if (domainKey === "MATH" || domainKey === "CODING") {
    return /\b(?:explain|describe|why)\b/i.test(taskText) ? as("written_explanation", "learner_work", "written_cue") : as("worked_solution", "learner_work", "domain_default");
  }
  return as("written_explanation", "learner_work", WRITTEN_CUE.test(taskText) ? "written_cue" : "domain_default");
}

function inferDomainForTutor(tutorSlug: TutorKey, domainKey: HomeworkDomainKey | null | undefined, taskText: string): HomeworkDomainKey {
  if (domainKey && HOMEWORK_DOMAIN_DESCRIPTORS[domainKey]?.tutorSlug === tutorSlug) {
    return domainKey;
  }
  const detected = detectHomeworkTutor({ text: taskText });
  if (detected.tutorSlug === tutorSlug) {
    return detected.domainKey;
  }
  switch (tutorSlug) {
    case "nova":
      return "MATH";
    case "sage":
      return /\b(write|essay|paragraph|draft|revise|sentence|thesis|punctuation)\b/i.test(taskText) ? "WRITING" : "READING";
    case "spark":
      return "SCIENCE";
    case "chrono":
      return "SOCIAL_STUDIES";
    case "atlas":
      return "GEOGRAPHY";
    case "pixel":
      return "CODING";
    case "forge":
      return "ENGINEERING";
    case "muse":
      return "ART";
    case "cadence":
      return "MUSIC";
    case "echo":
      return "SPEECH";
    case "lingua":
      return "WORLD_LANGUAGES";
    case "harmony":
      return "SOCIAL";
    case "vigor":
      return "PHYSICAL_EDUCATION";
    case "compass":
      return /\b(grocery|cooking|hygiene|money|coins|transit|chore|daily living|safety)\b/i.test(taskText)
        ? "LIFE"
        : "EXECUTIVE_FUNCTION";
  }
}

interface DomainStudioBlueprint {
  parallelTitle: string;
  parallelPrompt: string;
  parallelChunks: string[];
  parallelVisual?: StepVisual;
  teachingSkillHint: string;
  guidedPrompt: string;
  guidedSimplePrompt: string;
  guidedChoices: Choice[];
  guidedHints: string[];
  guidedAnotherWay: string;
  /** Cues for the step check: how a learner can test one step of their own work in this domain. */
  checkHints: string[];
  checkAnotherWay: string;
}

function buildDomainBlueprint(
  domainKey: HomeworkDomainKey,
  taskText: string,
  interestNoun: string | null,
  construct: HomeworkTaskConstruct,
): DomainStudioBlueprint {
  // The task's numbers AND what they make: an example must not land on the
  // learner's result any more than on their operands.
  const forbidden = numbersAndOutcomes(extractNumbers(taskText));
  const themePhrase = interestNoun ? ` (${interestNoun} example)` : "";
  const hasNegation = /\b(not|never|except|least|false|incorrect)\b/i.test(taskText);
  const negationCue = hasNegation
    ? "Watch closely for words like NOT, EXCEPT, or LEAST so you pick what the question truly asks."
    : "Underline the action words and key details before choosing your answer.";

  switch (domainKey) {
    case "MATH": {
      const isFraction = /\d+\s*\/\s*\d+|\b(fraction|numerator|denominator|half|third|fourth|quarter|eighth|sixth)\b/i.test(taskText);
      const isRatioOrPercent = /\b(ratio|rate|unit rate|percent|%)\b/i.test(taskText);
      const isEquation = /\b(solve|equation|variable)\b|[a-z]\s*[+\-*/=]/i.test(taskText);
      if (isFraction) {
        const denA = pickSafeNumber([3, 5, 6, 8, 10, 12], forbidden, 7);
        const denB = pickSafeNumber([4, 6, 8, 10, 12], new Set([...forbidden, denA]), 9);
        const itemLabel = interestNoun ?? "granola bar";
        return {
          parallelTitle: `Worked example${themePhrase}: comparing equal parts`,
          parallelPrompt: `Let's model a different problem first so you solve yours yourself: compare 1/${denA} and 1/${denB} of the same ${itemLabel}.`,
          parallelChunks: [
            `Start with two same-size wholes (${itemLabel}s).`,
            `Splitting into ${denA} equal parts makes each piece larger than splitting into ${denB} equal parts when ${denA} < ${denB}.`,
            negationCue,
          ],
          parallelVisual: {
            type: "bars",
            bars: [
              { den: Math.min(24, denA), fill: 1, label: `1/${denA}` },
              { den: Math.min(24, denB), fill: 1, label: `1/${denB}` },
            ],
          },
          teachingSkillHint: "3.NF.A.1",
          guidedPrompt: "Before solving your homework question, which first step matches Nova's method?",
          guidedSimplePrompt: "What is our first math step?",
          guidedChoices: [
            { t: "Check the whole and compare the size or common unit of each part", correct: true },
            { t: "Guess from whichever number looks biggest without checking units" },
            { t: "Change the numbers in the homework problem" },
          ],
          guidedHints: ["Look at what each number represents (parts vs. size of parts).", "Keep the same whole before comparing or combining."],
          guidedAnotherWay: "Sketch two equal bars side by side and label each part before deciding.",
          checkHints: ["Teachers look for the step or model that proves your answer."],
          checkAnotherWay: "Plug your answer back into the question and verify the units and comparison sign.",
        };
      }
      const [a, b] = pickSafePair([4, 6, 7, 9, 11], [3, 5, 8, 12], forbidden);
      const itemLabel = interestNoun ?? "notebook";
      const total = a * b;
      return {
        parallelTitle: `Worked example${themePhrase}: step-by-step math model`,
        parallelPrompt: isRatioOrPercent
          ? `Parallel example: if ${a} ${itemLabel}s cost $${total}, we find 1 unit by dividing ${total} ÷ ${a} = $${b} per ${itemLabel}.`
          : isEquation
            ? `Parallel example: to solve x + ${a} = ${a + b}, subtract ${a} from both sides so x = ${b}.`
            : `Parallel example: ${a} equal groups of ${b} ${itemLabel}s gives ${a} × ${b} = ${total}.`,
        parallelChunks: [
          "1. List what is given and what the question asks you to find.",
          isEquation
            ? `2. Keep both sides balanced: undo +${a} by subtracting ${a} on both sides.`
            : `2. Choose the operation that matches the relationship (${a} and ${b} → ${total}).`,
          `3. ${negationCue}`,
        ],
        parallelVisual: {
          type: "scene",
          emoji: "🔢",
          caption: `Parallel model (${a} and ${b}) — your homework numbers stay yours to solve.`,
        },
        teachingSkillHint: isEquation ? "6.EE.B.7" : isRatioOrPercent ? "6.RP.A.1" : "3.OA.A.1",
        guidedPrompt: "Now look back at your homework question. What should you line up before calculating?",
        guidedSimplePrompt: "What do you check first?",
        guidedChoices: [
          { t: "Identify the given quantities, the operation/relationship, and what is asked", correct: true },
          { t: "Combine the first two numbers without reading the rest" },
          { t: "Skip units and qualifiers in the prompt" },
        ],
        guidedHints: ["Circle the quantities and underline the question phrase.", "Check whether you are combining, comparing, or finding a missing part."],
        guidedAnotherWay: "Write a Given → Asked → Operation mini-plan on your scratchpad.",
        checkHints: ["An inverse check (like addition for subtraction) catches arithmetic slips fast."],
        checkAnotherWay: "Estimate first, then confirm your exact answer is close to your estimate.",
      };
    }

    case "READING": {
      const topic = interestNoun ?? "migrating birds";
      return {
        parallelTitle: `Worked example${themePhrase}: finding text evidence`,
        parallelPrompt: "Let's practice Sage's evidence routine on a short sample passage first.",
        parallelChunks: [
          "1. Read the question stem first so you know what clue to hunt for.",
          "2. Point to the exact sentence or words in the text that support your idea.",
          `3. ${negationCue}`,
        ],
        parallelVisual: {
          type: "passage",
          sentences: [
            `Each autumn, ${topic} travel together along windy ridges to save energy.`,
            "Scientists track their routes to protect resting stops along the way.",
          ],
          narrated: [0, 1],
        },
        teachingSkillHint: "RL.3.1",
        guidedPrompt: "When you turn to your reading homework, how do you prove an answer fits the text?",
        guidedSimplePrompt: "How do we prove a reading answer?",
        guidedChoices: [
          { t: "Match the claim to specific words or details in the passage", correct: true },
          { t: "Pick an answer that sounds familiar even if the passage never says it" },
          { t: "Read only the first three words of the question" },
        ],
        guidedHints: ["Ask: 'Where in the text can I put my finger on the clue?'"],
        guidedAnotherWay: "Underline the key phrase in your passage before choosing or writing.",
        checkHints: ["Every strong reading answer connects back to a detail in the text."],
        checkAnotherWay: "Say 'I know this because the text says…' and check if it matches.",
      };
    }

    case "WRITING": {
      const topic = interestNoun ?? "school gardens";
      return {
        parallelTitle: `Worked example${themePhrase}: clear claim + supporting detail`,
        parallelPrompt: `Watch how Sage builds a strong paragraph on a sample topic (${topic}) without writing your assignment for you.`,
        parallelChunks: [
          `Model claim: "${topic[0]!.toUpperCase()}${topic.slice(1)} help learners observe nature firsthand."`,
          "Model detail: Add one concrete example or reason that explains WHY.",
          "Model polish: Check capital letters, transition words, and ending punctuation.",
        ],
        parallelVisual: {
          type: "scene",
          emoji: "✍️",
          caption: "Plan → Draft → Check details & punctuation",
        },
        teachingSkillHint: "W.3.1",
        guidedPrompt: "Before drafting your own homework response, what gives your writing a clear backbone?",
        guidedSimplePrompt: "What makes a draft clear?",
        guidedChoices: [
          { t: "Start with a clear main idea/sentence that answers the prompt, then add supporting details", correct: true },
          { t: "Write unrelated sentences without reading the prompt" },
          { t: "Skip examples and punctuation" },
        ],
        guidedHints: ["Check what the prompt asks you to explain, tell, or argue."],
        guidedAnotherWay: "Jot 3 quick bullets: Opening idea → Detail/example → Wrap-up.",
        checkHints: ["Reading your sentence out loud helps you hear missing words right away."],
        checkAnotherWay: "Point to your main idea sentence and at least one supporting detail.",
      };
    }

    case "SCIENCE": {
      const context = interestNoun ?? "seedlings";
      return {
        parallelTitle: `Worked example${themePhrase}: observe → cause → explain`,
        parallelPrompt: `Spark models science thinking on a different setup (${context} under two light levels) so your homework discovery stays yours.`,
        parallelChunks: [
          `1. What changed (independent variable)? Amount of light on the ${context}.`,
          "2. What was measured (evidence)? Growth height over 7 days.",
          `3. ${negationCue}`,
        ],
        parallelVisual: {
          type: "scene",
          emoji: "🔬",
          caption: "Question → Variables/Evidence → Scientific explanation",
        },
        teachingSkillHint: "3-PS2-1",
        guidedPrompt: "In your science homework question, what should connect your claim to your answer?",
        guidedSimplePrompt: "What backs up a science answer?",
        guidedChoices: [
          { t: "Observable data, diagram labels, or cause-and-effect science rules", correct: true },
          { t: "A random guess that ignores the data or diagram" },
          { t: "Changing two variables at once and hoping" },
        ],
        guidedHints: ["Check any table, diagram, or cause-and-effect clue in the prompt."],
        guidedAnotherWay: "Use 'When [cause] happens, [effect] follows because…' to test your reasoning.",
        checkHints: ["Diagrams and units carry half the clues in science questions."],
        checkAnotherWay: "Check each part of the diagram or data row against your answer.",
      };
    }

    case "SOCIAL_STUDIES": {
      return {
        parallelTitle: `Worked example${themePhrase}: time, source, and cause/effect`,
        parallelPrompt: "Chrono models how historians read a source on a parallel example: town hall rules in a frontier community.",
        parallelChunks: [
          "1. Who created or experienced the event, and WHEN?",
          "2. What problem or cause led to the decision or change?",
          `3. ${negationCue}`,
        ],
        parallelVisual: {
          type: "scene",
          emoji: "🏛️",
          caption: "When & Who → Evidence in the source → Historical impact",
        },
        teachingSkillHint: "D2.His.1.3-5",
        guidedPrompt: "As you read your social studies homework, what keeps your answer grounded?",
        guidedSimplePrompt: "What grounds a history answer?",
        guidedChoices: [
          { t: "Check the time period, key people/groups, and evidence in the prompt or source", correct: true },
          { t: "Assume every era worked the exact same way as today" },
          { t: "Skip dates, timelines, and source captions" },
        ],
        guidedHints: ["Look at dates, titles, and cause-and-effect words like 'because' or 'led to'."],
        guidedAnotherWay: "Trace Before → Event → After on your scratchpad.",
        checkHints: ["Check whether the prompt asks WHO, WHEN, WHY, or WHAT CHANGED."],
        checkAnotherWay: "Point to the clue in the source or timeline that backs your choice.",
      };
    }

    case "GEOGRAPHY": {
      return {
        parallelTitle: `Worked example${themePhrase}: map legend, scale, and place`,
        parallelPrompt: "Atlas models reading a sample island map first: check the compass rose, legend symbols, and water/land features.",
        parallelChunks: [
          "1. Orientation: use the compass rose (N, E, S, W) or latitude/longitude.",
          "2. Legend & scale: read what symbols, colors, and distances mean.",
          `3. ${negationCue}`,
        ],
        parallelVisual: {
          type: "scene",
          emoji: "🌍",
          caption: "Compass rose → Map legend → Human & physical features",
        },
        teachingSkillHint: "D2.Geo.1.3-5",
        guidedPrompt: "Before answering your geography question, what should you check first?",
        guidedSimplePrompt: "What do we check first on a map/place question?",
        guidedChoices: [
          { t: "Check directions, map key/legend, region names, and physical features", correct: true },
          { t: "Guess directions without checking North/South/East/West" },
          { t: "Ignore map labels and climate clues" },
        ],
        guidedHints: ["Never trust 'up' without checking the compass rose or coordinates."],
        guidedAnotherWay: "Put your finger on the starting place, then trace the direction asked.",
        checkHints: ["Remember Never Eat Soggy Waffles (N → E → S → W clockwise)."],
        checkAnotherWay: "Confirm both the feature name and direction match the question.",
      };
    }

    case "CODING": {
      const stepsCount = pickSafeNumber([3, 4, 5], forbidden, 6);
      return {
        parallelTitle: `Worked example${themePhrase}: trace one command at a time`,
        parallelPrompt: `Pixel traces a sample ${stepsCount}-step robot loop on a different script so you can trace your own code.`,
        parallelChunks: [
          "1. Track the starting value or position before line 1 runs.",
          `2. Step through each instruction in exact order (e.g., repeat ${stepsCount} times updates state ${stepsCount} times).`,
          `3. ${negationCue}`,
        ],
        parallelVisual: {
          type: "scene",
          emoji: "💻",
          caption: "Start state → Trace line by line → Output / bug check",
        },
        teachingSkillHint: "1B-AP-10",
        guidedPrompt: "How does a programmer test or solve a coding homework question reliably?",
        guidedSimplePrompt: "How do we trace code?",
        guidedChoices: [
          { t: "Write down the variable/state at the start and update it step by step", correct: true },
          { t: "Skip loops and conditionals and guess the final output" },
          { t: "Read lines from bottom to top" },
        ],
        guidedHints: ["Computers do exactly what each line says in sequence — no skipping!"],
        guidedAnotherWay: "Make a tiny trace table on the scratchpad: Step # | Value / Output.",
        checkHints: ["Off-by-one counts in loops are the #1 bug — recount the loop turns!"],
        checkAnotherWay: "Trace your answer with one concrete input from start to finish.",
      };
    }

    case "ENGINEERING": {
      const subjectItem = interestNoun ?? "paper tower";
      return {
        parallelTitle: `Worked example${themePhrase}: criteria, constraints, and redesign`,
        parallelPrompt: `Forge models an engineering cycle on a sample ${subjectItem} challenge: hold weight (criterion) using only 6 cards and 20 cm of tape (constraints).`,
        parallelChunks: [
          "1. Criteria = what success looks like (goal to measure).",
          "2. Constraints = limits on materials, time, size, or budget.",
          "3. Test → spot the weak point → change ONE feature to improve it.",
        ],
        parallelVisual: {
          type: "scene",
          emoji: "⚙️",
          caption: "Criteria & Constraints → Prototype → Test & Iterate",
        },
        teachingSkillHint: "3-5-ETS1-1",
        guidedPrompt: "When solving your engineering homework, what must every design choice respect?",
        guidedSimplePrompt: "What guides an engineering choice?",
        guidedChoices: [
          { t: "Both the goal criteria AND the stated limits/constraints, backed by test evidence", correct: true },
          { t: "Ignore material/budget limits to make it bigger" },
          { t: "Change every part at once without testing why it bent" },
        ],
        guidedHints: ["Ask: 'Does this meet the goal AND stay inside the rules/limits?'"],
        guidedAnotherWay: "Split your notes into two boxes: Must Do (Criteria) | Must Stay Within (Constraints).",
        checkHints: ["Engineers explain HOW a shape, material, or change solves the failure point."],
        checkAnotherWay: "Check every constraint number in the prompt against your solution.",
      };
    }

    case "ART": {
      const subjectItem = interestNoun ?? "sunset landscape";
      return {
        parallelTitle: `Worked example${themePhrase}: elements of art & creative intent`,
        parallelPrompt: `Muse models noticing line, color, contrast, and mood on a sample ${subjectItem} sketch — your creative choices stay 100% yours.`,
        parallelChunks: [
          "1. Notice elements: line, shape, color/value, texture, and space.",
          "2. Connect choices to mood or message (e.g., warm colors draw the eye first).",
          "3. There is no single 'right' artwork — thoughtful intention and effort shine.",
        ],
        parallelVisual: {
          type: "scene",
          emoji: "🎨",
          caption: "Observe elements → Creative choice → Describe your intent",
        },
        teachingSkillHint: "VA:Cr1.1",
        guidedPrompt: "As you work on your art assignment, what helps organize your creative response?",
        guidedSimplePrompt: "How do we plan art work?",
        guidedChoices: [
          { t: "Check the assignment's prompt/medium and connect visual choices (line, color, space) to my idea", correct: true },
          { t: "Rush without reading what medium or elements the assignment asks for" },
          { t: "Worry that there is only one identical picture everyone must make" },
        ],
        guidedHints: ["Name at least two visual details (like color, shading, or foreground/background)."],
        guidedAnotherWay: "Try a quick thumbnail sketch on the scratchpad to test composition first.",
        checkHints: ["Check the prompt checklist: materials, subject, and any written reflection."],
        checkAnotherWay: "Point to your favorite part of your work and name why it works.",
      };
    }

    case "MUSIC": {
      return {
        parallelTitle: `Worked example${themePhrase}: steady beat, rhythm, and pitch`,
        parallelPrompt: "Cadence models counting a 4-beat measure on a different rhythm pattern first (quarter, quarter, two eighths, quarter).",
        parallelChunks: [
          "1. Find the time signature / steady beat pulse first.",
          "2. Count how many beats each note or rest receives.",
          `3. ${negationCue}`,
        ],
        parallelVisual: {
          type: "scene",
          emoji: "🎵",
          caption: "Steady pulse → Count note values → Clap or read in tempo",
        },
        teachingSkillHint: "MU:Pr4.2",
        guidedPrompt: "When solving your music homework question, what is the best first move?",
        guidedSimplePrompt: "What do we check first in music?",
        guidedChoices: [
          { t: "Check the beat/time signature, clef, or musical term and count steadily", correct: true },
          { t: "Guess note lengths without counting the measure" },
          { t: "Ignore rests because they are silent" },
        ],
        guidedHints: ["Rests take up real beats too — count silent beats just like played notes!"],
        guidedAnotherWay: "Tap a steady pulse on your desk (or count 1-2-3-4 visually) as you read each symbol.",
        checkHints: ["Check treble vs. bass clef and total beats per measure."],
        checkAnotherWay: "Clap or tap through your answer once from start to finish.",
      };
    }

    case "SPEECH": {
      return {
        parallelTitle: `Worked example${themePhrase}: model → placement → unhurried practice`,
        parallelPrompt: "Echo models a calm speech routine on a practice phrase ('shiny shells on the shore') — no timer, and tap/type always works too.",
        parallelChunks: [
          "1. Listen to or read the target sound/word slowly.",
          "2. Notice mouth placement (lips, tongue, gentle airflow) or word chunks.",
          "3. Speak at your own pace — or use tap/type whenever you prefer.",
        ],
        parallelVisual: {
          type: "scene",
          emoji: "🗣️",
          caption: "Calm breath → Mouth/word cue → Practice at your own speed",
        },
        teachingSkillHint: "SL.3.4",
        guidedPrompt: "Before practicing your speech & language assignment item, what helps most?",
        guidedSimplePrompt: "How do we start speech practice?",
        guidedChoices: [
          { t: "Break the word or sentence into calm chunks and notice the target sound/meaning", correct: true },
          { t: "Rush through as fast as possible without breathing" },
          { t: "Skip looking at the prompt words" },
        ],
        guidedHints: ["Slow and comfortable always beats fast."],
        guidedAnotherWay: "Clap the syllables first, then blend them smoothly (or tap/type your response).",
        checkHints: ["Every calm rep builds muscle memory and confidence."],
        checkAnotherWay: "Try one smooth repeat for a family member or on your own.",
      };
    }

    case "WORLD_LANGUAGES": {
      return {
        parallelTitle: `Worked example${themePhrase}: context, cognates, and listen-say-match`,
        parallelPrompt: "Lingua models decoding a parallel greeting & action phrase ('Buenos días — ¿Dónde está la biblioteca?') before you tackle your item.",
        parallelChunks: [
          "1. Spot familiar vocabulary, cognates, and who is speaking (subject pronoun).",
          "2. Check verb form / word order in the target language rather than translating word-by-word blindly.",
          "3. Listen/read aloud — or use tap/type anytime.",
        ],
        parallelVisual: {
          type: "scene",
          emoji: "🌐",
          caption: "Meaning & clues → Grammar/word order → Speak or write clearly",
        },
        teachingSkillHint: "WL.NH.1",
        guidedPrompt: "What helps you solve a world-language homework question accurately?",
        guidedSimplePrompt: "What do we check in world languages?",
        guidedChoices: [
          { t: "Check context clues, vocabulary meaning, and subject-verb/gender agreement", correct: true },
          { t: "Ignore accents, endings, and who the sentence is about" },
          { t: "Guess from a single letter without reading the sentence" },
        ],
        guidedHints: ["Look at the subject (I, you, we, they) and match the verb ending or phrase."],
        guidedAnotherWay: "Circle the words you already know first, then use context for the rest.",
        checkHints: ["Double-check which language the teacher asked you to write or speak in!"],
        checkAnotherWay: "Say or read your completed sentence once to hear if it flows naturally.",
      };
    }

    case "SOCIAL": {
      return {
        parallelTitle: `Worked example${themePhrase}: notice feelings → pause → respectful choice`,
        parallelPrompt: "Harmony models a sample friendship scenario: two teammates both want the first turn at a game.",
        parallelChunks: [
          "1. Name the feelings on both sides (excited, frustrated, left out).",
          "2. Pause and take a calm breath so everyone feels heard.",
          "3. Pick a fair, kind next step (take turns, use an 'I feel…' statement).",
        ],
        parallelVisual: {
          type: "scene",
          emoji: "💜",
          caption: "Name feelings → Calm pause → Fair & respectful action",
        },
        teachingSkillHint: "SEL.SA.1",
        guidedPrompt: "When thinking through an SEL or reflection prompt, what helps you see the whole picture?",
        guidedSimplePrompt: "What helps in a feelings/friendship prompt?",
        guidedChoices: [
          { t: "Notice how each person might feel and choose a safe, respectful response", correct: true },
          { t: "React right away without listening or pausing" },
          { t: "Ignore how actions affect others" },
        ],
        guidedHints: ["All feelings are okay; our goal is choosing a helpful action next."],
        guidedAnotherWay: "Ask: 'What would feel fair and respectful if I were in both shoes?'",
        checkHints: ["Honest reflection in your own words is always welcome here."],
        checkAnotherWay: "Share one sentence naming the feeling and one sentence naming the helpful choice.",
      };
    }

    case "PHYSICAL_EDUCATION": {
      if (construct !== "movement_practice") {
        // A health or PE QUESTION: model an explanation, on a habit the
        // learner's own question is not about. No movement, no repetitions.
        const aboutSleep = /\b(sleep|bedtime|rest|nap|tired)\b/i.test(taskText);
        const habit = aboutSleep ? "washing your hands before you eat" : "going to bed at the same time each night";
        const effect = aboutSleep ? "It keeps germs on your hands from getting into your body." : "It gives your body and brain steady time to rest and repair.";
        return {
          parallelTitle: `Worked example${themePhrase}: explain a healthy habit`,
          parallelPrompt: `Vigor models a health explanation on a different habit first: ${habit}.`,
          parallelChunks: [
            `1. Name the habit: ${habit}.`,
            `2. Say what it does for the body. ${effect}`,
            "3. Link it to how you feel or what you can do afterwards.",
          ],
          parallelVisual: {
            type: "scene",
            emoji: "🍎",
            caption: "Name the habit → What it does in the body → How you feel",
          },
          teachingSkillHint: "PE.S1.E1",
          guidedPrompt: "Before you answer your health question, what makes an explanation strong?",
          guidedSimplePrompt: "What makes a health answer strong?",
          guidedChoices: [
            { t: "Name the habit or body part and say what it does for the body", correct: true },
            { t: "Write one word and stop" },
            { t: "Skip reading the question" },
          ],
          guidedHints: ["Think about what changes inside the body."],
          guidedAnotherWay: "Say your answer out loud first. Then write it or choose it.",
          checkHints: ["A strong health answer says what happens in the body, not only that something is good."],
          checkAnotherWay: "Read your answer to someone, or to yourself, and listen for the reason.",
        };
      }
      return {
        parallelTitle: `Worked example${themePhrase}: safe space, steady form`,
        parallelPrompt: "Vigor models a gentle warm-up check: clear arm's-length space, steady breathing, and listening to your body (adapt any move seated or standing!).",
        parallelChunks: [
          "1. Safety first: check clear space and comfortable posture (seated or standing).",
          "2. Focus on smooth form and steady breathing — never a race.",
          "3. Notice how your body feels, and rest or change the move when you need to.",
        ],
        parallelVisual: {
          type: "scene",
          emoji: "🏃",
          caption: "Safe space → Comfortable form (seated or standing) → Steady breath",
        },
        teachingSkillHint: "PE.S1.E1",
        guidedPrompt: "Before you start your movement homework, what comes first?",
        guidedSimplePrompt: "What comes first before you move?",
        guidedChoices: [
          { t: "Check for a safe, clear space and choose a way to move that is comfortable for my body", correct: true },
          { t: "Hold your breath and rush without checking space" },
          { t: "Skip reading the movement instructions" },
        ],
        guidedHints: ["Every movement can be adapted to your body's comfort and motor plan."],
        guidedAnotherWay: "Go at your own pace, seated or standing, and rest whenever you need to.",
        checkHints: ["Honest logs help you and your teacher celebrate steady progress."],
        checkAnotherWay: "Take one slow cool-down breath, then think about what you did and how your body felt.",
      };
    }

    case "LIFE": {
      return {
        parallelTitle: `Worked example${themePhrase}: practical everyday steps in order`,
        parallelPrompt: "Compass models a real-world routine on a sample task: checking a recipe & shopping list before making a snack.",
        parallelChunks: [
          "1. Gather what you need and check safety/cleanliness first.",
          "2. Do one step at a time in logical order (first → next → last).",
          "3. Check amounts, time, or change carefully.",
        ],
        parallelVisual: {
          type: "scene",
          emoji: "🧭",
          caption: "Prepare & safety → Step-by-step order → Clean check",
        },
        teachingSkillHint: "EF.LIFE.1",
        guidedPrompt: "When solving a life-skills homework task, what makes big tasks manageable?",
        guidedSimplePrompt: "How do we handle a life-skills task?",
        guidedChoices: [
          { t: "Check safety/materials first and follow the steps in order one at a time", correct: true },
          { t: "Do the last step before the first step" },
          { t: "Skip checking labels, prices, or safety signs" },
        ],
        guidedHints: ["Ask: 'What must be ready BEFORE the next step can happen?'"],
        guidedAnotherWay: "Number the steps 1, 2, 3 on your scratchpad before answering.",
        checkHints: ["Picture doing the steps in real life — did anything get skipped?"],
        checkAnotherWay: "Check off each requirement in the prompt one by one.",
      };
    }

    case "EXECUTIVE_FUNCTION": {
      return {
        parallelTitle: `Worked example${themePhrase}: break a big assignment into small doable steps`,
        parallelPrompt: "Compass models turning a multi-part project into 3 bite-sized steps with a clear starting action.",
        parallelChunks: [
          "1. Unpack the prompt: list every deliverable or requirement.",
          "2. Pick ONE tiny 5-minute starter step so getting started feels easy.",
          "3. Check off each piece as you finish it.",
        ],
        parallelVisual: {
          type: "scene",
          emoji: "📋",
          caption: "Unpack requirements → Tiny starter step → Check off in order",
        },
        teachingSkillHint: "EF.PLAN.1",
        guidedPrompt: "Looking at your assignment task, how do we keep it calm and doable?",
        guidedSimplePrompt: "How do we start a big task?",
        guidedChoices: [
          { t: "Break the prompt into a short checklist and tackle step 1 first", correct: true },
          { t: "Try to hold every part in your head at once" },
          { t: "Skip reading the directions and hope for the best" },
        ],
        guidedHints: ["Big assignments are just small steps lined up in a row."],
        guidedAnotherWay: "Write 'First → Next → Done check' on your scratchpad.",
        checkHints: ["Always check for two-part questions ('Answer AND explain why')!"],
        checkAnotherWay: "Count how many parts the prompt asked for and match each to your work.",
      };
    }
  }
}

function detectTargetLanguageTag(taskText: string, explicitTag?: string | null): string {
  if (explicitTag && /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})?$/.test(explicitTag.trim())) {
    return explicitTag.trim();
  }
  if (/\b(french|français|bonjour|merci|comment)\b/i.test(taskText)) return "fr-FR";
  if (/\b(german|deutsch|guten tag|danke)\b/i.test(taskText)) return "de-DE";
  if (/\b(mandarin|chinese|ni hao|你好)\b/i.test(taskText)) return "zh-CN";
  return "es-ES";
}

/** The explicit finish-on-paper action and the explicit pass, as served on every keyless written step. */
const PAPER_CHOICE: Choice = { t: "I'll finish this one on paper", e: "📄" };
const DEFER_CHOICE: Choice = { t: "I'll come back to this one", e: "⏭️" };

function homeworkMeta(
  role: HomeworkStep["role"],
  classification: HomeworkTaskClassification,
  extra: Partial<Pick<HomeworkStep, "evidence" | "graded" | "offDevice" | "choiceRoles" | "check">> = {},
): HomeworkStep {
  return {
    contractVersion: HOMEWORK_STEP_CONTRACT_VERSION,
    role,
    construct: classification.construct,
    evidence: classification.evidence,
    graded: false,
    ...extra,
  };
}

function buildLearnerAttemptStep(args: {
  classification: HomeworkTaskClassification;
  taskText: string;
  choices: string[];
  verifiedCorrectChoiceIndex: number | null;
  visualSupports: string[];
  accommodationNotes: string[];
  targetLanguage?: string | null;
}): Step {
  const { classification, taskText, choices, verifiedCorrectChoiceIndex, visualSupports, accommodationNotes } = args;

  const supportChunks: string[] = [
    ...(visualSupports.length > 0 ? visualSupports.map((note) => `Diagram / visual note: ${note}`) : []),
    ...(accommodationNotes.length > 0 ? accommodationNotes.map((note) => `Helpful reminder: ${note}`) : []),
  ];

  // 1. Multiple-choice with a SERVER-VERIFIED answer key: preserve ALL choices
  //    verbatim (never slice to 2!) and attach `correct: true` ONLY on the
  //    server-verified index (stripped on wire; withheld until support reveal).
  if (classification.construct === "keyed_selection" && verifiedCorrectChoiceIndex !== null) {
    return {
      id: HOMEWORK_PROGRAM_STEP_IDS.attempt,
      stage: "practice",
      kind: "mcq",
      purpose: "practice",
      objectiveRole: "target",
      title: "Your turn on your homework question",
      prompt: `Your homework question: "${taskText}"`,
      simplePrompt: `Solve your homework question: "${taskText}"`,
      ...(supportChunks.length > 0 ? { chunks: supportChunks } : {}),
      choices: choices.map((label, idx) =>
        idx === verifiedCorrectChoiceIndex ? { t: label, correct: true } : { t: label },
      ),
      hints: [
        "Re-read the exact question words and apply the same first step from our parallel example.",
        "Eliminate choices that do not match the units, clues, or direction in the prompt.",
      ],
      anotherWay: "Open your scratchpad or re-check our parallel model, then test your choice against the prompt.",
      feedbackRight: "You worked that out yourself — great job applying the strategy to your homework!",
      brainWhy: "You solve your real assignment item yourself using the strategy we practiced.",
      homework: homeworkMeta("attempt", classification, { graded: true, choiceRoles: choices.map(() => "sheet_option" as const) }),
    };
  }

  // 2. Speech & Language (Echo): gentle speak step with mouth cue + tap/type support.
  if (classification.construct === "spoken_practice") {
    return {
      id: HOMEWORK_PROGRAM_STEP_IDS.attempt,
      stage: "practice",
      kind: "speak",
      purpose: "practice",
      objectiveRole: "target",
      title: "Practice your homework prompt at your pace",
      prompt: `Your homework item: "${taskText}"`,
      simplePrompt: `Practice this item calmly: "${taskText}"`,
      ...(supportChunks.length > 0 ? { chunks: supportChunks } : {}),
      micSeed: taskText.slice(0, 140),
      micLabel: "Practice aloud (or switch to tap/type anytime)",
      mouthCue: {
        glyph: "🗣️",
        sound: "Calm pace",
        tip: "Take an easy breath, keep shoulders relaxed, and take each word at your own speed.",
      },
      hints: ["Break longer words into small beats first, then say or tap the whole line."],
      anotherWay: "Listen to Read Aloud first, then echo it back or type/tap your response.",
      feedbackRight: "Calm, steady practice — nicely done!",
      brainWhy: "Speech practice is never timed, and tap or type is always accepted.",
      homework: homeworkMeta("attempt", classification),
    };
  }

  // 3. World Languages (Lingua): target-language speak step with BCP-47 speechTarget + tap/type fallback.
  if (classification.construct === "target_language_response") {
    const lang = detectTargetLanguageTag(taskText, args.targetLanguage);
    return {
      id: HOMEWORK_PROGRAM_STEP_IDS.attempt,
      stage: "practice",
      kind: "speak",
      purpose: "practice",
      objectiveRole: "target",
      title: "Try your world-language homework item",
      prompt: `Your homework item: "${taskText}"`,
      simplePrompt: `Respond to your language item: "${taskText}"`,
      ...(choices.length > 0 || supportChunks.length > 0
        ? {
            chunks: [
              ...(choices.length > 0 ? [`Options on your worksheet: ${choices.join(" · ")}`] : []),
              ...supportChunks,
            ],
          }
        : {}),
      micSeed: taskText.slice(0, 140),
      micLabel: "Say or type your answer",
      speechTarget: { lang },
      hints: ["Check familiar words and who the sentence is talking about before answering."],
      anotherWay: "Say it slowly in chunks, or switch to typing/tapping your answer.",
      feedbackRight: "¡Muy bien! Strong effort on your language item.",
      brainWhy: "Audio uses the target language voice, and tap/type is always open.",
      homework: homeworkMeta("attempt", classification),
    };
  }

  // 4. An ACTUAL movement task (PE): the learner does it away from the
  //    device and says so. Participation only (C7): never timed, never
  //    failed, never mastery, and nothing is filmed or sensed. The device
  //    adds no repetitions of its own: the count is whatever the task says,
  //    and the one control here is "I did it".
  if (classification.construct === "movement_practice") {
    return {
      id: HOMEWORK_PROGRAM_STEP_IDS.attempt,
      stage: "practice",
      kind: "move",
      purpose: "practice",
      objectiveRole: "target",
      title: "Do your movement homework",
      prompt: `Your homework task: "${taskText}" Do it away from the screen, in a way that is safe and comfortable for your body. Then tap to say you are done.`,
      simplePrompt: `Do this away from the screen: "${taskText}" Tap when you are done.`,
      ...(supportChunks.length > 0 ? { chunks: supportChunks } : {}),
      moves: 1,
      hints: ["Adapt any movement to feel safe and comfortable for your body — seated or standing both count!"],
      anotherWay: "Do one part at a time and rest whenever you need to.",
      feedbackRight: "Way to move at your own pace!",
      brainWhy: "Movement is adapted to your comfort and never timed.",
      homework: homeworkMeta("attempt", classification, { offDevice: true }),
    };
  }

  // 5. The learner's own work on an open or unkeyed question (including
  //    unkeyed multiple-choice and a written health question): NEVER
  //    fabricate a teacher answer key. The verbatim prompt and all original
  //    choices / visual notes are in `chunks` so nothing is truncated or
  //    hidden. The response is the learner's work (learner-work/v1: typed
  //    steps, a selection, ink, voice or a photo by reference) or one of the
  //    served choices, none of which is keyed: the sheet's own options, "my
  //    work is here", the explicit finish-on-paper action, or a pass.
  const worked = classification.construct === "worked_solution";
  const attemptChunks = [
    ...(choices.length > 0
      ? ["Choices on your assignment (all preserved):", ...choices.map((c, idx) => `${String.fromCharCode(65 + idx)}. ${c}`)]
      : []),
    ...supportChunks,
  ];
  const served: Array<{ choice: Choice; role: HomeworkChoiceRole }> = [
    ...(choices.length > 0
      ? choices.map((label) => ({ choice: { t: label } as Choice, role: "sheet_option" as const }))
      : [{ choice: { t: worked ? "My work is here" : "My answer is here", e: "✏️" } as Choice, role: "work_here" as const }]),
    { choice: PAPER_CHOICE, role: "finish_on_paper" },
    { choice: DEFER_CHOICE, role: "defer" },
  ];
  return {
    id: HOMEWORK_PROGRAM_STEP_IDS.attempt,
    stage: "practice",
    kind: "reflect",
    purpose: "practice",
    objectiveRole: "target",
    title: worked ? "Show your steps for your homework question" : "Answer your homework question in your own words",
    prompt: worked
      ? `Now work out your homework question, one step at a time: "${taskText}"`
      : `Now answer your homework question in your own words: "${taskText}"`,
    simplePrompt: worked ? `Show your steps for: "${taskText}"` : `Write, say or choose your answer for: "${taskText}"`,
    ...(attemptChunks.length > 0 ? { chunks: attemptChunks } : {}),
    choices: served.map((entry) => entry.choice),
    hints: [
      worked
        ? "Use the same step-by-step method from our parallel example, but with your homework's exact details."
        : "Start by saying what the question is asking, in your own words.",
    ],
    anotherWay: worked
      ? "Start with one short sentence or equation showing your first step, then finish your answer."
      : "Say your answer out loud first. Then write it, choose it, or tell it to someone who can write it down.",
    feedbackRight: "Okay. Next, look again at one part of your own work.",
    brainWhy: "Your own work is kept the way you made it. Nothing here is marked right or wrong.",
    homework: homeworkMeta("attempt", classification, { choiceRoles: served.map((entry) => entry.role) }),
  };
}

/**
 * The step check: the learner tests, annotates or revises ONE step of their
 * own work. It names that step by a confirmed work reference (the attempt
 * step's saved learner-work revision and one of its part ids) or, when the
 * attempt was finished on paper, writes the step here. There is no key and
 * nothing is graded; the served choices are actions, and one of them is the
 * explicit finish-on-paper action. The hint ladder holds bounded questions
 * and one domain cue. None of this copy holds anything of the task.
 */
function buildStepCheckStep(classification: HomeworkTaskClassification, blueprint: DomainStudioBlueprint): Step {
  const base = {
    id: HOMEWORK_PROGRAM_STEP_IDS.check,
    stage: "show",
    kind: "reflect",
    purpose: "practice",
    objectiveRole: "target",
    brainWhy: "You look again at your own work. Nothing here is marked right or wrong.",
  } as const;
  const check = (actions: HomeworkCheckAction[]) => ({ workStepId: HOMEWORK_PROGRAM_STEP_IDS.attempt, actions });

  if (classification.construct === "movement_practice") {
    // Movement has no written steps to test or revise: the check is one
    // note for the activity log, or the log on paper.
    return {
      ...base,
      title: "Add one note about your practice",
      prompt: "Add one note about your practice: what you did, or how your body felt.",
      simplePrompt: "Add one note about what you did.",
      choices: [{ t: "I added a note about my practice", e: "📝" }, { t: "I'll write my log on paper", e: "📄" }],
      hints: ["Which part felt easy, and which part felt hard?", ...blueprint.checkHints.slice(0, 1)],
      anotherWay: blueprint.checkAnotherWay,
      feedbackRight: "Thanks for thinking back over your practice.",
      homework: homeworkMeta("step_check", classification, {
        evidence: "learner_work",
        choiceRoles: ["annotate", "finish_on_paper"],
        check: check(["annotate"]),
      }),
    };
  }

  const unit =
    classification.construct === "worked_solution" || classification.construct === "keyed_selection"
      ? "step"
      : classification.construct === "written_explanation"
        ? "sentence"
        : "part";
  const plural = `${unit}s`;
  const questions: Record<typeof unit, [string, string]> = {
    step: ["Which step are you least sure about?", "What could you do to test that one step?"],
    sentence: ["Which sentence carries your main reason?", "What in your notes or your book backs up that sentence?"],
    part: ["Which part was hardest?", "What could you try again, or change, in that one part?"],
  };
  return {
    ...base,
    title: `Look again at one of your own ${plural}`,
    prompt: `Pick one ${unit} from your own work. Test it, add a note to it, or change it.`,
    simplePrompt: `Pick one of your ${plural}. Test it, add a note, or change it.`,
    choices: [
      { t: `I tested one of my ${plural}`, e: "🔍" },
      { t: `I added a note to one of my ${plural}`, e: "📝" },
      { t: `I changed one of my ${plural}`, e: "✏️" },
      { t: "I'll finish checking on paper", e: "📄" },
    ],
    hints: [questions[unit][0], questions[unit][1], ...blueprint.checkHints.slice(0, 1)],
    anotherWay: blueprint.checkAnotherWay,
    feedbackRight: "Thanks for looking at your own work again.",
    homework: homeworkMeta("step_check", classification, {
      evidence: "learner_work",
      choiceRoles: ["test", "annotate", "revise", "finish_on_paper"],
      check: check(["test", "annotate", "revise"]),
    }),
  };
}

/**
 * Deterministically compiles a confirmed homework item into a six-stage
 * `LessonTemplate` for `input.tutorSlug`.
 */
export function compileHomeworkProgramTemplate(input: HomeworkProgramInput): LessonTemplate {
  const cleanTaskText = sanitizeUntrustedText(input.taskText, 4000) || "Tonight's homework question";
  const cleanChoices = (input.choices ?? [])
    .map((c) => sanitizeUntrustedText(String(c), 500))
    .filter((c) => c.length > 0);
  const classification = classifyHomeworkTask({
    tutorSlug: input.tutorSlug,
    domainKey: input.domainKey ?? null,
    taskText: cleanTaskText,
    choices: cleanChoices,
    // A key is only a key for the list it indexes: it is dropped when
    // cleaning the choices changed their positions.
    verifiedCorrectChoiceIndex: cleanChoices.length === (input.choices ?? []).length ? (input.verifiedCorrectChoiceIndex ?? null) : null,
  });
  const domainKey = classification.domainKey;
  const descriptor = HOMEWORK_DOMAIN_DESCRIPTORS[domainKey];
  const shell = TUTOR_SHELLS[input.tutorSlug];
  const interestNoun = sanitizeShortLabel(input.interestTheme, 40);
  const blueprint = buildDomainBlueprint(domainKey, cleanTaskText, interestNoun, classification.construct);

  const cleanVisuals = (input.visualSupports ?? [])
    .map((v) => sanitizeUntrustedText(String(v), 500))
    .filter((v) => v.length > 0);
  const cleanAccommodations = (input.accommodationNotes ?? [])
    .map((n) => sanitizeUntrustedText(String(n), 300))
    .filter((n) => n.length > 0);
  const bridges = (input.prerequisiteBridge ?? []).slice(0, 2);

  const readyChunks = [
    `Your homework question: "${cleanTaskText}"`,
    ...(cleanChoices.length > 0 ? [`Choices on your sheet: ${cleanChoices.join(" · ")}`] : []),
    ...cleanVisuals.map((v) => `Diagram / visual detail: ${v}`),
  ];

  const bridgeStep: Step | null =
    bridges.length > 0
      ? {
          id: HOMEWORK_PROGRAM_STEP_IDS.bridge,
          stage: "ready",
          kind: "teach",
          purpose: "teaching",
          objectiveRole: "bridge",
          title: `Quick warm-up: ${bridges[0]!.title}`,
          prompt: input.hasPriorTutorEvidence
            ? `Before we tackle your homework question, let's warm up with ${bridges[0]!.title} — a foundation from ${shell.name}'s shelf.`
            : `Before we tackle your homework question, let's warm up with the foundation it builds on: ${bridges[0]!.title}.`,
          chunks: bridges.map(
            (b) => `Foundation step: ${b.title} — we review the building block first so your homework feels clear and doable.`,
          ),
          visual: {
            type: "scene",
            emoji: descriptor.emoji,
            caption: `Warm-up foundation: ${bridges.map((b) => b.title).join(" → ")}`,
          },
          hints: [],
          brainWhy: "Warming up with the building-block idea makes multi-step homework much smoother.",
        }
      : null;

  const modelStep: Step = {
    id: HOMEWORK_PROGRAM_STEP_IDS.model,
    stage: "learn",
    kind: "teach",
    purpose: "teaching",
    objectiveRole: "target",
    title: blueprint.parallelTitle,
    prompt: blueprint.parallelPrompt,
    chunks: blueprint.parallelChunks,
    ...(blueprint.parallelVisual ? { visual: blueprint.parallelVisual } : {}),
    hints: [],
    brainWhy: interestNoun
      ? `Modeled on a separate ${interestNoun} example so we never give away your homework answer.`
      : "Modeled on a separate example so you learn the method without losing the chance to solve yours.",
  };

  const guidedStep: Step = {
    id: HOMEWORK_PROGRAM_STEP_IDS.guided,
    stage: "guided",
    kind: "guided",
    purpose: "practice",
    objectiveRole: "target",
    title: "Try the strategy together",
    prompt: blueprint.guidedPrompt,
    simplePrompt: blueprint.guidedSimplePrompt,
    choices: blueprint.guidedChoices,
    reduced: [0, 1],
    hints: blueprint.guidedHints,
    anotherWay: blueprint.guidedAnotherWay,
    feedbackRight: `Spot on — that's ${shell.name}'s strategy in action.`,
    brainWhy: "We check the strategy step together before you try your own homework item.",
  };

  const attemptStep = buildLearnerAttemptStep({
    classification,
    taskText: cleanTaskText,
    choices: cleanChoices,
    verifiedCorrectChoiceIndex: classification.construct === "keyed_selection" ? (input.verifiedCorrectChoiceIndex ?? null) : null,
    visualSupports: cleanVisuals,
    accommodationNotes: cleanAccommodations,
    targetLanguage: input.targetLanguage ?? null,
  });

  const checkStep = buildStepCheckStep(classification, blueprint);

  // The wrap-up is a plan, never evidence: no choice is keyed and it moves
  // nothing. (v1 keyed both choices, so any tap earned credit.)
  const exitStep: Step = {
    id: HOMEWORK_PROGRAM_STEP_IDS.exit,
    stage: "reflect",
    kind: "exit",
    purpose: "reflection",
    title: "Homework studio wrap-up",
    prompt: "Nice work tackling your question! What is your plan for the rest of your assignment?",
    choices: [
      { t: "I'm ready to write my work and try the next question", e: "💪" },
      { t: "I'd like to review one more question with coaching", e: "🤝" },
    ],
    hints: [],
    masteryDelta: 0,
    feedbackRight: `You've got a plan — ${shell.name} is right here whenever another question comes up.`,
    brainWhy: "Ending with a clear next step helps you finish your assignment calmly.",
    homework: homeworkMeta("wrap_up", classification, { evidence: "self_report", choiceRoles: ["next_question", "more_coaching"] }),
  };

  const steps: Step[] = [
    {
      id: HOMEWORK_PROGRAM_STEP_IDS.ready,
      stage: "ready",
      kind: "welcome",
      purpose: "entry_check",
      title: sanitizeShortLabel(input.title, 120) ?? `${descriptor.label} Homework Studio`,
      prompt: `We'll learn the method on a separate example first, then you'll work through your ${descriptor.label.toLowerCase()} question yourself.`,
      chunks: readyChunks,
      hints: [],
      brainWhy: `${shell.name} coaches you step by step and keeps your original homework question intact.`,
    },
    ...(bridgeStep ? [bridgeStep] : []),
    modelStep,
    guidedStep,
    attemptStep,
    checkStep,
    exitStep,
  ];

  const shortTitle = sanitizeShortLabel(input.title, 120) ?? `${descriptor.label} homework studio`;

  return {
    id: `homework.studio.${input.tutorSlug}.${domainKey.toLowerCase()}.v${HOMEWORK_PROGRAM_VERSION}`,
    tutorSlug: input.tutorSlug,
    version: HOMEWORK_PROGRAM_VERSION,
    skillCode: `HW.${domainKey}`,
    teachingSkillHint: blueprint.teachingSkillHint,
    // Homework studio completions NEVER claim curriculum graph mastery or level movement (T03).
    graphSkillIds: [],
    evidenceRole: "practice_only",
    difficultyBand: input.difficultyBand ?? "on_grade",
    gradeBand: input.gradeBand ?? "K-12",
    lesson: {
      title: shortTitle,
      objective: `Understand the ${descriptor.label.toLowerCase()} strategy on a parallel example, then work on your own homework question and look again at one part of your work.`,
      why: `${shell.name} won't do your homework for you — we model a parallel example so YOU own the solution.`,
      already: bridges.length > 0
        ? bridges.map((b) => `Foundation warm-up: ${b.title}`)
        : [`${descriptor.label} step-by-step problem solving`],
      byEnd: "By the end you'll understand the method, make your own attempt, and look again at one part of your own work.",
      skillCode: `HW.${domainKey}`,
      steps,
      nextUp: `Apply ${shell.name}'s steps to your remaining ${descriptor.label.toLowerCase()} questions`,
      homeworkTie: cleanTaskText.slice(0, 240),
    },
  };
}
