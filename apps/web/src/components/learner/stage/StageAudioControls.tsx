"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Mic, Square, Volume2 } from "lucide-react";
import { createStageAudio, createStageCapture, type AudioPlayContext, type CaptureReason, type MediaPort, type StageAudioController, type StageCaptureController } from "@aivo/stage-runtime/learner";
import type { AudioGuidance, CapturePolicy, StageIdentity } from "@aivo/tutor-surface-protocol";
import { StageAction } from "./StageAction";
import { browserStageClock, createWebMediaPort } from "./webMediaPort";
import styles from "./StageAudioControls.module.css";

export interface StageMedia { port: MediaPort; audio: StageAudioController; capture: StageCaptureController }
/** One stage-scoped media owner per mounted stage; disposed (playback stopped, capture cancelled) on unmount. */
export function useStageMedia(existing?: StageMedia | null, createPort: () => MediaPort = createWebMediaPort): StageMedia {
  const [owned] = React.useState<StageMedia | null>(() => {
    if (existing) return null;
    const port = createPort();
    return { port, audio: createStageAudio({ port, clock: browserStageClock }), capture: createStageCapture({ port, clock: browserStageClock, newCommandId: () => crypto.randomUUID() }) };
  });
  const media = owned ?? existing!;
  React.useEffect(() => {
    if (!owned) return;
    const media = owned;
    const hide = () => { if (document.visibilityState === "hidden") { media.audio.background(); media.capture.cancel(); } };
    document.addEventListener("visibilitychange", hide);
    return () => { document.removeEventListener("visibilitychange", hide); media.audio.dispose(); media.capture.dispose(); };
  }, [owned]);
  return media;
}
export function useAudioState(audio: StageAudioController) {
  return React.useSyncExternalStore(audio.subscribe, audio.getSnapshot, audio.getSnapshot);
}
export function useCaptureState(capture: StageCaptureController) {
  return React.useSyncExternalStore(capture.subscribe, capture.getSnapshot, capture.getSnapshot);
}

/** Speaker/replay control that sits beside the instruction it reads (same focus/order position in every state). */
export function StageAudioButton({ audio, stage, guidance, minimumTarget, context }: { audio: StageAudioController; stage: StageIdentity | null; guidance: AudioGuidance | null; minimumTarget?: number; context?: Omit<AudioPlayContext, "explicit"> }) {
  const t = useTranslations("stageAudio");
  const state = useAudioState(audio);
  const mine = !!guidance && state.cueId === guidance.cueId;
  const active = mine && (state.status === "starting" || state.status === "waiting" || state.status === "playing");
  if (!guidance || !stage) return null;
  const restricted = guidance.availability === "restricted";
  const label = restricted ? t("restricted") : active ? t("stop") : guidance.a11yLabel;
  return <span className={styles.audio} data-testid="stage-audio" data-status={mine ? state.status : "idle"}>
    <StageAction actionId="stage-audio-replay" label={label} disabled={restricted} selected={active} minimumTarget={minimumTarget}
      onPress={() => { if (active) audio.stop(); else audio.play(stage, guidance, { ...context, explicit: true }); }}>
      {active ? <Square aria-hidden className="size-5" /> : <Volume2 aria-hidden className="size-5" />}
    </StageAction>
  </span>;
}
/** Caption for the instruction: confirmed word boundaries, else whole-segment emphasis from confirmed start/end, else static text. */
export function StageCaption({ audio, text, cueId }: { audio: StageAudioController; text: string; cueId?: string | null }) {
  const state = useAudioState(audio);
  const live = state.status === "playing" && state.text === text && (!cueId || state.cueId === cueId);
  if (!live || !state.span) return <span className={styles.caption}>{text}</span>;
  if (state.emphasis === "segment") return <span className={styles.caption} data-emphasis="segment">{text}</span>;
  return <span className={styles.caption} data-emphasis="word">{text.slice(0, state.span.start)}<mark>{text.slice(state.span.start, state.span.end)}</mark>{text.slice(state.span.end)}</span>;
}
/** One polite announcement per semantic change (waiting, unavailable, timeout, paused) — never per word. */
export function StageAudioStatus({ audio }: { audio: StageAudioController }) {
  const t = useTranslations("stageAudio");
  const state = useAudioState(audio);
  const kind = state.status === "waiting" ? "waiting" : state.announcement?.kind;
  const message = kind === "waiting" ? t("waiting") : kind === "unavailable" ? t("unavailable") : kind === "start-timeout" ? t("startTimeout") : kind === "paused" && state.status === "paused" ? t("paused") : kind === "restricted" ? t("restricted") : "";
  return <p className={styles.status} role="status" aria-live="polite" data-testid="stage-audio-status" data-announcement={state.announcement?.id}>{message}</p>;
}

