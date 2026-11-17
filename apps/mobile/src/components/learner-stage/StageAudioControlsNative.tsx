import * as React from "react";
import { AccessibilityInfo, AppState, Text, View } from "react-native";
import { LEARNER_STAGE_TOKENS as T } from "@aivo/design-tokens";
import { createStageAudio, createStageCapture, type AudioPlayContext, type CaptureReason, type MediaPort, type StageAudioController, type StageCaptureController } from "@aivo/stage-runtime/learner";
import type { AudioGuidance, CapturePolicy, StageIdentity } from "@aivo/tutor-surface-protocol";
import * as Crypto from "expo-crypto";
import { useTranslations } from "@mobile/i18n";
import type { StagePreferences } from "../../../../../packages/stage-ui/src/learner-stage-types";
import { StageAction } from "./StageAction.native";
import { createNativeMediaPort, nativeStageClock, speechCaptureBuild, type NativeRecorder } from "./nativeMediaPort";

export interface NativeStageMedia { port: MediaPort; audio: StageAudioController; capture: StageCaptureController }
function useCaptureRecorder(): () => NativeRecorder | null {
  const enabled = React.useState(speechCaptureBuild)[0];
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const recorder = enabled ? (require("expo-audio") as { useAudioRecorder: (options: unknown) => NativeRecorder; RecordingPresets: { HIGH_QUALITY: unknown } }).useAudioRecorder((require("expo-audio") as { RecordingPresets: { HIGH_QUALITY: unknown } }).RecordingPresets.HIGH_QUALITY) : null;
  const ref = React.useRef(recorder);
  ref.current = recorder;
  return React.useCallback(() => ref.current, []);
}
/** One stage-scoped owner; backgrounding pauses playback and cancels capture, unmount disposes both. */
export function useNativeStageMedia(createPort: (recorder: () => NativeRecorder | null) => MediaPort = (recorder) => createNativeMediaPort({ recorder })): NativeStageMedia & { assistive: boolean } {
  const recorder = useCaptureRecorder();
  const [media] = React.useState<NativeStageMedia>(() => {
    const port = createPort(recorder);
    return { port, audio: createStageAudio({ port, clock: nativeStageClock }), capture: createStageCapture({ port, clock: nativeStageClock, newCommandId: () => Crypto.randomUUID() }) };
  });
  const [assistive, setAssistive] = React.useState(false);
  React.useEffect(() => {
    let live = true;
    void AccessibilityInfo.isScreenReaderEnabled?.().then((value) => { if (live) setAssistive(!!value); }).catch(() => undefined);
    const reader = AccessibilityInfo.addEventListener?.("screenReaderChanged", (value: boolean) => setAssistive(value));
    const app = AppState.addEventListener("change", (next) => { if (next !== "active") { media.audio.background(); media.capture.cancel(); } });
    return () => { live = false; reader?.remove?.(); app.remove(); media.audio.dispose(); media.capture.dispose(); };
  }, [media]);
  return { ...media, assistive };
}
const useAudio = (audio: StageAudioController) => React.useSyncExternalStore(audio.subscribe, audio.getSnapshot, audio.getSnapshot);
const useCapture = (capture: StageCaptureController) => React.useSyncExternalStore(capture.subscribe, capture.getSnapshot, capture.getSnapshot);

