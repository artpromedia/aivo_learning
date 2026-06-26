/**
 * Host validation — origin-bypass protection (§6).
 * ------------------------------------------------------------------
 * Pure, dependency-free so it is exhaustively unit-testable (see
 * __tests__/host.test.ts) and reusable from both middleware (edge) and route
 * handlers (node). The Platform Admin app REJECTS any request whose Host header
 * is not on the explicit allowlist. Combined with the Kubernetes NetworkPolicy
 * (only the ingress may reach the pod) and Cloudflare Authenticated Origin
 * Pulls, this means a forged Host header or a direct-to-origin hit fails closed
 * — an attacker cannot reach a real page by spoofing `Host: admin.aivolearning.com`
 * against the pod, because they cannot reach the pod at all, and any host we do
 * not recognise is refused regardless.
 */

/** Parse a comma/space separated allowlist into normalised host[:port] entries. */
export function parseAllowedHosts(raw: string | undefined | null): string[] {
  if (!raw) return [];
  return raw
    .split(/[,\s]+/)
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
}

/** Normalise a Host header value: lowercase, strip surrounding whitespace. */
export function normaliseHost(host: string | null | undefined): string {
  return (host ?? "").trim().toLowerCase();
}

/**
 * True when `host` (a raw Host header) is permitted by `allowed`.
 * - Exact match on host[:port].
 * - Also matches when the allowlist entry omits the port (host-only) and the
 *   request host carries one (e.g. allow "localhost" matches "localhost:3200").
 * - Empty/missing host is ALWAYS rejected (fail closed).
 */
export function isHostAllowed(host: string | null | undefined, allowed: readonly string[]): boolean {
  const h = normaliseHost(host);
  if (!h) return false;
  if (allowed.includes(h)) return true;
  const bare = h.split(":")[0];
  // allow a port-less allowlist entry to match a request that includes a port
  return allowed.some((a) => a === bare);
}
