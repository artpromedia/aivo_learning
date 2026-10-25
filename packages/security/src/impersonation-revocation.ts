/**
 * Impersonation revocation check (launch red-team B11 / G-057; consumed by
 * B12 in every downstream service).
 *
 * `/api/impersonation/stop` and the remote kill switch now stamp
 * `impersonation_sessions.revoked_at`, but the signed impersonation JWT
 * stays cryptographically valid until `imp_exp` (≤ 30 min). This module is
 * the shared "is that session still live?" check a token verifier runs for
 * any request carrying `imp === true`, keyed by the token's `imp_sid` claim
 * (the session row id — the impersonation jti).
 *
 * Deliberately dependency-free (no @aivo/db): each service configures the
 * check once at boot with its own drizzle handle (anything exposing
 * `execute(sql)`) or a custom lookup. Decisions are cached for 30 s so the
 * hot path costs one SELECT per (jti, 30 s) per replica, and a revoked
 * verdict — which can never flip back — is cached for the process lifetime.
 *
 * Fail-posture:
 *   - not configured            → NOT revoked (the service has not opted in;
 *                                 enforcement elsewhere — imp_exp — still
 *                                 applies, and B12 wires each service);
 *   - malformed / unknown jti   → revoked (an imp token whose session row
 *                                 cannot be found was not minted by the
 *                                 current store — refuse it);
 *   - lookup error (DB blip)    → revoked (fail closed: impersonation is a
 *                                 rare, high-privilege flow; a transient
 *                                 refusal beats honoring a stopped session).
 */

/** Minimal drizzle-compatible handle: anything with `.execute(query)`. */
export interface ImpersonationRevocationDb {
  execute: (query: unknown) => Promise<unknown>;
}

/**
 * Custom lookup: `true` = revoked, `false` = live, `null` = row not found
 * (treated as revoked).
 */
export type ImpersonationRevocationLookup = (jti: string) => Promise<boolean | null>;

export interface ImpersonationRevocationConfig {
  /** Drizzle handle used by the default `impersonation_sessions` lookup. */
  db?: ImpersonationRevocationDb;
  /** Overrides the default lookup entirely (tests, non-Postgres stores). */
  lookup?: ImpersonationRevocationLookup;
  /** Cache TTL for "still live" verdicts; default 30 000 ms. */
  cacheTtlMs?: number;
  /**
   * The drizzle `sql` tag from the caller's own drizzle-orm instance. Required
   * with `db` so this package needs no drizzle dependency of its own.
   */
  sqlTag?: (strings: TemplateStringsArray, ...values: unknown[]) => unknown;
}

const DEFAULT_CACHE_TTL_MS = 30_000;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface CacheEntry {
  revoked: boolean;
  expiresAtMs: number;
}

let configured: {
  lookup: ImpersonationRevocationLookup;
  cacheTtlMs: number;
  /** True when the default uuid-keyed Postgres lookup is in play. */
  uuidKeyed: boolean;
} | null = null;
const cache = new Map<string, CacheEntry>();

function toRows(result: unknown): Array<Record<string, unknown>> {
  if (Array.isArray(result)) return result as Array<Record<string, unknown>>;
  const r = result as { rows?: Array<Record<string, unknown>> } | null;
  return r?.rows ?? [];
}

function defaultLookup(
  db: ImpersonationRevocationDb,
  sqlTag: NonNullable<ImpersonationRevocationConfig["sqlTag"]>,
): ImpersonationRevocationLookup {
  return async (jti: string) => {
    const result = await db.execute(
      sqlTag`SELECT revoked_at, ended_at FROM impersonation_sessions WHERE id = ${jti} LIMIT 1`,
    );
    const row = toRows(result)[0];
    if (!row) return null;
    return row.revoked_at != null || row.ended_at != null;
  };
}

/**
 * Wire the revocation check for this process. Call once at boot with either
 * a drizzle handle (+ its `sql` tag) or a custom lookup.
 */
export function configureImpersonationRevocation(config: ImpersonationRevocationConfig): void {
  cache.clear();
  if (config.lookup) {
    configured = {
      lookup: config.lookup,
      cacheTtlMs: config.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS,
      uuidKeyed: false,
    };
    return;
  }
  if (config.db && config.sqlTag) {
    configured = {
      lookup: defaultLookup(config.db, config.sqlTag),
      cacheTtlMs: config.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS,
      uuidKeyed: true,
    };
    return;
  }
  throw new Error(
    "configureImpersonationRevocation requires either `lookup` or both `db` and `sqlTag`",
  );
}

/** Unwire + flush the cache. Test seam only. */
export function resetImpersonationRevocation(): void {
  configured = null;
  cache.clear();
}

/**
 * Is the impersonation session named by `jti` (the token's `imp_sid` claim)
 * revoked? See the module header for the fail-posture table. Verdicts are
 * cached per the configured TTL; a `revoked` verdict is cached for the
 * process lifetime (revocation never un-happens).
 */
export async function isImpersonationRevoked(jti: string, nowMs = Date.now()): Promise<boolean> {
  if (!configured) return false;
  if (typeof jti !== "string" || jti.length === 0) return true;

  const hit = cache.get(jti);
  if (hit && (hit.revoked || hit.expiresAtMs > nowMs)) return hit.revoked;

  // Opportunistic sweep so a scan of random jtis cannot grow the map without
  // bound: drop expired live entries once the map gets large.
  if (cache.size > 10_000) {
    for (const [k, e] of cache) if (!e.revoked && e.expiresAtMs <= nowMs) cache.delete(k);
  }

  let revoked: boolean;
  try {
    // The default lookup binds the jti to a uuid column; refuse non-uuid ids
    // before the query rather than letting Postgres throw (fail closed either
    // way, but without log noise). Custom lookups key sessions as they like.
    const found =
      configured.uuidKeyed && !UUID_RE.test(jti) ? null : await configured.lookup(jti);
    revoked = found === null ? true : found;
  } catch {
    // Fail closed, and do NOT cache: the next request retries the lookup.
    return true;
  }
  cache.set(jti, {
    revoked,
    expiresAtMs: revoked ? Number.MAX_SAFE_INTEGER : nowMs + configured.cacheTtlMs,
  });
  return revoked;
}
