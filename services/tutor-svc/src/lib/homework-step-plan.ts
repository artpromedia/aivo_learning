/**
 * homework-step-plan/1 (LJ WS5, HW-05): the UNDERSTAND, PLAN, SOLVE, CHECK
 * steps of ONE confirmed homework question, held by the server, and which of
 * them the learner has done themselves.
 *
 * The step engine (step order, `nextStep`, the final-answer guard) moved here
 * from homework-svc (services/homework-svc/src/services/homework-step-engine.ts,
 * which keeps a copy for its own inert routes). Unlike that engine, a step
 * here never advances on a bare request: progress is read from the stored
 * transcript, and a step is `done` only when the learner made their own
 * attempt on it (a turn of their own thinking or work, answered by a helper
 * reply that is not a safety line). Asking for a hint, asking "why?", asking
 * for another way, or asking for the answer never completes a step.
 *
 * The learner prompts are fixed reviewed lines per kind of item (math,
 * reading, writing, science, other) and language. They never carry a number,
 * a result or an answer (tests check them against answer-withholding/1).
 *
 * The helper intents decide what a turn spends: only a request for a hint
 * consumes one. "Why?" and "show me another way" are answered at the
 * current rung and leave the ladder (and reveal eligibility) where it was.
 */
import {
  HOMEWORK_HELPER_INTENTS,
  HOMEWORK_STEP_PHASES,
  HOMEWORK_STEP_PLAN_CONTRACT,
  type HomeworkHelperIntent,
  type HomeworkPlanStep,
  type HomeworkStepPhase,
  type HomeworkStepPlan,
} from "./homework-contracts.js";
import { currentTurnIns } from "./homework-turn-in.js";

// ── the step engine (moved from homework-svc) ───────────────────────────────

export type HomeworkStep = HomeworkStepPhase | "complete";

export interface HomeworkStepState {
  currentStep: HomeworkStep;
  history: HomeworkStep[];
}

export const STEP_ORDER: HomeworkStep[] = [...HOMEWORK_STEP_PHASES, "complete"];

export function initialStepState(): HomeworkStepState {
  return { currentStep: "understand", history: [] };
}

export function nextStep(state: HomeworkStepState): HomeworkStepState {
  const index = STEP_ORDER.indexOf(state.currentStep);
  if (index === -1 || index === STEP_ORDER.length - 1) {
    return { currentStep: "complete", history: [...state.history, state.currentStep] };
  }
  return { currentStep: STEP_ORDER[index + 1]!, history: [...state.history, state.currentStep] };
}

/** A final answer is not shown before the learner has reached SOLVE. */
export function isFinalAnswerGuardSatisfied(state: HomeworkStepState): boolean {
  return (
    state.history.includes("solve") ||
    state.currentStep === "solve" ||
    state.currentStep === "check" ||
    state.currentStep === "complete"
  );
}

export function summarizeProgress(state: HomeworkStepState): { completedSteps: HomeworkStep[]; remaining: HomeworkStep[] } {
  const currentIndex = STEP_ORDER.indexOf(state.currentStep);
  return { completedSteps: state.history, remaining: STEP_ORDER.slice(Math.max(0, currentIndex)) };
}

// ── learner prompts ─────────────────────────────────────────────────────────

export type HomeworkItemKind = "math" | "reading" | "writing" | "science" | "general";

type PromptSet = Record<HomeworkStepPhase, string>;

/** Reviewed lines. No numbers, no results, no answers. */
export const HOMEWORK_STEP_PROMPTS: Record<"en" | "es", Record<HomeworkItemKind, PromptSet>> = {
  en: {
    math: {
      understand: "Say in your own words what the problem asks you to find.",
      plan: "Which facts in the problem matter, and what will you do with them?",
      solve: "Do the work yourself, one step at a time, and show what you did.",
      check: "Does your answer make sense? Check it a different way.",
    },
    reading: {
      understand: "Read the question again. What is it asking you to find in the text?",
      plan: "Find the part of the text that helps you answer.",
      solve: "Write your answer in your own words.",
      check: "Does your answer use evidence from the text? Point to it.",
    },
    writing: {
      understand: "What does the task ask you to write, and who is it for?",
      plan: "List two or three ideas you want to include.",
      solve: "Write your first sentence yourself, then keep going.",
      check: "Read it back. Does it do what the task asked?",
    },
    science: {
      understand: "What is the question asking you to explain or find out?",
      plan: "What do you already know, and what would you look at or test?",
      solve: "Write your explanation one idea at a time.",
      check: "Does your explanation fit what you know? What evidence supports it?",
    },
    general: {
      understand: "Say in your own words what the question is asking.",
      plan: "What do you need to know or do first?",
      solve: "Try it yourself, one step at a time.",
      check: "Look back at the question. Does your answer fit it?",
    },
  },
  es: {
    math: {
      understand: "Di con tus palabras qué te pide encontrar el problema.",
      plan: "¿Qué datos del problema importan y qué harás con ellos?",
      solve: "Resuélvelo paso a paso y muestra lo que hiciste.",
      check: "¿Tiene sentido tu respuesta? Compruébala de otra manera.",
    },
    reading: {
      understand: "Vuelve a leer la pregunta. ¿Qué te pide encontrar en el texto?",
      plan: "Busca la parte del texto que te ayuda a responder.",
      solve: "Escribe tu respuesta con tus propias palabras.",
      check: "¿Tu respuesta usa evidencia del texto? Señálala.",
    },
    writing: {
      understand: "¿Qué te pide escribir la tarea y para quién es?",
      plan: "Haz una lista de dos o tres ideas que quieres incluir.",
      solve: "Escribe tú la primera oración y sigue adelante.",
      check: "Léelo otra vez. ¿Hace lo que pedía la tarea?",
    },
    science: {
      understand: "¿Qué te pide explicar o descubrir la pregunta?",
      plan: "¿Qué sabes ya y qué observarías o probarías?",
      solve: "Escribe tu explicación una idea a la vez.",
      check: "¿Tu explicación encaja con lo que sabes? ¿Qué evidencia la apoya?",
    },
    general: {
      understand: "Di con tus palabras qué pide la pregunta.",
      plan: "¿Qué necesitas saber o hacer primero?",
      solve: "Inténtalo tú, paso a paso.",
      check: "Mira la pregunta otra vez. ¿Tu respuesta encaja?",
    },
  },
};

