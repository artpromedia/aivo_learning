/**
 * Address policy for outbound authority fetches. DEFAULT-DENY posture over
 * everything that is not plainly a public unicast address: loopback,
 * link-local (incl. every cloud metadata endpoint), RFC1918 private space,
 * carrier-grade NAT, reserved/test ranges, multicast, broadcast, IPv6
 * unique-local — and the IPv4-mapped/NAT64 embeddings of all of the above,
 * so an AAAA record cannot smuggle a blocked v4 target.
 *
 * The check is applied to EVERY address a hostname resolves to (not just
 * the one we connect to): a hostname with one public and one private A
 * record is treated as hostile.
 */

export interface BlockedAddressVerdict {
  blocked: true;
  /** Which policy range matched, e.g. "rfc1918-private", "link-local". */
  range: string;
}
export type AddressVerdict = { blocked: false } | BlockedAddressVerdict;

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  let out = 0;
  for (const p of parts) {
    if (!/^\d{1,3}$/.test(p)) return null;
    const n = Number(p);
    if (n > 255) return null;
    out = out * 256 + n;
  }
  return out >>> 0;
}

interface V4Range {
  base: number;
  maskBits: number;
  name: string;
}

function v4(cidrBase: string, maskBits: number, name: string): V4Range {
  return { base: ipv4ToInt(cidrBase)! >>> 0, maskBits, name };
}

const BLOCKED_V4: readonly V4Range[] = [
  v4("0.0.0.0", 8, "this-network"),
  v4("10.0.0.0", 8, "rfc1918-private"),
  v4("100.64.0.0", 10, "carrier-grade-nat"),
  v4("127.0.0.0", 8, "loopback"),
  v4("169.254.0.0", 16, "link-local"), // includes 169.254.169.254 cloud metadata
  v4("172.16.0.0", 12, "rfc1918-private"),
  v4("192.0.0.0", 24, "ietf-protocol"),
  v4("192.0.2.0", 24, "test-net"),
  v4("192.168.0.0", 16, "rfc1918-private"),
  v4("198.18.0.0", 15, "benchmarking"),
  v4("198.51.100.0", 24, "test-net"),
  v4("203.0.113.0", 24, "test-net"),
  v4("224.0.0.0", 4, "multicast"),
  v4("240.0.0.0", 4, "reserved"),
];

function checkV4(ip: string): AddressVerdict {
  const n = ipv4ToInt(ip);
  if (n === null) return { blocked: true, range: "unparseable-address" };
  if (n === 0xffffffff) return { blocked: true, range: "broadcast" };
  for (const r of BLOCKED_V4) {
    const mask = r.maskBits === 0 ? 0 : (~0 << (32 - r.maskBits)) >>> 0;
    if ((n & mask) === (r.base & mask)) return { blocked: true, range: r.name };
  }
  return { blocked: false };
}

/** Expand an IPv6 address into its 8 hextets; null when unparseable. */
function parseV6(ip: string): number[] | null {
  // Strip zone index (fe80::1%eth0) — link-local anyway, but parse cleanly.
  const bare = ip.split("%")[0]!;
  const doubleColon = bare.split("::");
  if (doubleColon.length > 2) return null;

  const parseGroups = (s: string): number[] | null => {
    if (s === "") return [];
    const out: number[] = [];
    for (const g of s.split(":")) {
      // Trailing IPv4-dotted notation (::ffff:127.0.0.1)
      if (g.includes(".")) {
        const n = ipv4ToInt(g);
        if (n === null) return null;
        out.push((n >>> 16) & 0xffff, n & 0xffff);
        continue;
      }
      if (!/^[0-9a-fA-F]{1,4}$/.test(g)) return null;
      out.push(Number.parseInt(g, 16));
    }
    return out;
  };

  const head = parseGroups(doubleColon[0]!);
  if (head === null) return null;
  if (doubleColon.length === 1) {
    return head.length === 8 ? head : null;
  }
  const tail = parseGroups(doubleColon[1]!);
  if (tail === null) return null;
  const missing = 8 - head.length - tail.length;
  if (missing < 1) return null;
  return [...head, ...Array.from({ length: missing }, () => 0), ...tail];
}

function checkV6(ip: string): AddressVerdict {
  const h = parseV6(ip);
  if (h === null) return { blocked: true, range: "unparseable-address" };
  const [h0, h1, h2, h3, h4, h5, h6, h7] = h as [
    number, number, number, number, number, number, number, number,
  ];

  const isZero = (from: number, to: number) => h.slice(from, to + 1).every((x) => x === 0);

  // :: (unspecified) and ::1 (loopback)
  if (isZero(0, 6) && (h7 === 0 || h7 === 1)) {
    return { blocked: true, range: h7 === 0 ? "unspecified" : "loopback" };
  }
  // ::ffff:a.b.c.d — IPv4-mapped: apply the v4 policy to the embedded address.
  if (isZero(0, 4) && h5 === 0xffff) {
    const v4ip = `${h6 >> 8}.${h6 & 0xff}.${h7 >> 8}.${h7 & 0xff}`;
    const inner = checkV4(v4ip);
    return inner.blocked ? { blocked: true, range: `v4-mapped:${inner.range}` } : inner;
  }
  // ::a.b.c.d — the DEPRECATED IPv4-compatible form (::/96 with no ffff
  // marker). Some stacks still route it to the embedded v4 address, so it
  // is a policy-bypass vector; the form is deprecated (RFC 4291 §2.5.5.1),
  // so the whole range is blocked outright rather than screened.
  if (isZero(0, 5)) {
    return { blocked: true, range: "v4-compatible-deprecated" };
  }
  // 64:ff9b::/96 — NAT64: same embedded-v4 treatment.
  if (h0 === 0x64 && h1 === 0xff9b && isZero(2, 5)) {
    const v4ip = `${h6 >> 8}.${h6 & 0xff}.${h7 >> 8}.${h7 & 0xff}`;
    const inner = checkV4(v4ip);
    return inner.blocked ? { blocked: true, range: `nat64:${inner.range}` } : inner;
  }
  if ((h0 & 0xffc0) === 0xfe80) return { blocked: true, range: "link-local" };
  if ((h0 & 0xfe00) === 0xfc00) return { blocked: true, range: "unique-local" };
  if ((h0 & 0xff00) === 0xff00) return { blocked: true, range: "multicast" };
  if (h0 === 0x2001 && h1 === 0x0db8) return { blocked: true, range: "documentation" };
  return { blocked: false };
}

/** Verdict for one resolved address (IPv4 or IPv6). Unparseable ⇒ blocked. */
export function checkAddress(ip: string): AddressVerdict {
  if (ip.includes(":")) return checkV6(ip);
  return checkV4(ip);
}
