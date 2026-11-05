/**
 * Which client request headers the BFF forwards to a service (red team
 * 4 Nov 2026, P1 #4).
 *
 * The proxy used to copy every client header except hop-by-hop ones, so a
 * browser could send `x-tenant-id`, `x-internal-service`, `x-service-token`,
 * `x-forwarded-for` or any `x-aivo-*` hint and the service would see it as
 * if the BFF had set it. Audit IPs, rate limits and some tenant resolution
 * trusted those headers. Now only this allowlist is copied; identity and
 * routing headers are set by the BFF itself after the copy.
 *
 * Cookies: only identity-svc reads one (`refreshToken`, for /api/auth/refresh),
 * so only that cookie is forwarded and only to identity. The web's own
 * `aivo_session` (which holds access tokens) never reaches a service.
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
  "user-agent",
  // Re-validated by the BFF below: dropped unless it verifies.
  "authorization",
]);

const IDENTITY_FORWARDED_COOKIES = new Set(["refreshToken"]);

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
