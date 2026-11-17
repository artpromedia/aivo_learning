import * as Speech from "expo-speech";

type StageRoute = (text: string, language?: string) => boolean;
let stageRoute: StageRoute | null = null;
/** Learner stage v1 registers its audio owner while mounted so stage renderers never bypass its policy. */
export function setStageSpeechRoute(route: StageRoute | null): void {
  stageRoute = route;
}

export function speakStageText(text: string, options: { language?: string; rate?: number } = {}): void {
  if (stageRoute?.(text, options.language)) return;
  try {
    Speech.stop();
    Speech.speak(text, options);
  } catch {
    // Text remains available when speech is unsupported.
  }
}