const REASON_KEY: Partial<Record<CaptureReason, string>> = { "permission-denied": "captureDenied", "no-microphone": "captureNoMic", "no-consent": "captureNoConsent", revoked: "captureNoConsent", offline: "captureOffline", "service-unavailable": "captureService", "policy-unavailable": "captureService", construct: "captureConstruct" };
/**
 * Explicit Record → Ready/Recording/Stop/Cancel → review of the permitted text → explicit Use.
 * The microphone is requested only inside the Record press; any failure keeps the learner's draft and
 * offers the approved tap/type alternative with one status message.
 */
export function StageSpeechCapture({ capture, stage, policy, surfaceId, minimumTarget, onEvidence }: { capture: StageCaptureController; stage: StageIdentity; policy: CapturePolicy; surfaceId: string; minimumTarget?: number; onEvidence: (submission: NonNullable<ReturnType<StageCaptureController["takeEvidence"]>>) => void }) {
  const t = useTranslations("stageAudio");
  const state = useCaptureState(capture);
  const [elapsed, setElapsed] = React.useState(0);
  React.useEffect(() => { capture.reset(stage); }, [capture, stage]);
  React.useEffect(() => {
    if (state.status !== "recording") { setElapsed(0); return; }
    const started = Date.now();
    const timer = window.setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1000)), 500);
    return () => window.clearInterval(timer);
  }, [state.status, state.captureId]);
  const unavailable = state.status === "unavailable" || policy.kind === "disabled";
  const reason = state.status === "unavailable" ? state.reason : policy.kind === "disabled" ? policy.reason : null;
  const message = unavailable ? `${t(REASON_KEY[reason ?? "interrupted"] ?? "captureUnavailable")} ${t("captureFallback")}`
    : state.status === "requesting-permission" ? t("requesting") : state.status === "processing" ? t("processing") : state.status === "review" ? (state.transcript ? t("review", { text: state.transcript }) : t("reviewNoText")) : state.status === "cancelled" ? t("cancelled") : "";
  return <div className={styles.capture} data-testid="stage-speech-capture" data-status={unavailable ? "unavailable" : state.status}>
    <div className={styles.captureRow}>
      {(state.status === "idle" || state.status === "cancelled" || state.status === "unavailable" || state.status === "submitted") && <StageAction actionId="stage-record" label={t("record")} primary minimumTarget={minimumTarget} disabled={policy.kind === "disabled" || state.status === "submitted"} onPress={() => capture.record(stage, policy)}><Mic aria-hidden className="size-5" /> {t("record")}</StageAction>}
      {state.status === "recording" && <>
        <span className={styles.recording} data-testid="stage-recording-indicator"><span className={styles.dot} aria-hidden />{t("recording")} {t("seconds", { count: elapsed })}</span>
        <StageAction actionId="stage-record-stop" label={t("stopRecording")} primary minimumTarget={minimumTarget} onPress={() => capture.stop()}><Square aria-hidden className="size-5" /> {t("stopRecording")}</StageAction>
      </>}
      {(state.status === "requesting-permission" || state.status === "recording" || state.status === "processing") && <StageAction actionId="stage-record-cancel" label={t("cancel")} minimumTarget={minimumTarget} onPress={() => capture.cancel()}>{t("cancel")}</StageAction>}
      {state.status === "review" && <>
        <StageAction actionId="stage-record-use" label={t("useRecording")} primary minimumTarget={minimumTarget} onPress={() => { const submission = capture.takeEvidence(surfaceId); if (submission) onEvidence(submission); }}>{t("useRecording")}</StageAction>
        <StageAction actionId="stage-record-again" label={t("recordAgain")} minimumTarget={minimumTarget} onPress={() => capture.cancel()}>{t("recordAgain")}</StageAction>
      </>}
    </div>
    <p className={styles.status} role="status" aria-live="polite" data-announcement={state.announcement?.id}>{message}</p>
  </div>;
}
