import * as Speech from "expo-speech";

export function speakStageText(text: string, options: { language?: string; rate?: number } = {}): void {
  try {
    Speech.stop();
    Speech.speak(text, options);
  } catch {
    // Text remains available when speech is unsupported.
  }
}
