/**
 * Adaptive insertion — the lesson-shell side of the deterministic adaptive
 * action policy (Child-Profile Adaptive Teaching pack, Oct 2026 — A06, R4,
 * journeys J4/J5/J8).
 *
 * `decideAdaptiveAction` (@aivo/pedagogy) decides WHAT to do for a learner
 * signal; this module turns that decision into a concrete, versioned change
 * of the served lesson using the SAME continuation protocol the
 * ADAPT/RETEACH branch already uses (`replacementSteps` from the cursor):
 * it is an extension of that owner, not a second engine.
 *
 *   - Content comes ONLY from authored/reviewed material: the step itself
 *     (anotherWay, hints, chunks, visual, choices, vocab), the lesson's teach
 *     steps, or a concept bundle's reviewed representations and prerequisite
 *     teaching. Nothing is generated here; when the material for a
 *     representation does not exist, the affordance is reported absent and
 *     the policy never selects it.
 *   - A structural insertion goes BEFORE the current item and returns to
 *     it: the objective is never replaced. A prerequisite branch is labelled
 *     `objectiveRole: "bridge"` so its check never credits the target.
 *   - An action that models the current item's answer records the item as
 *     exposed; a later response to it is guided practice, never independent.
 *   - Inserted step ids are deterministic per plan version, so a replayed
 *     request reproduces the same ids.
 *
 * Pure: no I/O, no clock beyond the `at` the caller supplies.
 */
import { scoredAnswersOfSteps, teachingShowsAnswer } from "./teaching-isolation.js";
import type {
  AdaptiveActionDecision,
  AdaptiveActionKind,
  ItemStrategyHistory,
  RepresentationAction,
  StepAffordances,
} from "@aivo/pedagogy";
import { REPRESENTATION_LADDER } from "@aivo/pedagogy";
import { effectiveScaffolds } from "./score.js";
import type { AdaptiveShellLedger, Lesson, LessonShellState, ResponseMethod, Step } from "./types.js";

/** Reviewed representations a concept bundle supplies for one step. */
export interface StepRepresentationSource {
  alternateExplanation?: string;
  concreteExample?: string;
  diagram?: { title: string; labels: Array<{ label: string; description: string }>; accessibleDescription: string; checkSafeDescription: string; modelDisclaimer: string } | null;
  chunks?: string[];
  workedExample?: string[];
}

/** Reviewed prerequisite teaching for one frontier node (bundle-supplied). */
export interface PrerequisiteTeachingSource {
  skillId: string;
  title: string;
  chunks: string[];
  /** A fresh check of the prerequisite (scored as BRIDGE evidence). */
  check: Step;
}

export interface AdaptiveContext {
  lesson: Lesson;
  state: LessonShellState;
  step: Step;
  representations?: StepRepresentationSource | null;
  /** term → plain definition (bundle glossary; step vocab is read too). */
  glossary?: Record<string, string> | null;
  /** The next frontier prerequisite with reviewed teaching, when any. */
  prerequisite?: PrerequisiteTeachingSource | null;
  /** A fresh, never-exposed independent item for the same objective, when any. */
  freshCheck?: Step | null;
  /** Read-aloud is available on this surface for the exact current content. */
  canReadAloud: boolean;
  /** Response method currently in force (absent = the step kind's default). */
  responseMethod?: ResponseMethod | null;
  /** Response methods the step's construct permits. */
  permittedResponseMethods?: readonly ResponseMethod[];
}

const EMPTY_LEDGER: AdaptiveShellLedger = {
  planVersion: 0,
  exposedItemIds: [],
  items: {},
  reteachesInSession: 0,
  lastAction: null,
};

export function adaptiveLedgerOf(state: LessonShellState): AdaptiveShellLedger {
  return state.adaptive ?? EMPTY_LEDGER;
}

/** The root item an inserted/derived step belongs to (`cl7~a2-diagram` → `cl7`). */
export function rootItemId(stepId: string): string {
  return stepId.split("~")[0]!;
}

