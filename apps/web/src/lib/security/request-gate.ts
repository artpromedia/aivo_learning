/**
 * Request gate run by the middleware before anything else (red team
 * 4 Nov 2026, S1 and the SEC-1 CSRF item). Edge-safe.
 *
 * 1. Cross-site request forgery. `SameSite=Lax` stops cross-SITE form posts
 *    from carrying the session cookie, but the help, shop and district
 *    subdomains are the same SITE as the app, so a page on any of them could
 *    post to this app with the cookie attached. Every state-changing request
 *    must therefore come from one of this app's own origins:
 *      - `Origin` present → it must be one of this app's origins
 *        (`null` is refused);
 *      - no `Origin` but `Sec-Fetch-Site` present → only `same-origin`
 *        (or `none`, a user-typed navigation) passes;
 *      - neither header → not a browser (native app with a Bearer token,
 *        server-to-server webhook): passes, because a browser cannot send a
 *        cross-origin unsafe request without `Origin`.
 *    Payment webhooks are exempt by path; they authenticate by signature.
 *    See docs/security/csrf-same-site.md.
 *
 * 2. "View As" is read-only. While the session cookie is an impersonation
 *    session, every unsafe method is refused except ending the impersonation
 *    or signing out. This covers the BFF, the app's own API routes and
 *    server actions in one place.
 */
import { decodeJwtPayload, carriesImpersonationClaims } from "@/lib/auth/session-policy";
import { openSessionEnvelope } from "@/lib/auth/cookie-crypto";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export function isUnsafeMethod(method: string): boolean {
  return !SAFE_METHODS.has(method.toUpperCase());
}

/** Paths that receive server-to-server posts authenticated by signature. */
export const CSRF_EXEMPT_PREFIXES: readonly string[] = [
  "/api/billing/webhook/",
  "/api/waitlist/deposit/webhook/",
];

/** The only unsafe requests a "View As" session may make. */
export const IMPERSONATION_WRITE_ALLOWLIST: ReadonlySet<string> = new Set([
  "/api/auth/impersonate/stop",
  "/api/auth/signout",
]);

function originOf(value: string): string | null {
  try {
    const u = new URL(value);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    return `${u.protocol}//${u.host}`.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * This app's own origins: the host the request was addressed to (as the
 * ingress forwarded it) plus the configured public and app hosts.
 */
export function ownOrigins(headers: Headers, configuredHosts: readonly string[]): Set<string> {
  const out = new Set<string>();
  const proto = (headers.get("x-forwarded-proto") ?? "").split(",")[0].trim().toLowerCase();
  const schemes = proto === "http" ? ["http"] : proto === "https" ? ["https"] : ["https", "http"];
  for (const raw of [headers.get("x-forwarded-host"), headers.get("host")]) {
    const host = raw?.split(",")[0].trim().toLowerCase();
    if (host) for (const s of schemes) out.add(`${s}://${host}`);
  }
  for (const h of configuredHosts) {
    if (h) out.add(`https://${h.toLowerCase()}`);
  }
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ? originOf(process.env.NEXT_PUBLIC_APP_URL) : null;
  if (appUrl) out.add(appUrl);
  return out;
}

export type CsrfVerdict = { ok: true } | { ok: false; reason: "origin_mismatch" | "origin_null" | "cross_site_fetch" };

export function csrfVerdict(method: string, pathname: string, headers: Headers, origins: Set<string>): CsrfVerdict {
  if (!isUnsafeMethod(method)) return { ok: true };
  if (CSRF_EXEMPT_PREFIXES.some((p) => pathname.startsWith(p))) return { ok: true };
  const origin = headers.get("origin");
  if (origin !== null) {
    if (origin.trim().toLowerCase() === "null") return { ok: false, reason: "origin_null" };
    const normalized = originOf(origin.trim());
    return normalized && origins.has(normalized) ? { ok: true } : { ok: false, reason: "origin_mismatch" };
  }
  const site = headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (site !== undefined && site !== "" && site !== "same-origin" && site !== "none") {
    return { ok: false, reason: "cross_site_fetch" };
  }
  return { ok: true };
}

/**
 * True when the presented session cookie is a verified "View As" session.
 * An unverifiable cookie is not an impersonation session here (the route
 * itself will refuse it as unauthenticated).
 */
export async function isImpersonationCookie(raw: string | undefined): Promise<boolean> {
  const opened = await openSessionEnvelope<{ impersonator?: unknown; impSessionId?: unknown; accessToken?: string }>(raw);
  if (!opened?.data) return false;
  const d = opened.data;
  return !!d.impersonator || !!d.impSessionId || carriesImpersonationClaims(decodeJwtPayload(d.accessToken));
}

export function impersonationMayWrite(pathname: string): boolean {
  return IMPERSONATION_WRITE_ALLOWLIST.has(pathname.replace(/\/+$/, ""));
}
