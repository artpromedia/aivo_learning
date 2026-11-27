/**
 * WS6.5 — Web client wrapper for the lookahead lesson reserve Service Worker
 * (`/sw-lesson-reserve.js`).
 *
 * Registers the service worker, caches the next reserve envelope(s) with an
 * explicit TTL expiry (default 7 days), retrieves valid unexpired cached
 * envelopes when offline, and sends `PURGE_LEARNER_RESERVE` on sign-out or
 * account switch (with direct Cache API fallback when no worker controller is
 * attached yet).
 */

export const RESERVE_SW_PATH = "/sw-lesson-reserve.js";
export const RESERVE_SW_CACHE_NAME = "aivo-lesson-reserve-v1";
export const DEFAULT_WEB_RESERVE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export interface WebReserveGateReceipts {
  readability?: { passed: boolean };
  grounding?: { passed: boolean };
  safety?: { passed: boolean };
  accommodations?: { passed: boolean };
  disclosure?: { passed: boolean };
  allPassed: boolean;
  [key: string]: unknown;
}

export interface WebReserveEnvelope {
  envelopeId: string;
  reserveItemId: string;
  tenantId: string;
  learnerId: string;
  tutorSlug: string;
  subject: string;
  objectiveId: string;
  deliveryLevel: string;
  gradeTarget: string;
  learnerContextDigest: string | null;
  title: string;
  steps: Array<Record<string, unknown>>;
  accommodationsApplied: string[];
  gateReceipts: WebReserveGateReceipts | null | undefined;
  createdAt: string;
  expiresAt: string;
}

export interface ServiceWorkerLike {
  postMessage(message: unknown, transfer?: Transferable[]): void;
}

export interface ServiceWorkerContainerLike {
  controller: ServiceWorkerLike | null;
  register(scriptURL: string, options?: { scope?: string }): Promise<{ active?: ServiceWorkerLike | null; installing?: ServiceWorkerLike | null; waiting?: ServiceWorkerLike | null }>;
  ready?: Promise<{ active?: ServiceWorkerLike | null }>;
}

/** Verify an envelope is unexpired, has passing gate receipts, and matches any expected context digest. */
export function isWebReserveEnvelopeValid(
  envelope: WebReserveEnvelope | null | undefined,
  opts: { nowMs?: number; expectedContextDigest?: string | null } = {},
): boolean {
  if (!envelope || !envelope.envelopeId) return false;
  const nowMs = opts.nowMs ?? Date.now();
  const expMs = Date.parse(envelope.expiresAt);
  if (!Number.isFinite(expMs) || expMs <= nowMs) return false;

  const receipts = envelope.gateReceipts;
  if (!receipts || typeof receipts !== "object" || receipts.allPassed !== true) return false;
  for (const key of ["readability", "grounding", "safety", "accommodations", "disclosure"] as const) {
    const check = receipts[key];
    if (check !== undefined && (!check || check.passed !== true)) return false;
  }

  if (
    opts.expectedContextDigest !== undefined &&
    opts.expectedContextDigest !== null &&
    envelope.learnerContextDigest !== opts.expectedContextDigest
  ) {
    return false;
  }
  return true;
}

function defaultServiceWorkerContainer(): ServiceWorkerContainerLike | null {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return null;
  return navigator.serviceWorker as unknown as ServiceWorkerContainerLike;
}

async function resolveWorkerTarget(
  sw?: ServiceWorkerLike | null,
  container: ServiceWorkerContainerLike | null = defaultServiceWorkerContainer(),
): Promise<ServiceWorkerLike | null> {
  if (sw) return sw;
  if (!container) return null;
  if (container.controller) return container.controller;
  if (container.ready) {
    try {
      const reg = await container.ready;
      if (reg?.active) return reg.active;
    } catch {
      return null;
    }
  }
  return null;
}

async function sendWorkerMessage<T>(
  worker: ServiceWorkerLike,
  payload: Record<string, unknown>,
  timeoutMs = 3_000,
): Promise<T | null> {
  if (typeof MessageChannel === "undefined") {
    worker.postMessage(payload);
    return null;
  }
  return new Promise<T | null>((resolve) => {
    const channel = new MessageChannel();
    const cleanup = () => {
      try {
        channel.port1.close();
      } catch {
        /* ignore */
      }
      try {
        channel.port2.close();
      } catch {
        /* ignore */
      }
    };
    const timer = setTimeout(() => {
      cleanup();
      resolve(null);
    }, timeoutMs);
    (timer as { unref?: () => void }).unref?.();
    channel.port1.onmessage = (event) => {
      clearTimeout(timer);
      cleanup();
      resolve((event.data ?? null) as T | null);
    };
    try {
      worker.postMessage(payload, [channel.port2]);
    } catch {
      clearTimeout(timer);
      cleanup();
      resolve(null);
    }
  });
}

