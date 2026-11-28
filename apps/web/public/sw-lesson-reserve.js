/**
 * Stores verified lesson reserves and the two documents needed to open them
 * offline. Cache Storage keeps both the active learner and envelope claims
 * across worker restarts.
 */
const CACHE_NAME = "aivo-lesson-reserve-v2";
const ASSET_CACHE_NAME = "aivo-studio-shell-assets-v1";
const DEFAULT_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const SYNTHETIC_PREFIX = "/__aivo_reserve__/";
const ORIGIN = self.location.origin;
const ACTIVE_LEARNER = new URL("/__aivo_reserve_meta__/active", ORIGIN).href;
const SHELL_PREFIX = "/__aivo_reserve_shell__/";
const RESERVE_STUDIO_PATH = "/learner/studio/offline-reserve";
const identifier = /^[\w-]{1,200}$/;

function hasPassingGateReceipts(envelope) {
  const receipts = envelope?.gateReceipts;
  if (!receipts || receipts.allPassed !== true) return false;
  return ["readability", "grounding", "safety", "accommodations", "disclosure"].every(
    key => receipts[key] === undefined || receipts[key]?.passed === true,
  );
}

function isExpiredIso(value, now = Date.now()) {
  const expiry = Date.parse(value);
  return !Number.isFinite(expiry) || expiry <= now;
}

function learnerEnvelopePrefix(learnerId) {
  return SYNTHETIC_PREFIX + encodeURIComponent(learnerId) + "/";
}

function envelopeUrl(learnerId, envelopeId) {
  return new URL(learnerEnvelopePrefix(learnerId) + encodeURIComponent(envelopeId), ORIGIN).href;
}

function shellUrl(learnerId, basePath, pathname) {
  const kind = pathname.endsWith(RESERVE_STUDIO_PATH) ? "studio" : "today";
  return new URL(SHELL_PREFIX + encodeURIComponent(learnerId) + "/" + encodeURIComponent(basePath) + "/" + kind, ORIGIN).href;
}

function learnerPath(pathname) {
  return /^(?<locale>\/[a-z]{2}(?:-[A-Za-z]{2,8})?)?(?<path>\/learner(?:\/studio(?:\/[^/]+)?)?)$/.exec(pathname)?.groups;
}

async function activeLearner(cache) {
  const response = await cache.match(ACTIVE_LEARNER);
  const active = await response?.json();
  return active && !isExpiredIso(active.expiresAt) ? active : null;
}

function sameLearner(active, { learnerId, tenantId }) {
  return active?.learnerId === learnerId && (tenantId == null || active.tenantId === tenantId);
}

// Reserve opens and fills are serialized so two simultaneous opens cannot
// claim the same lesson, or race a purge and put the learner's data back.
let pending = Promise.resolve();
let sessionGeneration = 0;
function update(run) {
  const result = pending.then(run);
  pending = result.catch(() => undefined);
  return result;
}

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((names) => Promise.all(
    names.filter(name => name.startsWith("aivo-lesson-reserve-") && name !== CACHE_NAME)
      .map(name => caches.delete(name)),
  )).then(() => self.clients.claim()));
});

async function cacheReserveEnvelopes({ learnerId, tenantId, envelopes, ttlMs }) {
  const cache = await caches.open(CACHE_NAME);
  const active = await activeLearner(cache);
  if (!sameLearner(active, { learnerId, tenantId })) return { ok: false, cachedCount: 0 };

  const now = Date.now();
  const maxExpiry = now + (Number.isFinite(ttlMs) && ttlMs > 0 ? Math.min(ttlMs, DEFAULT_TTL_MS) : DEFAULT_TTL_MS);
  let cachedCount = 0;
  for (const env of Array.isArray(envelopes) ? envelopes : []) {
    if (env?.learnerId !== learnerId || env.tenantId !== active.tenantId ||
        typeof env.envelopeId !== "string" || !env.envelopeId.trim() || env.envelopeId.length > 160 ||
        !hasPassingGateReceipts(env)) continue;
    const effectiveExpiry = Math.min(Date.parse(env.expiresAt), maxExpiry);
    if (!Number.isFinite(effectiveExpiry) || effectiveExpiry <= now) continue;

    const key = envelopeUrl(learnerId, env.envelopeId);
    const previous = await cache.match(key);
    // The server can offer the same ID again until responses sync. Preserve its
    // original claim on refresh, even when an answer has yet to be recorded.
    if (previous?.headers.has("X-Aivo-Reserve-Claim-Id")) continue;
    const expiresAt = new Date(effectiveExpiry).toISOString();
    await cache.put(key, new Response(JSON.stringify({ ...env, expiresAt }), {
      headers: {
        "Content-Type": "application/json",
        "X-Aivo-Reserve-Expires-At": expiresAt,
        "X-Aivo-Reserve-Learner-Id": learnerId,
        "X-Aivo-Reserve-Source": "service-worker-cache",
      },
    }));
    cachedCount += 1;
  }
  return { ok: true, cachedCount };
}

