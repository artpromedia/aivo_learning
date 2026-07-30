"use client";

/**
 * useLessonSession — the client state machine for the Adaptive Lesson Shell
 * (design handoff specs/03 §2).
 *
 *   loading → (systemState | resumeOffer | in-step) ⟲ answer/feedback → complete
 *
 * The server owns pedagogy: scoring, hint ladder, solve-together, adaptive
 * step replacement and mastery all come back from the runtime; this hook owns
 * transport, optimistic UI ordering, retry-safe client event ids, and the
 * per-step feedback presentation state. Components render it purely.
 */
import * as React from "react";
import type {
  AnswerResponse,
  Lesson,
  PrepareLessonResponse,
  RenderProfile,
  SessionSummary,
  Step,
  TutorShellIdentity,
} from "@aivo/lesson-shell";
import {
  answerLessonShellStep,
  completeLessonShellSession,
  listLessonShellTutors,
  pauseLessonShellSession,
  prepareLessonShell,
  sendLessonShellEvent,
} from "@/lib/api/lesson-shell";
import { readContentProvenance, type ContentProvenance } from "@/lib/lesson/source-label";

export type LessonShellStatus =
  | "loading"
  /** A specs/04 system state (missing brain, baseline, entitlement, …). */
  | "systemState"
  /** A resumable partial session exists — offer keep-going / start-fresh. */
  | "resumeOffer"
  | "inStep"
  /** Completion write in flight. */
  | "saving"
  | "complete"
  /** Completion write failed — honest error + retry, never a fake celebration. */
  | "completeError"
  | "error";

export type StepPhase = "idle" | "right" | "wrong" | "support" | "accepted";

export interface LessonSessionView {
  status: LessonShellStatus;
  systemState: PrepareLessonResponse["status"] | null;
  stateContext: Record<string, string | number | null> | null;
  tutor: TutorShellIdentity | null;
  lesson: Lesson | null;
  /** Persisted serve provenance when the prepare payload carries it (else null — never invented). */
  contentProvenance: ContentProvenance | null;
  renderProfile: RenderProfile | null;
  sessionId: string | null;
  stepIndex: number;
  step: Step | null;
  /** Roadmap stage index 0–5 for the current step. */
  stageIndex: number;
  phase: StepPhase;
  feedback: string | null;
  /** Hints revealed for the current step, in order. */
  revealedHints: string[];
  anotherWayText: string | null;
  /** Encouragement from the stuck ladder once hints are exhausted. */
  encouragement: string | null;
  /** Show-me rung text (the answer modelled; the learner still taps it). */
  showMeText: string | null;
  stars: number;
  masteryStart: number;
  masteryEst: number;
  breaks: number;
  hintsUsedTotal: number;
  onBreak: boolean;
  chatOpen: boolean;
  /** True right after an answer verdict while the Next button waits. */
  awaitingNext: boolean;
  /** Free-plan weekly pool snapshot. */
  usage: { remainingSeconds: number | null; weeklyLimitSeconds?: number | null; resetsAt?: string | null; exhausted: boolean } | null;
  resume: { sessionId: string; stepIndex: number; lessonTitle: string; savedAt: string } | null;
  summary: SessionSummary | null;
  /** breakReminders flag: nudge after this many steps without a break. */
  breakNudge: boolean;
  error: string | null;
}

export interface LessonSessionActions {
  start: (opts?: { resumeSessionId?: string; startFresh?: boolean }) => void;
  answer: (
    response: Record<string, unknown>,
    inputMode: "tap" | "type" | "voice",
    opts?: { hintsUsed?: number },
  ) => Promise<void>;
  next: () => void;
  stuck: () => Promise<void>;
  anotherWay: () => Promise<void>;
  readAloud: (text: string) => void;
  startBreak: () => Promise<void>;
  endBreak: () => Promise<void>;
  exitAndSave: () => Promise<void>;
  openChat: (open: boolean) => void;
  logChat: (message: string) => void;
  voiceFallback: () => void;
  stageEvent: (type: string, payload: Record<string, string | number | boolean>) => void;
  retryCompletion: () => void;
  dismissBreakNudge: () => void;
}