/** Whether an adaptive action already modelled this item's answer. */
export function isItemExposed(state: LessonShellState, stepId: string): boolean {
  const exposed = adaptiveLedgerOf(state).exposedItemIds;
  return exposed.includes(stepId) || exposed.includes(rootItemId(stepId));
}

/**
 * Mark an item's root id as exposed in the durable adaptive ledger (D-6).
 * Used when the server reveals the answer (solve-together or adaptive show-me)
 * so any later attempt or verbatim re-check on this item is guided practice.
 */
export function markItemExposed(state: LessonShellState, stepId: string): LessonShellState {
  const ledger = adaptiveLedgerOf(state);
  const root = rootItemId(stepId);
  if (ledger.exposedItemIds.includes(root)) return state;
  return {
    ...state,
    adaptive: {
      ...ledger,
      exposedItemIds: [...ledger.exposedItemIds, root],
    },
  };
}

/** scored-lesson/v1: whether audio read this item's stimulus or choices on a directions-only step. */
export function isItemAudioExposed(state: LessonShellState, stepId: string): boolean {
  const exposed = adaptiveLedgerOf(state).audioExposedItemIds ?? [];
  return exposed.includes(stepId) || exposed.includes(rootItemId(stepId));
}

/**
 * scored-lesson/v1: record that audio read an item's stimulus or choices
 * (root id). The answer was not shown, so this is its own ledger: a later
 * answer is guided practice (`target_read_aloud`) at the credit its own
 * attempt earns, never independent evidence.
 */
export function markItemAudioExposed(state: LessonShellState, stepId: string): LessonShellState {
  const ledger = adaptiveLedgerOf(state);
  const root = rootItemId(stepId);
  const exposed = ledger.audioExposedItemIds ?? [];
  if (exposed.includes(root)) return state;
  return { ...state, adaptive: { ...ledger, audioExposedItemIds: [...exposed, root] } };
}

function correctChoiceText(step: Step): string | null {
  return step.choices?.find((c) => c.correct)?.t ?? null;
}

function sentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/** First teach step before the current item (the instruction it rests on). */
function teachSourceFor(lesson: Lesson, step: Step): Step | null {
  const idx = lesson.steps.findIndex((s) => s.id === step.id);
  for (let i = (idx < 0 ? lesson.steps.length : idx) - 1; i >= 0; i--) {
    if (lesson.steps[i]!.kind === "teach") return lesson.steps[i]!;
  }
  return null;
}

function chunksFor(ctx: AdaptiveContext): string[] | null {
  if (ctx.representations?.chunks?.length) return ctx.representations.chunks;
  if (ctx.step.kind === "teach" && (ctx.step.chunks?.length ?? 0) > 1) return ctx.step.chunks!;
  const teach = teachSourceFor(ctx.lesson, ctx.step);
  if (teach?.chunks && teach.chunks.length > 1) return teach.chunks;
  const split = sentences(ctx.step.prompt);
  return split.length > 1 ? split : null;
}

function workedLinesFor(ctx: AdaptiveContext): string[] | null {
  if (ctx.representations?.workedExample?.length) return ctx.representations.workedExample;
  const answer = correctChoiceText(ctx.step);
  if (!answer || ctx.step.hints.length === 0) return null;
  return [...ctx.step.hints, `So the answer is: ${answer}.`];
}

function glossaryFor(ctx: AdaptiveContext): Record<string, string> {
  const out: Record<string, string> = { ...(ctx.glossary ?? {}) };
  const teach = teachSourceFor(ctx.lesson, ctx.step);
  for (const v of [...(ctx.step.vocab ?? []), ...(teach?.vocab ?? [])]) {
    const [term, def] = v.split(/\s[—–-]\s/);
    if (term && def && !out[term.trim().toLowerCase()]) out[term.trim().toLowerCase()] = def.trim();
  }
  return out;
}

