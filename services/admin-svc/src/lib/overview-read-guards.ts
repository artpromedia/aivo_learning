import type { SourceEnvelope } from "./source-read.js";

// COUNT and COALESCE queries always return exactly one row, even for an
// empty district. Throw inside boundedAttempt so a broken driver response
// degrades its own source and cannot replace a verified snapshot.
export function aggregateRow(result: { rows: unknown[] } | unknown[]): Record<string, unknown> {
  const rows = Array.isArray(result) ? result : result?.rows;
  if (!Array.isArray(rows) || rows.length !== 1 || !rows[0] || typeof rows[0] !== "object") {
    throw new Error("invalid_aggregate_row");
  }
  return rows[0] as Record<string, unknown>;
}

export function requiredCount(value: unknown): number {
  const n = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
  if (typeof n !== "number" || !Number.isSafeInteger(n) || n < 0) {
    throw new Error("invalid_aggregate_count");
  }
  return n;
}

export function requiredBoolean(value: unknown): boolean {
  if (typeof value !== "boolean") throw new Error("invalid_aggregate_boolean");
  return value;
}

export function previewRows(value: unknown): unknown[] {
  const rows: unknown = typeof value === "string" ? JSON.parse(value) : value;
  if (!Array.isArray(rows) || rows.some((r) => !r || typeof r !== "object")) {
    throw new Error("invalid_aggregate_preview");
  }
  return rows;
}

/** Both inputs are available. Inherit the oldest actual snapshot on fallback. */
export function setupFreshness(
  readAt: string,
  schools: SourceEnvelope,
  setup: SourceEnvelope,
  failureDomain: string,
): SourceEnvelope {
  const stale = [schools, setup].filter((input) => input.state === "stale");
  if (!stale.length) return { state: "ok", readAt };
  // Snapshot timestamps are UTC ISO strings from the snapshot store.
  const oldest = stale.sort((a, b) => (a.snapshotAt ?? "").localeCompare(b.snapshotAt ?? ""))[0]!;
  return {
    state: "stale",
    readAt,
    snapshotAt: oldest.snapshotAt,
    reasonCode: oldest.reasonCode,
    retryable: oldest.retryable,
    failureDomain,
  };
}
