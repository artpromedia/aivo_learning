/**
 * Trusted client-IP resolution (launch red-team B11 / G-022).
 *
 * Before this module the global limiter keyed on the RAW `cf-connecting-ip`
 * header and `trustProxy: true` swallowed any `X-Forwarded-For`, so a request
 * that reached the origin without Cloudflare rewriting those headers minted
 * itself a fresh rate-limit bucket (and poisoned audit rows) per spoofed
 * value. The rule now:
 *
 *   `cf-connecting-ip` counts ONLY when the TCP peer is a trusted proxy —
 *   Cloudflare's published ranges or the cluster-internal ingress hop —
 *   otherwise the socket address is the client IP, whatever the headers say.
 *
 * The trusted set comes from `TRUSTED_PROXY_CIDRS` (comma-separated CIDRs /
 * addresses) when set; the default is the committed Cloudflare snapshot
 * (lib/cloudflare-ip-ranges.ts) plus the RFC1918/loopback ranges the
 * ingress-nginx pod CIDR always falls inside (the hetzner overlay sets
 * `use-forwarded-headers: "true"` on ingress-nginx, so in-cluster the peer is
 * the ingress pod, not Cloudflare). The same list feeds Fastify's
 * `trustProxy`, so `request.ip`'s X-Forwarded-For walk honors the same peers.
 */
import { BlockList, isIP } from "node:net";
import type { FastifyRequest } from "fastify";
import { CLOUDFLARE_IPV4_RANGES, CLOUDFLARE_IPV6_RANGES } from "./cloudflare-ip-ranges.js";

/** Cluster-internal ranges the ingress pod CIDR falls inside, plus loopback. */
const PRIVATE_RANGES: readonly string[] = [
  "10.0.0.0/8",
  "172.16.0.0/12",
  "192.168.0.0/16",
  "127.0.0.0/8",
  "::1/128",
  "fd00::/8",
];

/** The trusted proxy CIDR list in force (env override or the default set). */
export function trustedProxyCidrs(): string[] {
  const env = (process.env.TRUSTED_PROXY_CIDRS ?? "").trim();
  if (env) {
    return env
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [...CLOUDFLARE_IPV4_RANGES, ...CLOUDFLARE_IPV6_RANGES, ...PRIVATE_RANGES];
}

function normalizeAddress(address: string): { addr: string; family: "ipv4" | "ipv6" } | null {
  let addr = address;
  // IPv4-mapped IPv6 (::ffff:1.2.3.4) checks as its embedded IPv4.
  if (addr.startsWith("::ffff:") && isIP(addr.slice(7)) === 4) addr = addr.slice(7);
  const version = isIP(addr);
  if (version === 4) return { addr, family: "ipv4" };
  if (version === 6) return { addr, family: "ipv6" };
  return null;
}

function buildBlockList(cidrs: readonly string[]): BlockList {
  const list = new BlockList();
  for (const entry of cidrs) {
    const [ip, prefixRaw] = entry.split("/");
    const normalized = normalizeAddress(ip ?? "");
    if (!normalized) continue; // a malformed entry trusts nothing (fail closed)
    if (prefixRaw === undefined) {
      list.addAddress(normalized.addr, normalized.family);
      continue;
    }
    const prefix = Number.parseInt(prefixRaw, 10);
    const maxPrefix = normalized.family === "ipv4" ? 32 : 128;
    if (!Number.isInteger(prefix) || prefix < 0 || prefix > maxPrefix) continue;
    list.addSubnet(normalized.addr, prefix, normalized.family);
  }
  return list;
}

let cached: { key: string; list: BlockList } | null = null;

function trustedList(): BlockList {
  const cidrs = trustedProxyCidrs();
  const key = cidrs.join(",");
  if (!cached || cached.key !== key) cached = { key, list: buildBlockList(cidrs) };
  return cached.list;
}

/** Is `address` (a socket peer) inside the trusted proxy set? */
export function isTrustedProxy(address: string | undefined | null): boolean {
  if (!address) return false;
  const normalized = normalizeAddress(address);
  if (!normalized) return false;
  return trustedList().check(normalized.addr, normalized.family);
}

type HeaderCarrier = Pick<FastifyRequest, "headers"> & {
  ip?: string;
  socket?: { remoteAddress?: string };
  raw?: { socket?: { remoteAddress?: string } };
};

function socketAddress(request: HeaderCarrier): string {
  return request.socket?.remoteAddress ?? request.raw?.socket?.remoteAddress ?? request.ip ?? "";
}

/**
 * The client IP for limiter keys and audit rows: `cf-connecting-ip` when the
 * socket peer is a trusted proxy AND the header is a well-formed IP literal;
 * the socket address otherwise. Never a raw attacker-controlled string.
 */
export function clientIp(request: HeaderCarrier): string {
  const peer = socketAddress(request);
  if (isTrustedProxy(peer)) {
    const header = request.headers["cf-connecting-ip"];
    const value = Array.isArray(header) ? header[0] : header;
    if (typeof value === "string") {
      const normalized = normalizeAddress(value.trim());
      if (normalized) return normalized.addr;
    }
    // Trusted peer without the Cloudflare header (in-cluster calls, smoke
    // tests through the ingress): request.ip already resolved X-Forwarded-For
    // against the same trustProxy list.
    return request.ip ?? peer;
  }
  return peer || (request.ip ?? "");
}
