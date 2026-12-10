import { NextRequest } from "next/server";
import { publicScope } from "@/lib/public-guides";
import { search, suggest } from "@/lib/search";
import { rateLimit, clientIp } from "@/lib/rate-limit";

/** Public search API: ?q=…  (&suggest=1 for the as-you-type box). Public viewer
 *  only — internal/draft content is never searchable here. */
export async function GET(req: NextRequest) {
  const ip = clientIp(req.headers);
  const limited = await rateLimit(`search:${ip}`, 120, 60_000, Date.now());
  if (!limited.ok) {
    return Response.json(
      { error: "rate_limited" },
      { status: 429, headers: { "retry-after": String(limited.retryAfterSeconds) } },
    );
  }

  const url = new URL(req.url);
  const q = (url.searchParams.get("q") ?? "").slice(0, 200);
  const isSuggest = url.searchParams.get("suggest") === "1";

  const { category, audience, language } = publicScope({
    category: url.searchParams.get("category"), audience: url.searchParams.get("audience"),
  }, url.searchParams.get("locale") || "en");
  const filters = { categoryId: category?.id, audience, locale: language };
  if (isSuggest) {
    return Response.json({ suggestions: suggest(q, undefined, 6, filters) }, { headers: { "cache-control": "no-store" } });
  }
  return Response.json({ results: search(q, { ...filters, limit: 30 }) }, { headers: { "cache-control": "no-store" } });
}
