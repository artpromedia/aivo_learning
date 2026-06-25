"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { track, type AnalyticsEvent } from "@/lib/analytics";

const CONSENT_COOKIE = "aivo_help_consent";

function readConsent(): "granted" | "denied" | null {
  if (typeof document === "undefined") return null;
  const m = document.cookie.match(/(?:^|; )aivo_help_consent=([^;]+)/);
  return m ? (m[1] === "granted" ? "granted" : "denied") : null;
}

function writeConsent(v: "granted" | "denied") {
  document.cookie = `${CONSENT_COOKIE}=${v}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
  (window as unknown as { __aivoConsent?: boolean }).__aivoConsent = v === "granted";
}

/** Consent banner. Analytics stay off until the user grants consent (privacy by
 *  default). No analytics provider is loaded and no events fire without it. */
export function ConsentBanner() {
  const t = useTranslations("help.consent");
  const [choice, setChoice] = React.useState<"granted" | "denied" | null>(null);

  React.useEffect(() => {
    const c = readConsent();
    setChoice(c);
    (window as unknown as { __aivoConsent?: boolean }).__aivoConsent = c === "granted";
  }, []);

  if (choice !== null) return null;

  return (
    <div role="region" aria-label={t("label")} className="fixed inset-x-0 bottom-0 z-50 border-t border-[#ECE7F6] bg-white/95 backdrop-blur no-print">
      <div className="mx-auto flex max-w-[1080px] flex-col items-start gap-3 px-6 py-4 sm:flex-row sm:items-center">
        <p className="flex-1 text-[14px] leading-relaxed text-[#5B5470]">{t("text")}</p>
        <div className="flex gap-2">
          <button type="button" onClick={() => { writeConsent("denied"); setChoice("denied"); }} className="rounded-pill border border-[#E6E0F4] px-4 py-2 text-sm font-bold text-[#3A3553]">{t("decline")}</button>
          <button type="button" onClick={() => { writeConsent("granted"); setChoice("granted"); }} className="rounded-pill bg-gradient-primary px-4 py-2 text-sm font-semibold text-white shadow-purple">{t("accept")}</button>
        </div>
      </div>
    </div>
  );
}

/** Fire a single analytics event on mount (consent-gated inside track()). */
export function TrackView({ event }: { event: AnalyticsEvent }) {
  React.useEffect(() => { track(event); }, [event]);
  return null;
}