/** Register `/sw-lesson-reserve.js` when running in a browser with Service Worker support. */
export async function registerLessonReserveServiceWorker(
  container: ServiceWorkerContainerLike | null = defaultServiceWorkerContainer(),
): Promise<boolean> {
  if (!container || typeof container.register !== "function") return false;
  try {
    await container.register(RESERVE_SW_PATH, { scope: "/" });
    return true;
  } catch {
    return false;
  }
}

/**
 * Ask the reserve service worker to cache the learner's next valid reserve
 * envelopes with an explicit TTL expiry timestamp (default 7 days).
 */
export async function cacheReserveEnvelopesInWorker(
  input: {
    learnerId: string;
    envelopes: WebReserveEnvelope[];
    ttlMs?: number;
    nowMs?: number;
  },
  worker?: ServiceWorkerLike | null,
): Promise<{ ok: boolean; cachedCount: number }> {
  const nowMs = input.nowMs ?? Date.now();
  const ttlMs = input.ttlMs ?? DEFAULT_WEB_RESERVE_TTL_MS;
  const maxExpIso = new Date(nowMs + ttlMs).toISOString();
  const validEnvelopes = input.envelopes
    .map((env) => ({
      ...env,
      expiresAt: env.expiresAt && Number.isFinite(Date.parse(env.expiresAt))
        ? new Date(Math.min(Date.parse(env.expiresAt), nowMs + ttlMs)).toISOString()
        : maxExpIso,
    }))
    .filter((env) => isWebReserveEnvelopeValid(env, { nowMs }));

  const target = await resolveWorkerTarget(worker);
  if (!target) return { ok: false, cachedCount: 0 };

  const res = await sendWorkerMessage<{ ok?: boolean; cachedCount?: number }>(target, {
    type: "CACHE_RESERVE_ENVELOPES",
    learnerId: input.learnerId,
    envelopes: validEnvelopes,
    ttlMs,
  });
  return { ok: Boolean(res?.ok), cachedCount: Number(res?.cachedCount ?? 0) };
}

/**
 * Retrieve the next valid, unexpired cached reserve envelope from the service
 * worker when the network or backend is unavailable.
 */
export async function getCachedReserveEnvelopeFromWorker(
  input: {
    learnerId: string;
    tutorSlug?: string;
    expectedContextDigest?: string | null;
    nowMs?: number;
  },
  worker?: ServiceWorkerLike | null,
): Promise<WebReserveEnvelope | null> {
  const target = await resolveWorkerTarget(worker);
  if (!target) return null;
  const res = await sendWorkerMessage<{ ok?: boolean; envelope?: WebReserveEnvelope | null }>(target, {
    type: "GET_CACHED_RESERVE_ENVELOPE",
    learnerId: input.learnerId,
    tutorSlug: input.tutorSlug,
    expectedContextDigest: input.expectedContextDigest,
  });
  const env = res?.envelope ?? null;
  return isWebReserveEnvelopeValid(env, {
    nowMs: input.nowMs,
    expectedContextDigest: input.expectedContextDigest,
  })
    ? env
    : null;
}

/**
 * Purge cached reserve envelopes for a learner (or all learners when omitted)
 * via `PURGE_LEARNER_RESERVE` on sign-out or account switch, with a direct
 * Cache API fallback so sign-out never leaves minor data cached on disk.
 */
export async function purgeLearnerReserveInWorker(
  learnerId?: string,
  worker?: ServiceWorkerLike | null,
): Promise<{ ok: boolean; purgedCount: number }> {
  const target = await resolveWorkerTarget(worker);
  if (target) {
    const res = await sendWorkerMessage<{ ok?: boolean; purgedCount?: number }>(target, {
      type: "PURGE_LEARNER_RESERVE",
      ...(learnerId ? { learnerId } : {}),
    });
    if (res?.ok) return { ok: true, purgedCount: Number(res.purgedCount ?? 0) };
  }

  // Fallback: directly clear Cache Storage if available in the window context.
  if (typeof caches !== "undefined") {
    try {
      if (!learnerId) {
        const deleted = await caches.delete(RESERVE_SW_CACHE_NAME);
        return { ok: true, purgedCount: deleted ? 1 : 0 };
      }
      const cache = await caches.open(RESERVE_SW_CACHE_NAME);
      const keys = await cache.keys();
      const prefix = `/__aivo_reserve__/${encodeURIComponent(learnerId)}/`;
      let purgedCount = 0;
      for (const req of keys) {
        const url = new URL(req.url);
        const match = await cache.match(req);
        if (url.pathname.startsWith(prefix) || match?.headers.get("X-Aivo-Reserve-Learner-Id") === learnerId) {
          await cache.delete(req);
          purgedCount += 1;
        }
      }
      return { ok: true, purgedCount };
    } catch {
      return { ok: false, purgedCount: 0 };
    }
  }
  return { ok: false, purgedCount: 0 };
}
