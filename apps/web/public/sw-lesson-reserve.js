/**
 * WS6.5 — Web Service Worker for the lookahead lesson reserve.
 *
 * Caches the learner's next reserve envelope(s) with an explicit TTL expiry
 * timestamp (`X-Aivo-Reserve-Expires-At`, default 7 days), serves a valid,
 * unexpired, gate-certified cached envelope when the network fails, and
 * supports `PURGE_LEARNER_RESERVE` on sign-out / account switch to respect
 * the minor device data policy.
 */

const CACHE_NAME = "aivo-lesson-reserve-v1";
const DEFAULT_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const SYNTHETIC_PREFIX = "/__aivo_reserve__/";

const RESERVE_API_PATTERNS = [
  "/api/bff/learning/api/learning/lesson-reserve",
  "/api/learning/lesson-reserve",
];

function isReserveApiUrl(urlString) {
  try {
    const url = new URL(urlString, self.location ? self.location.origin : "https://localhost");
    return RESERVE_API_PATTERNS.some((prefix) => url.pathname.startsWith(prefix));
  } catch {
    return false;
  }
}

function hasPassingGateReceipts(envelope) {
  const receipts = envelope && envelope.gateReceipts;
  if (!receipts || typeof receipts !== "object") return false;
  if (receipts.allPassed !== true) return false;
  const gates = ["readability", "grounding", "safety", "accommodations", "disclosure"];
  for (const key of gates) {
    if (receipts[key] !== undefined && (!receipts[key] || receipts[key].passed !== true)) {
      return false;
    }
  }
  return true;
}

function isExpiredIso(isoString, nowMs) {
  const ts = Date.parse(isoString);
  if (!Number.isFinite(ts)) return true;
  return ts <= nowMs;
}

function syntheticEnvelopeUrl(learnerId, envelopeId) {
  const origin = self.location ? self.location.origin : "https://localhost";
  return `${origin}${SYNTHETIC_PREFIX}${encodeURIComponent(String(learnerId))}/${encodeURIComponent(String(envelopeId))}`;
}

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((names) =>
      Promise.all(
        names
          .filter((name) => name.startsWith("aivo-lesson-reserve-") && name !== CACHE_NAME)
          .map((name) => caches.delete(name)),
      ),
    ).then(() => self.clients.claim()),
  );
});

async function cacheReserveEnvelopes(payload) {
  const learnerId = payload && payload.learnerId ? String(payload.learnerId) : "";
  const envelopes = Array.isArray(payload && payload.envelopes) ? payload.envelopes : [];
  const ttlMs = Number.isFinite(payload && payload.ttlMs) && payload.ttlMs > 0 ? payload.ttlMs : DEFAULT_TTL_MS;
  if (!learnerId) return { ok: false, cachedCount: 0 };

  const nowMs = Date.now();
  const maxExpMs = nowMs + ttlMs;
  const cache = await caches.open(CACHE_NAME);
  let cachedCount = 0;

  for (const env of envelopes) {
    if (!env || !env.envelopeId || !hasPassingGateReceipts(env)) continue;
    const rawExp = env.expiresAt ? Date.parse(env.expiresAt) : maxExpMs;
    const effectiveExp = Number.isFinite(rawExp) ? Math.min(rawExp, maxExpMs) : maxExpMs;
    if (effectiveExp <= nowMs) continue;

    const expiresAt = new Date(effectiveExp).toISOString();
    const stored = { ...env, expiresAt };
    const headers = new Headers({
      "Content-Type": "application/json",
      "X-Aivo-Reserve-Expires-At": expiresAt,
      "X-Aivo-Reserve-Learner-Id": learnerId,
      "X-Aivo-Reserve-Tutor-Slug": String(env.tutorSlug || ""),
      "X-Aivo-Reserve-Context-Digest": String(env.learnerContextDigest || ""),
      "X-Aivo-Reserve-Source": "service-worker-cache",
    });
    await cache.put(
      syntheticEnvelopeUrl(learnerId, env.envelopeId),
      new Response(JSON.stringify(stored), { status: 200, headers }),
    );
    cachedCount += 1;
  }

  return { ok: true, cachedCount };
}

