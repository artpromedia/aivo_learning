/**
 * C9 (WS3): the one gate in front of every local ops fixture.
 *
 * Local fixture data (seed-ops-fixtures.ts) populates the provider
 * registry, model readiness and tutor-ops readiness/traces so those
 * consoles can be developed without production traffic. It must NEVER run
 * against production or staging, whatever else is configured. The rule is
 * an allowlist, not a denylist — every condition must hold:
 *
 *   1. AIVO_LOCAL_FIXTURES=1 (an explicit opt-in);
 *   2. NODE_ENV is exactly "development" or "test" (unset is refused: a
 *      deploy that forgot NODE_ENV is not thereby local);
 *   3. no deployment-environment variable names a production, staging or
 *      live environment (NODE_ENV, ENV, APP_ENV, AIVO_ENV, DEPLOY_ENV,
 *      DEPLOYMENT_ENV, ENVIRONMENT, RAILWAY_ENVIRONMENT, VERCEL_ENV);
 *   4. the target database host is local (localhost, loopback, a unix
 *      socket, or a compose service name: postgres / db /
 *      host.docker.internal).
 *
 * Callers assert BEFORE touching any database handle.
 */

export const LOCAL_FIXTURE_FLAG = "AIVO_LOCAL_FIXTURES";

/** Variables that name a deployment environment on the platforms we use. */
export const DEPLOYMENT_ENV_VARS = [
  "NODE_ENV",
  "ENV",
  "APP_ENV",
  "AIVO_ENV",
  "DEPLOY_ENV",
  "DEPLOYMENT_ENV",
  "ENVIRONMENT",
  "RAILWAY_ENVIRONMENT",
  "VERCEL_ENV",
] as const;

const DEPLOYED_RE = /prod|stag|live/i;
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]", "postgres", "db", "host.docker.internal"]);

export type LocalFixtureRefusal =
  | "flag_not_set"
  | "node_env_not_local"
  | "deployed_environment_marker"
  | "database_url_missing"
  | "database_not_local";

export interface LocalFixtureDecision {
  allowed: boolean;
  reason?: LocalFixtureRefusal;
  /** The variable or host that caused a refusal (never a secret). */
  detail?: string;
}

export class LocalFixtureRefusedError extends Error {
  constructor(
    public readonly reason: LocalFixtureRefusal,
    public readonly detail?: string,
  ) {
    super(`local ops fixtures refused: ${reason}${detail ? ` (${detail})` : ""}`);
    this.name = "LocalFixtureRefusedError";
  }
}

function hostOf(databaseUrl: string): string | null {
  try {
    const u = new URL(databaseUrl);
    // postgres:///db?host=/var/run/postgresql — a unix socket.
    if (!u.hostname) return "";
    return u.hostname.toLowerCase();
  } catch {
    return null;
  }
}

export function decideLocalFixtures(
  env: Record<string, string | undefined> = process.env,
  databaseUrl: string | undefined = env.DATABASE_URL,
): LocalFixtureDecision {
  if (env[LOCAL_FIXTURE_FLAG] !== "1") return { allowed: false, reason: "flag_not_set" };
  if (env.NODE_ENV !== "development" && env.NODE_ENV !== "test") {
    return { allowed: false, reason: "node_env_not_local", detail: "NODE_ENV" };
  }
  for (const name of DEPLOYMENT_ENV_VARS) {
    const value = env[name];
    if (typeof value === "string" && DEPLOYED_RE.test(value)) {
      return { allowed: false, reason: "deployed_environment_marker", detail: name };
    }
  }
  if (!databaseUrl) return { allowed: false, reason: "database_url_missing" };
  const host = hostOf(databaseUrl);
  if (host === null || (host !== "" && !LOCAL_HOSTS.has(host))) {
    return { allowed: false, reason: "database_not_local", detail: host ?? "unparseable" };
  }
  return { allowed: true };
}

/** Throws LocalFixtureRefusedError unless every local-only condition holds. */
export function assertLocalFixtureEnvironment(
  env: Record<string, string | undefined> = process.env,
  databaseUrl: string | undefined = env.DATABASE_URL,
): void {
  const d = decideLocalFixtures(env, databaseUrl);
  if (!d.allowed) throw new LocalFixtureRefusedError(d.reason!, d.detail);
}

// ── DB-05: Manual fixture seeder target isolation guard ──────────────────────

const SEED_ENV_VARS = [...DEPLOYMENT_ENV_VARS, "AIVO_DEPLOY_ENV"] as const;
const PROD_OR_LIVE_RE = /(?:^|[^a-z])(prod|production|live)(?:[^a-z]|$)|aivo[-_]?prod/i;
const ALLOWED_SEED_ENVS = new Set(["development", "test", "local", "ci", "staging_disposable"]);

