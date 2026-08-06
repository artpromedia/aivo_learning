/**
 * Client-side read-state helpers for the customer admin dashboards
 * (enterprise-admin SPEC §3). The contract lives in
 * @aivo/admin-contracts/read-state — shared with admin-svc, which produces
 * the envelope. These helpers only interpret it; they never invent data.
 */
import {
  freshnessOf,
  isReadable,
  worstState,
  type AdminReadState,
  type AdminReadStateEnvelope,
  type AdminSourceRead,
} from "@aivo/admin-contracts/read-state";

export { freshnessOf, isReadable, worstState };
export type { AdminReadState, AdminReadStateEnvelope, AdminSourceRead };

/**
 * The envelope entry for a named source. A payload from a pre-envelope
 * server (or a source the envelope doesn't know) reads as `unavailable` —
 * the honest default: we cannot claim a number we cannot attribute.
 */
export function sourceOf(
  envelope: AdminReadStateEnvelope | undefined,
  key: string,
): AdminSourceRead {
  return (
    envelope?.sources?.[key] ?? {
      state: "unavailable",
      readAt: "",
      reasonCode: "envelope_missing",
      retryable: true,
    }
  );
}

/** Weakest state across the named sources (for figures derived from several). */
export function stateOf(
  envelope: AdminReadStateEnvelope | undefined,
  ...keys: string[]
): AdminReadState {
  return worstState(...keys.map((key) => sourceOf(envelope, key).state));
}

export interface SnapshotView {
  /** Worst state across every source in the envelope. */
  state: AdminReadState;
  /** When the serving read happened (first source's readAt). */
  readAt: string | null;
  /** Names of sources that cannot render numbers right now. */
  unreadable: string[];
  /** Total number of sources the envelope reports. */
  total: number;
}

/** Page-level snapshot for the scope header chip. */
export function snapshotOf(envelope: AdminReadStateEnvelope | undefined): SnapshotView {
  const entries = Object.entries(envelope?.sources ?? {});
  if (entries.length === 0) {
    return { state: "unavailable", readAt: null, unreadable: [], total: 0 };
  }
  const unreadable = entries
    .filter(([, read]) => !isReadable(read.state))
    .map(([key]) => key);
  return {
    state: worstState(...entries.map(([, read]) => read.state)),
    readAt: entries[0][1].readAt || null,
    unreadable,
    total: entries.length,
  };
}
