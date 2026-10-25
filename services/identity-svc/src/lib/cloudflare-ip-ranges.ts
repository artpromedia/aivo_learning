/**
 * Cloudflare's published edge ranges (https://www.cloudflare.com/ips/), the
 * only peers whose `cf-connecting-ip` header is authoritative. Committed as
 * data (B11 / G-022) so the trusted-proxy default needs no network fetch at
 * boot; refresh by re-running:
 *
 *   curl -s https://www.cloudflare.com/ips-v4 https://www.cloudflare.com/ips-v6
 *
 * Snapshot: 2026-10-25. TRUSTED_PROXY_CIDRS overrides the whole default set
 * at deploy time, so an out-of-date snapshot is never load-bearing.
 */
export const CLOUDFLARE_IPV4_RANGES: readonly string[] = [
  "173.245.48.0/20",
  "103.21.244.0/22",
  "103.22.200.0/22",
  "103.31.4.0/22",
  "141.101.64.0/18",
  "108.162.192.0/18",
  "190.93.240.0/20",
  "188.114.96.0/20",
  "197.234.240.0/22",
  "198.41.128.0/17",
  "162.158.0.0/15",
  "104.16.0.0/13",
  "104.24.0.0/14",
  "172.64.0.0/13",
  "131.0.72.0/22",
];

export const CLOUDFLARE_IPV6_RANGES: readonly string[] = [
  "2400:cb00::/32",
  "2606:4700::/32",
  "2803:f800::/32",
  "2405:b500::/32",
  "2405:8100::/32",
  "2a06:98c0::/29",
  "2c0f:f248::/32",
];
