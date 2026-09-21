/**
 * Marketing funnel analytics.
 *
 * Three rules, enforced at runtime by the shared schema and by review:
 *  1. No PII in any property. Every event is validated against the closed
 *     runtime schema in ./event-schema.ts (enums, bounded integers, catalogued
 *     attribution ids — no free text, no email, no learner name, no learner
 *     id). The `MarketingEvent` type callers see is DERIVED from that schema.
 *  2. Nothing is sent before the visitor opts in. Events raised earlier are
 *     buffered in memory and flushed on opt-in, or dropped on essential-only.
 *  3. Learner-level identifiers never leave the app host. Marketing sees
 *     campaign/partner attribution only, as catalogued opaque ids.
 *
 * Event list of record: ./event-schema.ts (`MARKETING_EVENTS`); operational
 * notes: docs/privacy/marketing-analytics-collector.md.
 */
import {
  type CampaignId,
  type CollectedMarketingEvent,
  type MarketingEvent,
  type PartnerId,
  MAX_VALUE_LEN,
  isRecognizedCampaign,
  isRecognizedPartner,
  validateMarketingEvent,
} from "./event-schema";

export type {
  AppDownloadSurface,
  AudiencePath,
  CollectedMarketingEvent,
  MarketingEvent,
  MarketingRouteId,
  PilotType,
  PlanSlug,
  ReturnCohort,
  SignupPlacement,
} from "./event-schema";

/** Catalogued attribution ids. Set from URL params through `setAttribution`, which drops anything unrecognised. */
export interface Attribution {
  campaign?: CampaignId;
  partner?: PartnerId;
}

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

let missingCollectorReported = false;

/**
 * Pre-normalise a string a caller handed us: strip any query/fragment (so a
 * route or attribution string can never carry query data, even if a caller
 * passed a raw location) and bound the length. The schema then decides
 * whether the remaining value is one of the enumerated facts.
 */
function normalizeString(value: string): string {
  return value.split(/[?#]/)[0].slice(0, MAX_VALUE_LEN);
}

/**
 * Build the wire payload and validate it against the SAME runtime schema the
 * collector enforces. Returns null to DROP the event: an event that the
 * server would reject is never put on the network.
 */
function toWirePayload(event: MarketingEvent, attribution: Attribution): CollectedMarketingEvent | null {
  const candidate: Record<string, unknown> = {};
  for (const [key, value] of Object.entries({ ...event, ...attribution, ts: Date.now() })) {
    if (value === undefined || value === null) continue;
    candidate[key] = typeof value === "string" ? normalizeString(value) : value;
  }
  const result = validateMarketingEvent(candidate);
  return result.ok ? result.event : null;
}

function send(event: MarketingEvent, attribution: Attribution): void {
  // Wire to the platform analytics client. Kept behind one function so the
  // no-PII and consent guarantees hold at a single choke point.
  const safe = toWirePayload(event, attribution);
  if (safe === null) {
    // A payload the shared schema rejects is dropped, never sent. Only the
    // constant outcome is reported — never the payload.
    if (process.env.NODE_ENV !== "production") {
      console.error("[marketing:analytics] dropped a payload that failed the shared event schema");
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

/**
 * Called once from the client shell with URL-derived attribution. Only
 * CATALOGUED ids are kept (after query/fragment stripping); anything else —
 * free text, a well-formed but unrecognised token, a non-string — is dropped
 * here, so it never reaches the buffer, the network or the server.
 */
export function setAttribution(next: { campaign?: unknown; partner?: unknown }): void {
  const campaign = typeof next.campaign === "string" ? normalizeString(next.campaign) : undefined;
  const partner = typeof next.partner === "string" ? normalizeString(next.partner) : undefined;
  attribution = {
    ...attribution,
    ...(isRecognizedCampaign(campaign) ? { campaign } : {}),
    ...(isRecognizedPartner(partner) ? { partner } : {}),
  };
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
