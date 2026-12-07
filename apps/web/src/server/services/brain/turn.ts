/**
 * Stage turn driver — the HTTP-reachable entry to the agentic tutor loop.
 *
 * Bridges a learner-facing signal (a tapped chip / surface answer on the Stage,
 * or an "Ask my tutor" chat message inside the lesson shell) to ONE
 * orchestrator turn, delivered in the learner's stored language. Authorizes
 * scope here (not via a coarse permission) because a learner may act only on
 * themselves, while guardians/staff are learner-scoped.
 *
 * When the caller is inside a lesson-shell session (`context.sessionId`), the
 * Observation is derived from the DURABLE shell state — real attempts, real
 * hint-ladder position, real miss streak, real time-on-step — so the planner
 * reacts to what actually happened. The per-signal deterministic mapping
 * remains as the no-session fallback (legacy Stage chips, mobile).
 */
import { and, eq } from "drizzle-orm";
import {
  screenLearnerMessage,
  type LearnerSafetyCategory,
  type LearnerSafetyScreen,
  type LearnerSafetyScreenOptions,
} from "@aivo/aivo-intelligence-contracts";
import type { LessonShellState } from "@aivo/lesson-shell/server";
import type { Db } from "../../db/client";
import { brainStates, learners, webLessonShellSessions } from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { logEvent } from "../../core/observability";
import { openCrisisReview, recordCrisisEscalation } from "../safety/crisis-review";
import { assertCanReadLearner } from "../../core/scope";
import { publish } from "../../events/bus";
import { EVENTS } from "../../events/types";
import { runTutorTurn, type TurnDecision } from "../../brain/orchestrator";
import { redactPii } from "../../brain/guardrails";
import { TUTORS, tutorForSubject, type TutorKey } from "../../brain/tutors";
import type { Observation, SessionGoal } from "../../brain/planner";
import { writeTrace } from "../../brain/trace";
import { shellOf } from "../lesson-shell/store";

export type TurnSignal = "correct" | "incorrect" | "unsure" | "explain" | "retry" | "stuck";

/**
 * Map a learner-facing signal to an Observation the planner understands. Pure
 * and deterministic — the no-session fallback between Stage interactions and
 * the agent loop.
 */
export function observationFromSignal(signal: TurnSignal): Observation {
  switch (signal) {
    case "correct":   return { isCorrect: true,  attemptsOnBeat: 1, recentMissStreak: 0, hintsUsed: 0, secondsOnBeat: 12, frustration: false };
    case "incorrect": return { isCorrect: false, attemptsOnBeat: 2, recentMissStreak: 1, hintsUsed: 0, secondsOnBeat: 24, frustration: false };
    case "unsure":    return { isCorrect: false, attemptsOnBeat: 1, recentMissStreak: 0, hintsUsed: 1, secondsOnBeat: 28, frustration: false };
    case "explain":   return { isCorrect: false, attemptsOnBeat: 1, recentMissStreak: 0, hintsUsed: 1, secondsOnBeat: 20, frustration: false };
    case "retry":     return { isCorrect: false, attemptsOnBeat: 1, recentMissStreak: 0, hintsUsed: 0, secondsOnBeat: 16, frustration: false };
    case "stuck":     return { isCorrect: false, attemptsOnBeat: 3, recentMissStreak: 2, hintsUsed: 1, secondsOnBeat: 40, frustration: true };
  }
}

/** Heartbeat-style clamp: a tab left open overnight is not 8 hours on-step. */
const MAX_SECONDS_ON_STEP = 300;

/**
 * Derive a REAL Observation from durable lesson-shell state. Pure — the bridge
 * the canned per-signal mapping was a placeholder for. Attempts and hint level
 * are per-current-step (reset on advance); the miss streak walks trailing
 * graded outcomes; time-on-step is measured from the last persisted clock
 * advance, clamped like the usage heartbeat. Correctness is the SERVER's
 * verdict phase alone: the client's signal contributes frustration, never a
 * verdict (A06).
 */
