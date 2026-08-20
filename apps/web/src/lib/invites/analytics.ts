/**
 * Invite-gate product analytics (AIVO-DR-0021-C §02.5) — first-party, no-PII.
 *
 * apps/web ships no third-party tracker (policy — see lib/pad-analytics.ts,
 * which established this pattern): events are pushed to the page-scoped
 * `window.__aivoAnalytics` queue where any future first-party collector can
 * drain them, and logged to the console in dev. No network endpoint is
 * invented here.
 *
 * PII posture: the union below is closed — reasons and outcomes are enum
 * strings only. Tokens, emails, and names can never ride an event.
 */
import type { InviteReason } from "./reason";

export type InviteAcceptOutcome =
  | "accepted"
  | "declined"
  | "empty"
  | InviteReason;

export type InviteAnalyticsEvent =
  | { event: "invite_gate_shown"; reason: InviteReason }
  | { event: "invite_accept_result"; outcome: InviteAcceptOutcome };

export function trackInviteEvent(evt: InviteAnalyticsEvent): void {
  if (typeof window === "undefined") return;
  const stamped = { ...evt, ts: Date.now() };
  // The queue is declared (Window augmentation) by lib/pad-analytics.ts with
  // its own closed event union; this module shares the SAME runtime queue
  // without widening that declaration, so it casts at the boundary instead.
  const w = window as unknown as { __aivoAnalytics?: Array<Record<string, unknown>> };
  (w.__aivoAnalytics = w.__aivoAnalytics || []).push(stamped);
  if (process.env.NODE_ENV !== "production") {
    console.info("[aivo-analytics]", evt.event, stamped);
  }
}
