/**
 * Postgres-backed persistence for the reports-svc singleton store.
 *
 * Mirrors the status-page-svc pattern: at the start of a request we hydrate
 * the in-memory store from the service_runtime_state row; after any write
 * we serialize the store back. This survives restarts (DAILY_QUOTA counters,
 * run state, schedules) without rewriting every callsite to be db-aware.
 *
 * Result buffers (Buffer instances) are JSON-unfriendly, so they are
 * encoded base64 on serialize and rehydrated on deserialize. Production
 * deployments should move large result bodies to object storage with a
 * signed URL pointer — this keeps the migration backwards compatible.
 */
import { eq } from "drizzle-orm";
import { serviceRuntimeState } from "@aivo/db";
import {
  createStore,
  getStore,
  type ReportRun,
  type ReportSchedule,
  type ReportsStore,
} from "./store.js";

const SERVICE_KEY = "reports-svc";

interface SerializedRun extends Omit<ReportRun, "result"> {
  result?: { buffer: string; contentType: string; extension: string };
}

interface SerializedReportsStore {
  runs: SerializedRun[];
  schedules: ReportSchedule[];
  cache: Array<[string, { runId: string; expiresAt: number }]>;
  quota: Array<[string, number]>;
}

function serialize(store: ReportsStore): SerializedReportsStore {
  return {
    runs: [...store.runs.values()].map((r) => ({
      ...r,
      result: r.result
        ? {
            buffer: r.result.buffer.toString("base64"),
            contentType: r.result.contentType,
            extension: r.result.extension,
          }
        : undefined,
    })),
    schedules: [...store.schedules.values()],
    cache: [...store.cache.entries()],
    quota: [...store.quota.entries()],
  };
}

function deserialize(state: SerializedReportsStore): ReportsStore {
  const store = createStore();
  for (const r of state.runs ?? []) {
    const run: ReportRun = {
      ...r,
      result: r.result
        ? {
            buffer: Buffer.from(r.result.buffer, "base64"),
            contentType: r.result.contentType,
            extension: r.result.extension,
          }
        : undefined,
    };
    store.runs.set(run.id, run);
  }
  for (const s of state.schedules ?? []) {
    store.schedules.set(s.id, s);
  }
  for (const [k, v] of state.cache ?? []) {
    store.cache.set(k, v);
  }
  for (const [k, v] of state.quota ?? []) {
    store.quota.set(k, v);
  }
  return store;
}

function replaceStore(next: ReportsStore): void {
  // The store module exposes only getStore/resetStore — mutate the singleton
  // in place to avoid re-exporting an internal setter.
  const cur = getStore();
  cur.runs.clear();
  for (const [k, v] of next.runs) cur.runs.set(k, v);
  cur.schedules.clear();
  for (const [k, v] of next.schedules) cur.schedules.set(k, v);
  cur.cache.clear();
  for (const [k, v] of next.cache) cur.cache.set(k, v);
  cur.quota.clear();
  for (const [k, v] of next.quota) cur.quota.set(k, v);
}

export async function hydrateReportsStore(db: any): Promise<void> {
  const [row] = await db
    .select({ state: serviceRuntimeState.state })
    .from(serviceRuntimeState)
    .where(eq(serviceRuntimeState.service, SERVICE_KEY))
    .limit(1);
  if (row?.state) {
    replaceStore(deserialize(row.state as SerializedReportsStore));
    return;
  }
  await persistReportsStore(db);
}

export async function persistReportsStore(db: any): Promise<void> {
  const state = serialize(getStore());
  await db
    .insert(serviceRuntimeState)
    .values({ service: SERVICE_KEY, state, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: serviceRuntimeState.service,
      set: { state, updatedAt: new Date() },
    });
}
