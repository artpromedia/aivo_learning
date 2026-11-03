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
