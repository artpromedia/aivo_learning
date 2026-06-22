/**
 * Security headers + CSP (Phase 3, PROMPT 2). Applies a hardened response-header set to every route
 * (pages + /api). Defense-in-depth: clickjacking (XFO/frame-ancestors), MIME sniffing (nosniff),
 * referrer leakage, feature access (Permissions-Policy), transport (HSTS), and a Content-Security-
 * Policy that constrains script/style/connect/img origins.
 *
 * Note on `'unsafe-inline'` for script/style: Next.js streams inline hydration scripts and injects
 * styles; without per-request nonces (which force dynamic rendering on every page, including the
 * static marketing pages) inline is required. This is the documented Next tradeoff — see
 * docs/phase3/SECURITY.md for the rationale and the nonce-based upgrade path.
 */
import { NextResponse, type NextRequest } from "next/server";

// Payment-gateway SDK origins (S6 international checkout): Stripe, Razorpay, Flutterwave. Required so
// the hosted checkout JS/iframes load + call back. Mirrors aivolearning's CSP.
const PAY_SCRIPT = "https://checkout.razorpay.com https://js.stripe.com https://checkout.flutterwave.com";
const PAY_CONNECT = "https://api.razorpay.com https://lumberjack.razorpay.com https://api.stripe.com https://api.flutterwave.com";
const PAY_FRAME = "https://api.razorpay.com https://checkout.razorpay.com https://js.stripe.com https://checkout.flutterwave.com";

const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' ${PAY_SCRIPT}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  `connect-src 'self' ${PAY_CONNECT}`,
  "frame-ancestors 'none'",
  `frame-src 'self' ${PAY_FRAME}`,
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  "upgrade-insecure-requests",
].join("; ");

export function middleware(_req: NextRequest): NextResponse {
  const res = NextResponse.next();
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

/** Apply to everything except Next internals + static assets. */
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|gif|webp|ico|woff2?)$).*)"],
};
