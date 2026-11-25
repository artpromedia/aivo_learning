/**
 * The kindergarten stage on native (contract K2 "Stage mounting"): the same
 * machine as the web `KStageClient` over the SHARED K lesson client
 * (@/lib/api/k-lessons, apps/web/src) and the native K components. Opens the
 * session, serves the server-projected steps, posts every answer for server
 * scoring and follows the server's `nextStepId`; a stale task reloads the
 * steps; PRE_SYMBOLIC steps hand the screen to the facilitator (K6); the
 * completion receipt is polled until every hop is delivered.
 */
import * as React from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { Text } from "../ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { speak } from "@mobile/speak";
import { discoveryFailure } from "@/lib/discovery-hold";
import { DiscoveryHoldScreen } from "@mobile/components/DiscoveryHoldScreen";
import { KInkCaptureNative } from "./KInkCaptureNative";
import { KVoiceCaptureNative } from "./KVoiceCaptureNative";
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
import { KLessonStepNative } from "./KLessonStepNative";
import { KLessonCompleteNative } from "./KLessonCompleteNative";
import { KFacilitatorObservationNative } from "./KFacilitatorObservationNative";
import { kStyles as s } from "./kStyles";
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

export interface KStageNativeProps {
  learnerId: string;
  tutorKey: string;
  assignmentId?: string;
  assignmentVersion?: number;
  learnerName?: string;
  onHome: () => void;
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

export function KStageNative({
  learnerId,
  tutorKey,
  assignmentId,
  assignmentVersion,
  learnerName,
  onHome,
  pollMs = DEFAULT_POLL_MS,
}: KStageNativeProps) {
  const t = useTranslations("learner.kindergarten");
  const tLesson = useTranslations("learner.lesson");
  const tutorLabel = tutorKey.charAt(0).toUpperCase() + tutorKey.slice(1);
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
        const resumeStepId = res.data.work?.resumeStepId;
        const stepId = resumeStepId && res.data.steps.some((item) => item.stepId === resumeStepId) ? resumeStepId : res.data.firstStepId;
        if (!stepId) {
          setPhase({ kind: "failed", error: "no_steps" });
          return;
        }
        setPhase({ kind: "lesson", session: res.data, stepId });
      } else {
        const discovery = discoveryFailure(res.error);
        setPhase(discovery ? { kind: "discovery", variant: discovery } : { kind: "failed", error: res.error?.code ?? "open_failed" });
      }
    });
    return () => {
      live = false;
    };
  }, [learnerId, tutorKey, assignmentId, assignmentVersion, attempt]);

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
      const stillThere = fresh.steps.some((x) => x.stepId === keepStepId);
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
      <View style={s.page} accessibilityState={{ busy: true }} testID="k-stage-loading">
        <ActivityIndicator />
        <Text style={s.sayText}>{phase.kind === "loading" ? tLesson("states.loadingTitle", { tutor: tutorLabel }) : t("complete.saving")}</Text>
      </View>
    );
  }

  if (phase.kind === "discovery") {
    return <DiscoveryHoldScreen learnerId={learnerId} temporary={phase.variant === "unavailable"} onRetry={phase.variant === "unavailable" ? () => setAttempt((n) => n + 1) : undefined} />;
  }

  if (phase.kind === "failed") {
    return (
      <View style={s.page} testID="k-stage-error">
        <Text style={[s.warn, s.noteText]} accessibilityRole="alert">{t("submitFailed")}</Text>
        <Pressable accessibilityRole="button" style={s.cta} onPress={() => setAttempt((n) => n + 1)} testID="k-stage-retry">
          <Text style={s.ctaText}>{t("retry")}</Text>
        </Pressable>
      </View>
    );
  }

  if (phase.kind === "complete") {
    return (
      <KLessonCompleteNative
        outcomes={phase.outcomes}
        delivery={deliveryStateFor(phase.delivery)}
        onHome={onHome}
        onAgain={() => setAttempt((n) => n + 1)}
      />
    );
  }

  const { session, stepId } = phase;
  const step: KStep | undefined = session.steps.find((x) => x.stepId === stepId);
  if (!step) {
    void reloadSteps(session, session.firstStepId ?? stepId);
    return <View accessibilityState={{ busy: true }} testID="k-stage-loading" />;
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
      <View style={s.page} testID="k-stage">
        <KFacilitatorObservationNative learnerName={learnerName ?? session.tutorName} setup={step.prompt} onSave={onSave} />
        {notice ? <Text style={[s.warn, s.noteText]} accessibilityRole="alert">{notice}</Text> : null}
        <Pressable
          accessibilityRole="button"
          style={s.cta}
          testID="k-facilitator-next"
          onPress={() => void (step.interaction === "narration" ? onContinue(null) : onSkip(step.stepId))}
        >
          <Text style={s.ctaText}>{t("next")}</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={s.page} testID="k-stage">
      <KLessonStepNative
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
        inkCapture={(callbacks) => <KInkCaptureNative learnerId={learnerId} sessionId={session.sessionId} tutorKey={session.tutorKey} step={step} draft={workDraft} onAnswer={onWorkSubmit} {...callbacks} />}
        voiceWorkCapture={(callbacks) => <KVoiceCaptureNative sessionId={session.sessionId} step={step} draft={workDraft} onAnswer={onWorkSubmit} {...callbacks} />}
        onContinue={(next) => void onContinue(next)}
        onSkip={(id) => void onSkip(id)}
        onTaskChanged={onTaskChanged}
        onSpeak={(text) => speak(text)}
      />
      {notice ? <Text style={[s.warn, s.noteText]} accessibilityRole="alert">{notice}</Text> : null}
    </View>
  );
}
