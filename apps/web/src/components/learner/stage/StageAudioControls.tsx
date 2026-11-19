"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Square, Volume2 } from "lucide-react";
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
export function StageAudioButton({ audio, stage, guidance, minimumTarget, context, onRequest }: { audio: StageAudioController; stage: StageIdentity | null; guidance: AudioGuidance | null; minimumTarget?: number; context?: Omit<AudioPlayContext, "explicit">; onRequest?: (text: string) => void }) {
  const t = useTranslations("stageAudio");
  const state = useAudioState(audio);
  const mine = !!guidance && state.cueId === guidance.cueId;
  const active = mine && (state.status === "starting" || state.status === "waiting" || state.status === "playing");
  if (!guidance || !stage) return null;
  const restricted = guidance.availability === "restricted";
  const label = restricted ? t("restricted") : active ? t("stop") : guidance.a11yLabel;
  return <span className={styles.audio} data-testid="stage-audio" data-status={mine ? state.status : "idle"}>
    <StageAction actionId="stage-audio-replay" label={label} disabled={restricted} selected={active} minimumTarget={minimumTarget}
      onPress={() => { if (active) audio.stop(); else if (!restricted) { onRequest?.(guidance.segment.captionText); audio.play(stage, guidance, { ...context, explicit: true }); } }}>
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

const Capture = React.lazy(() => import("./StageSpeechCapture").then((module) => ({ default: module.StageSpeechCapture })));
export function StageSpeechCapture(props: React.ComponentProps<typeof import("./StageSpeechCapture").StageSpeechCapture>) {
  return <React.Suspense fallback={null}><Capture {...props} /></React.Suspense>;
}
