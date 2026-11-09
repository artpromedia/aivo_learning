/**
 * Mobile client for the first-party product-analytics funnel.
 *
 * DESIGN CONSTRAINTS (all load-bearing):
 *  - NEVER blocks or breaks product use: every entry point is synchronous
 *    enqueue + fire-and-forget flush; every failure path is swallow-and-requeue
 *    (bounded) or swallow-and-drop — no throw ever escapes.
 *  - BOUNDED everywhere: queue ≤ MAX_QUEUE (drop-OLDEST — recent funnel
 *    signal beats stale), batch ≤ the shared cap, offline persistence expires
 *    after OFFLINE_TTL_MS.
 *  - PRIVACY BY CONSTRUCTION: events go through the SHARED closed-vocabulary
 *    contract (@/lib/product-analytics). The subject is a random session id
 *    (SecureStore-persisted per activation); no URL, token, name, or free
 *    text can be represented. Identity linkage happens server-side only.
 *  - DEDUP: each event carries a client idempotency key; the server's unique
 *    index makes retried batches exactly-once.
 *
 * The pure queue/batch core lives in productAnalyticsCore.ts (node-testable);
 * this module binds it to fetch + SecureStore + the app config.
 */
import * as SecureStore from "expo-secure-store";
import { apiUrl, authHeaders } from "@/lib/api/wire/base";
import {
  PRODUCT_ANALYTICS_SCHEMA_VERSION,
  type FunnelEventName,
} from "@/lib/product-analytics";
import { createAnalyticsCore, type AnalyticsCore, type QueuedEvent } from "./productAnalyticsCore.ts";

const SESSION_KEY = "aivo.analytics.session";
const QUEUE_KEY = "aivo.analytics.queue";
/** Offline retention: short + bounded, per policy. */
const OFFLINE_TTL_MS = 72 * 3600_000;

function randomId(len = 24): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-";
  let out = "";
  for (let i = 0; i < len; i++) out += alphabet[Math.floor(Math.random() * alphabet.length)];
  return out;
}

let core: AnalyticsCore | null = null;
let sessionId: string | null = null;
let flushTimer: ReturnType<typeof setInterval> | null = null;

interface InitArgs {
  platform: "ios" | "android" | "web";
  appVersion: string;
  buildNumber: string;
  locale: string;
}
let cfg: InitArgs | null = null;

async function loadSessionId(): Promise<string> {
  if (sessionId) return sessionId;
  try {
    const stored = await SecureStore.getItemAsync(SESSION_KEY);
    if (stored && /^[A-Za-z0-9_-]{16,64}$/.test(stored)) {
      sessionId = stored;
      return stored;
    }
  } catch {
    /* storage unavailable — mint per-process */
  }
  const minted = randomId();
  sessionId = minted;
  try {
    await SecureStore.setItemAsync(SESSION_KEY, minted);
  } catch {
    /* per-process id is still a valid anonymous subject */
  }
  return minted;
}

async function persistQueue(): Promise<void> {
  if (!core) return;
  try {
    await SecureStore.setItemAsync(QUEUE_KEY, JSON.stringify(core.snapshot()));
  } catch {
    /* best effort — a lost queue is lost telemetry, never lost product */
  }
}

async function restoreQueue(): Promise<void> {
  if (!core) return;
  try {
    const raw = await SecureStore.getItemAsync(QUEUE_KEY);
    if (!raw) return;
    const events = JSON.parse(raw) as QueuedEvent[];
    const cutoff = Date.now() - OFFLINE_TTL_MS;
    for (const e of Array.isArray(events) ? events : []) {
      // Bounded offline retention: stale rows are dropped, not shipped.
      if (Date.parse(e.at) >= cutoff) core.enqueue(e);
    }
  } catch {
    /* corrupt store → start clean */
  }
}

async function send(events: QueuedEvent[]): Promise<boolean> {
  if (!cfg) return false;
  const sid = await loadSessionId();
  try {
    // Same base URL + header provider as every other BFF call. When a session
    // exists the Bearer header lets the SERVER attach the adult linkage —
    // identity never rides in the payload.
    const res = await fetch(apiUrl("/api/product-analytics"), {
      method: "POST",
      headers: { "content-type": "application/json", ...authHeaders() },
      body: JSON.stringify({
        schemaVersion: PRODUCT_ANALYTICS_SCHEMA_VERSION,
        sessionId: sid,
        platform: cfg.platform,
        appVersion: cfg.appVersion,
        buildNumber: cfg.buildNumber,
        locale: cfg.locale,
        events,
      }),
    });
    // 2xx = delivered. 4xx = the batch is structurally refused and a retry
    // can never succeed — DROP it (requeueing a poisoned batch would wedge
    // the queue forever). 5xx/429 = requeue for a later flush.
    if (res.ok) return true;
    return res.status >= 400 && res.status < 500;
  } catch {
    return false; // network — requeue
  }
}