/** What the CURRENT step can honestly offer — the policy's only view of content. */
export function stepAffordancesFor(ctx: AdaptiveContext): StepAffordances {
  const reps = ctx.representations ?? {};
  const teach = teachSourceFor(ctx.lesson, ctx.step);
  const method = ctx.responseMethod ?? null;
  return {
    hasAlternateExplanation: Boolean(reps.alternateExplanation ?? effectiveScaffolds(ctx.step).anotherWay),
    hasConcreteExample: Boolean(reps.concreteExample),
    hasDiagram: Boolean(reps.diagram ?? ctx.step.visual ?? teach?.visual),
    hasChunks: chunksFor(ctx) !== null,
    hasWorkedExample: workedLinesFor(ctx) !== null,
    canGuide: (ctx.step.choices ?? []).some((c) => c.correct),
    canReadAloud: ctx.canReadAloud,
    glossaryTerms: Object.keys(glossaryFor(ctx)),
    alternateResponseMethods: (ctx.permittedResponseMethods ?? []).filter((m) => m !== method),
    hasFreshIndependentItem: Boolean(ctx.freshCheck) && !isItemExposed(ctx.state, ctx.freshCheck!.id),
    isCheck: ctx.step.isCheck === true,
  };
}

/** The policy's view of what was already tried on this item. */
export function itemHistoryFor(state: LessonShellState, stepId: string): ItemStrategyHistory {
  const ledger = adaptiveLedgerOf(state);
  const item = ledger.items[rootItemId(stepId)];
  const consecutiveIncorrect = (() => {
    let n = 0;
    for (let i = state.outcomes.length - 1; i >= 0; i--) {
      const o = state.outcomes[i]!;
      if (rootItemId(o.stepId) !== rootItemId(stepId)) break;
      if (o.result === "incorrect") n++;
      else break;
    }
    return Math.max(n, state.attempts);
  })();
  const ladder = new Set<string>(REPRESENTATION_LADDER);
  return {
    representationsTried: (item?.representationsTried ?? []).filter((r): r is RepresentationAction => ladder.has(r)),
    representationsNotHelpful: (item?.representationsNotHelpful ?? []).filter((r): r is RepresentationAction => ladder.has(r)),
    reteachesOnItem: item?.reteaches ?? 0,
    reteachesInSession: ledger.reteachesInSession,
    consecutiveIncorrect,
    answerExposed: isItemExposed(state, stepId),
  };
}

export interface ComposedAdaptation {
  /** Steps inserted before the current item (empty for in-place actions). */
  insertedSteps: Step[];
  /** In-place learner-facing support text (alternate explanation, definition, read-aloud script). */
  supportText: string | null;
  /** The item the learner returns to after the inserted instruction. */
  returnStepId: string;
}

/**
 * Compose the concrete change for a decision. Returns null when the decision
 * needs material that does not exist (the caller records an honest refusal);
 * the policy never selects such an action when affordances were computed by
 * `stepAffordancesFor` on the same context.
 */
