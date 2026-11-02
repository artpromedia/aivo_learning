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
  const bannerRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const c = readConsent();
    setChoice(c);
    (window as unknown as { __aivoConsent?: boolean }).__aivoConsent = c === "granted";
  }, []);

  React.useEffect(() => {
    const banner = bannerRef.current;
    if (choice !== null || !banner) return;
    const body = document.body;
    const previous = body.style.getPropertyValue("--help-consent-height");
    const measure = () => body.style.setProperty("--help-consent-height", `${banner.getBoundingClientRect().height}px`);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(banner);
    return () => {
      observer.disconnect();
      if (previous) body.style.setProperty("--help-consent-height", previous);
      else body.style.removeProperty("--help-consent-height");
    };
  }, [choice]);

  if (choice !== null) return null;

  return (
    <div ref={bannerRef} role="region" aria-label={t("label")} className="fixed inset-x-0 bottom-0 z-50 border-t border-default bg-canvas no-print">
      <div className="mx-auto flex max-w-[1200px] flex-col items-center gap-1 px-4 py-2 min-[834px]:flex-row min-[834px]:gap-4 sm:px-6">
        <p className="text-xs leading-4 text-muted min-[834px]:flex-1">{t("summary")}<span className="sr-only"> {t("text")}</span></p>
        <div className="flex gap-2">
          <button type="button" onClick={() => { writeConsent("denied"); setChoice("denied"); }} className="min-h-8 rounded-pill border border-default bg-canvas px-4 py-1 text-sm font-semibold text-ink-2 hover:bg-surface-hover">{t("decline")}</button>
          <button type="button" onClick={() => { writeConsent("granted"); setChoice("granted"); }} className="min-h-8 rounded-pill border border-default bg-canvas px-4 py-1 text-sm font-semibold text-ink-2 hover:bg-surface-hover">{t("accept")}</button>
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
