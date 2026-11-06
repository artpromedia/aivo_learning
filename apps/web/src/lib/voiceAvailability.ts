"use client";

import * as React from "react";

export type VoiceAvailability = "unknown" | "available" | "unavailable";

/** Whether any installed voice speaks `lang`'s base language. An empty list (voices still loading) is "unknown". */
export function voiceAvailabilityFor(voices: ReadonlyArray<{ lang: string }>, lang: string): VoiceAvailability {
  if (voices.length === 0) return "unknown";
  const base = (tag: string) => tag.toLowerCase().split(/[-_]/)[0];
  const target = base(lang);
  return voices.some((voice) => base(voice.lang) === target) ? "available" : "unavailable";
}

/** Read-aloud voice availability for `lang` (defaults to the document language). */
export function useVoiceAvailability(lang: string | null | undefined): VoiceAvailability {
  const [state, setState] = React.useState<VoiceAvailability>("unknown");
  React.useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      setState("unknown");
      return;
    }
    const synth = window.speechSynthesis;
    const target = lang || document.documentElement.lang || "en";
    const update = () => setState(voiceAvailabilityFor(synth.getVoices(), target));
    update();
    synth.addEventListener?.("voiceschanged", update);
    return () => synth.removeEventListener?.("voiceschanged", update);
  }, [lang]);
  return state;
}
