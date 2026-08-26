"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { getConsent, setConsent } from "@/lib/marketing/analytics";

/**
 * Cookie and analytics consent.
 *
 * Design rules, all of them deliberate:
 *  - Two choices with EQUAL visual weight. No styled "accept all" against a
 *    muted decline, no dark pattern.
 *  - Nothing is pre-ticked, and analytics stay off until the visitor opts in —
 *    `track()` buffers in memory only and the buffer is discarded on
 *    essential-only.
 *  - Reopenable from the footer, so a decision is never final-and-hidden.
 *  - Not a focus trap: it is a complementary region, not a modal. Blocking the
 *    page on a cookie choice is hostile, and a trap here would fight the skip
 *    link. It is reachable in tab order immediately after the main content.
 */
export function ConsentBanner() {
  const t = useTranslations("marketing.consent");
  const [visible, setVisible] = React.useState(false);

  React.useEffect(() => {
    setVisible(getConsent() === "unknown");
    const onReopen = () => setVisible(true);
    window.addEventListener("aivo:consent-reopen", onReopen);
    return () => window.removeEventListener("aivo:consent-reopen", onReopen);
  }, []);

  if (!visible) return null;

  const choose = (value: "essential" | "analytics") => {
    setConsent(value);
    setVisible(false);
  };

  return (
    <aside
      aria-label={t("regionLabel")}
      className="fixed bottom-4 start-1/2 z-50 w-consent -translate-x-1/2 rounded-panel border border-subtle bg-card p-5 shadow-2xl rtl:translate-x-1/2"
    >
      <div className="flex flex-wrap items-center gap-3.5">
        <div className="min-w-60 flex-1">
          <h2 className="font-body text-sm font-extrabold text-ink">{t("title")}</h2>
          <p className="mt-0.5 font-body text-[12.5px] leading-relaxed text-muted">{t("body")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {/* Identical classes on both buttons — the only difference is the label. */}
          <button
            type="button"
            onClick={() => choose("essential")}
            className="hit-target rounded-pill border-[1.5px] border-default bg-card px-4 py-2.5 font-body text-[13px] font-extrabold text-ink transition hover:bg-surface-hover"
          >
            {t("essentialOnly")}
          </button>
          <button
            type="button"
            onClick={() => choose("analytics")}
            className="hit-target rounded-pill border-[1.5px] border-default bg-card px-4 py-2.5 font-body text-[13px] font-extrabold text-ink transition hover:bg-surface-hover"
          >
            {t("allowAnalytics")}
          </button>
          <Link
            href="/cookie"
            className="hit-target self-center px-2 py-2 font-body text-xs font-bold text-primary"
          >
            {t("settings")}
          </Link>
        </div>
      </div>
    </aside>
  );
}

/** Footer hook so a visitor can change their mind. */
export function ReopenConsentButton({ label }: { label: string }) {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event("aivo:consent-reopen"))}
      className="inline-flex min-h-11 min-w-11 items-center font-body text-xs text-footer-fg underline-offset-2 hover:underline"
    >
      {label}
    </button>
  );
}
