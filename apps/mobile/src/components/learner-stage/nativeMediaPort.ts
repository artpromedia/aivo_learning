import Constants from "expo-constants";
import * as Speech from "expo-speech";
import { createStageAudio, type CaptureFailure, type CaptureSignal, type MediaPort, type PlaybackSignal, type StageAudioController, type StageClock } from "@aivo/stage-runtime/learner";
import { SPEECH_CAPTURE_MAX_BYTES, type CapturePolicy, type StageIdentity } from "@aivo/tutor-surface-protocol";
import { uploadStageSpeechAttempt } from "@/lib/api/stage-speech";
import { apiUrl, authHeaders } from "@/lib/api/wire/base";
import { requestMicrophonePermission } from "@mobile/lib/microphonePermission";
import { setStageSpeakRoute } from "@mobile/speak";
import { setStageSpeechRoute } from "@mobile/components/stage/stageSpeech";

export const nativeStageClock: StageClock = { now: () => Date.now(), random: Math.random, setTimeout: (callback, delay) => setTimeout(callback, delay), clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>) };

/** Capture ships only in the approved capture-enabled build (`AIVO_SPEECH_CAPTURE_BUILD=1`, app.config.js); the default build blocks RECORD_AUDIO. */
export function speechCaptureBuild(): boolean {
  return (Constants.expoConfig?.extra as { speechCaptureBuild?: unknown } | undefined)?.speechCaptureBuild === true;
}
export interface NativeRecorder { prepareToRecordAsync(): Promise<void>; record(): void; stop(): Promise<void>; readonly uri: string | null }
type ExpoAudio = { AudioRecorder?: new (options: unknown) => NativeRecorder; RecordingPresets?: { HIGH_QUALITY?: unknown }; createAudioPlayer?: (source: unknown, options?: { updateInterval?: number }) => { play(): void; pause(): void; remove(): void; seekTo(seconds: number): Promise<void>; addListener(event: string, listener: (status: { playing?: boolean; currentTime?: number; didJustFinish?: boolean }) => void): { remove(): void } }; setAudioModeAsync?: (mode: Record<string, unknown>) => Promise<void> };
function expoAudio(): ExpoAudio | null {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  try { return require("expo-audio") as ExpoAudio; } catch { return null; }
}
export function createRetainedSpeechRecorder(): NativeRecorder | null {
  const audio = expoAudio();
  const Recorder = audio?.AudioRecorder;
  const preset = audio?.RecordingPresets?.HIGH_QUALITY;
  return Recorder && preset ? new Recorder(preset) : null;
}
export async function setRetainedSpeechMode(mode: Record<string, unknown>): Promise<void> {
  await expoAudio()?.setAudioModeAsync?.(mode);
}
export function playRetainedSpeech(uri: string): () => void {
  const player = expoAudio()?.createAudioPlayer?.({ uri });
  player?.play();
  return () => player?.remove();
}
type FileLike = { size: number | null; base64(): Promise<string>; delete(): void };
function file(uri: string): FileLike | null {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  try { const { File } = require("expo-file-system") as { File: new (uri: string) => FileLike }; return new File(uri); } catch { return null; }
}

/**
 * Native media: `expo-speech` for TTS (engine boundaries when reported), `expo-audio` players for cached
 * authored assets, and a purpose-specific `expo-audio` recorder that asks for the microphone only inside an
 * explicit Record press. The recording file is deleted on cancel, failure and after upload.
 */