async function getCachedReserveEnvelope({ learnerId, tenantId, tutorSlug, expectedContextDigest, claimId }) {
  const cache = await caches.open(CACHE_NAME);
  const active = await activeLearner(cache);
  if (!sameLearner(active, { learnerId, tenantId })) return { ok: false, envelope: null };

  let next;
  for (const key of await cache.keys()) {
    if (!new URL(key.url).pathname.startsWith(learnerEnvelopePrefix(learnerId))) continue;
    const res = await cache.match(key);
    if (!res) continue;
    const claimed = res.headers.get("X-Aivo-Reserve-Claim-Id");
    if (isExpiredIso(res.headers.get("X-Aivo-Reserve-Expires-At"))) {
      await cache.delete(key);
      continue;
    }
    if (claimed && claimed !== claimId) continue;

    try {
      const envelope = await res.json();
      if (envelope.learnerId !== learnerId || envelope.tenantId !== active.tenantId ||
          isExpiredIso(envelope.expiresAt) || !hasPassingGateReceipts(envelope)) {
        await cache.delete(key);
        continue;
      }
      if ((tutorSlug && envelope.tutorSlug !== tutorSlug) ||
          (expectedContextDigest != null && envelope.learnerContextDigest !== expectedContextDigest)) continue;
      // A retry of this open returns its first claim, even if earlier entries
      // were filled while the worker response was in flight.
      if (claimed === claimId && claimed) return { ok: true, envelope };
      next ??= { envelope, key, headers: res.headers };
      if (!claimId) break;
    } catch {
      await cache.delete(key);
    }
  }
  if (!next) return { ok: false, envelope: null };
  if (claimId) {
    const headers = new Headers(next.headers);
    headers.set("X-Aivo-Reserve-Claim-Id", claimId);
    await cache.put(next.key, new Response(JSON.stringify(next.envelope), { headers }));
  }
  return { ok: true, envelope: next.envelope };
}

async function purgeLearnerReserve(learnerId) {
  const cache = await caches.open(CACHE_NAME);
  const response = await cache.match(ACTIVE_LEARNER);
  const active = await response?.json();
  if (learnerId && active?.learnerId !== learnerId) return { ok: true, purgedCount: 0 };
  const purgedCount = (await cache.keys()).length;
  await caches.delete(CACHE_NAME);
  return { ok: true, purgedCount };
}

async function warmLearnerShell({ learnerId, tenantId, basePath }, generation) {
  if (!identifier.test(learnerId ?? "") || !identifier.test(tenantId ?? "") ||
      typeof basePath !== "string" || !learnerPath(basePath) || !basePath.endsWith("/learner")) {
    return { ok: false };
  }

  const paths = [basePath, basePath + "/studio/offline-reserve"];
  const documents = await Promise.all(paths.map(async (path) => {
    const response = await fetch(new URL(path, ORIGIN), { credentials: "same-origin", cache: "no-store", redirect: "error" });
    if (!response.ok || !response.headers.get("Content-Type")?.includes("text/html")) return null;
    const html = await response.clone().text();
    // A signed-out/default shell can return HTML too. Only an authenticated
    // LearnerAppShell rendered for this identity may become an offline document.
    if (!html.includes(`data-offline-learner-scope="${tenantId}:${learnerId}"`)) return null;
    return { path, response, html };
  }));
  if (documents.some(doc => doc === null)) return { ok: false };

  // Preload the hashed chunks/styles referenced by both documents. Their
  // same-origin static paths carry no learner content.
  const assets = new Set();
  for (const { html } of documents) {
    for (const [, path] of html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+)"/g)) {
      const url = new URL(path, ORIGIN);
      if (url.origin === ORIGIN && url.pathname.startsWith("/_next/static/")) assets.add(url.href);
    }
  }
  const assetCache = await caches.open(ASSET_CACHE_NAME);
  await Promise.all([...assets].map(async (url) => {
    if (await assetCache.match(url)) return;
    const response = await fetch(url, { credentials: "omit", redirect: "error" });
    if (!response.ok) throw new Error("Offline shell asset unavailable");
    await assetCache.put(url, response);
  }));

  if (generation !== sessionGeneration) return { ok: false };
  let cache = await caches.open(CACHE_NAME);
  const active = await activeLearner(cache);
  if (!sameLearner(active, { learnerId, tenantId })) {
    await caches.delete(CACHE_NAME);
    cache = await caches.open(CACHE_NAME);
  }
  for (const { path, response } of documents) {
    await cache.put(shellUrl(learnerId, basePath, path), response);
  }
  await cache.put(ACTIVE_LEARNER, new Response(JSON.stringify({
    learnerId,
    tenantId,
    expiresAt: new Date(Date.now() + DEFAULT_TTL_MS).toISOString(),
  }), { headers: { "X-Aivo-Reserve-Learner-Id": learnerId } }));
  return { ok: true };
}

