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
  const host = process.env.NEXT_PUBLIC_APP_HOST || "app.aivolearning.com";
  return `https://${host}${path}`;
}
