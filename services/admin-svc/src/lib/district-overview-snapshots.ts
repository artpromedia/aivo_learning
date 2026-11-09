/**
 * Last-known-good district overview snapshots (WS-D).
 *
 * One row per (tenant, period, contract version, source key), holding the
 * last VERIFIED envelope — an envelope is saved only after a successful,
 * AUTHORIZED read (the route's auth gate runs before the read; nothing on
 * a 401/403 path ever reaches this store, so permission-denied responses
 * are never cached or replayed). The composite primary key carries the
 * tenant id, so cross-tenant collision is structurally impossible and a
 * tenant's rows purge with the tenant (FK ON DELETE CASCADE) or through
 * {@link purgeDistrictOverviewSnapshots} on data-lifecycle events.
 *
 * Serving rules (fresh / stale / gone are three DIFFERENT facts):
 *   - a live read that succeeded is FRESH — snapshots are not consulted;
 *   - a failed read with a snapshot younger than the max-stale window is
 *     served as state="stale" with `snapshotAt` (when it was verified) and
 *     the original `sourceAsOf` preserved — data age is always honest;
 *   - a failed read with no snapshot (or one past max-stale) stays
 *     "unavailable" — old enough data is worse than an honest outage.
 */
import { sql } from "drizzle-orm";
import { createCounter, createHistogram, type Logger } from "@aivo/observability";
import type { SourceEnvelope } from "./source-read.js";

/** Envelope states that may be persisted as last-known-good. */
const SAVEABLE_STATES = new Set(["ok", "empty"]);

export interface SnapshotStoreOptions {
  db: { execute: (q: any) => Promise<any> };
  log: Logger;
  /**
   * Maximum age a snapshot may be served at (default 7 days). Past this,
   * a failed source reports unavailable rather than data old enough to
   * mislead. Env: DISTRICT_OVERVIEW_SNAPSHOT_MAX_STALE_MS.
   */
  maxStaleMs?: number;
  now?: () => Date;
}

export interface SavedSectionEnvelope {
  sourceKey: string;
  envelope: SourceEnvelope & { data: unknown };
}

const hits = createCounter("district_overview_snapshot_events_total", ["event"]);
const servedAge = createHistogram(
  "district_overview_snapshot_served_age_seconds",
  [60, 300, 900, 3600, 14400, 43200, 86400, 259200, 604800],
  [],
);

export function snapshotConfigFromEnv(env: Record<string, string | undefined> = process.env) {
  const parse = (name: string, fallback: number) => {
    const raw = Number(env[name]);
    return Number.isFinite(raw) && raw > 0 ? raw : fallback;
  };
  return {
    /** How long a fully assembled read may be reused by the coalescer. */
    freshWindowMs: parse("DISTRICT_OVERVIEW_FRESH_WINDOW_MS", 15_000),
    /** Oldest snapshot the fallback path may serve. */
    maxStaleMs: parse("DISTRICT_OVERVIEW_SNAPSHOT_MAX_STALE_MS", 7 * 24 * 3600 * 1000),
  };
}

export interface DistrictOverviewSnapshotStore {
  /**
   * Load every stored envelope for (tenant, period, contract version),
   * keyed by source. Bounded: at most one row per source key.
   */
  load(
    tenantId: string,
    periodKey: string,
    contractVersion: number,
  ): Promise<Map<string, { envelope: SourceEnvelope & { data: unknown }; savedAt: Date }>>;
  /**
   * Persist the verified envelopes of a successful authorized read.
   * Tracked (never fire-and-forget): failures are logged + counted, and
   * the returned promise lets callers/tests await completion.
   */
  save(
    tenantId: string,
    periodKey: string,
    contractVersion: number,
    sections: SavedSectionEnvelope[],
  ): Promise<void>;
  /** Remove every snapshot a tenant owns (tenant deletion / lifecycle). */
  purgeTenant(tenantId: string): Promise<number>;
  /** Serve-from-snapshot decision for one failed source. */
  toStaleEnvelope(
    stored: { envelope: SourceEnvelope & { data: unknown }; savedAt: Date } | undefined,
    failure: { reasonCode: string; retryable: boolean },
    readAt: string,
  ): (SourceEnvelope & { data: unknown }) | null;
}

