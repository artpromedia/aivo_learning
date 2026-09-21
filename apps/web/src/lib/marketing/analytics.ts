/**
 * Marketing funnel analytics.
 *
 * Three rules, enforced by types where possible and by review where not:
 *  1. No PII in any property. The payload types below admit only enums,
 *     booleans, small integers and opaque ids — no free-text, no email, no
 *     learner name, no learner id.
 *  2. Nothing is sent before the visitor opts in. Events raised earlier are
 *     buffered in memory and flushed on opt-in, or dropped on essential-only.
 *  3. Learner-level identifiers never leave the app host. Marketing sees
 *     campaign/partner attribution only, as opaque strings.
 *
 * Event list of record: docs/design/marketing-gtm-aligned-v2.md §12.
 */

export type AudiencePath = "family" | "institution" | "partner";
export type PlanSlug = "free" | "pro" | "premium" | "enterprise";
export type PilotType = "readiness" | "outcomes" | "undecided";
export type ReturnCohort = "a" | "b" | "c" | "d" | "e" | "f";
/** Where a store action was activated. Closed set — never a free-form route. */
export type AppDownloadSurface = "homepage_final_cta" | "marketing_footer" | "mobile_nav" | "auth";

/** Opaque attribution ids. Set from URL params, never parsed for meaning here. */
export interface Attribution {
  campaign?: string;
  partner?: string;
}

export type MarketingEvent =
  // Acquisition
  | { name: "landing_page_viewed"; route: string }
  | { name: "audience_selected"; path: AudiencePath }
  | { name: "campaign_source"; campaign: string }
  | { name: "partner_referral_source"; partner: string }
  | { name: "product_tour_opened" }
  | { name: "tour_step_viewed"; step: number }
  | { name: "pricing_viewed"; surface: "family" | "institutional" | "hub" }
  | { name: "plan_selected"; plan: PlanSlug }
  | { name: "institutional_pilot_viewed" }
  | { name: "partner_page_viewed"; route: string }
  // Family conversion
  | { name: "family_signup_started"; from: string }
  | { name: "signup_handoff_completed" }
  | { name: "account_verified" }
  | { name: "learner_setup_started" }
  | { name: "baseline_completed" }
  | { name: "first_recommendation_viewed" }
  | { name: "first_tutor_session_completed" }
  | { name: "third_tutor_session_completed" }
  | { name: "first_parent_progress_summary_viewed" }
  | { name: "annual_plan_selected"; plan: PlanSlug }
  | { name: "referral_shared"; channel: "link" | "email" | "native_share" }
  | { name: "referral_converted" }
  // Institutional conversion
  | { name: "institutional_form_started" }
  | { name: "form_step_completed"; step: 1 | 2 }
  | { name: "form_submitted"; pilot: PilotType }
  | { name: "discovery_scheduled" }
  | { name: "pilot_type_selected"; pilot: PilotType }
  | { name: "trust_document_requested"; document: "dpa" | "security" | "subprocessors" | "accessibility" }
  // Service recovery
  | { name: "recovery_page_viewed"; cohort?: ReturnCohort }
  | { name: "access_recovery_started" }
  | { name: "access_recovered" }
  | { name: "recovery_failed" }
  | { name: "trial_extension_confirmed"; days: number }
  // Mobile app discovery. `locale` is the UI locale code, never a user
  // attribute; the store URL itself is deliberately NOT a property.
  | { name: "app_download_click"; store: "apple" | "google"; surface: AppDownloadSurface; locale: string };

export type ConsentState = "unknown" | "essential" | "analytics";

const CONSENT_KEY = "aivo.marketing.consent";

let buffer: MarketingEvent[] = [];

/**
 * In-memory fallback so a consent choice applies for the current page view
 * even when localStorage is blocked (private mode, cleared/blocked site data).
 * Storage is still the source of truth across reloads; this only covers the
 * live session when storage is unavailable.
 */
let memConsent: ConsentState = "unknown";

function readConsent(): ConsentState {
  if (typeof window === "undefined") return "unknown";
  try {
    const v = window.localStorage.getItem(CONSENT_KEY);
    if (v === "analytics" || v === "essential") return v;
  } catch {
    /* storage blocked — fall through to the in-memory choice */
  }
  return memConsent;
}

/**
 * Keys that must never reach a marketing/analytics payload, even if a future
 * event field or a caller mistake introduces one. This is defense in depth:
 * the MarketingEvent union already admits only enums/ids at compile time, and
 * this denylist plus the primitive/length rules below stop a leak at runtime.
 * "Pseudonymous is not anonymous" — learner ids are as forbidden as names.
 */
const SENSITIVE_KEY_RE =
  /learner|child|student|answer|response|profile|report|email|first[_-]?name|last[_-]?name|full[_-]?name|diagnos|clinical|iep|document|upload|transcript|token|password|ssn/i;