async function getCachedReserveEnvelope(payload) {
  const learnerId = payload && payload.learnerId ? String(payload.learnerId) : "";
  const tutorSlug = payload && payload.tutorSlug ? String(payload.tutorSlug) : null;
  const expectedContextDigest =
    payload && payload.expectedContextDigest !== undefined ? payload.expectedContextDigest : undefined;
  if (!learnerId) return { ok: false, envelope: null };

  const nowMs = Date.now();
  const cache = await caches.open(CACHE_NAME);
  const requests = await cache.keys();
  const prefix = `${SYNTHETIC_PREFIX}${encodeURIComponent(learnerId)}/`;

  for (const req of requests) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith(prefix)) continue;
    const res = await cache.match(req);
    if (!res) continue;

    const expiresHeader = res.headers.get("X-Aivo-Reserve-Expires-At");
    if (!expiresHeader || isExpiredIso(expiresHeader, nowMs)) {
      await cache.delete(req);
      continue;
    }
    if (tutorSlug && res.headers.get("X-Aivo-Reserve-Tutor-Slug") !== tutorSlug) continue;

    try {
      const env = await res.json();
      if (!env || isExpiredIso(env.expiresAt, nowMs) || !hasPassingGateReceipts(env)) {
        await cache.delete(req);
        continue;
      }
      if (
        expectedContextDigest !== undefined &&
        expectedContextDigest !== null &&
        env.learnerContextDigest !== expectedContextDigest
      ) {
        continue;
      }
      return { ok: true, envelope: env };
    } catch {
      await cache.delete(req);
    }
  }
  return { ok: false, envelope: null };
}

async function purgeLearnerReserve(learnerId) {
  const cache = await caches.open(CACHE_NAME);
  const requests = await cache.keys();
  let purgedCount = 0;

  if (!learnerId) {
    for (const req of requests) {
      await cache.delete(req);
      purgedCount += 1;
    }
    await caches.delete(CACHE_NAME);
    return { ok: true, purgedCount };
  }

  const targetLearner = String(learnerId);
  const prefix = `${SYNTHETIC_PREFIX}${encodeURIComponent(targetLearner)}/`;
  for (const req of requests) {
    const url = new URL(req.url);
    const res = await cache.match(req);
    const headerLearner = res ? res.headers.get("X-Aivo-Reserve-Learner-Id") : null;
    if (url.pathname.startsWith(prefix) || headerLearner === targetLearner) {
      await cache.delete(req);
      purgedCount += 1;
    }
  }
  return { ok: true, purgedCount };
}

self.addEventListener("message", (event) => {
  const data = event.data || {};
  const reply = (body) => {
    if (event.ports && event.ports[0]) {
      event.ports[0].postMessage(body);
    }
  };

  if (data.type === "CACHE_RESERVE_ENVELOPES") {
    event.waitUntil(cacheReserveEnvelopes(data).then(reply));
    return;
  }
  if (data.type === "GET_CACHED_RESERVE_ENVELOPE") {
    event.waitUntil(getCachedReserveEnvelope(data).then(reply));
    return;
  }
  if (data.type === "PURGE_LEARNER_RESERVE") {
    event.waitUntil(purgeLearnerReserve(data.learnerId).then(reply));
  }
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (!request || request.method !== "GET" || !isReserveApiUrl(request.url)) return;

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const networkResponse = await fetch(request);
        if (networkResponse && networkResponse.ok) {
          const clone = networkResponse.clone();
          try {
            const body = await clone.json();
            const nowMs = Date.now();
            const expiresAt =
              body && typeof body.expiresAt === "string" && !isExpiredIso(body.expiresAt, nowMs)
                ? body.expiresAt
                : new Date(nowMs + DEFAULT_TTL_MS).toISOString();
            const headers = new Headers(networkResponse.headers);
            headers.set("X-Aivo-Reserve-Expires-At", expiresAt);
            if (body && body.learnerId) {
              headers.set("X-Aivo-Reserve-Learner-Id", String(body.learnerId));
            }
            await cache.put(
              request,
              new Response(JSON.stringify(body), { status: 200, headers }),
            );
          } catch {
            /* non-JSON response: do not cache */
          }
          return networkResponse;
        }
        throw new Error(`HTTP ${networkResponse ? networkResponse.status : "error"}`);
      } catch {
        const cached = await cache.match(request);
        if (cached) {
          const nowMs = Date.now();
          const exp = cached.headers.get("X-Aivo-Reserve-Expires-At");
          if (!exp || isExpiredIso(exp, nowMs)) {
            await cache.delete(request);
          } else {
            try {
              const payload = await cached.clone().json();
              const valid =
                (payload && hasPassingGateReceipts(payload)) ||
                (payload && Array.isArray(payload.envelopes) && payload.envelopes.every(hasPassingGateReceipts));
              if (valid) {
                const headers = new Headers(cached.headers);
                headers.set("X-Aivo-Reserve-Source", "service-worker-cache");
                return new Response(JSON.stringify(payload), { status: 200, headers });
              }
            } catch {
              await cache.delete(request);
            }
          }
        }
        return new Response(JSON.stringify({ error: "reserve_offline_unavailable" }), {
          status: 503,
          headers: { "Content-Type": "application/json" },
        });
      }
    })(),
  );
});
