import type { ClientCapabilities } from "@aivo/lesson-shell/client";
import { missingWebRenderers, webRenderers } from "./v2Renderers";

/**
 * What THIS client can actually deliver, declared to prepare/reconcile so the
 * server can decide support readiness. Only capabilities we can observe are
 * declared; anything we cannot detect (e.g. a switch-scan device, or any
 * DOM capability on a non-DOM runtime) is left undeclared rather than
 * guessed, so the server answers `client_capability_undeclared` honestly.
 */
export function detectClientCapabilities(): ClientCapabilities {
  // React Native (the same hook drives the native lesson): expo-speech TTS and the
  // explainer's own caption track are real; video/recognition stay undeclared.
  // B6.7: first_then / visual_timer — this build mounts the first-then strip
  // and the visual timer (TutorStage, both layouts). A build without them
  // never declared these, and the server refuses it a learner whose plan
  // requires either. Kept a literal: the e2e probe's drift guard reads it.
  if (typeof navigator !== "undefined" && navigator.product === "ReactNative") {
    return { tts: true, audio_output: true, captions: true, keyboard: true, evidence_form: true, first_then: true, visual_timer: true, learner_experience_v2: true, supported_activity_contract: "v2" };
  }
  if (typeof window === "undefined" || typeof document === "undefined" || typeof document.createElement !== "function") return {};
  // B6.7: LessonShellClient mounts both regulation widgets, classic and stage.
  const caps: ClientCapabilities = { keyboard: true, captions: true, evidence_form: true, first_then: true, visual_timer: true };
  // Advertise the pair only for the complete catalogue. The server chooses the session version.
  if (missingWebRenderers(webRenderers).length === 0) {
    caps.learner_experience_v2 = true;
    caps.supported_activity_contract = "v2";
  }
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