export function composeAdaptation(ctx: AdaptiveContext, decision: AdaptiveActionDecision, opts: { nextPlanVersion: number; term?: string | null }): ComposedAdaptation | null {
  const { step } = ctx;
  const reps = ctx.representations ?? {};
  const v = opts.nextPlanVersion;
  const idFor = (suffix: string) => `${rootItemId(step.id)}~a${v}-${suffix}`;
  const teachCard = (suffix: string, title: string, body: { prompt: string; chunks?: string[]; visual?: Step["visual"]; readAloud?: string }): Step => ({
    id: idFor(suffix),
    stage: "learn",
    kind: "teach",
    title,
    prompt: body.prompt,
    ...(body.chunks?.length ? { chunks: body.chunks } : {}),
    ...(body.visual ? { visual: body.visual } : {}),
    ...(body.readAloud ? { readAloud: body.readAloud } : {}),
    hints: [],
    objectiveRole: step.objectiveRole ?? "target",
    brainWhy: "We're trying this a different way before you go back to it.",
  });
  const inPlace = (text: string | null): ComposedAdaptation | null =>
    text ? { insertedSteps: [], supportText: text, returnStepId: step.id } : null;
  const insert = (steps: Step[]): ComposedAdaptation => ({ insertedSteps: steps, supportText: null, returnStepId: step.id });

  const action: AdaptiveActionKind = decision.action;
  switch (action) {
    case "alternate_explanation":
      // The step's own line, else its scene's (`effectiveScaffolds`).
      return inPlace(reps.alternateExplanation ?? effectiveScaffolds(step).anotherWay ?? null);
    case "access_read_aloud":
      return inPlace(step.readAloud ?? step.prompt);
    case "clarify_term": {
      const glossary = glossaryFor(ctx);
      const wanted = opts.term?.trim().toLowerCase() ?? null;
      const key = wanted && glossary[wanted] ? wanted : null;
      if (key) return inPlace(`“${key}” means: ${glossary[key]}.`);
      // No specific term (e.g. a timeout restatement): the simpler wording.
      return inPlace(step.simplePrompt ?? null);
    }
    case "concrete_example":
      return reps.concreteExample ? insert([teachCard("example", "Here's a real example", { prompt: reps.concreteExample })]) : null;
    case "diagram_model": {
      const d = reps.diagram ?? null;
      if (d) {
        // On a check item the description never names the answer.
        const description = step.isCheck ? d.checkSafeDescription : d.accessibleDescription;
        return insert([
          teachCard("diagram", d.title, {
            prompt: d.modelDisclaimer,
            chunks: step.isCheck ? [description] : d.labels.map((l) => `${l.label}: ${l.description}`),
            visual: { type: "scene", emoji: "🔬", caption: d.title },
            readAloud: `${d.modelDisclaimer} ${description}`,
          }),
        ]);
      }
      const visual = step.visual ?? teachSourceFor(ctx.lesson, step)?.visual;
      return visual ? insert([teachCard("diagram", "Let's look at a picture of it", { prompt: step.simplePrompt ?? step.prompt, visual })]) : null;
    }
    case "smaller_chunks": {
      const chunks = chunksFor(ctx);
      return chunks ? insert([teachCard("chunks", "One small piece at a time", { prompt: chunks[0]!, chunks })]) : null;
    }
    case "worked_example": {
      const lines = workedLinesFor(ctx);
      return lines ? insert([teachCard("worked", "Watch how this one is done", { prompt: lines[0]!, chunks: lines })]) : null;
    }
    case "guided_practice": {
      if (!(step.choices ?? []).some((c) => c.correct)) return null;
      return insert([
        {
          id: idFor("together"),
          stage: "guided",
          kind: "guided",
          prompt: `Let's try it together: ${step.simplePrompt ?? step.prompt}`,
          ...(step.visual ? { visual: step.visual } : {}),
          choices: step.choices,
          ...(step.reduced ? { reduced: step.reduced } : {}),
          hints: step.hints,
          ...(step.anotherWay ? { anotherWay: step.anotherWay } : {}),
          masteryDelta: 0,
          objectiveRole: step.objectiveRole ?? "target",
          purpose: "practice",
          brainWhy: "We'll do this one together — it counts as practice, not a test.",
        },
      ]);
    }
    case "targeted_prerequisite": {
      const p = ctx.prerequisite;
      if (!p) return null;
      // The prerequisite check is new scored work. If the lesson's
      // teaching models already showed its answer, it is not inserted.
      if (teachingShowsAnswer(ctx.lesson, scoredAnswersOfSteps(ctx.lesson, [p.check]))) return null;
      return insert([
        {
          id: idFor(`prereq-teach`),
          stage: "learn",
          kind: "teach",
          title: "Let's build one idea that will help with this",
          prompt: p.title,
          chunks: p.chunks,
          hints: [],
          objectiveRole: "bridge",
          brainWhy: "This idea is a building block for the question you were on. We'll come right back to it.",
        },
        // constructId names the prerequisite the check evidences, so its
        // credit is recorded against that skill — never the target.
        { ...p.check, id: idFor(`prereq-check`), objectiveRole: "bridge", constructId: p.skillId, isCheck: true, purpose: "independent_check" },
      ]);
    }
    case "independent_check": {
      const fresh = ctx.freshCheck;
      if (!fresh || isItemExposed(ctx.state, fresh.id)) return null;
      // An independent check must be independent of the demonstration too:
      // a fresh item whose answer the lesson's teaching models showed is
      // not offered as one.
      if (teachingShowsAnswer(ctx.lesson, scoredAnswersOfSteps(ctx.lesson, [fresh]))) return null;
      // D-8: root the fresh independent check at its own item id (`fresh.id`)
      // rather than the exposed step's id so `isItemExposed` only treats it
      // as exposed if this fresh item itself is later revealed/modelled.
      return insert([{ ...fresh, id: `${rootItemId(fresh.id)}~a${v}-fresh-check`, isCheck: true, purpose: "independent_check" }]);
    }
    case "response_mode_change":
    case "pause":
    case "adult_help":
    case "continue":
      return { insertedSteps: [], supportText: null, returnStepId: step.id };
  }
}

