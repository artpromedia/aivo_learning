"use client";

import { createStageAudio, resolveAudioLocale, type CaptureFailure, type CaptureSignal, type MediaPort, type PlaybackSignal, type StageAudioController, type StageClock } from "@aivo/stage-runtime/learner";
import { SPEECH_CAPTURE_MAX_BYTES, type AudioSegment, type CapturePolicy, type StageIdentity, type StageSpeechAttemptRequest } from "@aivo/tutor-surface-protocol";
import { uploadStageSpeechAttempt } from "@/lib/api/stage-speech";

export const browserStageClock: StageClock = {
  now: () => (typeof performance !== "undefined" ? performance.now() : Date.now()),
  random: Math.random,
  setTimeout: (callback, delay) => setTimeout(callback, delay),
  clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};
const RECORDER_TYPES: Array<[string, StageSpeechAttemptRequest["mimeType"]]> = [["audio/webm;codecs=opus", "audio/webm"], ["audio/webm", "audio/webm"], ["audio/mp4", "audio/mp4"]];

type Active = { stage: StageIdentity; captureId: string; policy: Extract<CapturePolicy, { kind: "enabled" }>; stream: MediaStream; recorder: MediaRecorder; chunks: Blob[]; mime: StageSpeechAttemptRequest["mimeType"]; bytes: string | null };
async function toBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}
function failureOf(error: unknown): CaptureFailure {
  const name = (error as { name?: string } | null)?.name;
  return name === "NotAllowedError" || name === "SecurityError" ? "permission-denied" : name === "NotFoundError" || name === "OverconstrainedError" ? "no-microphone" : "interrupted";
}

/**
 * Browser media: `speechSynthesis` (word boundaries when the engine reports them), cached authored assets
 * through `HTMLAudioElement`, and `MediaRecorder` capture that is only opened from an explicit Record.
 * Audio bytes stay in memory and are dropped on cancel, failure and after upload.
 */