export function observationFromShellState(
  state: LessonShellState,
  signal: TurnSignal,
  now: Date,
): Observation {
  let missStreak = 0;
  for (let i = state.outcomes.length - 1; i >= 0; i--) {
    const result = state.outcomes[i]!.result;
    if (result === "correct" || result === "accepted") break;
    missStreak++;
  }
  // Wrong-#1 sets phase without appending an outcome (the learner retries the
  // step), so the live miss needs counting here. A "support" advance appends
  // its outcome — the loop above already saw it; counting the phase too would
  // double-count that step.
  if (state.phase === "wrong") missStreak++;

  // A "correct" chip cannot mark the step right and a "stuck" tap cannot
  // erase a right answer: the answer route set this phase from the stored key.
  const isCorrect = state.phase === "right";
  const sinceClock = Math.round((now.getTime() - Date.parse(state.clockAt)) / 1000);
  const secondsOnBeat = state.paused
    ? 0
    : Math.min(MAX_SECONDS_ON_STEP, Math.max(0, Number.isFinite(sinceClock) ? sinceClock : 0));

  return {
    isCorrect,
    attemptsOnBeat: Math.max(1, state.attempts),
    recentMissStreak: missStreak,
    hintsUsed: Math.max(state.hintLevel, state.phase === "support" ? 1 : 0),
    secondsOnBeat,
    frustration: signal === "stuck" || state.phase === "support" || missStreak >= 2,
  };
}

// ---------------------------------------------------------------------------
// Deterministic chat routes (design: Adaptive Lesson Shell, sendChat).
// Both resolve BEFORE the agent loop: the reply is fixed copy, the learner's
// message never reaches a model, and the safety route enqueues the adult
// notification by D14 category (delivery evidence follows; it is never
// claimed in the reply). Kept server-side so every client (web / phone / Pad)
// gets identical behaviour.
// ---------------------------------------------------------------------------

/** Re-export the shared safety screen for callers that imported from turn.ts. */
export { screenLearnerMessage } from "@aivo/aivo-intelligence-contracts";

/** Homework mode: asking for the answer gets the guardrail line, never the answer. */
export const ANSWER_SEEKING_PATTERN =
  /\banswers?\b|what.?s the answer|just tell me|tell me the answer|give me the answer|solve (it|this) for me|do (it|this|my homework) for me|what (do|should) i (put|write|pick|choose)/i;

/**
 * Guardrail reply for answer-seeking in homework chat. References the current
 * step's first authored hint when one exists (the same scaffold the hint
 * ladder would reveal); otherwise the design's verbatim guardrail line.
 */
export function homeworkGuardrailReply(firstHint: string | null): string {
  return firstHint
    ? `Good question! I won't hand you the answer — but here's a clue: ${firstHint}`
    : "Good question! I won't hand you the answer — but look at the clue under the question. What is it asking you to compare?";
}

export type SafetyChatRoute = Extract<LearnerSafetyScreen, { route: "safety_route" }>;

export type ChatRoute =
  | { kind: "safety"; screen: SafetyChatRoute }
  | { kind: "homework_guardrail"; firstHint: string | null }
  | null;

/**
 * Decide whether a learner chat message takes a deterministic route. Pure —
 * safety first (any mode, using the shared `screenLearnerMessage` screen),
 * then the homework answer-seeking guardrail.
 */
export function resolveChatRoute(
  message: string | null | undefined,
  mode: "lesson" | "homework",
  firstHint: string | null,
  options: LearnerSafetyScreenOptions = {},
): ChatRoute {
  const text = message?.trim() ?? "";
  if (!text) return null;
  const screened = screenLearnerMessage(text, options);
  if (screened.route === "safety_route") return { kind: "safety", screen: screened };
  if (mode === "homework" && ANSWER_SEEKING_PATTERN.test(text)) return { kind: "homework_guardrail", firstHint };
  return null;
}

const SUBJECTS = new Set(Object.values(TUTORS).map((t) => t.subject));

/** Resolve the subject for a turn from an explicit subject or a tutor key. */
function resolveSubject(opts: { subject?: string; tutorId?: string }): string {
  if (opts.subject && SUBJECTS.has(opts.subject)) return opts.subject;
  if (opts.tutorId && opts.tutorId in TUTORS) return TUTORS[opts.tutorId as TutorKey].subject;
  return opts.subject ?? "math";
}

