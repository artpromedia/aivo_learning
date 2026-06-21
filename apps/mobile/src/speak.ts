import { Platform } from "react-native";

/**
 * Audio-first speech. Uses the Web Speech API on web; on native this is the seam where
 * expo-speech would be wired (kept dependency-free here). Safe no-op if unsupported.
 */
export function speak(text: string) {
  if (!text) return;
  if (Platform.OS === "web" && typeof window !== "undefined" && (window as any).speechSynthesis) {
    try {
      const synth = (window as any).speechSynthesis;
      synth.cancel();
      const u = new (window as any).SpeechSynthesisUtterance(text);
      u.rate = 0.96;
      u.pitch = 1.05;
      synth.speak(u);
    } catch {
      /* ignore */
    }
  }
}

export function stopSpeaking() {
  if (Platform.OS === "web" && typeof window !== "undefined" && (window as any).speechSynthesis) {
    try { (window as any).speechSynthesis.cancel(); } catch { /* ignore */ }
  }
}