const WRITING_TASK_RE = /\b(?:write|writing|essay|paragraph|story|poem|letter|topic sentence|escribe|redacta)\b/i;

/** The kind of item a plan is written for, from the stored subject and the question. */
export function homeworkItemKind(subject: string | null | undefined, questionText: string | null | undefined): HomeworkItemKind {
  const key = String(subject ?? "").trim().toUpperCase().replace(/[\s-]+/g, "_");
  const text = String(questionText ?? "");
  if (key === "MATH") return "math";
  if (key === "SCIENCE") return "science";
  if (key === "WRITING" || key === "CREATIVE_WRITING") return "writing";
  if (key === "ELA" || key === "READING") return WRITING_TASK_RE.test(text) ? "writing" : "reading";
  return "general";
}

function promptLocale(locale: string | null | undefined): "en" | "es" {
  return String(locale ?? "").trim().toLowerCase().startsWith("es") ? "es" : "en";
}

// ── helper intents ──────────────────────────────────────────────────────────

const WHY_RE = /^\s*(?:but\s+|and\s+|ok(?:ay)?,?\s+)?(?:why|how come)\b|\bwhy\s+(?:do|does|did|is|are|was|were|would|should|can|did)\s+(?:we|you|i|it|that|this)\b|\bexplain\s+why\b|^\s*¿?\s*por\s*qu[eé]/i;
const ANOTHER_WAY_RE =
  /\b(?:another|a\s+different|other|new)\s+way\b|\bexplain\s+(?:it\s+|that\s+)?(?:differently|again\s+differently)\b|\bshow\s+me\s+(?:it\s+)?(?:a\s+)?different(?:ly)?\b|\bdifferent\s+method\b|\botra\s+(?:manera|forma)\b/i;