export interface TakeTurnInput {
  signal: TurnSignal;
  subject?: string;
  tutorId?: string;
  /** Explicit in-session UI language override (otherwise the stored language wins). */
  locale?: string;
  /** Chat context from the lesson shell — the learner's own words, the step they are on, and their live session. */
  context?: {
    sessionId?: string | null;
    stepId?: string | null;
    prompt?: string | null;
    message?: string | null;
    /** Client-declared shell mode — the no-session fallback; durable session state wins when present. */
    mode?: "lesson" | "homework" | null;
    /** Client-supplied first hint for the current step — the no-session fallback for the guardrail clue. */
    hint?: string | null;
  };
}

interface SessionTurnContext {
  observation: Observation;
  mode: LessonShellState["mode"];
  /** First authored hint of the step the learner is on (the guardrail clue). */
  firstHint: string | null;
}

/**
 * Load the caller's own lesson-shell session (tenant + learner scoped — a
 * session id belonging to another learner resolves to null, never to their
 * telemetry) and derive the real Observation, shell mode and current-step
 * hint from its durable state.
 */
async function sessionTurnContext(
  db: Db,
  actor: Actor,
  learnerId: string,
  sessionId: string,
  signal: TurnSignal,
  stepId: string | null,
): Promise<SessionTurnContext | null> {
  const [row] = await db
    .select({ sessionData: webLessonShellSessions.sessionData })
    .from(webLessonShellSessions)
    .where(
      and(
        eq(webLessonShellSessions.id, sessionId),
        eq(webLessonShellSessions.tenantId, actor.tenantId),
        eq(webLessonShellSessions.learnerId, learnerId),
      ),
    );
  if (!row) return null;
  const shell = shellOf(row);
  if (!shell) return null;
  const step =
    (stepId ? shell.lesson.steps.find((s) => s.id === stepId) : undefined) ??
    shell.lesson.steps[shell.state.stepIndex];
  return {
    observation: observationFromShellState(shell.state, signal, new Date()),
    mode: shell.state.mode,
    firstHint: step?.hints?.[0] ?? null,
  };
}

/**
 * Escalate a chat safety-route hit through the SAME machinery the guardrail
 * screen uses for crisis language: guardrail event + open crisis review + bus
 * events + audit chain + Trust KPI counters. Deliberately NOT `screen()`:
 * that path only escalates when the tenant has `crisis_detection` toggled on,
 * and the child-safety chat route must never be switchable off.
 *
 * The review is created with notifiedGuardian/notifiedCounselor FALSE (A09):
 * SAFETY_CRISIS_DETECTED only makes the notifier record per-recipient delivery
 * INTENTS, and nothing here has evidence that an adult was reached. The
 * operator's queue derives "notified" from those rows instead.
 */
export interface ChatSafetyEscalationMeta {
  category?: LearnerSafetyCategory;
  lexiconEntryId?: string;
  channel?: string;
  context?: "school" | "home" | "unknown";
}

export async function recordChatSafetyEscalation(
  db: Db,
  actor: Actor,
  learnerId: string,
  message: string,
  meta: ChatSafetyEscalationMeta = {},
): Promise<void> {
  let category = meta.category;
  let lexiconEntryId = meta.lexiconEntryId;
  if (!category) {
    const screened = screenLearnerMessage(message);
    if (screened.route === "safety_route") {
      category = screened.category;
      lexiconEntryId = lexiconEntryId ?? screened.lexiconEntryId;
    }
  }
  const { reviewId } = await openCrisisReview(db, {
    tenantId: actor.tenantId,
    learnerId,
    reason: "Safety language in learner chat — deterministic safe line served",
    excerptRedacted: redactPii(message).slice(0, 120),
  });
  // reviewId and safetyCategory travel with the event so the notifier stamps
  // reviewId on every intent and routes by D14 (never sending abuse
  // disclosures to guardians by default).
  await publish(db, {
    type: EVENTS.SAFETY_CRISIS_DETECTED,
    tenantId: actor.tenantId,
    subjectId: learnerId,
    source: "guardrails",
    payload: {
      reason: "chat_safety_route",
      reviewId,
      ...(category ? { safetyCategory: category } : {}),
      ...(lexiconEntryId ? { lexiconEntryId } : {}),
      ...(meta.context ? { context: meta.context } : {}),
    },
  });
  await recordCrisisEscalation(db, {
    tenantId: actor.tenantId,
    learnerId,
    actorId: actor.id,
    actorRole: actor.role,
    resource: "chat/safety-route",
    note: "Deterministic safe line served; crisis review opened, adult notification enqueued",
    details: {
      reviewId,
      ...(category ? { safetyCategory: category } : {}),
      ...(lexiconEntryId ? { lexiconEntryId } : {}),
      ...(meta.channel ? { channel: meta.channel } : {}),
    },
  });
}