const MAX_VALUE_LEN = 200;

let missingCollectorReported = false;

/**
 * Reduce a raw payload to marketing-safe fields, or return null to DROP it.
 * Rules: primitive values only; no sensitive keys; strings are stripped of
 * any query/fragment (no URL query-string leakage) and length-bounded.
 */
function sanitizeForMarketing(payload: Record<string, unknown>): Record<string, unknown> | null {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(payload)) {
    if (value === undefined || value === null) continue;
    if (SENSITIVE_KEY_RE.test(key)) return null; // fail closed: drop the whole event
    if (typeof value === "object" || typeof value === "function") continue; // skip malformed field, keep the event
    if (typeof value === "string") {
      // Strip query/fragment so a route/attribution string can never carry
      // unbounded query data, then bound the length.
      const clean = value.split(/[?#]/)[0].slice(0, MAX_VALUE_LEN);
      out[key] = clean;
    } else {
      out[key] = value; // number | boolean
    }
  }
  return out;
}

function send(event: MarketingEvent, attribution: Attribution): void {
  // Wire to the platform analytics client. Kept behind one function so the
  // no-PII and consent guarantees hold at a single choke point.
  const safe = sanitizeForMarketing({ ...event, ...attribution, ts: Date.now() });
  if (safe === null) {
    // A payload that would have leaked sensitive data is dropped, never sent.
    if (process.env.NODE_ENV !== "production") {
      console.error("[marketing:analytics] dropped a payload that failed the safety guard", event.name);
    }
    return;
  }
  const w = window as unknown as { aivoAnalytics?: { track: (p: unknown) => void } };
  if (w.aivoAnalytics) {
    w.aivoAnalytics.track(safe);
  } else if (process.env.NODE_ENV === "production") {
    // Operational failure — the collector never initialized. Surface it once
    // (not silently swallow every event) without breaking the parent journey.
    if (!missingCollectorReported) {
      missingCollectorReported = true;
      console.error("[marketing:analytics] collector not initialized; events are being dropped");
    }
  } else {
    console.debug("[marketing:analytics]", safe);
  }
}

let attribution: Attribution = {};

/** Called once from the client shell with URL-derived attribution. */
export function setAttribution(next: Attribution): void {
  attribution = { ...attribution, ...next };
}

/** The first-party collector endpoint the initializer wires `track` to. */
const COLLECT_ENDPOINT = "/api/marketing/collect";

/**
 * Install the production first-party collector (M04): points
 * `window.aivoAnalytics.track` at POST /api/marketing/collect via sendBeacon
 * (fetch keepalive fallback). Idempotent (no-op if already installed) and it
 * NEVER throws into the caller — a collector failure must not break a page,
 * and a failed send is dropped, never retried into a loop. Without this call
 * `track()` has no sink and every (already consent-gated) event is dropped.
 */
export function initMarketingCollector(): void {
  if (typeof window === "undefined") return;
  const w = window as unknown as { aivoAnalytics?: { track: (p: unknown) => void } };
  if (w.aivoAnalytics) return; // already installed
  w.aivoAnalytics = {
    track: (payload: unknown) => {
      try {
        const body = JSON.stringify(payload);
        if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
          const blob = new Blob([body], { type: "application/json" });
          if (navigator.sendBeacon(COLLECT_ENDPOINT, blob)) return;
        }
        void fetch(COLLECT_ENDPOINT, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body,
          keepalive: true,
        }).catch(() => {
          /* best-effort; a dropped marketing event is never retried */
        });
      } catch {
        /* never throw into the calling journey */
      }
    },
  };
}

/**
 * Raise an event. Before consent, buffers in memory only — no cookie, no
 * network, no storage write.
 */
export function track(event: MarketingEvent): void {
  if (typeof window === "undefined") return;
  const consent = readConsent();
  if (consent === "analytics") {
    send(event, attribution);
    return;
  }
  if (consent === "essential") return; // declined: drop, never queue to disk
  if (buffer.length < 50) buffer.push(event); // bounded: a bot cannot grow this
}

/** Called by the consent banner. `analytics` flushes the buffer; `essential` discards it. */
export function setConsent(next: Exclude<ConsentState, "unknown">): void {
  memConsent = next; // applies for this page view even if storage is blocked
  try {
    window.localStorage.setItem(CONSENT_KEY, next);
  } catch {
    /* storage blocked — the in-memory choice above still applies */
  }
  if (next === "analytics") {
    const queued = buffer;
    buffer = [];
    for (const e of queued) send(e, attribution);
  } else {
    buffer = [];
  }
}

export function getConsent(): ConsentState {
  return readConsent();
}
