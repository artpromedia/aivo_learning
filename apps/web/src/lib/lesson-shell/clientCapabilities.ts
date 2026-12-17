import type { ClientCapabilities } from "@aivo/lesson-shell/client";

/**
 * Client capability bag including B6.7 regulation-support delivery keys
 * (`first_then`, `visual_timer`) and D7 V2 renderer capability keys
 * (`learner_experience_v2`, `supported_activity_contract`) so web and mobile
 * advertise them cleanly on prepare and reconcile both before and after
 * `@aivo/pedagogy` / `@aivo/lesson-shell` merge.
 */
export type LessonClientCapabilities = ClientCapabilities & {
  first_then?: boolean;
  visual_timer?: boolean;
  learner_experience_v2?: boolean;
  supported_activity_contract?: "v1" | "v2";
};

/**
 * What THIS client can actually deliver, declared to prepare/reconcile so the
 * server can decide support readiness. Only capabilities we can observe are
 * declared; anything we cannot detect (e.g. a switch-scan device, or any
 * DOM capability on a non-DOM runtime) is left undeclared rather than
 * guessed, so the server answers `client_capability_undeclared` honestly.
 */
export function detectClientCapabilities(): LessonClientCapabilities {
  // React Native (the same hook drives the native lesson): expo-speech TTS,
  // explainer captions, and native regulation supports (`first_then`,
  // `visual_timer`) are real; video/recognition stay undeclared.
  if (typeof navigator !== "undefined" && navigator.product === "ReactNative") {
    return {
      tts: true,
      audio_output: true,
      captions: true,
      keyboard: true,
      evidence_form: true,
      first_then: true,
      visual_timer: true,
    };
  }
  if (typeof window === "undefined" || typeof document === "undefined" || typeof document.createElement !== "function") return {};
  const caps: LessonClientCapabilities = {
    keyboard: true,
    captions: true,
    evidence_form: true,
    first_then: true,
    visual_timer: true,
  };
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
export function prepareClientCapabilities(overrides?: Partial<LessonClientCapabilities>): LessonClientCapabilities {
  return { ...detectClientCapabilities(), generated_actions: true, ...overrides };
}

