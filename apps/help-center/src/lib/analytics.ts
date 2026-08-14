/**
 * Privacy-respecting analytics event contract. Events carry only non-sensitive,
 * aggregate-friendly fields — NEVER form contents, search-result text, learner
 * details, or PII. Emission is consent-gated on the client (see AnalyticsProvider)
 * and degrades to a no-op when analytics is unavailable, so nothing on the page
 * depends on it.
 */
export type AnalyticsEvent =
  | { type: "homepage_view" }
  | { type: "category_view"; category: string }
  | { type: "article_view"; slug: string; category: string }
  | { type: "search"; resultCount: number; hasQuery: boolean }
  | { type: "search_result_click"; slug: string; position: number }
  | { type: "search_no_result" }
  | { type: "feedback"; helpful: boolean }
  | { type: "contact_support_open"; topic?: string }
  // Fires exactly once per SUCCESSFUL submit (F11 — the old code fired the
  // "open" event at submit time, so opens were never actually tracked).
  | { type: "contact_support_submitted"; topic?: string }
  | { type: "article_to_signup" }
  | { type: "article_to_upgrade" }
  | { type: "article_to_contact_sales" };

export interface AnalyticsContext {
  locale: string;
  device: "mobile" | "tablet" | "desktop";
}

/** Server/client-agnostic emit. No-ops without consent or an analytics id. */
export function track(event: AnalyticsEvent, ctx?: Partial<AnalyticsContext>): void {
  if (typeof window === "undefined") return;
  const w = window as unknown as { __aivoConsent?: boolean; aivoAnalytics?: (e: unknown) => void };
  if (!w.__aivoConsent) return; // consent gate
  try {
    w.aivoAnalytics?.({ ...event, ...sanitizeCtx(ctx) });
  } catch {
    /* analytics must never break the page */
  }
}

function sanitizeCtx(ctx?: Partial<AnalyticsContext>): Record<string, unknown> {
  if (!ctx) return {};
  return { locale: ctx.locale, device: ctx.device };
}

export function deviceCategory(userAgent: string): AnalyticsContext["device"] {
  if (/tablet|ipad/i.test(userAgent)) return "tablet";
  if (/mobile|iphone|android/i.test(userAgent)) return "mobile";
  return "desktop";
}
