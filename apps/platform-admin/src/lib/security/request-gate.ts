/**
 * Edge request gate for the platform admin console (red team 4 Nov 2026,
 * S5 and the SEC-1 CSRF item). Edge-safe.
 *
 * Edge identity headers: `x-aivo-cf-access-email` (and anything else under
 * `x-aivo-cf-`) is ONLY ever set by the middleware from a verified
 * Cloudflare Access assertion. Before this, a client could send it while
 * enforcement was off and audit records stored it as if Cloudflare had
 * vouched for it. `stripEdgeIdentityHeaders` runs on every request first.
 *
 * CSRF: an unsafe request must carry an `Origin` on the console's own host
 * allowlist, or (with no Origin) a same-origin `Sec-Fetch-Site`. Requests
 * with neither header are not from a browser and pass; cookie auth still
 * applies to them.
 */
import { isHostAllowed } from "@/lib/host";

export const EDGE_IDENTITY_HEADER_PREFIX = "x-aivo-cf-";
export const CF_ACCESS_EMAIL_HEADER = "x-aivo-cf-access-email";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export function stripEdgeIdentityHeaders(incoming: Headers): Headers {
  const out = new Headers(incoming);
  for (const name of [...out.keys()]) {
    if (name.toLowerCase().startsWith(EDGE_IDENTITY_HEADER_PREFIX)) out.delete(name);
  }
  return out;
}

function originOf(value: string): string | null {
  try {
    const u = new URL(value);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    return `${u.protocol}//${u.host}`.toLowerCase();
  } catch {
    return null;
  }
}

export type CsrfVerdict = { ok: true } | { ok: false; reason: "origin_mismatch" | "origin_null" | "cross_site_fetch" };

/** `allowedHosts` is the console's host allowlist (PLATFORM_ADMIN_ALLOWED_HOSTS). */
export function csrfVerdict(method: string, headers: Headers, allowedHosts: readonly string[]): CsrfVerdict {
  if (SAFE_METHODS.has(method.toUpperCase())) return { ok: true };
  const origin = headers.get("origin");
  if (origin !== null) {
    if (origin.trim().toLowerCase() === "null") return { ok: false, reason: "origin_null" };
    const normalized = originOf(origin.trim());
    if (!normalized) return { ok: false, reason: "origin_mismatch" };
    const host = new URL(normalized).host;
    const hostOnly = host.split(":")[0];
    // Same matching rule as the middleware's Host validation.
    const allowed = isHostAllowed(host, allowedHosts);
    // http only for local development hosts.
    const schemeOk = normalized.startsWith("https://") || hostOnly === "localhost" || hostOnly === "127.0.0.1";
    return allowed && schemeOk ? { ok: true } : { ok: false, reason: "origin_mismatch" };
  }
  const site = headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (site && site !== "same-origin" && site !== "none") return { ok: false, reason: "cross_site_fetch" };
  return { ok: true };
}