const LESSON_STAGE_ORDER = ["ready", "learn", "guided", "practice", "show", "reflect"] as const;

/**
 * Apply the server's adaptive continuation to the client lesson copy.
 * Server semantics (learning-svc and the in-process store are identical):
 * `replacementSteps` is the FULL new remainder after the just-answered step —
 * the durable session becomes `[0..stepIndex] + replacementSteps`. The client
 * must mirror that exactly; dropping or duplicating any step desyncs the
 * cursor from the durable session and every later answer 409s out of order.
 */
export function applyReplacementSteps(lesson: Lesson, stepIndex: number, replacementSteps: Step[]): Lesson {
  return {
    ...lesson,
    steps: [...lesson.steps.slice(0, stepIndex + 1), ...replacementSteps],
  };
}

function eid(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `evt-${Date.now()}-${Math.floor(performance.now() * 1000) % 100000}`;
  }
}

export function useLessonSession(options: {
  learnerId: string;
  tutorSlug: string;
  mode?: "lesson" | "homework";
  enabled?: boolean;
  speak?: (text: string) => void;
}): LessonSessionView & LessonSessionActions {
  const { learnerId, tutorSlug, mode = "lesson", enabled = true, speak } = options;

  const [status, setStatus] = React.useState<LessonShellStatus>("loading");
  const [systemState, setSystemState] = React.useState<PrepareLessonResponse["status"] | null>(null);
  const [stateContext, setStateContext] = React.useState<Record<string, string | number | null> | null>(null);
  const [tutor, setTutor] = React.useState<TutorShellIdentity | null>(null);
  const [lesson, setLesson] = React.useState<Lesson | null>(null);
  const [contentProvenance, setContentProvenance] = React.useState<ContentProvenance | null>(null);
  const [renderProfile, setRenderProfile] = React.useState<RenderProfile | null>(null);
  const [sessionId, setSessionId] = React.useState<string | null>(null);
  const [stepIndex, setStepIndex] = React.useState(0);
  const [phase, setPhase] = React.useState<StepPhase>("idle");
  const [feedback, setFeedback] = React.useState<string | null>(null);
  const [revealedHints, setRevealedHints] = React.useState<string[]>([]);
  const [anotherWayText, setAnotherWayText] = React.useState<string | null>(null);
  const [encouragement, setEncouragement] = React.useState<string | null>(null);
  const [showMeText, setShowMeText] = React.useState<string | null>(null);
  const [stars, setStars] = React.useState(0);
  const [masteryStart, setMasteryStart] = React.useState(50);
  const [masteryEst, setMasteryEst] = React.useState(50);
  const [breaks, setBreaks] = React.useState(0);
  const [hintsUsedTotal, setHintsUsedTotal] = React.useState(0);
  const [onBreak, setOnBreak] = React.useState(false);
  const [chatOpen, setChatOpen] = React.useState(false);
  const [awaitingNext, setAwaitingNext] = React.useState(false);
  const [usage, setUsage] = React.useState<LessonSessionView["usage"]>(null);
  const [resume, setResume] = React.useState<LessonSessionView["resume"]>(null);
  const [summary, setSummary] = React.useState<SessionSummary | null>(null);
  const [breakNudge, setBreakNudge] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [reloadKey, setReloadKey] = React.useState(0);
  const startOptsRef = React.useRef<{ resumeSessionId?: string; startFresh?: boolean }>({});
  const stepsSinceBreakRef = React.useRef(0);
  const busyRef = React.useRef(false);

  const step = lesson?.steps[stepIndex] ?? null;
  const stageIndex = step ? Math.max(0, LESSON_STAGE_ORDER.indexOf(step.stage)) : 0;

  // Seed the tutor identity from the backend shell registry
  // (GET /api/lesson-shell/tutors, mirrored by learning-svc) so the loading
  // screen and prepare system-states paint the REAL tutor skin instead of the
  // neutral fallback. A prepare response that carries its own identity wins.
  React.useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    void listLessonShellTutors().then((result) => {
      if (cancelled || result.status !== "success" || !result.data) return;
      const shell =
        tutorSlug === "homework"
          ? result.data.homework
          : result.data.tutors.find((t) => t.slug === tutorSlug) ?? null;
      if (shell) setTutor((prev) => prev ?? shell);
    });
    return () => {
      cancelled = true;
    };
  }, [enabled, tutorSlug]);

  React.useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    setStatus("loading");
    setError(null);
    setSummary(null);
    setResume(null);
    setPhase("idle");
    setFeedback(null);
    setRevealedHints([]);
    setAnotherWayText(null);
    setEncouragement(null);
    setShowMeText(null);
    setAwaitingNext(false);

    void prepareLessonShell({
      learnerId,
      tutorSlug,
      mode,
      ...startOptsRef.current,
    }).then((result) => {
      if (cancelled) return;
      startOptsRef.current = {};
      if (result.status !== "success" || !result.data) {
        setStatus("error");
        setError(result.error?.message ?? "Could not prepare the lesson.");
        return;
      }
      const data = result.data;
      // Keep the registry-seeded skin when prepare carries no identity.
      setTutor((prev) => data.tutor ?? prev);
      setStateContext(data.stateContext ?? null);
      if (data.status === "resume") {
        setResume(data.resume ?? null);
        setStatus("resumeOffer");
        return;
      }
      if (data.status !== "ready") {
        setSystemState(data.status);
        setStatus("systemState");
        return;
      }
      setSystemState(null);
      setSessionId(data.sessionId ?? null);
      // Lesson source provenance (ADR 0014 Decision 6): read the persisted
      // serve provenance IF the prepare payload carries it — absent keys stay
      // null (nothing is ever invented client-side; the learner line renders
      // only from a real contentSource enum).
      setContentProvenance(readContentProvenance(data as unknown as Record<string, unknown>));
      setLesson(data.lesson ?? null);
      setRenderProfile(data.renderProfile ?? null);
      setStepIndex(data.stepIndex ?? 0);
      setStars(data.shellState?.stars ?? 0);
      setMasteryStart(data.shellState?.masteryStart ?? 50);
      setMasteryEst(data.shellState?.masteryEst ?? data.shellState?.masteryStart ?? 50);
      setBreaks(data.shellState?.breaks ?? 0);
      setHintsUsedTotal(data.shellState?.hintsUsed ?? 0);
      setUsage(
        data.usage
          ? {
              remainingSeconds: data.usage.remainingSeconds,
              weeklyLimitSeconds: data.usage.weeklyLimitSeconds,
              resetsAt: data.usage.resetsAt,
              exhausted: (data.usage.remainingSeconds ?? 1) <= 0,
            }
          : null,
      );
      setStatus("inStep");
    });
    return () => {
      cancelled = true;
    };
  }, [enabled, learnerId, mode, reloadKey, tutorSlug]);

  // Auto read-aloud accommodation: speak each new step's prompt.
  React.useEffect(() => {
    if (!step || !renderProfile?.readAloudAuto || !speak || status !== "inStep") return;
    const text = step.readAloud ?? (renderProfile.simplifiedCopy ? step.simplePrompt ?? step.prompt : step.prompt);
    if (text) speak(text);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step?.id, status]);

  const finishLesson = React.useCallback(async (sid: string) => {
    setStatus("saving");
    const done = await completeLessonShellSession(sid);
    if (done.status === "success" && done.data) {
      setSummary(done.data.summary);
      setStatus("complete");
    } else {
      setStatus("completeError");
      setError(done.error?.message ?? "Could not save the lesson.");
    }
  }, []);

  const advanceTo = React.useCallback((nextIndex: number | null, completed: boolean) => {
    setPhase("idle");
    setFeedback(null);
    setRevealedHints([]);
    setAnotherWayText(null);
    setEncouragement(null);
    setShowMeText(null);
    setAwaitingNext(false);
    if (completed || nextIndex == null) {
      if (sessionId) void finishLesson(sessionId);
      return;
    }
    stepsSinceBreakRef.current += 1;
    if (renderProfile?.breakReminders && stepsSinceBreakRef.current > 0 && stepsSinceBreakRef.current % 4 === 0) {
      setBreakNudge(true);
    }
    setStepIndex(nextIndex);
  }, [finishLesson, renderProfile?.breakReminders, sessionId]);

  const pendingAdvanceRef = React.useRef<{ nextIndex: number | null; completed: boolean } | null>(null);

  const answer = React.useCallback(
    async (response: Record<string, unknown>, inputMode: "tap" | "type" | "voice", opts?: { hintsUsed?: number }) => {
      if (!sessionId || !step || busyRef.current || awaitingNext) return;
      busyRef.current = true;
      try {
        const result = await answerLessonShellStep(sessionId, {
          stepId: step.id,
          response,
          hintsUsed: Math.max(revealedHints.length, opts?.hintsUsed ?? 0),
          inputMode,
          clientEventId: eid(),
        });
        if (result.status !== "success" || !result.data) {
          setError(result.error?.message ?? "That didn't save — try again.");
          return;
        }
        const verdict: AnswerResponse = result.data;
        setError(null);
        setStars(verdict.stars);
        setMasteryEst(verdict.masteryEst);
        if (verdict.usage) {
          setUsage((prev) => ({
            remainingSeconds: verdict.usage!.remainingSeconds,
            weeklyLimitSeconds: prev?.weeklyLimitSeconds ?? null,
            resetsAt: prev?.resetsAt ?? null,
            exhausted: verdict.usage!.exhausted,
          }));
        }
        if (verdict.replacementSteps && lesson) {
          setLesson(applyReplacementSteps(lesson, stepIndex, verdict.replacementSteps));
        }
        setFeedback(verdict.feedback);
        if (verdict.revealHint) setRevealedHints((prev) => (prev.includes(verdict.revealHint!) ? prev : [...prev, verdict.revealHint!]));
        if (verdict.revealAnotherWay) setAnotherWayText(verdict.revealAnotherWay);
        if (verdict.result === "incorrect") {
          setPhase("wrong");
          setHintsUsedTotal((h) => h + (verdict.revealHint ? 1 : 0));
          return; // retry same step — no advance
        }
        setPhase(verdict.result === "correct" ? "right" : verdict.result === "support" ? "support" : "accepted");
        pendingAdvanceRef.current = { nextIndex: verdict.nextStepIndex, completed: verdict.completed };
        setAwaitingNext(true);
      } finally {
        busyRef.current = false;
      }
    },
    [awaitingNext, lesson, revealedHints.length, sessionId, step, stepIndex],
  );

  const next = React.useCallback(() => {
    const pending = pendingAdvanceRef.current;
    if (!pending) return;
    pendingAdvanceRef.current = null;
    advanceTo(pending.nextIndex, pending.completed);
  }, [advanceTo]);

  const stuck = React.useCallback(async () => {
    if (!sessionId || !step) return;
    const result = await sendLessonShellEvent(sessionId, {
      eventType: "hint_requested",
      stepId: step.id,
      clientEventId: eid(),
    });
    if (result.status === "success" && result.data?.support) {
      const support = result.data.support;
      setHintsUsedTotal((h) => h + (support.kind === "encourage" ? 0 : 1));
      if (support.kind === "another_way") setAnotherWayText(support.text);
      else if (support.kind === "show_me") setShowMeText(support.text);
      else if (support.kind === "encourage") setEncouragement(support.text);
      else setRevealedHints((prev) => (prev.includes(support.text) ? prev : [...prev, support.text]));
    }
  }, [sessionId, step]);

  const anotherWay = React.useCallback(async () => {
    if (!step) return;
    if (step.anotherWay) setAnotherWayText(step.anotherWay);
    if (sessionId) {
      void sendLessonShellEvent(sessionId, {
        eventType: "another_way_requested",
        stepId: step.id,
        clientEventId: eid(),
      });
    }
  }, [sessionId, step]);

  const readAloud = React.useCallback(
    (text: string) => {
      speak?.(text);
      if (sessionId) {
        void sendLessonShellEvent(sessionId, {
          eventType: "read_aloud_requested",
          stepId: step?.id,
          clientEventId: eid(),
        });
      }
    },
    [sessionId, speak, step?.id],
  );

  const startBreak = React.useCallback(async () => {
    setOnBreak(true);
    setBreakNudge(false);
    setBreaks((b) => b + 1);
    stepsSinceBreakRef.current = 0;
    if (sessionId) {
      await sendLessonShellEvent(sessionId, { eventType: "break_started", stepId: step?.id, clientEventId: eid() });
    }
  }, [sessionId, step?.id]);

  const endBreak = React.useCallback(async () => {
    setOnBreak(false);
    if (sessionId) {
      await sendLessonShellEvent(sessionId, { eventType: "break_ended", stepId: step?.id, clientEventId: eid() });
    }
  }, [sessionId, step?.id]);

  const exitAndSave = React.useCallback(async () => {
    if (sessionId) await pauseLessonShellSession(sessionId);
  }, [sessionId]);

  const logChat = React.useCallback(
    (message: string) => {
      if (!sessionId) return;
      void sendLessonShellEvent(sessionId, {
        eventType: "chat_message",
        stepId: step?.id,
        payload: { length: message.length },
        clientEventId: eid(),
      });
    },
    [sessionId, step?.id],
  );

  const voiceFallback = React.useCallback(() => {
    if (!sessionId) return;
    void sendLessonShellEvent(sessionId, {
      eventType: "voice_fallback_used",
      stepId: step?.id,
      clientEventId: eid(),
    });
  }, [sessionId, step?.id]);

  /** LearnerEvent stream sink (Session 4): stage_* events, persisted per session. */
  const stageEvent = React.useCallback(
    (type: string, payload: Record<string, string | number | boolean>) => {
      if (!sessionId) return;
      void sendLessonShellEvent(sessionId, {
        eventType: type as never,
        stepId: step?.id,
        payload,
        clientEventId: eid(),
      });
    },
    [sessionId, step?.id],
  );

  const start = React.useCallback((opts?: { resumeSessionId?: string; startFresh?: boolean }) => {
    startOptsRef.current = opts ?? {};
    setReloadKey((k) => k + 1);
  }, []);

  const retryCompletion = React.useCallback(() => {
    if (sessionId && status === "completeError") void finishLesson(sessionId);
  }, [finishLesson, sessionId, status]);

  return {
    status,
    systemState,
    stateContext,
    tutor,
    lesson,
    contentProvenance,
    renderProfile,
    sessionId,
    stepIndex,
    step,
    stageIndex,
    phase,
    feedback,
    revealedHints,
    anotherWayText,
    encouragement,
    showMeText,
    stars,
    masteryStart,
    masteryEst,
    breaks,
    hintsUsedTotal,
    onBreak,
    chatOpen,
    awaitingNext,
    usage,
    resume,
    summary,
    breakNudge,
    error,
    start,
    answer,
    next,
    stuck,
    anotherWay,
    readAloud,
    startBreak,
    endBreak,
    exitAndSave,
    openChat: setChatOpen,
    logChat,
    voiceFallback,
    stageEvent,
    retryCompletion,
    dismissBreakNudge: () => setBreakNudge(false),
  };
}
