/**
 * Fastify `trustProxy` from an explicit list of proxy ranges (SEC-2).
 *
 * `trustProxy: true` believes every `X-Forwarded-For` hop, so any client can
 * choose its own `request.ip` and mint a fresh rate-limit bucket per request.
 * Services instead trust forwarded headers only from the ingress / gateway
 * ranges the deployment names:
 *
 *   <SERVICE>_TRUSTED_PROXY_CIDRS   service-specific (e.g. IDENTITY_TRUSTED_PROXY_CIDRS)
 *   TRUSTED_PROXY_CIDRS             generic fallback for every service
 *
 * Comma-separated IPs / CIDRs (or proxy-addr's `loopback`, `linklocal`,
 * `uniquelocal`). Unset or empty means trust none: `request.ip` is the
 * socket peer. A range that covers every address (`0.0.0.0/0`, `::/0`) is
 * the same as `trustProxy: true` and is refused in production.
 */

const NAMED_RANGES = new Set(["loopback", "linklocal", "uniquelocal"]);
const TRUST_EVERYONE = new Set(["0.0.0.0/0", "::/0", "*"]);
const IPV4_CIDR_RE = /^(\d{1,3})(\.\d{1,3}){3}(\/\d{1,2})?$/;
const IPV6_CIDR_RE = /^[0-9a-fA-F:.]+(\/\d{1,3})?$/;

export class TrustedProxyConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TrustedProxyConfigError";
  }
}

function parseList(raw: string, varName: string, production: boolean): string[] {
  const entries = raw
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
  for (const entry of entries) {
    if (TRUST_EVERYONE.has(entry)) {
      if (production) {
        throw new TrustedProxyConfigError(`${varName} must not trust every address (${entry}) in production`);
      }
      continue;
    }
    if (NAMED_RANGES.has(entry)) continue;
    if (entry.includes(":") ? IPV6_CIDR_RE.test(entry) : IPV4_CIDR_RE.test(entry)) continue;
    throw new TrustedProxyConfigError(`${varName} has an entry that is not an IP or CIDR range`);
  }
  return entries;
}

/**
 * The value to pass as Fastify's `trustProxy`: the configured list, or
 * `false` (trust none) when nothing is configured. The service-specific
 * variable wins when it is set at all (even empty), so a service can opt out
 * of the generic list.
 */
export function trustedProxySetting(
  serviceVar?: string,
  env: NodeJS.ProcessEnv = process.env,
): string[] | false {
  const production = env.NODE_ENV === "production";
  const specific = serviceVar ? env[serviceVar] : undefined;
  if (serviceVar && typeof specific === "string") {
    const list = parseList(specific, serviceVar, production);
    return list.length > 0 ? list : false;
  }
  const generic = env.TRUSTED_PROXY_CIDRS;
  if (typeof generic === "string") {
    const list = parseList(generic, "TRUSTED_PROXY_CIDRS", production);
    return list.length > 0 ? list : false;
  }
  return false;
}