export function createWebMediaPort({ upload = uploadStageSpeechAttempt, assetUrl = (id: string) => `/api/lesson-shell/assets/${encodeURIComponent(id)}` }: { upload?: typeof uploadStageSpeechAttempt; assetUrl?: (id: string) => string } = {}): MediaPort {
  const listeners = new Set<(signal: PlaybackSignal | CaptureSignal) => void>();
  const emit = (signal: PlaybackSignal | CaptureSignal) => listeners.forEach((listener) => listener(signal));
  let playing: { id: string; utterance?: SpeechSynthesisUtterance; audio?: HTMLAudioElement } | null = null;
  let active: Active | null = null;
  const synth = () => (typeof window !== "undefined" && "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined" ? window.speechSynthesis : null);
  const dispose = (capture: Active) => {
    capture.stream.getTracks().forEach((track) => { try { track.stop(); } catch { /* already stopped */ } });
    capture.chunks = [];
    capture.bytes = null;
    if (active === capture) active = null;
  };
  const halt = (id: string) => {
    if (playing?.id !== id) return;
    const current = playing;
    playing = null;
    if (current.utterance) synth()?.cancel();
    if (current.audio) { current.audio.pause(); current.audio.removeAttribute("src"); }
  };
  return {
    capabilities(locale) {
      const engine = synth();
      const voices = engine?.getVoices().map((voice) => voice.lang).filter(Boolean) ?? [];
      return {
        playback: !!engine && (voices.length === 0 || !!resolveAudioLocale(locale, voices)),
        boundaries: !!engine,
        authoredMedia: typeof Audio !== "undefined",
        capture: typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined",
        voices: voices.length ? voices : null,
      };
    },
    play(segment: AudioSegment, playbackId, signal, window) {
      if (playing) halt(playing.id);
      signal.addEventListener("abort", () => halt(playbackId), { once: true });
      if (segment.source === "authored-media") {
        const audio = new Audio(assetUrl(segment.mediaAssetId));
        playing = { id: playbackId, audio };
        if (window) audio.currentTime = window.startMs / 1000;
        audio.onplaying = () => { if (playing?.id === playbackId) emit({ type: "AUDIO_STARTED", playbackId }); };
        audio.ontimeupdate = () => { if (playing?.id === playbackId) emit({ type: "AUDIO_CUE", playbackId, mediaMs: Math.round(audio.currentTime * 1000) }); };
        audio.onended = () => { if (playing?.id === playbackId) { playing = null; emit({ type: "AUDIO_ENDED", playbackId }); } };
        audio.onerror = () => { if (playing?.id === playbackId) { playing = null; emit({ type: "AUDIO_INTERRUPTED", playbackId }); } };
        void audio.play().catch(() => { if (playing?.id === playbackId) { playing = null; emit({ type: "AUDIO_INTERRUPTED", playbackId }); } });
        return;
      }
      const engine = synth();
      if (!engine) { emit({ type: "AUDIO_INTERRUPTED", playbackId }); return; }
      engine.cancel();
      const utterance = new SpeechSynthesisUtterance(segment.text);
      utterance.lang = segment.locale;
      utterance.rate = 0.92;
      playing = { id: playbackId, utterance };
      utterance.onstart = () => { if (playing?.id === playbackId) emit({ type: "AUDIO_STARTED", playbackId }); };
      utterance.onboundary = (event) => {
        if (playing?.id !== playbackId || event.name !== "word") return;
        const length = (event as SpeechSynthesisEvent & { charLength?: number }).charLength;
        emit({ type: "AUDIO_CUE", playbackId, charStart: event.charIndex, ...(length ? { charEnd: event.charIndex + length } : {}) });
      };
      utterance.onend = () => { if (playing?.id === playbackId) { playing = null; emit({ type: "AUDIO_ENDED", playbackId }); } };
      utterance.onerror = () => { if (playing?.id === playbackId) { playing = null; emit({ type: "AUDIO_INTERRUPTED", playbackId }); } };
      engine.speak(utterance);
    },
    stop: halt,
    async beginCapture(stage, captureId, policy, signal) {
      const unavailable = (reason: CaptureFailure) => emit({ type: "CAPTURE_STATE", stage, captureId, state: "unavailable", reason });
      if (policy.kind !== "enabled") return unavailable(policy.reason === "offline" ? "offline" : policy.reason === "no-consent" ? "no-consent" : "unsupported");
      if (policy.purpose !== "assessed-speech") return unavailable("unsupported");
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") return unavailable("unsupported");
      if (!navigator.onLine) return unavailable("offline");
      const type = RECORDER_TYPES.find(([candidate]) => MediaRecorder.isTypeSupported?.(candidate));
      if (!type) return unavailable("unsupported");
      emit({ type: "CAPTURE_STATE", stage, captureId, state: "requesting-permission" });
      let stream: MediaStream;
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
      catch (error) { return unavailable(failureOf(error)); }
      if (signal.aborted) { stream.getTracks().forEach((track) => track.stop()); return; }
      const recorder = new MediaRecorder(stream, { mimeType: type[0], audioBitsPerSecond: 32000 });
      const capture: Active = { stage, captureId, policy, stream, recorder, chunks: [], mime: type[1], bytes: null };
      active = capture;
      recorder.ondataavailable = (event) => { if (event.data.size) capture.chunks.push(event.data); };
      stream.getAudioTracks().forEach((track) => { track.onended = () => { if (active === capture && recorder.state === "recording") { recorder.stop(); dispose(capture); unavailable("interrupted"); } }; });
      signal.addEventListener("abort", () => { if (active === capture) { try { recorder.stop(); } catch { /* inactive */ } dispose(capture); } }, { once: true });
      recorder.start(250);
      emit({ type: "CAPTURE_STATE", stage, captureId, state: "recording" });
    },
    async stopCapture(captureId, submission) {
      const capture = active;
      if (!capture || capture.captureId !== captureId) return;
      const { stage } = capture;
      const unavailable = (reason: CaptureFailure) => { dispose(capture); emit({ type: "CAPTURE_STATE", stage, captureId, state: "unavailable", reason }); };
      if (capture.recorder.state !== "inactive") await new Promise<void>((resolve) => { capture.recorder.onstop = () => resolve(); capture.recorder.stop(); });
      capture.stream.getTracks().forEach((track) => track.stop());
      emit({ type: "CAPTURE_STATE", stage, captureId, state: "processing" });
      const blob = new Blob(capture.chunks, { type: capture.mime });
      capture.chunks = [];
      if (!submission || blob.size === 0) return unavailable("interrupted");
      if (blob.size > SPEECH_CAPTURE_MAX_BYTES) return unavailable("too-large");
      capture.bytes = await toBase64(blob);
      const body: StageSpeechAttemptRequest = { ref: stage, commandId: submission.commandId, purpose: "assessed-speech", locale: capture.policy.locale, mimeType: capture.mime, audioBase64: capture.bytes };
      let outcome = await upload(body);
      if (!outcome.ok && outcome.retryable && active === capture) outcome = await upload(body);
      if (active !== capture) return;
      dispose(capture);
      if (!outcome.ok) return emit({ type: "CAPTURE_STATE", stage, captureId, state: "unavailable", reason: outcome.reason });
      emit({ type: "SPEECH_RECEIPT_READY", stage, captureId, commandId: submission.commandId, receipt: outcome.result.receipt, transcript: outcome.result.transcript });
    },
    cancelCapture(captureId) {
      const capture = active;
      if (!capture || capture.captureId !== captureId) return;
      try { if (capture.recorder.state !== "inactive") capture.recorder.stop(); } catch { /* inactive */ }
      dispose(capture);
      emit({ type: "CAPTURE_STATE", stage: capture.stage, captureId, state: "cancelled" });
    },
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
  };
}

let shared: { port: MediaPort; audio: StageAudioController } | null = null;
/** The one page-level read-aloud owner for non-stage controls (home card, Today, studios). */
export function sharedWebStageAudio(): { port: MediaPort; audio: StageAudioController } {
  if (!shared) { const port = createWebMediaPort(); shared = { port, audio: createStageAudio({ port, clock: browserStageClock, scopeId: "learner-read-aloud" }) }; }
  return shared;
}
const READ_ALOUD_STAGE: StageIdentity = { sessionId: "learner-ui", problemId: "read-aloud", revision: 0 };
/** Compatibility entry for legacy read-aloud buttons: explicit playback through the shared owner, honest `false` when unavailable. */
export function speakThroughStageOwner(text: string, locale = "en"): boolean {
  const value = text.trim().slice(0, 600);
  if (!value || typeof window === "undefined") return false;
  const lang = /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(locale) ? locale : "en";
  return sharedWebStageAudio().audio.play(READ_ALOUD_STAGE, { cueId: "read-aloud", segment: { id: "read-aloud", locale: lang, text: value, captionText: value, source: "tts" }, availability: "manual", a11yLabel: value.slice(0, 300) }, { explicit: true });
}