export type IsolatedSeedRefusal =
  | "database_url_missing"
  | "database_url_unparseable"
  | "production_environment_marker"
  | "environment_unknown_or_ambiguous"
  | "production_database_target"
  | "database_name_missing"
  | "unknown_or_remote_database_host";

export interface IsolatedSeedDecision {
  allowed: boolean;
  reason?: IsolatedSeedRefusal;
  detail?: string;
}

export class IsolatedSeedTargetRefusedError extends Error {
  constructor(
    public readonly seedName: string,
    public readonly reason: IsolatedSeedRefusal,
    public readonly detail?: string,
  ) {
    super(`[${seedName}] refused to seed database: ${reason}${detail ? ` (${detail})` : ""}`);
    this.name = "IsolatedSeedTargetRefusedError";
  }
}

function parseDatabaseTarget(databaseUrl: string): { host: string; dbName: string } | null {
  try {
    const u = new URL(databaseUrl);
    if (!/^postgres(?:ql)?:$/i.test(u.protocol)) return null;
    const host = (u.hostname || "").toLowerCase();
    const dbName = decodeURIComponent((u.pathname || "").replace(/^\/+/, "")).trim();
    return { host, dbName };
  } catch {
    return null;
  }
}

/**
 * DB-05: Fail-closed pre-write guard for manual fixture seeders
 * (`seed-demo`, `seed-enterprise-qa`, `seed-release-certification`).
 * Rejects production, unknown, and ambiguous targets BEFORE opening a DB
 * connection or issuing any write.
 */
export function decideIsolatedSeedTarget(
  env: Record<string, string | undefined> = process.env,
  databaseUrl: string | undefined = env.DATABASE_URL,
): IsolatedSeedDecision {
  if (!databaseUrl || !databaseUrl.trim()) {
    return { allowed: false, reason: "database_url_missing" };
  }
  const target = parseDatabaseTarget(databaseUrl.trim());
  if (!target) {
    return { allowed: false, reason: "database_url_unparseable" };
  }

  // 1. Unconditionally reject any production or live environment marker.
  for (const name of SEED_ENV_VARS) {
    const value = env[name];
    if (typeof value === "string" && value.trim() && PROD_OR_LIVE_RE.test(value)) {
      return { allowed: false, reason: "production_environment_marker", detail: name };
    }
  }

  // 2. Unconditionally reject any database host or database name carrying prod/live markers.
  if ((target.host && PROD_OR_LIVE_RE.test(target.host)) || PROD_OR_LIVE_RE.test(target.dbName)) {
    return {
      allowed: false,
      reason: "production_database_target",
      detail: target.host || target.dbName || "url",
    };
  }

  // 3. Require an explicit non-empty database name (never an ambiguous default).
  if (!target.dbName) {
    return { allowed: false, reason: "database_name_missing" };
  }

  // 4. Require an explicitly recognized non-production target environment.
  const declaredEnv = (env.AIVO_SEED_TARGET_ENV ?? env.NODE_ENV ?? "").trim().toLowerCase();
  if (!declaredEnv || !ALLOWED_SEED_ENVS.has(declaredEnv)) {
    return {
      allowed: false,
      reason: "environment_unknown_or_ambiguous",
      detail: declaredEnv || "unset",
    };
  }

  // 5. Require a local/disposable host OR an explicitly allowlisted disposable host.
  const isLocalHost = target.host === "" || LOCAL_HOSTS.has(target.host);
  if (!isLocalHost) {
    const allowedRemote = (env.AIVO_SEED_ALLOW_DISPOSABLE_HOST ?? "").trim().toLowerCase();
    const explicitDisposableEnv = (env.AIVO_SEED_TARGET_ENV ?? "").trim().toLowerCase();
    const authorizedRemote =
      Boolean(allowedRemote) &&
      allowedRemote === target.host &&
      (explicitDisposableEnv === "ci" || explicitDisposableEnv === "staging_disposable");
    if (!authorizedRemote) {
      return {
        allowed: false,
        reason: "unknown_or_remote_database_host",
        detail: target.host,
      };
    }
  }

  return { allowed: true };
}

/** Throws IsolatedSeedTargetRefusedError unless the database target is an isolated non-production target. */
export function assertIsolatedSeedTarget(
  seedName: string,
  env: Record<string, string | undefined> = process.env,
  databaseUrl: string | undefined = env.DATABASE_URL,
): void {
  const decision = decideIsolatedSeedTarget(env, databaseUrl);
  if (!decision.allowed) {
    throw new IsolatedSeedTargetRefusedError(seedName, decision.reason!, decision.detail);
  }
}

