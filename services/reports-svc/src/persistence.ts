/**
 * Postgres-backed persistence for the reports-svc singleton store.
 *
 * Mirrors the status-page-svc pattern: at the start of a request we hydrate
 * the in-memory store from the service_runtime_state row; after any write
 * we serialize the store back. This survives restarts (DAILY_QUOTA counters,
 * run state, schedules) without rewriting every callsite to be db-aware.
 *
 * Result bodies live in S3-compatible object storage (src/artifact-store.ts,
 * SSE-KMS encrypted); the row persists only the artifact POINTER
 * ({objectKey, sha256, size, contentType, extension}) — never the bytes.
 * Any replica that hydrates this row can presign a download for the same
 * object, so runs survive restarts and are shared across replicas.
 *
 * Backwards compatibility: rows written before object storage carry a
 * base64 `result.buffer` per run. On load those are converted to a pointer:
 *  - artifact store configured → the run is marked unavailable (410 on
 *    download) with a clear re-run instruction. We deliberately do NOT
 *    re-upload here: hydration runs on EVERY request (onRequest hook), so a
 *    re-upload would repeat an S3+KMS write per request until the next
 *    mutation persists the new pointer, and it would put S3 write
 *    availability on the read hot-path. Marking the artifact unavailable is
 *    the safer, honest option — the report can simply be re-run.
 *  - no artifact store (dev only) → the buffer is rehydrated in-memory so
 *    existing dev state keeps downloading; it is dropped from the row on the
 *    next persist and never re-serialized.
 */
import { eq } from "drizzle-orm";
import { serviceRuntimeState } from "@aivo/db";
import { getArtifactStore, sha256Hex } from "./artifact-store.js";
import {
  createStore,
  getStore,
  type ReportArtifactPointer,
  type ReportRun,
  type ReportSchedule,
  type ReportsStore,
} from "./store.js";

const SERVICE_KEY = "reports-svc";

/** Legacy (pre-object-storage) serialized result: base64 bytes in the row. */
interface LegacySerializedResult {
  buffer: string;
  contentType: string;
  extension: string;
}

interface SerializedRun extends Omit<ReportRun, "resultBuffer"> {
  artifact?: ReportArtifactPointer;
  /** Read-only: present only in rows written before object storage. */
  result?: LegacySerializedResult;
}

interface SerializedReportsStore {
  runs: SerializedRun[];
  schedules: ReportSchedule[];
  cache: Array<[string, { runId: string; expiresAt: number }]>;
  quota: Array<[string, number]>;
}

function serialize(store: ReportsStore): SerializedReportsStore {
  return {
    runs: [...store.runs.values()].map((r) => {
      // Persist the artifact pointer only — result bytes never enter the row.
      const { resultBuffer: _resultBuffer, ...rest } = r;
      return rest;
    }),
    schedules: [...store.schedules.values()],
    cache: [...store.cache.entries()],
    quota: [...store.quota.entries()],
  };
}

function deserialize(state: SerializedReportsStore): ReportsStore {
  const store = createStore();
  for (const r of state.runs ?? []) {
    const { result: legacy, ...rest } = r;
    const run: ReportRun = { ...rest };
    if (!run.artifact && legacy) {
      // Legacy run: bytes were persisted base64 in this row. Convert to a
      // pointer; see the module comment for why we never re-upload here.
      const bytes = Buffer.from(legacy.buffer, "base64");
      const pointer: ReportArtifactPointer = {
        objectKey: null,
        sha256: sha256Hex(bytes),
        size: bytes.byteLength,
        contentType: legacy.contentType,
        extension: legacy.extension,
      };
      if (getArtifactStore()) {
        pointer.unavailableReason =
          "This run predates object-storage artifacts; its bytes were only kept in the " +
          "runtime-state row and are no longer served. Re-run the report to produce a " +
          "stored artifact.";
      } else {
        run.resultBuffer = bytes; // dev fallback keeps old state downloadable.
      }
      run.artifact = pointer;
    }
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
  // Dev fallback: in-memory result bytes are never persisted, so re-hydration
  // would clobber them. Carry them over when the incoming run is the same
  // artifact (matching checksum) and has no bytes of its own.
  for (const [id, run] of next.runs) {
    if (run.resultBuffer || run.artifact?.objectKey || !run.artifact) continue;
    const prev = cur.runs.get(id);
    if (prev?.resultBuffer && prev.artifact?.sha256 === run.artifact.sha256) {
      run.resultBuffer = prev.resultBuffer;
    }
  }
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