export function createDistrictOverviewSnapshotStore(
  options: SnapshotStoreOptions,
): DistrictOverviewSnapshotStore {
  const { db, log } = options;
  const maxStaleMs = options.maxStaleMs ?? snapshotConfigFromEnv().maxStaleMs;
  const now = options.now ?? (() => new Date());

  return {
    async load(tenantId, periodKey, contractVersion) {
      const out = new Map<string, { envelope: SourceEnvelope & { data: unknown }; savedAt: Date }>();
      try {
        const res: any = await db.execute(sql`
          SELECT source_key, envelope, saved_at
          FROM district_overview_snapshots
          WHERE tenant_id = ${tenantId}
            AND period_key = ${periodKey}
            AND contract_version = ${contractVersion}
        `);
        for (const row of res.rows ?? res) {
          out.set(String(row.source_key), {
            envelope: row.envelope as SourceEnvelope & { data: unknown },
            savedAt: new Date(row.saved_at),
          });
        }
      } catch (err) {
        // A snapshot-store failure must never break the live read: report
        // and return empty (sources degrade to plain unavailable).
        hits.increment(1, { event: "load_failure" });
        log.warn("district_overview_snapshot_load_failed", {
          pg_code: String((err as { cause?: { code?: unknown }; code?: unknown })?.cause?.code ?? (err as { code?: unknown })?.code ?? ""),
        });
      }
      return out;
    },

    async save(tenantId, periodKey, contractVersion, sections) {
      const saveable = sections.filter((s) => SAVEABLE_STATES.has(s.envelope.state));
      if (saveable.length === 0) return;
      try {
        // One statement for the whole batch: a multi-row VALUES upsert.
        const rows = sql.join(
          saveable.map(
            (s) =>
              sql`(${tenantId}::uuid, ${periodKey}, ${contractVersion}::int, ${s.sourceKey}, ${JSON.stringify(s.envelope)}::jsonb, now())`,
          ),
          sql`, `,
        );
        await db.execute(sql`
          INSERT INTO district_overview_snapshots
            (tenant_id, period_key, contract_version, source_key, envelope, saved_at)
          VALUES ${rows}
          ON CONFLICT (tenant_id, period_key, contract_version, source_key)
          DO UPDATE SET envelope = EXCLUDED.envelope, saved_at = EXCLUDED.saved_at
        `);
        hits.increment(saveable.length, { event: "saved" });
      } catch (err) {
        hits.increment(1, { event: "refresh_failure" });
        log.warn("district_overview_snapshot_save_failed", {
          pg_code: String((err as { cause?: { code?: unknown }; code?: unknown })?.cause?.code ?? (err as { code?: unknown })?.code ?? ""),
          sections: saveable.length,
        });
      }
    },

    async purgeTenant(tenantId) {
      const res: any = await db.execute(
        sql`DELETE FROM district_overview_snapshots WHERE tenant_id = ${tenantId}`,
      );
      const purged = Number(res?.count ?? res?.rowCount ?? 0);
      hits.increment(1, { event: "tenant_purged" });
      return purged;
    },

    toStaleEnvelope(stored, failure, readAt) {
      if (!stored) {
        hits.increment(1, { event: "miss" });
        return null;
      }
      const ageMs = now().getTime() - stored.savedAt.getTime();
      if (ageMs > maxStaleMs) {
        hits.increment(1, { event: "expired" });
        return null;
      }
      hits.increment(1, { event: "stale_served" });
      servedAge.record(ageMs / 1000);
      return {
        ...stored.envelope,
        state: "stale",
        readAt,
        // The verified moment: what the UI shows as the data's age.
        snapshotAt: stored.savedAt.toISOString(),
        sourceAsOf: stored.envelope.sourceAsOf ?? stored.savedAt.toISOString(),
        reasonCode: failure.reasonCode,
        retryable: failure.retryable,
      };
    },
  };
}