export function StageAudioButtonNative({ audio, stage, guidance, preferences, minimumTarget, context, actionId = "stage-audio-replay" }: { audio: StageAudioController; stage: StageIdentity | null; guidance: AudioGuidance | null; preferences: StagePreferences; minimumTarget?: number; context?: Omit<AudioPlayContext, "explicit">; actionId?: string }) {
  const t = useTranslations("stageAudio");
  const state = useAudio(audio);
  if (!guidance || !stage) return null;
  const mine = state.cueId === guidance.cueId;
  const active = mine && ["starting", "waiting", "playing"].includes(state.status);
  const restricted = guidance.availability === "restricted";
  const label = restricted ? t("restricted") : active ? t("stop") : guidance.a11yLabel;
  return <View testID="stage-audio" accessibilityValue={{ text: mine ? state.status : "idle" }}>
    <StageAction actionId={actionId} label={label} disabled={restricted} selected={active} preferences={preferences} minimumTarget={minimumTarget}
      onPress={() => { if (active) audio.stop(); else audio.play(stage, guidance, { ...context, explicit: true }); }}>{active ? "■" : "🔊"}</StageAction>
  </View>;
}
export function StageCaptionNative({ audio, text, style }: { audio: StageAudioController; text: string; style: object }) {
  const state = useAudio(audio);
  const palette = T.themes.light;
  const live = state.status === "playing" && state.text === text && state.span;
  if (!live || !state.span) return <Text style={style}>{text}</Text>;
  const mark = { backgroundColor: palette.card, textDecorationLine: "underline" as const, fontWeight: "700" as const };
  if (state.emphasis === "segment") return <Text style={[style, mark]} testID="stage-caption-segment">{text}</Text>;
  return <Text style={style} testID="stage-caption-word">{text.slice(0, state.span.start)}<Text style={mark}>{text.slice(state.span.start, state.span.end)}</Text>{text.slice(state.span.end)}</Text>;
}
export function StageAudioStatusNative({ audio, style }: { audio: StageAudioController; style: object }) {
  const t = useTranslations("stageAudio");
  const state = useAudio(audio);
  const kind = state.status === "waiting" ? "waiting" : state.announcement?.kind;
  const message = kind === "waiting" ? t("waiting") : kind === "unavailable" ? t("unavailable") : kind === "start-timeout" ? t("startTimeout") : kind === "paused" && state.status === "paused" ? t("paused") : kind === "restricted" ? t("restricted") : "";
  return <Text style={style} testID="stage-audio-status" accessibilityLiveRegion="polite">{message}</Text>;
}
const REASON_KEY: Partial<Record<CaptureReason, string>> = { "permission-denied": "captureDenied", "no-microphone": "captureNoMic", "no-consent": "captureNoConsent", revoked: "captureNoConsent", offline: "captureOffline", "service-unavailable": "captureService", "policy-unavailable": "captureService", construct: "captureConstruct" };
export function StageSpeechCaptureNative({ capture, stage, policy, surfaceId, preferences, minimumTarget, style, onEvidence }: { capture: StageCaptureController; stage: StageIdentity; policy: CapturePolicy; surfaceId: string; preferences: StagePreferences; minimumTarget?: number; style: object; onEvidence: (submission: NonNullable<ReturnType<StageCaptureController["takeEvidence"]>>) => void }) {
  const t = useTranslations("stageAudio");
  const state = useCapture(capture);
  React.useEffect(() => { capture.reset(stage); }, [capture, stage]);
  const unavailable = state.status === "unavailable" || policy.kind === "disabled";
  const reason = state.status === "unavailable" ? state.reason : policy.kind === "disabled" ? policy.reason : null;
  const message = unavailable ? `${t(REASON_KEY[reason ?? "interrupted"] ?? "captureUnavailable")} ${t("captureFallback")}`
    : state.status === "requesting-permission" ? t("requesting") : state.status === "processing" ? t("processing") : state.status === "review" ? (state.transcript ? t("review", { text: state.transcript }) : t("reviewNoText")) : state.status === "cancelled" ? t("cancelled") : "";
  const action = (id: string, label: string, onPress: () => void | Promise<void>, primary = false, disabled = false) => <StageAction actionId={id} label={label} primary={primary} disabled={disabled} preferences={preferences} minimumTarget={minimumTarget} onPress={onPress}>{label}</StageAction>;
  return <View testID="stage-speech-capture" accessibilityValue={{ text: unavailable ? "unavailable" : state.status }} style={{ gap: T.geometry.gap }}>
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: T.geometry.gap, alignItems: "center" }}>
      {["idle", "cancelled", "unavailable", "submitted"].includes(state.status) && action("stage-record", t("record"), () => capture.record(stage, policy), true, policy.kind === "disabled" || state.status === "submitted")}
      {state.status === "recording" && <><Text testID="stage-recording-indicator" style={[style, { fontWeight: "700" }]}>● {t("recording")}</Text>{action("stage-record-stop", t("stopRecording"), () => capture.stop(), true)}</>}
      {["requesting-permission", "recording", "processing"].includes(state.status) && action("stage-record-cancel", t("cancel"), () => capture.cancel())}
      {state.status === "review" && <>{action("stage-record-use", t("useRecording"), () => { const submission = capture.takeEvidence(surfaceId); if (submission) onEvidence(submission); }, true)}{action("stage-record-again", t("recordAgain"), () => capture.cancel())}</>}
    </View>
    <Text style={style} accessibilityLiveRegion="polite">{message}</Text>
  </View>;
}
