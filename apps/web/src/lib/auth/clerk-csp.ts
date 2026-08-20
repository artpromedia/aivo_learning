/**
 * Clerk origins for the web Content-Security-Policy.
 *
 * The Clerk Frontend API host is encoded in the PUBLISHABLE key itself —
 * pk_(test|live)_<base64("frontend-api-host$")> — the same derivation the
 * seeding guard (scripts/ops/vault-seed-paths.sh) and the instance verifier
 * (scripts/ops/clerk_verify_instance.py) use, so the CSP and the seeded
 * issuer can never disagree about which instance is meant.
 *
 * Fail-closed contract: a key that does not decode to a syntactically valid
 * hostname contributes NOTHING to the policy — the CSP is never widened by a
 * malformed value and never syntactically broken by one. The STATIC allowlist
 * (Clerk dev instances + both AIVO custom domains) always ships, so a bad key
 * degrades to "the known instances still work", not to a dead sign-in page.
 *
 * When CLERK_ISSUER / NEXT_PUBLIC_CLERK_ISSUER is configured, the derived
 * host must also match the issuer's host — a publishable key from a different
 * instance than the one identity-svc trusts is a seeding mistake, and
 * widening the CSP toward it would only make the mismatch harder to see.
 *
 * Runs in the edge runtime (middleware): no Node-only APIs — atob only.
 */

/** Clerk development instances (pk_test): one wildcard covers them all. */
export const CLERK_DEV_HOST_PATTERN = "https://*.clerk.accounts.dev";
/** AIVO's Clerk custom domains (docs/auth/clerk-dashboard-configuration.md). */
export const CLERK_STAGING_HOST = "clerk.staging.aivolearning.com";
export const CLERK_PRODUCTION_HOST = "clerk.aivolearning.com";
/** Cloudflare Turnstile — Clerk's bot-protection widget. */
export const TURNSTILE_ORIGIN = "https://challenges.cloudflare.com";
/** Clerk's avatar/image CDN. */
export const CLERK_IMG_ORIGIN = "https://img.clerk.com";

/** RFC 1123 hostname: labels start AND end alphanumeric, dot-separated, no
 *  scheme/port/path/wildcard. */
const HOSTNAME_RE = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/;

/**
 * Decode the Frontend API host out of a Clerk publishable key. Returns null
 * on ANY malformation (wrong prefix, undecodable base64, non-hostname decode)
 * — the caller must treat null as "add nothing", never as an error page.
 */
export function deriveClerkFrontendApiHost(publishableKey: string | undefined | null): string | null {
  const key = (publishableKey ?? "").trim();
  const match = /^pk_(test|live)_(.+)$/.exec(key);
  if (!match) return null;
  const payload = match[2] + "=".repeat((4 - (match[2].length % 4)) % 4);
  let decoded: string;
  try {
    decoded = atob(payload);
  } catch {
    return null;
  }
  const host = decoded.replace(/\$+$/, "").trim().toLowerCase();
  if (host.length === 0 || host.length > 253 || !HOSTNAME_RE.test(host)) return null;
  return host;
}

/** Host of the configured Clerk issuer URL, or null when unset/malformed. */
export function clerkIssuerHost(env: NodeJS.ProcessEnv = process.env): string | null {
  const raw = (env.NEXT_PUBLIC_CLERK_ISSUER ?? env.CLERK_ISSUER ?? "").trim();
  if (!raw) return null;
  try {
    const host = new URL(raw).hostname.toLowerCase();
    return HOSTNAME_RE.test(host) ? host : null;
  } catch {
    return null;
  }
}

export interface ClerkCspOrigins {
  script: string[];
  connect: string[];
  img: string[];
  frame: string[];
}

/**
 * The Clerk origin set for this deployment: the static allowlist plus (when
 * it validates) the Frontend API host derived from the publishable key.
 */
export function clerkCspOrigins(env: NodeJS.ProcessEnv = process.env): ClerkCspOrigins {
  const staticHosts = [
    CLERK_DEV_HOST_PATTERN,
    `https://${CLERK_STAGING_HOST}`,
    `https://${CLERK_PRODUCTION_HOST}`,
  ];

  const derived = deriveClerkFrontendApiHost(env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);
  const issuer = clerkIssuerHost(env);
  const extra: string[] = [];
  if (
    derived !== null &&
    // Issuer configured → the key must describe the same instance (fail closed).
    (issuer === null || issuer === derived) &&
    // Already covered by the static allowlist → nothing to add.
    derived !== CLERK_STAGING_HOST &&
    derived !== CLERK_PRODUCTION_HOST &&
    !derived.endsWith(".clerk.accounts.dev")
  ) {
    extra.push(`https://${derived}`);
  }

  const hosts = [...staticHosts, ...extra];
  return {
    script: [...hosts, TURNSTILE_ORIGIN],
    connect: hosts,
    img: [CLERK_IMG_ORIGIN],
    frame: [TURNSTILE_ORIGIN],
  };
}

export interface BuildCspOptions {
  clerkEnabled: boolean;
  /** Development grants 'unsafe-eval' (webpack eval-source-maps / Fast Refresh). */
  dev: boolean;
  clerk: ClerkCspOrigins;
  payScript: string;
  payConnect: string;
  payFrame: string;
  siblingConnect: string;
}

/**
 * Assemble the full CSP header value. Extracted from middleware.ts so every
 * environment posture (development / staging / production, Clerk on/off,
 * malformed key) is unit-testable without booting the edge runtime.
 */
export function buildCsp(opts: BuildCspOptions): string {
  const clerkScript = opts.clerkEnabled ? ` ${opts.clerk.script.join(" ")}` : "";
  const clerkConnect = opts.clerkEnabled ? ` ${opts.clerk.connect.join(" ")}` : "";
  const clerkImg = opts.clerkEnabled ? ` ${opts.clerk.img.join(" ")}` : "";
  const clerkFrame = opts.clerkEnabled ? ` ${opts.clerk.frame.join(" ")}` : "";
  const devUnsafeEval = opts.dev ? " 'unsafe-eval'" : "";

  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${devUnsafeEval} ${opts.payScript}${clerkScript}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob:${clerkImg}`,
    "font-src 'self'",
    `connect-src 'self' ${opts.payConnect} ${opts.siblingConnect}${clerkConnect}`,
    "frame-ancestors 'none'",
    `frame-src 'self' ${opts.payFrame}${clerkFrame}`,
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    // Clerk's client runtime spins up blob: workers for session polling.
    ...(opts.clerkEnabled ? ["worker-src 'self' blob:"] : []),
    "upgrade-insecure-requests",
  ].join("; ");
}
