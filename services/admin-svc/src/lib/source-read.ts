/**
 * Per-source read-state helpers for the customer overview read models
 * (redesign P0-2 / SPEC §18-2). Mirrors the shared @aivo/admin-contracts
 * AdminReadState vocabulary — only the states a live DB aggregate can
 * produce appear here. Every logical source read resolves INDEPENDENTLY:
 * a failure degrades one section of the payload to `unavailable`, never
 * 500s the dashboard, and never becomes a fabricated zero.
 */

export type SourceReadState =
  | "ok"
  | "empty"
  | "partial"
  | "stale"
  | "not_configured"
  | "permission_limited"
  | "unavailable";

export interface SourceEnvelope {
  state: SourceReadState;
  /** When THIS handler read the source — ISO 8601 UTC. */
  readAt: string;
  /** Backend data timestamp when one genuinely exists (e.g. last snapshot day). */
  sourceAsOf?: string;
  /** Named sub-sources that failed, for `partial`. */
  missingSources?: string[];
  /** Machine reason for a failed read. */
  reasonCode?: string;
  retryable?: boolean;
  /**
   * For `stale`: when the served last-known-good envelope was originally
   * VERIFIED (saved after a successful authorized read). The UI renders
   * this as the honest data age; it is never the current readAt.
   */
  snapshotAt?: string;
  /**
   * Groups sources that failed for one shared reason so the dashboard can
   * present ONE parent incident instead of N identical warnings (design
   * handoff `failureDomain`). All eight overview aggregates share
   * "district-overview".
   */
  failureDomain?: string;
}

/**
 * Run one logical source read so it can NEVER reject: failures resolve to
 * `{ ok: false }` and degrade only their own section of the payload.
 */
export async function attempt<T>(read: () => Promise<T>): Promise<
  { ok: true; value: T } | { ok: false; reason: string }
> {
  try {
    return { ok: true, value: await read() };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : "query_failed" };
  }
}

export function envelopeOf(
  result: { ok: boolean },
  readAt: string,
  opts: { empty?: boolean; sourceAsOf?: string } = {},
): SourceEnvelope {
  if (!result.ok) {
    return { state: "unavailable", readAt, reasonCode: "query_failed", retryable: true };
  }
  return {
    state: opts.empty ? "empty" : "ok",
    readAt,
    ...(opts.sourceAsOf ? { sourceAsOf: opts.sourceAsOf } : {}),
  };
}
