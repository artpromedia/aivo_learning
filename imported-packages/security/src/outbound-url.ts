/**
 * Outbound URL guard (SSRF / credential-exfiltration defence).
 *
 * Any request a service makes to a URL that a tenant, an LMS or a caller
 * supplied must pass `assertSafeOutboundUrl` first. It refuses:
 *   - anything but https (unless `requireHttps: false`),
 *   - URLs carrying userinfo (`https://user:pw@host`),
 *   - hosts outside `allowHosts` when an allowlist is given,
 *   - cluster-internal / local DNS names (`.svc`, `.cluster.local`,
 *     `.internal`, `.local`, `localhost`),
 *   - any host that is, or resolves to, a loopback, RFC 1918, link-local
 *     (including the 169.254.169.254 metadata endpoint), CGNAT, IPv6 ULA,
 *     multicast or otherwise non-public address.
 *
 * Every resolved address is checked, so a name with one public and one
 * private A record is refused. The check is made at call time; the HTTP
 * client re-resolves when it connects, so callers that forward credentials
 * must also refuse redirects (`redirect: "manual"` / `"error"`).
 */
import { lookup as dnsLookup } from "node:dns/promises";
import { isIP } from "node:net";

export type OutboundUrlRejection =
  | "invalid_url"
  | "scheme_not_allowed"
  | "credentials_in_url"
  | "host_not_allowed"
  | "internal_hostname"
  | "private_address"
  | "unresolvable_host";

export class UnsafeOutboundUrlError extends Error {
  readonly code: OutboundUrlRejection;
  constructor(code: OutboundUrlRejection, message: string) {
    super(message);
    this.name = "UnsafeOutboundUrlError";
    this.code = code;
  }
}

export interface ResolvedAddress {
  address: string;
  family: number;
}

export type OutboundLookup = (hostname: string) => Promise<ResolvedAddress[]>;

export interface OutboundUrlOptions {
  /** Default true. */
  requireHttps?: boolean;
  /**
   * Exact hostnames, or `.suffix` entries matching any subdomain (and the
   * bare suffix). When given, every other host is refused. An allowlisted
   * host is still subject to the private-address check.
   */
  allowHosts?: readonly string[];
  /** DNS resolver; defaults to `dns.promises.lookup(host, { all: true })`. */
  lookup?: OutboundLookup;
}

const INTERNAL_HOST_SUFFIXES = [".svc", ".cluster.local", ".internal", ".local", ".localhost"];
const INTERNAL_HOSTS = new Set(["localhost"]);

const defaultLookup: OutboundLookup = async (hostname) =>
  (await dnsLookup(hostname, { all: true, verbatim: true })) as ResolvedAddress[];

function ipv4ToInt(ip: string): number {
  return ip.split(".").reduce((acc, octet) => (acc << 8) + Number(octet), 0) >>> 0;
}

const BLOCKED_V4: Array<[string, number]> = [
  ["0.0.0.0", 8], // "this network"
  ["10.0.0.0", 8], // RFC 1918
  ["100.64.0.0", 10], // CGNAT
  ["127.0.0.0", 8], // loopback
  ["169.254.0.0", 16], // link-local, cloud metadata
  ["172.16.0.0", 12], // RFC 1918
  ["192.0.0.0", 24], // IETF protocol assignments
  ["192.0.2.0", 24], // TEST-NET-1
  ["192.88.99.0", 24], // 6to4 relay anycast
  ["192.168.0.0", 16], // RFC 1918
  ["198.18.0.0", 15], // benchmarking
  ["198.51.100.0", 24], // TEST-NET-2
  ["203.0.113.0", 24], // TEST-NET-3
  ["224.0.0.0", 4], // multicast
  ["240.0.0.0", 4], // reserved + broadcast
];

function isBlockedIpv4(ip: string): boolean {
  const value = ipv4ToInt(ip);
  return BLOCKED_V4.some(([base, bits]) => {
    const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
    return (value & mask) === (ipv4ToInt(base) & mask);
  });
}

/** Expand an IPv6 literal into eight 16-bit groups (handles `::` and a dotted IPv4 tail). */
function ipv6Groups(ip: string): number[] | null {
  let addr = ip.toLowerCase();
  const zone = addr.indexOf("%");
  if (zone >= 0) addr = addr.slice(0, zone);
  let tail: number[] = [];
  const lastColon = addr.lastIndexOf(":");
  const maybeV4 = addr.slice(lastColon + 1);
  if (maybeV4.includes(".")) {
    if (isIP(maybeV4) !== 4) return null;
    const n = ipv4ToInt(maybeV4);
    tail = [(n >>> 16) & 0xffff, n & 0xffff];
    addr = `${addr.slice(0, lastColon + 1)}0:0`;
  }
  const halves = addr.split("::");
  if (halves.length > 2) return null;
  const parse = (part: string) => (part ? part.split(":").map((h) => parseInt(h, 16)) : []);
  const head = parse(halves[0]);
  const rest = halves.length === 2 ? parse(halves[1]) : [];
  const fill = halves.length === 2 ? 8 - head.length - rest.length : 0;
  const groups = [...head, ...new Array(Math.max(fill, 0)).fill(0), ...rest];
  if (groups.length !== 8 || groups.some((g) => Number.isNaN(g))) return null;
  if (tail.length) {
    groups[6] = tail[0];
    groups[7] = tail[1];
  }
  return groups;
}

