import type { ClientCapabilities } from "@aivo/lesson-shell/client";

/**
 * What THIS client can actually deliver, declared to prepare/reconcile so the
 * server can decide support readiness. Only capabilities we can observe are
 * declared; anything we cannot detect (e.g. a switch-scan device, or any
 * DOM capability on a non-DOM runtime) is left undeclared rather than
 * guessed, so the server answers `client_capability_undeclared` honestly.
 */
/**
 * B6.7: this build mounts the first-then strip and the visual timer on every
 * lesson surface (web LessonShellClient, classic and stage; native
 * TutorStage), so it says so. A build without them never declared these, and
 * the server refuses it a learner whose plan requires either.
 */
const REGULATION_WIDGETS = { first_then: true, visual_timer: true } as const;

export function detectClientCapabilities(): ClientCapabilities {
  // React Native (the same hook drives the native lesson): expo-speech TTS and the
  // explainer's own caption track are real; video/recognition stay undeclared.
  if (typeof navigator !== "undefined" && navigator.product === "ReactNative") {
    return { tts: true, audio_output: true, captions: true, keyboard: true, evidence_form: true, ...REGULATION_WIDGETS };
  }
  if (typeof window === "undefined" || typeof document === "undefined" || typeof document.createElement !== "function") return {};
  const caps: ClientCapabilities = { keyboard: true, captions: true, evidence_form: true, ...REGULATION_WIDGETS };
  caps.tts = typeof window.speechSynthesis !== "undefined" && typeof window.SpeechSynthesisUtterance !== "undefined";
  caps.audio_output = typeof window.Audio !== "undefined";
  const w = window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown };
  caps.speech_recognition = Boolean(w.SpeechRecognition ?? w.webkitSpeechRecognition);
  try {
    const v = document.createElement("video");
    caps.video_playback = typeof v.canPlayType === "function" && v.canPlayType("video/mp4") !== "";
  } catch {
    caps.video_playback = false;
  }
  return caps;
}

/** Only lesson preparation negotiates generated workspaces. Reconciliation
 * uses the existing device capabilities and does not choose a new activity. */
export function prepareClientCapabilities(overrides?: Partial<ClientCapabilities>) {
  return { ...detectClientCapabilities(), generated_actions: true, ...overrides };
}