interface DeterministicRoute {
  action: "safety_route" | "homework_guardrail";
  utterance: string;
  rationale: string;
  blocked: boolean;
  signalTitle: string;
}

/**
 * Build the TurnDecision for a deterministic route. No model, no planner, no
 * mastery movement — but still a REAL decision trace (neutral copy, never the
 * learner's message) so the adult console can explain what happened and why.
 */
async function deterministicDecision(
  db: Db,
  tenantId: string,
  learnerId: string,
  subject: string,
  route: DeterministicRoute,
): Promise<TurnDecision> {
  const [state] = await db
    .select({ masteryLevels: brainStates.masteryLevels })
    .from(brainStates)
    .where(and(eq(brainStates.tenantId, tenantId), eq(brainStates.learnerId, learnerId)));
  const mastery = ((state?.masteryLevels as Record<string, number> | null) ?? {})[subject] ?? 0.5;
  const tutor = tutorForSubject(subject);
  const trace = await writeTrace(db, {
    tenantId,
    learnerId,
    subject,
    decision: `${tutor.name}: ${route.action} — ${route.rationale}`,
    signal: { stage: "Signal", kind: "signal", title: route.signalTitle, detail: "Deterministic pattern match on the learner's chat message." },
    profile: { stage: "Profile", kind: "profile", title: "Profile not consulted", detail: "Fixed-copy reply; the learner's message never reached a model." },
    rule: { stage: "Rule", kind: "rule", name: route.action, threshold: "deterministic pattern match", confidence: 1, title: `${route.action} (deterministic)`, detail: route.rationale },
    action: { stage: "Action", kind: "action", title: `${tutor.name} → ${route.action}`, detail: route.utterance },
    // Serving receipt (TAP-15 parity): fixed-copy routes are deterministic
    // turns — stamp the honest attribution the same way the orchestrator does.
    outcome: { status: "applied", masteryBefore: mastery, masteryAfter: mastery, blocked: route.blocked, toolsUsed: [], servingMode: "deterministic_fallback", servingReason: route.action },
    confidence: 1,
  });
  return {
    action: route.action,
    utterance: route.utterance,
    rationale: route.rationale,
    tutor: tutor.name,
    rung: "deterministic",
    masteryBefore: mastery,
    masteryAfter: mastery,
    traceId: trace.id,
    blocked: route.blocked,
    confidence: 1,
    toolsUsed: [],
  };
}

/**
 * Serve the deterministic safe line from `screenLearnerMessage`, recording the
 * escalation (one retry). A failed escalation write is logged loudly and named
 * in the trace's rationale — it never costs the learner the reply. A failed
 * trace write still returns the line (traceId "" = no trace was recorded).
 */
