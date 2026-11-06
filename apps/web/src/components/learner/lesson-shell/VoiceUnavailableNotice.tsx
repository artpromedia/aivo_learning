"use client";

import { useTranslations } from "next-intl";
import { useVoiceAvailability } from "@/lib/voiceAvailability";

/** Calm line when this device has no read-aloud voice for the lesson language. */
export function VoiceUnavailableNotice({ lang, enabled, languageName }: { lang: string | null; enabled: boolean; languageName: (locale: string) => string }) {
  const t = useTranslations("learner.lesson");
  const availability = useVoiceAvailability(lang);
  if (!enabled || availability !== "unavailable") return null;
  const language = languageName(lang || (typeof document !== "undefined" ? document.documentElement.lang : "en") || "en");
  return (
    <p
      role="status"
      data-testid="lesson-voice-unavailable"
      className="mb-3 rounded-lg px-4 py-2.5 text-sm font-bold"
      style={{ background: "var(--state-degraded-bg)", color: "var(--state-degraded-fg)", border: "1.5px solid var(--state-degraded-fg)" }}
    >
      {t("voiceUnavailable", { language })}
    </p>
  );
}
