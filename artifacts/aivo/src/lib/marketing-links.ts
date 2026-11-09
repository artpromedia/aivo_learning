/**
 * Cross-host links from the marketing pages (aivolearning.com) into the app
 * host (design contract 02): auth routes live ONLY on the canonical app host,
 * so marketing CTAs link there absolutely instead of leaning on the
 * middleware's 308 fallback redirect.
 *
 * Same env override as middleware's CANONICAL_APP_HOST (NEXT_PUBLIC_APP_HOST,
 * staging); duplicated here rather than imported so marketing pages don't pull
 * the middleware module into their bundle.
 */
export function appHostUrl(path: string): string {
  // The imported marketing and app surfaces now share one Replit artifact.
  // Stay on this app unless the operator explicitly configures a split host.
  const host = process.env.NEXT_PUBLIC_APP_HOST;
  return host ? `https://${host}${path}` : `${import.meta.env.BASE_URL.replace(/\/$/, "")}${path}`;
}
