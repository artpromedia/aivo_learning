/**
 * Edge middleware — three responsibilities, applied to every page + /api response:
 *
 * 1. Canonical host. In production all traffic is served from one host
 *    (help.aivolearning.com). Requests arriving on any other host are
 *    308-redirected to the canonical host, preserving path + query string.
 *    Health probes can use the pod's local address on either health path.
 *    Enabled only when HELP_CANONICAL_HOST is set, so local/preview hosts work.
 *
 * 2. Locale URLs. The default locale (English) is served from unprefixed,
 *    canonical paths ("/getting-started"). Every other locale is served under a
 *    "/<locale>" prefix ("/es/getting-started"); we rewrite those to the
 *    unprefixed route while signalling the active locale via the `x-aivo-locale`
 *    request header (read in src/i18n/request.ts) and persisting it to the
 *    aivo_locale cookie. "/en/*" is 308-redirected to its canonical form.
 *
 * 3. Security headers + CSP. A hardened response-header set on every route.
 *    The help center takes no payments, so its connect/script/frame allowlists
 *    are tighter than the marketing app's.
 */
import { NextResponse, type NextRequest } from "next/server";
import { defaultLocale, isValidLocale, LOCALE_COOKIE } from "@/i18n/config";

const ONE_YEAR = 60 * 60 * 24 * 365;

// Next.js dev evaluates strings as JS (Fast Refresh); a strict CSP would break
// hydration. Production builds never eval, so 'unsafe-eval' is dev-only.
const DEV_UNSAFE_EVAL = process.env.NODE_ENV === "production" ? "" : " 'unsafe-eval'";

const CSP = [
  "default-src 'self'",
  // 'unsafe-inline' is required for Next's inline hydration script/styles without per-request nonces.
  `script-src 'self' 'unsafe-inline'${DEV_UNSAFE_EVAL}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "media-src 'self'",
  "frame-ancestors 'none'",
  "frame-src 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  "upgrade-insecure-requests",
].join("; ");

function withSecurityHeaders(res: NextResponse): NextResponse {
  const h = res.headers;
  h.set("Content-Security-Policy", CSP);
  h.set("X-Frame-Options", "DENY");
  h.set("X-Content-Type-Options", "nosniff");
  h.set("Referrer-Policy", "strict-origin-when-cross-origin");
  h.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), browsing-topics=()");
  h.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
  h.set("X-DNS-Prefetch-Control", "off");
  return res;
}

export function middleware(req: NextRequest): NextResponse {
  const canonicalHost = process.env.HELP_CANONICAL_HOST;
  const { pathname, search } = req.nextUrl;

  // 1. Canonical host enforcement (production only; opt-in via env).
  const healthProbe = pathname === "/health" || pathname === "/api/health";
  if (canonicalHost && !healthProbe) {
    const host = req.headers.get("host");
    if (host && host !== canonicalHost) {
      const url = req.nextUrl.clone();
      url.host = canonicalHost;
      url.protocol = "https:";
      url.port = "";
      return withSecurityHeaders(NextResponse.redirect(url, 308));
    }
  }

  // 2. Locale handling.
  const seg = pathname.split("/")[1] ?? "";
  if (isValidLocale(seg)) {
    const rest = pathname.slice(seg.length + 1) || "/";

    if (seg === defaultLocale) {
      const url = req.nextUrl.clone();
      url.pathname = rest;
      return withSecurityHeaders(NextResponse.redirect(url, 308));
    }

    const requestHeaders = new Headers(req.headers);
    requestHeaders.set("x-aivo-locale", seg);
    const url = req.nextUrl.clone();
    url.pathname = rest;
    const res = NextResponse.rewrite(url, { request: { headers: requestHeaders } });
    res.cookies.set(LOCALE_COOKIE, seg, { path: "/", maxAge: ONE_YEAR, sameSite: "lax" });
    return withSecurityHeaders(res);
  }

  void search; // preserved automatically by NextResponse on redirect/rewrite
  return withSecurityHeaders(NextResponse.next());
}

/** Apply to everything except Next internals + static assets. */
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|gif|webp|ico|woff2?)$).*)"],
};
