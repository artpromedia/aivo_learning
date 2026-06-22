/**
 * Speak text aloud using the browser's Web Speech API. Returns `true` when the
 * utterance was dispatched, `false` when speech synthesis is unavailable (SSR or
 * unsupported browser) so callers can fall back to a visual cue (e.g. a toast).
 */
export function speak(text: string, lang?: string): boolean {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return false;
  try {
    // Cancel any in-flight utterance so rapid taps don't queue up.
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    if (lang) utterance.lang = lang;
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    return false;
  }
}
