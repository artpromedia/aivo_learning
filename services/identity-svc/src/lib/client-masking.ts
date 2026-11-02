/**
 * Round 2 D1: coarse, non-identifying forms of a client IP address and user
 * agent for operator-facing READS (impersonation history).
 *
 * The raw values stay where they are needed: the impersonation_sessions row
 * and the hash-chained audit events written on start/stop/history reads keep
 * them for a security investigation, read under `audit.read`. A list read
 * that any impersonation reviewer can page through only needs to tell
 * sessions apart ("same office network, same browser"), so it gets:
 *
 *   - maskIp:    IPv4 → its /24 network (`203.0.113.0/24`); IPv6 → its /48
 *                (`2001:db8:1::/48`); an IPv4-mapped IPv6 address is treated
 *                as IPv4. Anything unparseable → null (never echoed raw).
 *   - uaFamily:  "<browser or client> on <OS>" from a fixed vocabulary
 *                (`Chrome on macOS`, `Safari on iOS`, `curl`), else "Other".
 *                No version numbers, device models or build strings.
 */

const IPV4_RE = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

function maskIpv4(ip: string): string | null {
  const m = IPV4_RE.exec(ip);
  if (!m) return null;
  const parts = m.slice(1, 5).map(Number);
  if (parts.some((p) => p > 255)) return null;
  return `${parts[0]}.${parts[1]}.${parts[2]}.0/24`;
}

/** Expand an IPv6 address to 8 hextets, or null when it is not one. */
function expandIpv6(ip: string): number[] | null {
  if (!/^[0-9a-f:]+$/i.test(ip) || ip.split("::").length > 2) return null;
  const [head, tail] = ip.includes("::") ? ip.split("::") : [ip, null];
  const h = head ? head.split(":") : [];
  const t = tail ? tail.split(":") : [];
  if ([...h, ...t].some((x) => x.length === 0 || x.length > 4)) return null;
  const missing = 8 - h.length - t.length;
  if (tail === null ? missing !== 0 : missing < 1) return null;
  return [...h, ...Array(tail === null ? 0 : missing).fill("0"), ...t].map((x) => parseInt(x, 16));
}

export function maskIp(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  let ip = raw.trim();
  if (!ip) return null;
  // x-forwarded-for style lists: the first hop is the client.
  if (ip.includes(",")) ip = ip.split(",")[0]!.trim();
  // Strip a zone id or brackets/port forms.
  ip = ip.replace(/^\[|\](:\d+)?$/g, "").replace(/%.*$/, "");
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(ip);
  if (mapped) return maskIpv4(mapped[1]!);
  if (IPV4_RE.test(ip)) return maskIpv4(ip);
  const hextets = expandIpv6(ip);
  if (!hextets) return null;
  const prefix = hextets.slice(0, 3).map((x) => x.toString(16));
  return `${prefix.join(":")}::/48`;
}

const CLIENTS: Array<[RegExp, string]> = [
  [/\bEdg(e|A|iOS)?\//, "Edge"],
  [/\bOPR\/|\bOpera\b/, "Opera"],
  [/\bSamsungBrowser\//, "Samsung Internet"],
  [/\bFirefox\/|\bFxiOS\//, "Firefox"],
  [/\bCriOS\/|\bChrome\//, "Chrome"],
  [/\bExpo\b|\bExponent\b|\bokhttp\/|\bCFNetwork\//, "Mobile app"],
  [/\bSafari\//, "Safari"],
  [/^curl\//i, "curl"],
  [/\bnode-fetch\b|\bundici\b|^node\b/i, "Node.js client"],
  [/\bPostmanRuntime\//, "Postman"],
];

const SYSTEMS: Array<[RegExp, string]> = [
  [/\biPhone\b|\biPad\b|\biPod\b|\biOS\b/, "iOS"],
  [/\bAndroid\b/, "Android"],
  [/\bCrOS\b/, "ChromeOS"],
  [/\bWindows\b/, "Windows"],
  [/\bMac OS X\b|\bMacintosh\b|\bDarwin\b/, "macOS"],
  [/\bLinux\b/, "Linux"],
];

export function uaFamily(raw: string | null | undefined): string | null {
  if (typeof raw !== "string" || raw.trim() === "") return null;
  const ua = raw.slice(0, 512);
  const client = CLIENTS.find(([re]) => re.test(ua))?.[1] ?? null;
  const os = SYSTEMS.find(([re]) => re.test(ua))?.[1] ?? null;
  if (client && os) return `${client} on ${os}`;
  return client ?? (os ? `Other on ${os}` : "Other");
}
