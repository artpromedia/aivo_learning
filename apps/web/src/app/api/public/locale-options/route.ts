/**
 * `GET /api/public/locale-options` — the anonymous option source for every language switcher.
 *
 * Serves the contract's public rows: canonical tags, native names, direction, readiness and
 * publication — and NOTHING else. No account, tenant, organization-policy or session data is
 * read or returned, which is what makes the response safe to cache publicly and to request
 * before any authentication completes. A signed-out picker renders from this (or from the
 * identical registry rows bundled with the client when even this request fails); the
 * authenticated payload OVERLAYS it, never replaces the registry as the source of the list.
 *
 * `displayLocale` localizes each row's secondary (exonym) label to the reader's current
 * language; an unsupported value falls back to English rather than failing the request.
 */
import { NextResponse } from "next/server";
import {
  DEFAULT_LOCALE,
  normalizeToSupported,
  publicLocaleOptions,
} from "@aivo/i18n-contract";

export const runtime = "nodejs";
// Static per displayLocale for the CDN; the registry only changes with a deploy.
export const dynamic = "force-dynamic";

export function GET(req: Request) {
  const url = new URL(req.url);
  const displayLocale =
    normalizeToSupported(url.searchParams.get("displayLocale")) ?? DEFAULT_LOCALE;
  const res = NextResponse.json({
    status: "ok",
    data: { options: publicLocaleOptions(displayLocale) },
  });
  // Five minutes at the edge: long enough to absorb a burst, short enough that a publication
  // flip reaches anonymous visitors within one coffee.
  res.headers.set("Cache-Control", "public, max-age=300, stale-while-revalidate=600");
  return res;
}