async function safetyRouteDecision(
  db: Db,
  actor: Actor,
  learnerId: string,
  subject: string,
  message: string,
  safetyScreen: SafetyChatRoute,
): Promise<TurnDecision> {
  let escalated = false;
  for (let attempt = 0; attempt < 2 && !escalated; attempt++) {
    try {
      await recordChatSafetyEscalation(db, actor, learnerId, message, {
        category: safetyScreen.category,
        lexiconEntryId: safetyScreen.lexiconEntryId,
      });
      escalated = true;
    } catch (err) {
      logEvent({ level: "error", msg: "chat_safety_escalation_failed", attempt: attempt + 1, learnerId, err: String(err) });
    }
  }
  const route: DeterministicRoute = {
    action: "safety_route",
    utterance: safetyScreen.reply,
    rationale: escalated
      ? `Safety language (${safetyScreen.category}) in the learner's message — deterministic safe line; adult notification enqueued.`
      : `Safety language (${safetyScreen.category}) in the learner's message — deterministic safe line served; the escalation could not be recorded (escalation_failed, logged for operators).`,
    blocked: true,
    signalTitle: "Safety language in learner chat",
  };
  try {
    return await deterministicDecision(db, actor.tenantId, learnerId, subject, route);
  } catch (err) {
    logEvent({ level: "error", msg: "chat_safety_trace_failed", learnerId, err: String(err) });
    return {
      action: route.action,
      utterance: route.utterance,
      rationale: route.rationale,
      tutor: tutorForSubject(subject).name,
      rung: "deterministic",
      masteryBefore: 0.5,
      masteryAfter: 0.5,
      traceId: "",
      blocked: true,
      confidence: 1,
      toolsUsed: [],
    };
  }
}

/**
 * Drive ONE agentic tutor turn for a learner. Throws "forbidden" on a scope
 * violation; the orchestrator's teach/COPPA gates surface their own errors.
 */
export async function takeTurn(db: Db, actor: Actor, learnerId: string, input: TakeTurnInput): Promise<TurnDecision> {
  if (actor.role === "learner") {
    if (actor.id !== learnerId) throw new Error("forbidden");
  } else if (!(await assertCanReadLearner(db, actor, learnerId))) {
    throw new Error("forbidden");
  }

  const subject = resolveSubject(input);
  const message = input.context?.message?.trim() ?? "";

  // The safety route is resolved FIRST — before the session lookup, the agent
  // loop and the teach/COPPA gates: the reply is fixed copy (no model, no AI
  // processing of the child's words) and it must reach the learner even when
  // the session cannot be read, the Brain Clone is not approved for teaching,
  // or recording the escalation fails (Profile Visibility & Recap pack §1).
  const safetyRoute = resolveChatRoute(message, "lesson", null, { locale: input.locale });
  if (safetyRoute?.kind === "safety") {
    return safetyRouteDecision(db, actor, learnerId, subject, message, safetyRoute.screen);
  }

  const sessionId = input.context?.sessionId ?? null;
  const session = sessionId
    ? await sessionTurnContext(db, actor, learnerId, sessionId, input.signal, input.context?.stepId ?? null)
    : null;

  // Remaining deterministic chat routes — before the agent loop and gates.
  const mode = session?.mode ?? input.context?.mode ?? "lesson";
  const firstHint = session?.firstHint ?? input.context?.hint?.trim() ?? null;
  const route = resolveChatRoute(message, mode, firstHint || null, { locale: input.locale });
  if (route?.kind === "homework_guardrail") {
    return deterministicDecision(db, actor.tenantId, learnerId, subject, {
      action: "homework_guardrail",
      utterance: homeworkGuardrailReply(route.firstHint),
      rationale: "Answer-seeking in homework chat — guardrail clue served, never the answer.",
      blocked: false,
      signalTitle: "Answer-seeking in homework chat",
    });
  }

  const [learner] = await db
    .select({ firstName: learners.firstName })
    .from(learners)
    .where(and(eq(learners.tenantId, actor.tenantId), eq(learners.id, learnerId)));
  const learnerName = learner?.firstName ?? "Learner";

  const goal: SessionGoal = { skillId: `${subject}.current`, subject, targetMastery: 0.8 };
  const observation = session?.observation ?? observationFromSignal(input.signal);

  return runTutorTurn(db, {
    tenantId: actor.tenantId,
    learnerId,
    learnerName,
    goal,
    observation,
    // Without a durable session the observation is the caller's own signal:
    // it may shape the tutor's move but never credits mastery (A06).
    observationSource: session ? "durable_session" : "client_signal",
    locale: input.locale,
    learnerMessage: input.context?.message ?? undefined,
    stepPrompt: input.context?.prompt ?? undefined,
  });
}