function embeddedIpv4(groups: number[]): string {
  return [groups[6] >> 8, groups[6] & 0xff, groups[7] >> 8, groups[7] & 0xff].join(".");
}

function isBlockedIpv6(ip: string): boolean {
  const g = ipv6Groups(ip);
  if (!g) return true;
  if (g.every((x) => x === 0)) return true; // ::
  if (g.slice(0, 7).every((x) => x === 0) && g[7] === 1) return true; // ::1
  // IPv4-mapped ::ffff:a.b.c.d and IPv4-compatible ::a.b.c.d
  if (g.slice(0, 5).every((x) => x === 0) && (g[5] === 0xffff || g[5] === 0)) {
    return isBlockedIpv4(embeddedIpv4(g));
  }
  // NAT64 64:ff9b::/96
  if (g[0] === 0x64 && g[1] === 0xff9b && g.slice(2, 6).every((x) => x === 0)) {
    return isBlockedIpv4(embeddedIpv4(g));
  }
  // 6to4 2002::/16 embeds an IPv4 address in groups 1-2
  if (g[0] === 0x2002) {
    const v4 = [g[1] >> 8, g[1] & 0xff, g[2] >> 8, g[2] & 0xff].join(".");
    if (isBlockedIpv4(v4)) return true;
  }
  if ((g[0] & 0xfe00) === 0xfc00) return true; // fc00::/7 ULA
  if ((g[0] & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
  if ((g[0] & 0xffc0) === 0xfec0) return true; // fec0::/10 site-local (deprecated)
  if ((g[0] & 0xff00) === 0xff00) return true; // ff00::/8 multicast
  if (g[0] === 0x2001 && g[1] === 0x0db8) return true; // documentation
  if (g[0] === 0x0100 && g.slice(1, 4).every((x) => x === 0)) return true; // discard-only
  return false;
}

/** True when `ip` is not a public unicast address (unparseable input counts as blocked). */
export function isBlockedAddress(ip: string): boolean {
  const family = isIP(ip);
  if (family === 4) return isBlockedIpv4(ip);
  if (family === 6) return isBlockedIpv6(ip);
  return true;
}

function hostMatchesAllowlist(host: string, allowHosts: readonly string[]): boolean {
  return allowHosts.some((entry) => {
    const rule = entry.trim().toLowerCase().replace(/\.$/, "");
    if (!rule) return false;
    if (rule.startsWith(".")) return host === rule.slice(1) || host.endsWith(rule);
    return host === rule;
  });
}

/**
 * Validate `url` for an outbound request. Resolves to the parsed URL, or
 * rejects with {@link UnsafeOutboundUrlError}.
 */
export async function assertSafeOutboundUrl(
  url: string | URL,
  options: OutboundUrlOptions = {},
): Promise<URL> {
  const requireHttps = options.requireHttps ?? true;
  let parsed: URL;
  try {
    parsed = typeof url === "string" ? new URL(url) : new URL(url.toString());
  } catch {
    throw new UnsafeOutboundUrlError("invalid_url", "URL could not be parsed");
  }
  const allowedSchemes = requireHttps ? ["https:"] : ["https:", "http:"];
  if (!allowedSchemes.includes(parsed.protocol)) {
    throw new UnsafeOutboundUrlError("scheme_not_allowed", `scheme ${parsed.protocol} is not allowed`);
  }
  if (parsed.username || parsed.password) {
    throw new UnsafeOutboundUrlError("credentials_in_url", "URL must not carry credentials");
  }

  let host = parsed.hostname.toLowerCase().replace(/\.$/, "");
  if (host.startsWith("[") && host.endsWith("]")) host = host.slice(1, -1);
  if (!host) throw new UnsafeOutboundUrlError("invalid_url", "URL has no host");

  if (options.allowHosts && !hostMatchesAllowlist(host, options.allowHosts)) {
    throw new UnsafeOutboundUrlError("host_not_allowed", `host ${host} is not on the allowlist`);
  }

  if (isIP(host)) {
    if (isBlockedAddress(host)) {
      throw new UnsafeOutboundUrlError("private_address", `address ${host} is not a public address`);
    }
    return parsed;
  }

  if (INTERNAL_HOSTS.has(host) || INTERNAL_HOST_SUFFIXES.some((s) => host.endsWith(s)) || !host.includes(".")) {
    throw new UnsafeOutboundUrlError("internal_hostname", `host ${host} is an internal name`);
  }

  let addresses: ResolvedAddress[];
  try {
    addresses = await (options.lookup ?? defaultLookup)(host);
  } catch {
    throw new UnsafeOutboundUrlError("unresolvable_host", `host ${host} did not resolve`);
  }
  if (!addresses || addresses.length === 0) {
    throw new UnsafeOutboundUrlError("unresolvable_host", `host ${host} did not resolve`);
  }
  const blocked = addresses.find((a) => isBlockedAddress(a.address));
  if (blocked) {
    throw new UnsafeOutboundUrlError(
      "private_address",
      `host ${host} resolves to a non-public address (${blocked.address})`,
    );
  }
  return parsed;
}
