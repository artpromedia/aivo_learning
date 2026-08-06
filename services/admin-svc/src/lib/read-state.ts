/**
 * Per-source read execution for the overview read models (SPEC §3/§18-2).
 *
 * Every overview source resolves independently: a failed sub-read degrades its
 * own card to `unavailable` (with retry) instead of failing the whole page,
 * and the additive `readState` envelope tells the client exactly which
 * sources it may render numbers from. The envelope contract lives in
 * @aivo/admin-contracts (shared with apps/web); this module is the service-side
 * execution half.
 */
import type { AdminSourceRead } from "@aivo/admin-contracts";

/** Outcome of one settled query (or query group member). */
export type Settled<T> = { ok: true; value: T } | { ok: false };

/**
 * Run one query to a settled outcome. The closure form matters: drizzle
 * builders can throw synchronously (bad handle, disposed pool) and that must
 * degrade the source, not 500 the route.
 */
export async function settle<T>(run: () => Promise<T>): Promise<Settled<T>> {
  try {
    return { ok: true, value: await run() };
  } catch {
    return { ok: false };
  }
}

/**
 * The settled value, or the given fallback when the read failed. `T` infers
 * from the fallback: the drizzle handle is untyped (`any`) at this layer, so
 * the fallback literal is the row-shape annotation — the same role the
 * `rows as Array<…>` casts played in the pre-envelope code.
 */
export function valueOr<T>(settled: Settled<unknown>, fallback: T): T {
  return settled.ok ? (settled.value as T) : fallback;
}

/**
 * Envelope entry for a source computed from the given settled parts.
 * Any failed part → `unavailable` (never a number); otherwise `empty` when the
 * caller says the successful read held no observations, else `ok`.
 */
export function sourceState(
  readAt: string,
  parts: Array<Settled<unknown>>,
  opts?: { empty?: boolean },
): AdminSourceRead {
  if (parts.some((part) => !part.ok)) {
    return { state: "unavailable", readAt, reasonCode: "query_failed", retryable: true };
  }
  if (opts?.empty) return { state: "empty", readAt };
  return { state: "ok", readAt };
}

/**
 * Envelope entry for a source the caller's role is not served (role-filtered
 * source registry, SPEC P1-2): the read is never executed, and the payload
 * fields it would populate stay absent/neutral.
 */
export function roleExcluded(readAt: string): AdminSourceRead {
  return {
    state: "permission_limited",
    readAt,
    reasonCode: "role_excluded",
    retryable: false,
  };
}

/**
 * Envelope entry for a capability with no tenant-scoped backing yet (e.g. the
 * district compliance evidence model, SPEC P0-1/§12): renders its state word,
 * never a platform-global stand-in.
 */
export function notConfigured(readAt: string, reasonCode: string): AdminSourceRead {
  return { state: "not_configured", readAt, reasonCode, retryable: false };
}
