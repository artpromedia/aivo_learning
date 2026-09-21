"use client";

import * as React from "react";
import { useLocale } from "next-intl";
import { DEFAULT_LOCALE, isSupportedLocale } from "@aivo/i18n-contract";
import { track, type AppDownloadSurface } from "@/lib/marketing/analytics";
import type { StoreKind } from "@/lib/app-store-links";

/**
 * The one anchor every store action renders through.
 *
 * Client island for exactly one reason: the privacy-safe analytics event.
 * `app_download_click` carries { store, surface, locale } and nothing else —
 * no user id, email, learner id, invite token, returnTo, or URL — and fires
 * once per activation through the consent-aware marketing tracker.
 *
 * Navigation is the browser's: a real `href`, `target="_blank"`,
 * `rel="noopener noreferrer"`, no preventDefault, no inline handler attributes
 * (CSP-safe). A blocked pop-up therefore never becomes a dead click — the
 * user agent falls back to its own same-tab handling of the anchor.
 */
export function AppDownloadLink({
  store,
  href,
  surface,
  ariaLabel,
  className,
  children,
}: {
  store: StoreKind;
  href: string;
  surface: AppDownloadSurface;
  ariaLabel: string;
  className?: string;
  children: React.ReactNode;
}) {
  const rawLocale = useLocale();
  // The event's `locale` is the closed supported-locale set (event-schema.ts);
  // next-intl only ever activates a supported locale, so the fallback is a
  // type guard, not a runtime path.
  const locale = isSupportedLocale(rawLocale) ? rawLocale : DEFAULT_LOCALE;
  const onClick = React.useCallback(() => {
    track({ name: "app_download_click", store, surface, locale });
  }, [store, surface, locale]);
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={ariaLabel}
      data-store={store}
      data-surface={surface}
      onClick={onClick}
      className={className}
    >
      {children}
    </a>
  );
}