/** Initialize + start the flush cadence. Idempotent; never throws. */
export function initProductAnalytics(args: InitArgs): void {
  try {
    cfg = args;
    if (!core) core = createAnalyticsCore();
    void restoreQueue();
    if (!flushTimer) {
      flushTimer = setInterval(() => {
        void flushProductAnalytics();
      }, 10_000);
    }
  } catch {
    /* analytics must never break startup */
  }
}

/**
 * Update the locale the analytics batches carry (the field `initProductAnalytics`
 * seeded from the SecureStore cache at cold start). Called whenever the active
 * locale decision changes mid-session — a language switch, an account
 * hydration, an org-policy overlay — so batches after the change carry the
 * locale the user is actually reading. No-op before init; never throws.
 */
export function setAnalyticsLocale(locale: string): void {
  try {
    if (cfg && typeof locale === "string" && locale) cfg = { ...cfg, locale };
  } catch {
    /* analytics must never break the product */
  }
}

/** Enqueue one funnel event. Synchronous, bounded, never throws. */
export function trackFunnelEvent(
  name: FunnelEventName,
  props: Record<string, string | number> = {},
): void {
  try {
    if (!core) core = createAnalyticsCore();
    core.enqueue({
      name,
      at: new Date().toISOString(),
      idempotencyKey: randomId(32),
      props,
    });
    void persistQueue();
  } catch {
    /* swallow — see design constraints */
  }
}

/** Flush pending events (batched). Fire-and-forget safe; never throws. */
export async function flushProductAnalytics(): Promise<void> {
  try {
    if (!core || !cfg) return;
    const batch = core.takeBatch();
    if (batch.length === 0) return;
    const delivered = await send(batch);
    if (delivered) core.confirm(batch);
    else core.requeue(batch);
    await persistQueue();
  } catch {
    /* swallow */
  }
}

/**
 * Server-assigned experiment variant for the CURRENT anonymous activation
 * session (adult-facing copy/layout only — never learner surfaces).
 * Kill-switch semantics are the server's: an unknown or deactivated
 * experiment answers { variant: "control", active: false }, and the caller
 * must render the default and emit NO exposure event for it. Every failure
 * path degrades to exactly that same answer — an experiment can slow
 * nothing down and break nothing.
 */
export async function getExperimentVariant(
  experiment: string,
): Promise<{ variant: string; active: boolean }> {
  const CONTROL = { variant: "control", active: false };
  try {
    if (!cfg) return CONTROL;
    const sid = await loadSessionId();
    const res = await fetch(apiUrl("/api/product-analytics/experiment"), {
      method: "POST",
      headers: { "content-type": "application/json", ...authHeaders() },
      body: JSON.stringify({ sessionId: sid, experiment }),
    });
    if (!res.ok) return CONTROL;
    const body = (await res.json()) as { data?: { variant?: unknown; active?: unknown } };
    const variant = body?.data?.variant;
    const active = body?.data?.active;
    if (typeof variant !== "string" || typeof active !== "boolean") return CONTROL;
    return { variant, active };
  } catch {
    return CONTROL;
  }
}

const ACTIVATED_AT_KEY = "aivo.analytics.activatedAt";
const RETURN_MARK_PREFIX = "aivo.analytics.return.";

/** Record the activation-complete timestamp (idempotent — first one wins). */
export async function recordActivationCompleted(): Promise<void> {
  try {
    const existing = await SecureStore.getItemAsync(ACTIVATED_AT_KEY);
    if (!existing) await SecureStore.setItemAsync(ACTIVATED_AT_KEY, new Date().toISOString());
  } catch {
    /* best effort */
  }
}

/**
 * Emit day-1/7/30 return events, once each, based on the locally recorded
 * activation timestamp. Windows are [N, N+1) days for d1/d7 and [30, ∞) for
 * d30 — a return on day 9 counts for nothing rather than back-filling day 7
 * (an unreturned window is the honest signal).
 */
export async function emitReturnMarks(now = new Date()): Promise<void> {
  try {
    const raw = await SecureStore.getItemAsync(ACTIVATED_AT_KEY);
    if (!raw) return;
    const days = (now.getTime() - Date.parse(raw)) / 86_400_000;
    const marks: Array<[string, FunnelEventName, boolean]> = [
      ["d1", "day_1_return", days >= 1 && days < 2],
      ["d7", "day_7_return", days >= 7 && days < 8],
      ["d30", "day_30_return", days >= 30],
    ];
    for (const [mark, event, inWindow] of marks) {
      if (!inWindow) continue;
      const key = `${RETURN_MARK_PREFIX}${mark}`;
      const sent = await SecureStore.getItemAsync(key).catch(() => null);
      if (sent) continue;
      trackFunnelEvent(event);
      await SecureStore.setItemAsync(key, now.toISOString()).catch(() => undefined);
    }
  } catch {
    /* best effort */
  }
}

/** Test/reset hook. */
export function _resetProductAnalytics(): void {
  core = null;
  cfg = null;
  sessionId = null;
  if (flushTimer) {
    clearInterval(flushTimer);
    flushTimer = null;
  }
}
