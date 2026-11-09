/**
 * AIVO Pad product analytics (design_handoff_aivo_pad) — first-party, no-PII.
 *
 * apps/web deliberately ships no third-party tracker ("no ads, no third-party
 * tracking" is marketing copy AND policy), so this module implements the
 * handoff's event contract the same way the design prototype does: events are
 * pushed to the page-scoped `window.__aivoAnalytics` queue where any future
 * first-party collector can drain them, and logged to the console in dev.
 *
 * PII posture: the event union below is closed — names, emails, comments, and
 * free-text can never ride an event. Variant ids, placements, amounts, and
 * error codes only.
 */

export type PadCtaPlacement =
  | "announcement"
  | "header"
  | "hero"
  | "pricing"
  | "waitlist_band"
  | "final"
  | "sticky"
  | "deposit_link";

export type PadAnalyticsEvent =
  | { event: "aivo_pad_page_viewed"; color?: string }
  | { event: "product_color_selected"; color: string; placement?: "form" }
  | { event: "product_gallery_image_viewed"; view: string }
  | { event: "product_image_zoomed"; view: string }
  | { event: "specifications_opened"; via?: "hero_link" }
  | { event: "pricing_section_viewed" }
  | { event: "waitlist_cta_clicked"; placement: PadCtaPlacement }
  | { event: "school_inquiry_clicked" }
  | { event: "waitlist_form_started" }
  | { event: "waitlist_form_submitted"; color: string; relationship: string; plan: "free" | "deposit" }
  | { event: "waitlist_form_success"; color: string; plan: "free" | "deposit" }
  | { event: "waitlist_form_error"; code: string }
  | { event: "deposit_option_selected"; amount: number }
  | { event: "deposit_checkout_started"; amount: number }
  | { event: "deposit_payment_succeeded"; amount: number; gateway: string };

declare global {
  interface Window {
    __aivoAnalytics?: Array<PadAnalyticsEvent & { ts: number }>;
  }
}

export function trackPadEvent(evt: PadAnalyticsEvent): void {
  if (typeof window === "undefined") return;
  const stamped = { ...evt, ts: Date.now() };
  (window.__aivoAnalytics = window.__aivoAnalytics || []).push(stamped);
  if (process.env.NODE_ENV !== "production") {
    console.info("[aivo-analytics]", evt.event, stamped);
  }
}
