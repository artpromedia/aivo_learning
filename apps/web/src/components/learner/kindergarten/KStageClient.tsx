"use client";

/**
 * The kindergarten stage (contract K2; docs/backend-prek12-adaptive-2026-11-08/
 * contracts-k1-k6.md "Stage mounting"). Mounted by the stage page when the
 * learner's planning band is K; otherwise the Adaptive Lesson Shell renders.
 *
 * Opens the K lesson session (tutor-svc composes the plan), serves the steps
 * the server projected (no key ever reaches this component), posts every
 * answer for server scoring and follows the server's `nextStepId` — a miss
 * is routed to reteach by the server, never here. A stale task (409
 * SURFACE_TASK_CHANGED) reloads the steps. PRE_SYMBOLIC steps hand the
 * screen to the facilitator (K6 observation). At the end the completion
 * record is written server-side and the receipt is polled until every
 * outbox hop is delivered — the screen never says "saved" before that.
 */
import * as React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { getBaselineAccessModes } from "@/lib/api/baseline-access-modes";
import {
  answerKStep,
  completeKLesson,
  deliveryStateFor,
  getKLessonReceipt,
  getKLessonSteps,
  openKLesson,
  reportKStepSupportEvidence,
  skipKStep,
  toKResult,
  type KLessonSession,
  type KServerDeliveryState,
} from "@/lib/api/k-lessons";
import { recordKObservation } from "@/lib/api/k-observations";
import { useSpeech } from "@/lib/useSpeech";
import { discoveryFailure } from "@/lib/discovery-hold";
import { DiscoveryHoldScreen } from "@/components/learner/DiscoveryHoldScreen";
import { KLessonStep } from "./KLessonStep";
import { KInkCapture } from "./KInkCapture";
import { KVoiceCapture } from "./KVoiceCapture";
import { KLessonComplete } from "./KLessonComplete";
import { KFacilitatorObservation } from "./KFacilitatorObservation";
import {
  EMPTY_WORK,
  isTaskChanged,
  submissionFor,
  type KLadderLevel,
  type KOutcome,
  type KResult,
  type KStep,
  type KVoiceState,
} from "./kModel";

export interface KStageClientProps {
  learnerId: string;
  tutorKey: string;
  assignmentId?: string;
  assignmentVersion?: number;
  /** Shown to the facilitator on PRE_SYMBOLIC steps. */
  learnerName?: string;
  /** Where "Back to Today" goes. */
  homeHref?: string;
  /** Receipt polling interval (tests shorten it). */
  pollMs?: number;
}

type Phase =
  | { kind: "loading" }
  | { kind: "discovery"; variant: "hold" | "unavailable" }
  | { kind: "failed"; error: string }
  | { kind: "lesson"; session: KLessonSession; stepId: string }
  | { kind: "completing"; session: KLessonSession }
  | { kind: "complete"; session: KLessonSession; outcomes: KOutcome[]; delivery: KServerDeliveryState };

const DEFAULT_POLL_MS = 3000;

