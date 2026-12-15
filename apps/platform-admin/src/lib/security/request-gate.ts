/**
 * Edge request gate for the platform admin console (red team 4 Nov 2026,
 * S5 and the SEC-1 same-origin item). Edge-safe, pure, no I/O.
 *
 * 1. Edge identity headers. `x-aivo-cf-access-email` (and anything else under
 *    `x-aivo-cf-`) is ONLY ever set by the middleware, from a verified
 *    Cloudflare Access assertion. Before this, a client could send the header
 *    while enforcement was off (or when the verified identity carried no
 *    email) and the learner-profile routes stored it in audit records as if
 *    Cloudflare had vouched for it. `stripEdgeIdentityHeaders` runs on every
 *    request, before any route can read them.
 *
 * 2. Same-origin gate for unsafe methods. The session cookie is
 *    SameSite=Strict, which keeps it off cross-SITE requests, but every host
 *    under the registrable domain (app., help., shop., district.) is the same
 *    SITE as the console, so a page on any of them can send the console a
 *    request with the cookie attached. A state-changing request must
 *    therefore come from the console's own origin:
 *      - `Origin` present: its host must be on the console's host allowlist
 *        (the same list the middleware validates `Host` against), over https
 *        (http only for a local development host). `Origin: null` is refused.
 *      - no `Origin` but `Sec-Fetch-Site` present: only `same-origin` and
 *        `none` pass.
 *      - neither header: the caller is not a browser (the deploy smoke's
 *        login gate, a script, an in-cluster probe). It passes; a browser
 *        cannot send a cross-origin unsafe request without `Origin`, and the
 *        route's own authentication still applies.
 */
import { isHostAllowed } from "@/lib/host";

export const EDGE_IDENTITY_HEADER_PREFIX = "x-aivo-cf-";
export const CF_ACCESS_EMAIL_HEADER = "x-aivo-cf-access-email";
/** Internal request pathname header stamped by middleware (always overwrites client input). */
export const PLATFORM_PATHNAME_HEADER = "x-aivo-platform-pathname";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const LOCAL_DEV_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** A copy of the request headers with every client-sent edge identity header removed. */
export function stripEdgeIdentityHeaders(incoming: Headers): Headers {
  const out = new Headers(incoming);
  for (const name of [...out.keys()]) {
    if (name.toLowerCase().startsWith(EDGE_IDENTITY_HEADER_PREFIX)) out.delete(name);
  }
  return out;
}

export type SameOriginVerdict =
  | { ok: true }
  | { ok: false; reason: "origin_mismatch" | "origin_null" | "cross_site_fetch" };

/** `allowedHosts` is the console's host allowlist (PLATFORM_ADMIN_ALLOWED_HOSTS). */
export function sameOriginVerdict(
  method: string,
  headers: Pick<Headers, "get">,
  allowedHosts: readonly string[],
): SameOriginVerdict {
  if (SAFE_METHODS.has(method.toUpperCase())) return { ok: true };
  const origin = headers.get("origin");
  if (origin !== null) {
    const trimmed = origin.trim();
    if (trimmed.toLowerCase() === "null") return { ok: false, reason: "origin_null" };
    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      return { ok: false, reason: "origin_mismatch" };
    }
    // An Origin is scheme://host[:port] and nothing else.
    if (parsed.origin === "null" || parsed.origin.toLowerCase() !== trimmed.toLowerCase()) {
      return { ok: false, reason: "origin_mismatch" };
    }
    const secure =
      parsed.protocol === "https:" || (parsed.protocol === "http:" && LOCAL_DEV_HOSTS.has(parsed.hostname));
    // Same matching rule as the middleware's Host validation.
    return secure && isHostAllowed(parsed.host, allowedHosts) ? { ok: true } : { ok: false, reason: "origin_mismatch" };
  }
  const site = headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (site && site !== "same-origin" && site !== "none") return { ok: false, reason: "cross_site_fetch" };
  return { ok: true };
}