const HINT_RE =
  /\b(?:hint|help|stuck|confused|lost|don'?t\s+(?:know|get|understand)|not\s+sure|no\s+idea|what\s+do\s+i\s+do|how\s+do\s+i|where\s+do\s+i|can\s+you|could\s+you|tell\s+me|show\s+me|give\s+me|explain|ayuda|pista|no\s+entiendo|no\s+s[eé])\b|\?\s*$/i;

export function isHelperIntent(value: unknown): value is HomeworkHelperIntent {
  return typeof value === "string" && (HOMEWORK_HELPER_INTENTS as readonly string[]).includes(value);
}

export function isStepPhase(value: unknown): value is HomeworkStepPhase {
  return typeof value === "string" && (HOMEWORK_STEP_PHASES as readonly string[]).includes(value);
}

/**
 * What a learner turn asks for. An explicit client action wins (the "Why?"
 * and "Another way" buttons, the hint button). Otherwise: a submitted
 * answer or attempt is `work`; "why …?" is `why`; "another way" is
 * `another_way`; a request for help is `hint`; anything else is the
 * learner's own thinking (`work`).
 */
export function homeworkHelperIntent(
  message: string,
  input: { explicit?: unknown; attempt?: boolean } = {},
): HomeworkHelperIntent {
  if (isHelperIntent(input.explicit)) return input.explicit;
  if (input.attempt) return "work";
  const text = String(message ?? "");
  if (ANOTHER_WAY_RE.test(text)) return "another_way";
  if (WHY_RE.test(text)) return "why";
  if (HINT_RE.test(text)) return "hint";
  return "work";
}

/** Only a hint request moves the hint ladder; "why?", "another way" and the learner's own work never do. */
export function intentConsumesHint(intent: HomeworkHelperIntent): boolean {
  return intent === "hint";
}

// ── progress from the stored transcript ─────────────────────────────────────

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

const wordCount = (text: string): number => (text.match(/\S+/g) ?? []).length;

/**
 * The phases the learner completed on one item, read from stored turns (the
 * caller passes C18's current turns, so a corrected question starts over).
 * A learner turn completes a phase when it is the learner's own work
 * (`intent: "work"`, not a request for the answer), carries some thinking
 * (three words or more, or a submitted attempt), and was answered by a
 * served helper reply. It completes the phase the learner picked on it, or
 * else: SOLVE for a submitted answer, the first phase not yet done otherwise.
 */
export function homeworkStepProgress(turns: readonly unknown[], itemNumber: string): Set<HomeworkStepPhase> {
  const done = new Set<HomeworkStepPhase>();
  for (let i = 0; i < turns.length; i += 1) {
    const row = record(turns[i]);
    if (row.role !== "user" || typeof row.content !== "string") continue;
    if (row.problemNumber == null || String(row.problemNumber) !== itemNumber) continue;
    const reply = record(turns[i + 1]);
    if (reply.role !== "assistant" || reply.safetyRoute === true) continue;
    const workCheck = record(row.workCheck);
    if (workCheck.kind === "answer_request") continue;
    const attempt = workCheck.kind === "attempt";
    const intent = isHelperIntent(row.intent) ? row.intent : attempt ? "work" : homeworkHelperIntent(row.content);
    if (intent !== "work") continue;
    if (!attempt && wordCount(row.content) < 3) continue;
    const phase = isStepPhase(row.stepPhase)
      ? row.stepPhase
      : attempt
        ? "solve"
        : HOMEWORK_STEP_PHASES.find((p) => !done.has(p));
    if (phase) done.add(phase);
  }
  return done;
}

/**
 * LJ WS5: working turned in with a confirmed answer on the question as it
 * reads now completes SOLVE (lib/homework-turn-in.ts).
 */
export function withTurnInProgress(
  done: ReadonlySet<HomeworkStepPhase>,
  runtimeState: unknown,
  itemNumber: string,
  questionRevision: number | null | undefined,
): Set<HomeworkStepPhase> {
  const out = new Set(done);
  if (currentTurnIns(runtimeState, itemNumber, questionRevision) > 0) out.add("solve");
  return out;
}

/** The phase a new turn is on: the one the learner picked, else the first not done. */
export function currentStepPhase(done: ReadonlySet<HomeworkStepPhase>, picked?: unknown): HomeworkStepPhase | null {
  if (isStepPhase(picked)) return picked;
  return HOMEWORK_STEP_PHASES.find((p) => !done.has(p)) ?? null;
}

// ── the plan ────────────────────────────────────────────────────────────────

export function buildHomeworkStepPlan(input: {
  itemNumber: string;
  questionId?: string | null;
  questionRevision?: number | null;
  subject?: string | null;
  questionText?: string | null;
  locale?: string | null;
  done?: ReadonlySet<HomeworkStepPhase>;
  picked?: unknown;
}): HomeworkStepPlan {
  const kind = homeworkItemKind(input.subject, input.questionText);
  const prompts = HOMEWORK_STEP_PROMPTS[promptLocale(input.locale)][kind];
  const done = input.done ?? new Set<HomeworkStepPhase>();
  const current = currentStepPhase(done, input.picked);
  const steps: HomeworkPlanStep[] = HOMEWORK_STEP_PHASES.map((phase) => ({
    phase,
    learnerPrompt: prompts[phase],
    status: done.has(phase) ? "done" : phase === current ? "current" : "todo",
  }));
  return {
    contract: HOMEWORK_STEP_PLAN_CONTRACT,
    itemNumber: input.itemNumber,
    questionId: input.questionId ?? null,
    questionRevision: input.questionRevision ?? null,
    source: "deterministic",
    steps,
    currentPhase: current,
  };
}

/** One item of the recognition state, as a plan reads it. */
export interface StepPlanItem {
  itemNumber: string;
  questionId?: string | null;
  revision?: number | null;
  coachingBlocked?: boolean;
  text?: string | null;
}

/**
 * The plans of every item a learner can be coached on (C18: confirmed, or
 * an assignment not under the contract). An unconfirmed question has no plan
 * yet: the learner confirms what it says first.
 */
export function homeworkStepPlans(input: {
  items: readonly StepPlanItem[];
  turns: readonly unknown[];
  subject?: string | null;
  locale?: string | null;
  /** The session's runtime state, for turned-in working. */
  runtimeState?: unknown;
}): Record<string, HomeworkStepPlan> {
  const out: Record<string, HomeworkStepPlan> = {};
  for (const item of input.items) {
    if (item.coachingBlocked) continue;
    out[item.itemNumber] = buildHomeworkStepPlan({
      itemNumber: item.itemNumber,
      questionId: item.questionId ?? null,
      questionRevision: item.revision ?? null,
      subject: input.subject,
      questionText: item.text ?? null,
      locale: input.locale,
      done: withTurnInProgress(homeworkStepProgress(input.turns, item.itemNumber), input.runtimeState, item.itemNumber, item.revision),
    });
  }
  return out;
}