export function createNativeMediaPort({ recorder, upload = uploadStageSpeechAttempt }: { recorder?: () => NativeRecorder | null; upload?: typeof uploadStageSpeechAttempt } = {}): MediaPort {
  const listeners = new Set<(signal: PlaybackSignal | CaptureSignal) => void>();
  const emit = (signal: PlaybackSignal | CaptureSignal) => listeners.forEach((listener) => listener(signal));
  let playing: { id: string; release?: () => void } | null = null;
  type Capture = { stage: StageIdentity; captureId: string; policy: Extract<CapturePolicy, { kind: "enabled" }>; recorder: NativeRecorder };
  let active: Capture | null = null;
  let pending: Capture | null = null;
  const halt = (id: string) => {
    if (playing?.id !== id) return;
    const current = playing;
    playing = null;
    try { if (current.release) current.release(); else void Speech.stop(); } catch { /* engine gone */ }
  };
  const discard = async (rec: NativeRecorder) => { try { await rec.stop(); } catch { /* not recording */ } const uri = rec.uri; if (uri) { try { file(uri)?.delete(); } catch { /* already gone */ } } };
  return {
    capabilities: () => ({ playback: true, boundaries: true, authoredMedia: !!expoAudio()?.createAudioPlayer, capture: speechCaptureBuild() && !!recorder?.(), voices: null }),
    play(segment, playbackId, signal, window) {
      if (playing) halt(playing.id);
      signal.addEventListener("abort", () => halt(playbackId));
      if (segment.source === "authored-media") {
        const create = expoAudio()?.createAudioPlayer;
        if (!create) { emit({ type: "AUDIO_INTERRUPTED", playbackId }); return; }
        const player = create({ uri: apiUrl(`/api/lesson-shell/assets/${encodeURIComponent(segment.mediaAssetId)}`), headers: authHeaders() }, { updateInterval: 100 });
        let started = false;
        const sub = player.addListener("playbackStatusUpdate", (status) => {
          if (playing?.id !== playbackId) return;
          if (status.playing && !started) { started = true; emit({ type: "AUDIO_STARTED", playbackId }); }
          if (typeof status.currentTime === "number") emit({ type: "AUDIO_CUE", playbackId, mediaMs: Math.round(status.currentTime * 1000) });
          if (status.didJustFinish) { playing = null; emit({ type: "AUDIO_ENDED", playbackId }); sub.remove(); player.remove(); }
        });
        playing = { id: playbackId, release: () => { sub.remove(); player.pause(); player.remove(); } };
        void (window ? player.seekTo(window.startMs / 1000) : Promise.resolve()).then(() => player.play()).catch(() => { if (playing?.id === playbackId) { halt(playbackId); emit({ type: "AUDIO_INTERRUPTED", playbackId }); } });
        return;
      }
      playing = { id: playbackId };
      try {
        void Speech.stop();
        Speech.speak(segment.text, {
          language: segment.locale, rate: 0.92,
          onStart: () => { if (playing?.id === playbackId) emit({ type: "AUDIO_STARTED", playbackId }); },
          onBoundary: (event: { charIndex?: number; charLength?: number }) => { if (playing?.id === playbackId && typeof event?.charIndex === "number") emit({ type: "AUDIO_CUE", playbackId, charStart: event.charIndex, ...(event.charLength ? { charEnd: event.charIndex + event.charLength } : {}) }); },
          onDone: () => { if (playing?.id === playbackId) { playing = null; emit({ type: "AUDIO_ENDED", playbackId }); } },
          onError: () => { if (playing?.id === playbackId) { playing = null; emit({ type: "AUDIO_INTERRUPTED", playbackId }); } },
        });
      } catch { playing = null; emit({ type: "AUDIO_INTERRUPTED", playbackId }); }
    },
    stop: halt,
    async beginCapture(stage, captureId, policy) {
      const unavailable = (reason: CaptureFailure) => emit({ type: "CAPTURE_STATE", stage, captureId, state: "unavailable", reason });
      if (policy.kind !== "enabled") return unavailable(policy.reason === "no-consent" ? "no-consent" : policy.reason === "offline" ? "offline" : "unsupported");
      const rec = speechCaptureBuild() && policy.purpose === "assessed-speech" ? recorder?.() ?? null : null;
      if (!rec) return unavailable("unsupported");
      const capture = { stage, captureId, policy, recorder: rec };
      pending = capture;
      emit({ type: "CAPTURE_STATE", stage, captureId, state: "requesting-permission" });
      const permission = await requestMicrophonePermission();
      if (pending !== capture) return;
      if (permission !== "granted") { pending = null; return unavailable(permission === "denied" ? "permission-denied" : "no-microphone"); }
      const release = async () => { await discard(rec); if (!active && !pending) await expoAudio()?.setAudioModeAsync?.({ allowsRecording: false }); };
      try {
        await expoAudio()?.setAudioModeAsync?.({ allowsRecording: true, playsInSilentMode: true });
        if (pending !== capture) { await release(); return; }
        await rec.prepareToRecordAsync();
        if (pending !== capture) { await release(); return; }
        rec.record();
      } catch { const current = pending === capture; if (current) pending = null; await release(); if (current) unavailable("interrupted"); return; }
      pending = null;
      active = capture;
      emit({ type: "CAPTURE_STATE", stage, captureId, state: "recording" });
    },
    async stopCapture(captureId, submission) {
      const capture = active;
      if (!capture || capture.captureId !== captureId) return;
      const { stage } = capture;
      const fail = async (reason: CaptureFailure) => { if (active === capture) active = null; await discard(capture.recorder); emit({ type: "CAPTURE_STATE", stage, captureId, state: "unavailable", reason }); };
      try { await capture.recorder.stop(); } catch { return fail("interrupted"); }
      void expoAudio()?.setAudioModeAsync?.({ allowsRecording: false });
      emit({ type: "CAPTURE_STATE", stage, captureId, state: "processing" });
      const recording = capture.recorder.uri ? file(capture.recorder.uri) : null;
      if (!submission || !recording || !recording.size) return fail("interrupted");
      if (recording.size > SPEECH_CAPTURE_MAX_BYTES) return fail("too-large");
      const body = { ref: stage, commandId: submission.commandId, purpose: "assessed-speech" as const, locale: capture.policy.locale, mimeType: "audio/mp4" as const, audioBase64: await recording.base64() };
      let outcome = await upload(body);
      if (!outcome.ok && outcome.retryable && active === capture) outcome = await upload(body);
      try { recording.delete(); } catch { /* already gone */ }
      if (active !== capture) return;
      active = null;
      if (!outcome.ok) return emit({ type: "CAPTURE_STATE", stage, captureId, state: "unavailable", reason: outcome.reason });
      emit({ type: "SPEECH_RECEIPT_READY", stage, captureId, commandId: submission.commandId, receipt: outcome.result.receipt, transcript: outcome.result.transcript });
    },
    cancelCapture(captureId) {
      if (pending?.captureId === captureId) {
        const capture = pending;
        pending = null;
        emit({ type: "CAPTURE_STATE", stage: capture.stage, captureId, state: "cancelled" });
      }
      const capture = active;
      if (!capture || capture.captureId !== captureId) return;
      active = null;
      void discard(capture.recorder);
      void expoAudio()?.setAudioModeAsync?.({ allowsRecording: false });
      emit({ type: "CAPTURE_STATE", stage: capture.stage, captureId, state: "cancelled" });
    },
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
  };
}

/** While a v1 stage is mounted, legacy `speak`/`speakStageText` calls route through its owner and read-aloud guard. */
export function bindStageSpeechRoutes(route: ((text: string, language?: string) => boolean) | null): void {
  setStageSpeakRoute(route);
  setStageSpeechRoute(route);
}
let shared: StageAudioController | null = null;
export function sharedNativeStageAudio(): StageAudioController {
  if (!shared) shared = createStageAudio({ port: createNativeMediaPort(), clock: nativeStageClock, scopeId: "learner-read-aloud" });
  return shared;
}
