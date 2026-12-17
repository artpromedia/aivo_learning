import type { ClientCapabilities, RenderProfile } from "@aivo/lesson-shell/client";
import { ACCESS, REGISTER, learnerTarget } from "@mobile/theme";

export type MobileGradeRegister = keyof typeof REGISTER;
export type MobileReadingLoad = "none" | "symbols" | "short" | "grade";
export type MobileChoiceLoad = 2 | 3 | 4 | 6;

/**
 * Optional server-projected presentation fields (DV2-9 contract seam).
 * Until DV2-9 lands on the wire, mobile resolves every dimension from
 * RenderProfile + synced LearnerProfile; once DV2-9 arrives, callers pass
 * `serverPresentation` here and every screen adopts it through this one file.
 */
export interface ServerPresentationProjection {
  choiceLoad?: MobileChoiceLoad;
  readingLoad?: MobileReadingLoad;
  minTargetPx?: number;
  oneHanded?: boolean;
  scanDelayMs?: number;
  dwellMs?: number;
  cviPresentation?: boolean;
  stimulation?: "low" | "standard";
  pacing?: "extended" | "standard";
  confirmBeforeSubmit?: boolean;
  captionsRequired?: boolean;
  audioRequired?: boolean;
}

export interface MobileLearnerProfileSlice {
  hitTarget?: number;
  scanning?: boolean;
  scanDelayMs?: number;
  dwellMs?: number;
  aacInputMethod?: "direct" | "switch_1" | "switch_2" | "eye_gaze" | "head_pointer";
  lowStimulation?: boolean;
  cviPresentation?: boolean;
  oneHanded?: boolean;
  confirmBeforeSubmit?: boolean;
  audioFirst?: boolean;
  shorterSteps?: boolean;
  breakReminders?: boolean;
  keyboardOptimized?: boolean;
}

export interface MobileLearnerPresentation {
  register: MobileGradeRegister;
  /** D11 + D13 target floor: max(64pt, register floor, learner minTargetPx). */
  minTargetPt: number;
  oneHanded: boolean;
  scanDelayMs: number;
  dwellMs: number;
  choiceLoad: MobileChoiceLoad;
  readingLoad: MobileReadingLoad;
  cviPresentation: boolean;
  stimulation: "low" | "standard";
  pacing: "extended" | "standard";
  chunking: boolean;
  breakReminders: boolean;
  keyboardOptimized: boolean;
  preferredResponseMethod: "switch" | "type" | null;
  confirmBeforeSubmit: boolean;
  captionsRequired: boolean;
  audioRequired: boolean;
}

/**
 * Single mobile presentation adapter (AG2-8 + AG2-4).
 * Maps RenderProfile + synced mobile LearnerProfile (and optional DV2-9 server
 * projection once available) onto one coherent presentation view.
 */
export function resolveMobileLearnerPresentation(args: {
  register?: MobileGradeRegister | null;
  renderProfile?: Partial<RenderProfile> | null;
  learnerProfile?: MobileLearnerProfileSlice | null;
  serverPresentation?: ServerPresentationProjection | null;
}): MobileLearnerPresentation {
  const register: MobileGradeRegister =
    args.register && args.register in REGISTER ? args.register : "g35";
  const rp = args.renderProfile ?? null;
  const lp = args.learnerProfile ?? null;
  const sp = args.serverPresentation ?? null;

  const requestedMinTarget = Math.max(
    typeof sp?.minTargetPx === "number" && Number.isFinite(sp.minTargetPx) ? sp.minTargetPx : 0,
    typeof lp?.hitTarget === "number" && Number.isFinite(lp.hitTarget) ? lp.hitTarget : 0,
  );
  const minTargetPt = Math.max(ACCESS.learnerTarget, learnerTarget(register, requestedMinTarget));

  const cviPresentation = Boolean(sp?.cviPresentation ?? lp?.cviPresentation);
  const lowStim = Boolean(
    sp?.stimulation === "low" ||
      cviPresentation ||
      rp?.lowStimulation ||
      lp?.lowStimulation,
  );
  const choiceLoad: MobileChoiceLoad =
    sp?.choiceLoad ?? (rp?.reducedChoices ? 2 : 6);
  const readingLoad: MobileReadingLoad =
    sp?.readingLoad ?? (rp?.simplifiedCopy ? "short" : "grade");
  const chunking = Boolean(rp?.chunking || lp?.shorterSteps);
  const breakReminders = Boolean(rp?.breakReminders || lp?.breakReminders);
  const keyboardOptimized = Boolean(lp?.keyboardOptimized);
  const pacing: "extended" | "standard" =
    sp?.pacing ??
    (rp?.extraWaitTime || breakReminders || chunking ? "extended" : "standard");
  const preferredResponseMethod: "switch" | "type" | null =
    lp?.scanning || rp?.switchScan
      ? "switch"
      : keyboardOptimized
        ? "type"
        : null;
  const dwellActive =
    lp?.aacInputMethod === "eye_gaze" || lp?.aacInputMethod === "head_pointer";
  const dwellMs =
    typeof sp?.dwellMs === "number" && sp.dwellMs > 0
      ? sp.dwellMs
      : dwellActive && typeof lp?.dwellMs === "number" && lp.dwellMs > 0
        ? lp.dwellMs
        : 0;
  const scanDelayMs =
    typeof sp?.scanDelayMs === "number" && sp.scanDelayMs > 0
      ? sp.scanDelayMs
      : typeof lp?.scanDelayMs === "number" && lp.scanDelayMs > 0
        ? lp.scanDelayMs
        : 1500;

  return {
    register,
    minTargetPt,
    oneHanded: Boolean(sp?.oneHanded ?? lp?.oneHanded),
    scanDelayMs,
    dwellMs,
    choiceLoad,
    readingLoad,
    cviPresentation,
    stimulation: lowStim ? "low" : "standard",
    pacing,
    chunking,
    breakReminders,
    keyboardOptimized,
    preferredResponseMethod,
    confirmBeforeSubmit: Boolean(sp?.confirmBeforeSubmit ?? lp?.confirmBeforeSubmit),
    captionsRequired: Boolean(sp?.captionsRequired),
    audioRequired: Boolean(sp?.audioRequired ?? (rp?.readAloudAuto || lp?.audioFirst)),
  };
}

/**
 * Renderer and access capabilities declared by native mobile on lesson prepare
 * and reconcile (AG2-8 / B6.7): declares `generated_actions: true`,
 * `first_then: true`, and `visual_timer: true` now that ordering, grouped
 * placement, symbol response equivalents, and native regulation support
 * widgets (`LessonRegulationSupportsNative`) are mounted on native.
 */
export function mobileLessonClientCapabilities(args?: {
  scanning?: boolean;
  aac?: boolean;
  experienceV2?: boolean;
  mode?: "lesson" | "homework";
}): ClientCapabilities & {
  first_then?: boolean;
  visual_timer?: boolean;
  learner_experience_v2?: boolean;
  supported_activity_contract?: "v1" | "v2";
} {
  return {
    generated_actions: true,
    first_then: true,
    visual_timer: true,
    ...(args?.scanning ? { switch_scan: true } : {}),
    ...(args?.aac ? { aac: true } : {}),
    ...(args?.experienceV2 === true && args?.mode !== "homework"
      ? { learner_experience_v2: true, supported_activity_contract: "v2" as const }
      : {}),
  };
}