/**
 * The same change as learner-facing text, for a surface that cannot apply
 * replacement steps (the legacy `/event` route): the inserted teaching
 * card's prompt and chunks, in order, de-duplicated.
 */
export function inPlaceTextOf(composed: ComposedAdaptation): string | null {
  if (composed.supportText) return composed.supportText;
  const lines: string[] = [];
  for (const st of composed.insertedSteps) {
    if (st.kind !== "teach") continue;
    for (const line of [st.prompt, ...(st.chunks ?? [])]) if (line && !lines.includes(line)) lines.push(line);
  }
  return lines.length ? lines.join("\n") : null;
}

/**
 * Apply a composed adaptation to the durable shell (pure): inserts steps at
 * the cursor, bumps the plan version for a structural change, and records
 * history, exposure and the reteach count. The returned `remaining` steps
 * are the `replacementSteps` the client renders from the cursor.
 */
export function applyAdaptation(input: {
  lesson: Lesson;
  state: LessonShellState;
  step: Step;
  decision: AdaptiveActionDecision;
  composed: ComposedAdaptation;
  requestId: string;
  at: string;
}): { lesson: Lesson; state: LessonShellState; remaining: Step[] | null; planVersion: number; structural: boolean } {
  const { lesson, state, step, decision, composed } = input;
  const ledger = adaptiveLedgerOf(state);
  const root = rootItemId(step.id);
  const item = ledger.items[root] ?? { representationsTried: [], representationsNotHelpful: [], reteaches: 0 };
  const isRepresentation = (REPRESENTATION_LADDER as readonly string[]).includes(decision.action);
  // Asking for help AGAIN on an item means the last representation did not help.
  const lastTried = item.representationsTried[item.representationsTried.length - 1];
  const helpSignal = decision.signal === "explain_another_way" || decision.signal === "explain_again" || decision.signal === "break_it_down" || decision.signal === "show_me";
  const notHelpful = helpSignal && lastTried && !item.representationsNotHelpful.includes(lastTried)
    ? [...item.representationsNotHelpful, lastTried]
    : item.representationsNotHelpful;
  const structural = composed.insertedSteps.length > 0;
  const nextItem = {
    representationsTried: isRepresentation ? [...item.representationsTried, decision.action] : item.representationsTried,
    representationsNotHelpful: notHelpful,
    reteaches: item.reteaches + (structural ? 1 : 0),
  };
  const exposed = decision.exposesAnswer && !ledger.exposedItemIds.includes(root)
    ? [...ledger.exposedItemIds, root]
    : ledger.exposedItemIds;
  const planVersion = structural ? ledger.planVersion + 1 : ledger.planVersion;
  const nextLedger: AdaptiveShellLedger = {
    planVersion,
    exposedItemIds: exposed,
    items: { ...ledger.items, [root]: nextItem },
    reteachesInSession: ledger.reteachesInSession + (structural ? 1 : 0),
    lastAction: { requestId: input.requestId, action: decision.action, signal: decision.signal, at: input.at, stepId: step.id },
  };
  let nextLesson = lesson;
  let remaining: Step[] | null = null;
  if (structural) {
    const before = lesson.steps.slice(0, state.stepIndex);
    const after = lesson.steps.slice(state.stepIndex);
    remaining = [...composed.insertedSteps, ...after];
    nextLesson = { ...lesson, steps: [...before, ...remaining] };
  }
  return { lesson: nextLesson, state: { ...state, adaptive: nextLedger }, remaining, planVersion, structural };
}
