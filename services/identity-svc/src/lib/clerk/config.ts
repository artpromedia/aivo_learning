/**
 * Clerk adult-authentication configuration (ADR 0022).
 *
 * AUTH_PROVIDER selects the rollout mode:
 *   - "legacy" (default): every Clerk route in this service refuses (404-safe
 *     503) and nothing here needs to be configured.
 *   - "dual":  Clerk exchange/webhooks are live alongside legacy password
 *     login; per-tenant tenants.auth_provider decides which adults may use
 *     which door.
 *   - "clerk": Clerk is the only adult sign-in; legacy password login is
 *     refused for clerk-mode tenants (break-glass excepted).
 *
 * Fail-closed contract: in production/staging with AUTH_PROVIDER != legacy the
 * process refuses to boot unless the required Clerk configuration is present
 * and shaped correctly. Development may run with Clerk test keys but never
 * silently falls back in prod-like environments.
 *
 * Never log any of these values; CLERK_SECRET_KEY and the webhook signing
 * secret are secrets, and the rest identify the instance.
 */

export type AuthProviderMode = "legacy" | "dual" | "clerk";

export interface ClerkConfig {
  mode: AuthProviderMode;
  secretKey: string;
  /** Instance public key (PEM) for networkless session-token verification. */
  jwtKey: string | null;
  /** Expected `iss` of session tokens, e.g. https://clerk.aivolearning.com */
  issuer: string;
  /** Expected `azp` values (browser/native origins allowed to hold sessions). */
  authorizedParties: string[];
  /** Optional expected `aud`. */
  audience: string | null;
  webhookSigningSecret: string | null;
  parentSignupEnabled: boolean;
  smsEnabled: boolean;
  socialEnabled: boolean;
  /** Gates resolution path 4/5 (verified email/phone match for legacy adults). */
  migrationEnabled: boolean;
}

function boolEnv(name: string, fallback = false): boolean {
  const v = process.env[name];
  if (v === undefined || v === "") return fallback;
  return v === "1" || v.toLowerCase() === "true";
}

function csvEnv(name: string): string[] {
  return (process.env[name] ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export function authProviderMode(): AuthProviderMode {
  const raw = (process.env.AUTH_PROVIDER ?? "legacy").trim().toLowerCase();
  if (raw === "dual" || raw === "clerk") return raw;
  if (raw !== "legacy" && raw !== "") {
    // Unknown value: fail closed to legacy so a typo can never accidentally
    // open the Clerk door; assertClerkBootConfig reports it loudly at boot.
    return "legacy";
  }
  return "legacy";
}

export function clerkEnabled(): boolean {
  return authProviderMode() !== "legacy";
}

let cached: ClerkConfig | null = null;

/** Test hook: clear the memoized config after mutating process.env. */
export function _resetClerkConfigCache(): void {
  cached = null;
}

/**
 * Load (and memoize) the Clerk configuration. Throws when Clerk mode is
 * enabled but the configuration is unusable — callers on the request path
 * should have been protected by assertClerkBootConfig at boot.
 */
export function clerkConfig(): ClerkConfig {
  if (cached) return cached;
  const mode = authProviderMode();
  const secretKey = process.env.CLERK_SECRET_KEY ?? "";
  const issuer = (process.env.CLERK_ISSUER ?? "").replace(/\/+$/, "");
  const jwtKey = process.env.CLERK_JWT_KEY || null;
  const cfg: ClerkConfig = {
    mode,
    secretKey,
    jwtKey,
    issuer,
    authorizedParties: csvEnv("CLERK_AUTHORIZED_PARTIES"),
    audience: process.env.CLERK_AUDIENCE || null,
    webhookSigningSecret: process.env.CLERK_WEBHOOK_SIGNING_SECRET || null,
    parentSignupEnabled: boolEnv("CLERK_PARENT_SIGNUP_ENABLED"),
    smsEnabled: boolEnv("CLERK_SMS_ENABLED"),
    socialEnabled: boolEnv("CLERK_SOCIAL_ENABLED", true),
    migrationEnabled: boolEnv("CLERK_MIGRATION_ENABLED"),
  };
  if (mode !== "legacy") {
    const problems = clerkConfigProblems(cfg);
    if (problems.length > 0) {
      throw new Error(`clerk configuration invalid: ${problems.join("; ")}`);
    }
  }
  cached = cfg;
  return cfg;
}

function clerkConfigProblems(cfg: ClerkConfig): string[] {
  const problems: string[] = [];
  if (!cfg.secretKey) problems.push("CLERK_SECRET_KEY is required");
  else if (!/^sk_(test|live)_/.test(cfg.secretKey)) {
    problems.push("CLERK_SECRET_KEY must be a Clerk secret key (sk_test_/sk_live_)");
  }
  if (!cfg.issuer) problems.push("CLERK_ISSUER is required");
  else if (!/^https:\/\//.test(cfg.issuer)) problems.push("CLERK_ISSUER must be an https URL");
  if (!cfg.jwtKey && !cfg.secretKey) {
    problems.push("CLERK_JWT_KEY (networkless) or CLERK_SECRET_KEY (JWKS) is required");
  }
  if (cfg.authorizedParties.length === 0) {
    problems.push("CLERK_AUTHORIZED_PARTIES must list at least one origin");
  }
  const prodLike = process.env.NODE_ENV === "production" || process.env.NODE_ENV === "staging";
  if (prodLike) {
    if (cfg.secretKey.startsWith("sk_test_") && process.env.NODE_ENV === "production") {
      problems.push("CLERK_SECRET_KEY is a test key — production requires sk_live_");
    }
    if (!cfg.webhookSigningSecret) {
      problems.push("CLERK_WEBHOOK_SIGNING_SECRET is required in production/staging");
    }
    if (!cfg.jwtKey) {
      problems.push("CLERK_JWT_KEY (networkless verification) is required in production/staging");
    }
  }
  return problems;
}

/**
 * Boot-time validation, called from buildApp(). Fatal (throws) in
 * production/staging when Clerk mode is enabled with unusable configuration;
 * logs and continues in development. AUTH_PROVIDER typos are always fatal in
 * prod-like environments — a misspelled mode must never silently mean legacy.
 */
export function assertClerkBootConfig(logger: {
  error: (message: string, data?: Record<string, unknown>) => void;
  warn: (message: string, data?: Record<string, unknown>) => void;
  info: (message: string, data?: Record<string, unknown>) => void;
}): void {
  const prodLike = process.env.NODE_ENV === "production" || process.env.NODE_ENV === "staging";
  const raw = (process.env.AUTH_PROVIDER ?? "legacy").trim().toLowerCase();
  if (raw && !["legacy", "dual", "clerk"].includes(raw)) {
    const msg = `AUTH_PROVIDER="${raw}" is not one of legacy|dual|clerk`;
    if (prodLike) throw new Error(`identity-svc: ${msg}`);
    logger.warn(`${msg} — treating as legacy (dev only)`);
  }
  const mode = authProviderMode();
  if (mode === "legacy") {
    logger.info("clerk adult auth: disabled (AUTH_PROVIDER=legacy)");
    return;
  }
  try {
    _resetClerkConfigCache();
    clerkConfig();
    logger.info(`clerk adult auth: enabled (AUTH_PROVIDER=${mode})`);
  } catch (e) {
    if (prodLike) throw e;
    logger.warn(`clerk adult auth misconfigured — Clerk routes will refuse (dev): ${String(e)}`);
  }
}
