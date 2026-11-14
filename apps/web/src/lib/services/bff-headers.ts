/**
 * Which client request headers the BFF forwards to a service (red team
 * 4 Nov 2026, P1 #4).
 *
 * The proxy used to copy every client header except hop-by-hop ones, so a
 * browser could send `x-tenant-id`, `x-internal-service`, `x-service-token`,
 * `x-internal-key`, `x-forwarded-*`, `x-actor-*` or any `x-aivo-*` identity
 * hint and the service saw it as if the BFF had set it. Audit IPs, rate limits
 * and service-principal tenant resolution read those headers. Now only this
 * allowlist is copied; identity, authorization and the client IP are set by
 * the BFF itself after the copy, and the fixture token is forwarded only for
 * a fixture route the BFF's own fixture gate admitted.
 *
 * Cookies: only identity-svc reads one through the BFF (`refreshToken`, for
 * /api/auth/refresh and sign-out), so only that cookie is forwarded and only
 * to identity. The web's own `aivo_session` (which holds access tokens) and
 * anything else in the jar (an `access_token` cookie would otherwise be read
 * as a bearer by @aivo/enterprise-core) never reach a service.
 *
 * Every entry was checked against a header a first-party client sends through
 * /api/bff and a service reads (grep of apps/web/src, apps/mobile/src and
 * services/*\/src): conditional requests (if-match on versioned writes),
 * idempotency keys, step-up and support-reason headers, the mobile device id
 * for offline packages and the offline-queue marker, the native-client marker, the surface marker learning
 * evidence is attributed by, and request/correlation ids.
 */

/** Plain request headers a service may legitimately need from the client. */
export const BFF_FORWARDED_HEADERS: ReadonlySet<string> = new Set([
  "accept",
  "accept-language",
  "content-type",
  "content-language",
  "if-match",
  "if-none-match",
  "if-modified-since",
  "if-unmodified-since",
  "range",
  "idempotency-key",
  "x-idempotency-key",
  "x-request-id",
  "x-correlation-id",
  "x-step-up-token",
  "x-support-reason",
  "x-aivo-client",
  "x-aivo-device-id",
  "x-aivo-surface",
  // Mobile brain-correction outbox: marks an offline-queued write so family-svc
  // answers a re-authorization deny with 409 (dead-letter) instead of 403.
  "x-aivo-queued-at",
  "user-agent",
  "sec-ch-ua",
  "sec-ch-ua-mobile",
  "sec-ch-ua-platform",
  // Re-validated by the BFF after the copy: replaced or dropped, never trusted as sent.
  "authorization",
]);

const IDENTITY_FORWARDED_COOKIES: ReadonlySet<string> = new Set(["refreshToken"]);

function filterCookies(raw: string, allowed: ReadonlySet<string>): string | null {
  const kept = raw
    .split(";")
    .map((p) => p.trim())
    .filter((p) => {
      const eq = p.indexOf("=");
      return eq > 0 && allowed.has(p.slice(0, eq).trim());
    });
  return kept.length ? kept.join("; ") : null;
}

/** Build the upstream header set from the client's request headers. */
export function forwardedRequestHeaders(incoming: Headers, svc: string): Headers {
  const out = new Headers();
  incoming.forEach((value, name) => {
    const key = name.toLowerCase();
    if (BFF_FORWARDED_HEADERS.has(key)) out.set(key, value);
  });
  if (svc === "identity") {
    const cookie = incoming.get("cookie");
    const kept = cookie ? filterCookies(cookie, IDENTITY_FORWARDED_COOKIES) : null;
    if (kept) out.set("cookie", kept);
  }
  return out;
}