self.addEventListener("message", (event) => {
  const data = event.data || {};
  const reply = (body) => event.ports?.[0]?.postMessage(body);
  let run;
  switch (data.type) {
    case "WARM_LEARNER_RESERVE_SHELL": {
      if (!event.source?.url) return;
      const source = new URL(event.source.url);
      if (source.origin !== ORIGIN || !/^\/(?:[a-z]{2}(?:-[A-Za-z]{2,8})?\/)?learner(?:\/|$)/.test(source.pathname) ||
          /\/learner\/(?:exit|pin)(?:\/|$)/.test(source.pathname)) return;
      const generation = sessionGeneration;
      run = () => warmLearnerShell(data, generation);
      break;
    }
    case "CACHE_RESERVE_ENVELOPES":
      run = () => cacheReserveEnvelopes(data);
      break;
    case "GET_CACHED_RESERVE_ENVELOPE":
      if (data.claimId && !identifier.test(data.claimId)) return;
      run = () => getCachedReserveEnvelope(data);
      break;
    case "PURGE_LEARNER_RESERVE":
      sessionGeneration += 1;
      run = () => purgeLearnerReserve(data.learnerId);
      break;
    default:
      return;
  }
  event.waitUntil(update(run).then(reply, () => reply({ ok: false })));
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (!request) return;
  const url = new URL(request.url);
  if (url.origin !== ORIGIN) return;

  // Invalidate device access on sign-out and learner handoff. A new signed-in
  // learner will warm their own shell and reserve after the handoff succeeds.
  if (/^\/(?:[a-z]{2}(?:-[A-Za-z]{2,8})?\/)?(?:signout|signin|learner\/(?:exit|pin))(?:\/|$)/.test(url.pathname)) {
    if (request.mode === "navigate" || (request.headers.get("RSC") === "1" &&
        !request.headers.has("Next-Router-Prefetch") &&
        !request.headers.has("Next-Router-Segment-Prefetch"))) {
      sessionGeneration += 1;
      event.waitUntil(update(() => purgeLearnerReserve()).catch(() => undefined));
    }
    return;
  }

  if (request.method !== "GET") return;
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith((async () => {
      const cache = await caches.open(ASSET_CACHE_NAME);
      const saved = await cache.match(request);
      if (saved) return saved;
      const response = await fetch(request);
      // Pick up additional lazy chunks as learners use the online routes.
      if (response.ok && !response.redirected && !url.search && /\.(js|css|woff2)$/.test(url.pathname)) {
        const sessionCache = await caches.open(CACHE_NAME);
        if (await activeLearner(sessionCache)) await cache.put(request, response.clone()).catch(() => undefined);
      }
      return response;
    })());
    return;
  }

  const match = learnerPath(url.pathname);
  if (!match || request.mode !== "navigate") return;
  event.respondWith((async () => {
    try {
      return await fetch(request);
    } catch (error) {
      const cache = await caches.open(CACHE_NAME);
      const active = await activeLearner(cache);
      if (active) {
        const basePath = (match.locale ?? "") + "/learner";
        const kindPath = match.path === "/learner" ? "/learner" : RESERVE_STUDIO_PATH;
        const shell = await cache.match(shellUrl(active.learnerId, basePath, kindPath));
        if (shell) return shell;
      }
      throw error;
    }
  })());
});