export function KStageClient({
  learnerId,
  tutorKey,
  assignmentId,
  assignmentVersion,
  learnerName,
  homeHref = "/learner",
  pollMs = DEFAULT_POLL_MS,
}: KStageClientProps) {
  const t = useTranslations("learner.kindergarten");
  const tLesson = useTranslations("learner.lesson");
  const tutorLabel = tutorKey.charAt(0).toUpperCase() + tutorKey.slice(1);
  const router = useRouter();
  const { speak, supported: speechSupported } = useSpeech();
  const [phase, setPhase] = React.useState<Phase>({ kind: "loading" });
  const supportSessionId = phase.kind === "lesson" ? phase.session.sessionId : null;
  const supportStep = phase.kind === "lesson" ? phase.session.steps.find((step) => step.stepId === phase.stepId) : undefined;
  const reportSupport = React.useCallback((evidence: Parameters<typeof reportKStepSupportEvidence>[3]) => {
    if (supportSessionId && supportStep && (evidence.requested.length || evidence.unresolvedCount)) {
      void reportKStepSupportEvidence(supportSessionId, supportStep.stepId, supportStep.taskVersion, evidence);
    }
  }, [supportSessionId, supportStep]);
  const [voiceState, setVoiceState] = React.useState<KVoiceState | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [attempt, setAttempt] = React.useState(0);
  const alive = React.useRef(true);
  React.useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // Open the session (and re-open on "Play again").
  React.useEffect(() => {
    let live = true;
    setPhase({ kind: "loading" });
    setNotice(null);
    const openInput = assignmentId
      ? { learnerId, tutorKey, assignmentId, ...(assignmentVersion !== undefined ? { assignmentVersion } : {}) }
      : { learnerId, tutorKey };
    void openKLesson(openInput).then((res) => {
      if (!live) return;
      if (res.status === "success" && res.data) {
        const session = res.data;
        const resumeStepId = session.work?.resumeStepId;
        const initialStepId = resumeStepId && session.steps.some((item) => item.stepId === resumeStepId) ? resumeStepId : session.firstStepId;
        if (!initialStepId) {
          setPhase({ kind: "failed", error: "no_steps" });
          return;
        }
        setPhase({ kind: "lesson", session, stepId: initialStepId });
      } else {
        const discovery = discoveryFailure(res.error);
        setPhase(discovery ? { kind: "discovery", variant: discovery } : { kind: "failed", error: res.error?.code ?? "open_failed" });
      }
    });
    return () => {
      live = false;
    };
  }, [learnerId, tutorKey, assignmentId, assignmentVersion, attempt]);

  // The device's speech state (baseline-access-states/1): the step decides tap vs talk from it.
  React.useEffect(() => {
    let live = true;
    void getBaselineAccessModes(learnerId).then((res) => {
      if (!live) return;
      const speech = res.status === "success" ? res.data?.modes.find((m) => m.mode === "speech") : undefined;
      setVoiceState(speech ? (speech.state as KVoiceState) : null);
    });
    return () => {
      live = false;
    };
  }, [learnerId]);

  const reloadSteps = React.useCallback(async (session: KLessonSession, keepStepId: string) => {
    const res = await getKLessonSteps(session.sessionId);
    if (!alive.current) return;
    if (res.status === "success" && res.data) {
      const fresh = res.data;
      const stillThere = fresh.steps.some((s) => s.stepId === keepStepId);
      setPhase({ kind: "lesson", session: fresh, stepId: stillThere ? keepStepId : fresh.firstStepId ?? keepStepId });
    } else {
      const discovery = discoveryFailure(res.error);
      if (discovery) setPhase({ kind: "discovery", variant: discovery });
      else setNotice(t("submitFailed"));
    }
  }, [t]);

  const finish = React.useCallback(async (session: KLessonSession) => {
    setPhase({ kind: "completing", session });
    const res = await completeKLesson(session.sessionId);
    if (!alive.current) return;
    if (res.status === "success" && res.data) {
      setPhase({ kind: "complete", session, outcomes: res.data.outcomes, delivery: res.data.delivery.state });
    } else {
      const discovery = discoveryFailure(res.error);
      setPhase(discovery ? { kind: "discovery", variant: discovery } : { kind: "failed", error: res.error?.code ?? "complete_failed" });
    }
  }, []);

  const advance = React.useCallback(
    (session: KLessonSession, nextStepId: string | null) => {
      if (nextStepId === null) {
        void finish(session);
        return;
      }
      setPhase({ kind: "lesson", session, stepId: nextStepId });
    },
    [finish],
  );

  // Poll the receipt until every hop is delivered (or nothing was enqueued).
  React.useEffect(() => {
    if (phase.kind !== "complete") return;
    if (phase.delivery === "delivered" || phase.delivery === "none") return;
    let live = true;
    const handle = setInterval(() => {
      void getKLessonReceipt(phase.session.sessionId).then((res) => {
        if (!live || res.status !== "success" || !res.data) return;
        const state = res.data.delivery.state;
        setPhase((p) => (p.kind === "complete" ? { ...p, delivery: state, outcomes: res.data!.outcomes } : p));
      });
    }, pollMs);
    return () => {
      live = false;
      clearInterval(handle);
    };
  }, [phase, pollMs]);

  if (phase.kind === "loading" || phase.kind === "completing") {
    return (
      <section className="flex flex-col items-center gap-4 p-6 text-center" aria-busy="true" data-testid="k-stage-loading">
        <p className="text-xl font-bold">{phase.kind === "loading" ? tLesson("states.loadingTitle", { tutor: tutorLabel }) : t("complete.saving")}</p>
      </section>
    );
  }

  if (phase.kind === "discovery") {
    return <DiscoveryHoldScreen learnerId={learnerId} temporary={phase.variant === "unavailable"} onRetry={phase.variant === "unavailable" ? () => setAttempt((n) => n + 1) : undefined} />;
  }

  if (phase.kind === "failed") {
    return (
      <section className="flex flex-col items-center gap-4 p-6 text-center" data-testid="k-stage-error">
        <p role="alert" className="rounded-xl bg-amber-100 p-3 text-lg">{t("submitFailed")}</p>
        <button
          type="button"
          data-testid="k-stage-retry"
          className="h-[72px] w-full max-w-sm rounded-card bg-violet-600 text-2xl font-extrabold text-white"
          onClick={() => setAttempt((n) => n + 1)}
        >
          {t("retry")}
        </button>
      </section>
    );
  }

  if (phase.kind === "complete") {
    return (
      <KLessonComplete
        outcomes={phase.outcomes}
        delivery={deliveryStateFor(phase.delivery)}
        onHome={() => router.push(homeHref)}
        onAgain={() => setAttempt((n) => n + 1)}
      />
    );
  }

  const { session, stepId } = phase;
  const step: KStep | undefined = session.steps.find((s) => s.stepId === stepId);
  if (!step) {
    // The server routed to a step this projection does not carry: reload.
    void reloadSteps(session, session.firstStepId ?? stepId);
    return <section aria-busy="true" data-testid="k-stage-loading" />;
  }

  const onSubmit = async (body: ReturnType<typeof submissionFor>) => {
    const result = await answerKStep(session.sessionId, body);
    if (!result.ok && result.discovery) setPhase({ kind: "discovery", variant: result.discovery });
    return result;
  };
  const onWorkSubmit = async (body: Parameters<typeof answerKStep>[1]) => {
    const result = await answerKStep(session.sessionId, body);
    if (!result.ok && result.discovery) setPhase({ kind: "discovery", variant: result.discovery });
    return result;
  };
  const workDraft = session.work?.drafts?.[step.stepId];
  const onTaskChanged = () => void reloadSteps(session, stepId);
  const onContinue = async (nextStepId: string | null) => {
    setNotice(null);
    // Narration never submits work; the server still records it was served
    // and decides the next step (it is "correct" by definition).
    if (step.interaction === "narration") {
      const r = await answerKStep(session.sessionId, submissionFor(step, EMPTY_WORK));
      if (!alive.current) return;
      if (r.ok) return advance(session, r.data.nextStepId);
      if (r.discovery) return setPhase({ kind: "discovery", variant: r.discovery });
      if (isTaskChanged(r)) return void reloadSteps(session, stepId);
      setNotice(t("submitFailed"));
      return;
    }
    advance(session, nextStepId);
  };
  const onSkip = async (skipStepId: string) => {
    setNotice(null);
    const r = await skipKStep(session.sessionId, skipStepId);
    if (!alive.current) return;
    if (r.ok) return advance(session, r.data.nextStepId);
    if (r.discovery) return setPhase({ kind: "discovery", variant: r.discovery });
    if (isTaskChanged(r)) return void reloadSteps(session, stepId);
    setNotice(t("submitFailed"));
  };

  if (step.functioningLevel === "PRE_SYMBOLIC") {
    const onSave = async (level: KLadderLevel): Promise<KResult<unknown>> =>
      toKResult(
        await recordKObservation(
          learnerId,
          { skillId: session.skill.skillId, level, activityRef: step.stepId, sessionRef: session.sessionId },
          { sessionRef: session.sessionId, idempotencyKey: `k-obs:${session.sessionId}:${step.stepId}` },
        ),
      );
    return (
      <section className="flex flex-col gap-4" data-testid="k-stage" data-k-step={step.stepId}>
        <KFacilitatorObservation learnerName={learnerName ?? session.tutorName} setup={step.prompt} onSave={onSave} />
        {notice ? <p role="alert" className="rounded-xl bg-amber-100 p-3">{notice}</p> : null}
        <button
          type="button"
          data-testid="k-facilitator-next"
          className="h-[72px] rounded-card bg-violet-600 text-2xl font-extrabold text-white"
          onClick={() => void (step.interaction === "narration" ? onContinue(null) : onSkip(step.stepId))}
        >
          {t("next")}
        </button>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-4" data-testid="k-stage" data-k-step={step.stepId}>
      <KLessonStep
        key={`${step.stepId}:${step.taskVersion}`}
        step={step}
        tutorName={session.tutorName}
        voiceState={voiceState}
        requiredSupports={session.supportProfile?.required}
        unavailableRequiredCount={session.supportProfile?.unavailableRequiredCount}
        onSupportEvidence={reportSupport}
        onSubmit={onSubmit}
        responseModes={session.work?.responseModes?.[step.interaction] ?? []}
        onWorkSubmit={onWorkSubmit}
        workDraft={workDraft}
        inkCapture={(callbacks) => <KInkCapture learnerId={learnerId} sessionId={session.sessionId} tutorKey={session.tutorKey} step={step} draft={workDraft} onAnswer={onWorkSubmit} {...callbacks} />}
        voiceWorkCapture={(callbacks) => <KVoiceCapture sessionId={session.sessionId} step={step} draft={workDraft} onAnswer={onWorkSubmit} {...callbacks} />}
        onContinue={(next) => void onContinue(next)}
        onSkip={(id) => void onSkip(id)}
        onTaskChanged={onTaskChanged}
        onSpeak={speechSupported ? (text) => void speak(text) : undefined}
      />
      {notice ? <p role="alert" className="rounded-xl bg-amber-100 p-3" data-testid="k-stage-notice">{notice}</p> : null}
    </section>
  );
}
