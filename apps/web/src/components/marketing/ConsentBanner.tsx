"use client";

import * as React from "react";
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
  const bannerRef = React.useRef<HTMLElement>(null);

  React.useEffect(() => {
    setVisible(getConsent() === "unknown");
    const onReopen = () => setVisible(true);
    window.addEventListener("aivo:consent-reopen", onReopen);
    return () => window.removeEventListener("aivo:consent-reopen", onReopen);
  }, []);

  React.useEffect(() => {
    if (!visible) return;
    const banner = bannerRef.current;
    if (!banner) return;
    const updateHeight = () => {
      document.documentElement.style.setProperty("--consent-bar-h", `${Math.ceil(banner.getBoundingClientRect().height)}px`);
    };
    updateHeight();
    const observer = new ResizeObserver(updateHeight);
    observer.observe(banner);
    window.addEventListener("resize", updateHeight);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", updateHeight);
      document.documentElement.style.removeProperty("--consent-bar-h");
    };
  }, [visible]);

  if (!visible) return null;

  const choose = (value: "essential" | "analytics") => {
    setConsent(value);
    setVisible(false);
  };

  return (
    <aside
      ref={bannerRef}
      aria-label={t("regionLabel")}
      className="fixed inset-x-0 bottom-0 z-50 w-full border-t border-subtle bg-card px-2 py-2 shadow-2xl sm:px-4"
    >
      <div className="mx-auto flex w-full max-w-marketing-home items-center justify-between gap-2 sm:gap-4">
        <div className="min-w-0 flex-1">
          <h2 className="font-body text-xs font-extrabold leading-4 text-ink">{t("title")}</h2>
          <p className="font-body text-xs leading-4 text-muted">{t("body")}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {/* Identical classes on both buttons — the only difference is the label.
              min-h-11 on all three: 44px adult targets (design/proposal.md §2). */}
          <button
            type="button"
            data-consent-choice
            onClick={() => choose("essential")}
            className="inline-flex min-h-11 items-center justify-center rounded-pill border border-default bg-card px-2 font-body text-xs font-extrabold text-ink transition hover:bg-surface-hover sm:px-3"
          >
            {t("essentialOnly")}
          </button>
          <button
            type="button"
            data-consent-choice
            onClick={() => choose("analytics")}
            className="inline-flex min-h-11 items-center justify-center rounded-pill border border-default bg-card px-2 font-body text-xs font-extrabold text-ink transition hover:bg-surface-hover sm:px-3"
          >
            {t("allowAll")}
          </button>
          <button
            type="button"
            onClick={() => bannerRef.current?.querySelector<HTMLButtonElement>("[data-consent-choice]")?.focus()}
            className="inline-flex min-h-11 min-w-11 items-center px-1 font-body text-xs font-bold text-ink underline-offset-2 hover:underline sm:px-2"
          >
            {t("settings")}
          </button>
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
