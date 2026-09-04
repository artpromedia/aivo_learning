/**
 * Deterministic locale-decision telemetry (mirror of navTelemetry's ring).
 *
 * Every time the app decides which interface locale is active it records WHY —
 * "device" (first-run detection), "anonymous-cache" (the SecureStore value or a
 * signed-out selection), "account" (the server's stored preference), or
 * "organization-policy" (an org default/fallback filled the gap). The ring is
 * read by tests and crash breadcrumbs; the active locale itself flows into the
 * SAME analytics seam App.tsx already uses (the product-analytics batch-level
 * `locale` field) via `setAnalyticsLocale`, so no new event name enters the
 * closed funnel vocabulary.
 */
import { setAnalyticsLocale } from "@mobile/analytics/productAnalytics";

export type LocaleDecisionSource =
  | "device"
  | "anonymous-cache"
  | "account"
  | "organization-policy";

export interface LocaleDecision {
  source: LocaleDecisionSource;
  locale: string;
  at: string;
}

const RING_MAX = 50;
const ring: LocaleDecision[] = [];
const listeners = new Set<(decision: LocaleDecision) => void>();

/** Record one locale decision. Never throws; analytics update is best-effort. */
export function recordLocaleDecision(source: LocaleDecisionSource, locale: string): void {
  const decision: LocaleDecision = { source, locale, at: new Date().toISOString() };
  ring.push(decision);
  if (ring.length > RING_MAX) ring.shift();
  try {
    // Keep the analytics config's locale current — the mechanism App.tsx
    // already initializes (initProductAnalytics carries `locale` per batch).
    setAnalyticsLocale(locale);
  } catch {
    /* analytics must never break the product */
  }
  for (const listener of listeners) {
    try {
      listener(decision);
    } catch {
      /* a bad listener never breaks recording */
    }
  }
  if (typeof __DEV__ !== "undefined" && __DEV__) {
    // eslint-disable-next-line no-console
    console.log(`[locale] ${source} -> ${locale}`);
  }
}

/** The most recent decision, or null before any was recorded. */
export function lastLocaleDecision(): LocaleDecision | null {
  return ring.length > 0 ? (ring[ring.length - 1] as LocaleDecision) : null;
}

/** All recorded decisions, oldest first — read by tests / crash breadcrumbs. */
export function recentLocaleDecisions(): readonly LocaleDecision[] {
  return ring;
}

/** Subscribe to future decisions (hooks re-render on provider-side records). */
export function onLocaleDecision(listener: (decision: LocaleDecision) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Test/reset hook. */
export function _resetLocaleTelemetry(): void {
  ring.length = 0;
  listeners.clear();
}
