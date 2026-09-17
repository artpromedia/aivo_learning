/**
 * R04 (2026-09-17 recheck): sync jobs previously identified only a
 * (tenantId, connectorId) pair, and the worker picked whichever historical
 * connection matched — reconnect history could decide which grant executed
 * old work, and a targeted course row was loaded by ID alone.
 *
 * These cases pin the binding contract: a job carries the EXACT connection
 * and grant generation it was authorized against; the worker refuses (drops
 * without retry) a job whose connection, grant generation, or targeted
 * course no longer matches, and refuses an ambiguous legacy resolution.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { externalCourses, integrationConnections, integrationSyncLogs } from "@aivo/db";
import { createSyncJobHandler } from "../queue/sync-job-handler.js";
import { InMemorySyncQueue, type SyncJob } from "../queue/retry.js";
import { createPredicateDb } from "./helpers/predicate-db.js";
import * as syncRunner from "../instructional/sync-runner.js";

const TENANT = "tenant-1";
const OTHER_TENANT = "tenant-2";
const CONNECTED_AT = new Date("2026-09-01T00:00:00.000Z");

const CONNECTION_COLUMNS = {
  id: "id",
  tenantId: "tenant_id",
  connectorId: "connector_id",
  status: "status",
  connectedAt: "connected_at",
  config: "config",
};
const COURSE_COLUMNS = { id: "id", connectionId: "connection_id" };
const SYNC_LOG_COLUMNS = { id: "id", status: "status" };

function connectionRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "conn-1",
    tenantId: TENANT,
    connectorId: "google_classroom",
    status: "active",
    connectedAt: CONNECTED_AT,
    config: {},
    ...overrides,
  };
}

function makeDb(opts: {
  connections?: Record<string, unknown>[];
  courses?: Record<string, unknown>[];
  syncLogs?: Record<string, unknown>[];
}) {
  return createPredicateDb([
    { table: integrationConnections, columnMap: CONNECTION_COLUMNS, rows: opts.connections ?? [] },
    { table: externalCourses, columnMap: COURSE_COLUMNS, rows: opts.courses ?? [] },
    { table: integrationSyncLogs, columnMap: SYNC_LOG_COLUMNS, rows: opts.syncLogs ?? [] },
  ]);
}

function makeLogger() {
  const events: any[] = [];
  return {
    events,
    info: (m: any) => events.push({ level: "info", m }),
    warn: (m: any) => events.push({ level: "warn", m }),
    error: (m: any) => events.push({ level: "error", m }),
  };
}

const boundJob: SyncJob = {
  type: "instructional.delta",
  tenantId: TENANT,
  connectorId: "google_classroom",
  connectionId: "conn-1",
  grantGeneration: CONNECTED_AT.toISOString(),
  syncLogId: "log-1",
  attempt: 1,
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("sync job connection/grant binding (R04)", () => {
  it("drops (never retries) a job whose connection was re-authorized since enqueue", async () => {
    const db = makeDb({
      // Reconnect happened: connected_at moved past the job's generation.
      connections: [connectionRow({ connectedAt: new Date("2026-09-10T00:00:00.000Z") })],
      syncLogs: [{ id: "log-1", status: "pending" }],
    });
    const queue = new InMemorySyncQueue();
    const logger = makeLogger();
    const run = vi.spyOn(syncRunner, "runInstructionalJob");
    const handler = createSyncJobHandler({ db, queue, logger });

    await handler({ ...boundJob });

    expect(run).not.toHaveBeenCalled();
    expect(queue.jobs).toHaveLength(0);
    const err = logger.events.find((e) => e.level === "error");
    expect(err?.m?.msg).toBe("sync job refused — binding violation");
    expect(err?.m?.error).toContain("re-authorized");
  });

  it("drops a job whose bound connection now reads a different tenant", async () => {
    const db = makeDb({
      connections: [connectionRow({ tenantId: OTHER_TENANT })],
      syncLogs: [{ id: "log-1", status: "pending" }],
    });
    const queue = new InMemorySyncQueue();
    const logger = makeLogger();
    const run = vi.spyOn(syncRunner, "runInstructionalJob");
    const handler = createSyncJobHandler({ db, queue, logger });

    await handler({ ...boundJob });

    expect(run).not.toHaveBeenCalled();
    expect(queue.jobs).toHaveLength(0);
    expect(logger.events.find((e) => e.level === "error")?.m?.error).toContain(
      "tenant/connector no longer matches",
    );
  });

  it("drops a job whose bound connection is disconnected", async () => {
    const db = makeDb({
      connections: [connectionRow({ status: "disconnected" })],
      syncLogs: [{ id: "log-1", status: "pending" }],
    });
    const queue = new InMemorySyncQueue();
    const logger = makeLogger();
    const handler = createSyncJobHandler({ db, queue, logger });

    await handler({ ...boundJob });

    expect(queue.jobs).toHaveLength(0);
    expect(logger.events.find((e) => e.level === "error")?.m?.error).toContain("disconnected");
  });

  it("drops a targeted job whose course row belongs to ANOTHER connection", async () => {
    const db = makeDb({
      connections: [connectionRow()],
      courses: [{ id: "course-9", connectionId: "conn-OTHER" }],
      syncLogs: [{ id: "log-1", status: "pending" }],
    });
    const queue = new InMemorySyncQueue();
    const logger = makeLogger();
    const run = vi.spyOn(syncRunner, "runInstructionalJob");
    const handler = createSyncJobHandler({ db, queue, logger });

    await handler({ ...boundJob, externalCourseRowId: "course-9" });

    expect(run).not.toHaveBeenCalled();
    expect(queue.jobs).toHaveLength(0);
    expect(logger.events.find((e) => e.level === "error")?.m?.error).toContain(
      "does not belong to connection",
    );
  });

  it("runs a correctly bound targeted job against ITS connection", async () => {
    const db = makeDb({
      connections: [connectionRow()],
      courses: [{ id: "course-1", connectionId: "conn-1" }],
      syncLogs: [{ id: "log-1", status: "pending" }],
    });
    const queue = new InMemorySyncQueue();
    const logger = makeLogger();
    const run = vi
      .spyOn(syncRunner, "runInstructionalJob")
      .mockResolvedValue({ status: "completed", counts: { items: 2 }, errors: [] } as any);
    const handler = createSyncJobHandler({ db, queue, logger });

    await handler({ ...boundJob, externalCourseRowId: "course-1" });

    expect(run).toHaveBeenCalledTimes(1);
    expect(run.mock.calls[0][1]).toMatchObject({ id: "conn-1", tenantId: TENANT });
    expect(queue.jobs).toHaveLength(0);
    expect(logger.events.find((e) => e.level === "info" && e.m?.msg === "sync job done")).toBeTruthy();
  });

  it("quarantines an unbound job by default — the compatibility lookup is not a permanent path (B04)", async () => {
    delete process.env.AIVO_ALLOW_UNBOUND_SYNC_JOBS;
    const db = makeDb({
      connections: [connectionRow()],
      syncLogs: [{ id: "log-1", status: "pending" }],
    });
    const queue = new InMemorySyncQueue();
    const logger = makeLogger();
    const run = vi.spyOn(syncRunner, "runInstructionalJob");
    const handler = createSyncJobHandler({ db, queue, logger });

    await handler({
      type: "instructional.delta",
      tenantId: TENANT,
      connectorId: "google_classroom",
      syncLogId: "log-1",
      attempt: 1,
    });

    expect(run).not.toHaveBeenCalled();
    expect(queue.jobs).toHaveLength(0);
    const err = logger.events.find((e) => e.level === "error");
    expect(err?.m?.msg).toBe("sync job refused — binding violation");
    expect(err?.m?.error).toContain("quarantined");
  });

  it("refuses an ambiguous legacy job (no binding, several live connections)", async () => {
    process.env.AIVO_ALLOW_UNBOUND_SYNC_JOBS = "true";
    try {
      const db = makeDb({
        connections: [
          connectionRow({ id: "conn-a", status: "error" }),
          connectionRow({ id: "conn-b", status: "syncing" }),
        ],
        syncLogs: [{ id: "log-1", status: "pending" }],
      });
      const queue = new InMemorySyncQueue();
      const logger = makeLogger();
      const handler = createSyncJobHandler({ db, queue, logger });

      await handler({
        type: "instructional.delta",
        tenantId: TENANT,
        connectorId: "google_classroom",
        syncLogId: "log-1",
        attempt: 1,
      });

      expect(queue.jobs).toHaveLength(0);
      expect(logger.events.find((e) => e.level === "error")?.m?.error).toContain("ambiguous connection");
    } finally {
      delete process.env.AIVO_ALLOW_UNBOUND_SYNC_JOBS;
    }
  });

  it("resolves an unambiguous legacy job only inside the explicit migration window", async () => {
    process.env.AIVO_ALLOW_UNBOUND_SYNC_JOBS = "true";
    try {
      const db = makeDb({
        connections: [connectionRow(), connectionRow({ id: "conn-dead", status: "disconnected" })],
        syncLogs: [{ id: "log-1", status: "pending" }],
      });
      const queue = new InMemorySyncQueue();
      const logger = makeLogger();
      const run = vi
        .spyOn(syncRunner, "runInstructionalJob")
        .mockResolvedValue({ status: "completed", counts: {}, errors: [] } as any);
      const handler = createSyncJobHandler({ db, queue, logger });

      await handler({
        type: "instructional.delta",
        tenantId: TENANT,
        connectorId: "google_classroom",
        syncLogId: "log-1",
        attempt: 1,
      });

      expect(run).toHaveBeenCalledTimes(1);
      expect(run.mock.calls[0][1]).toMatchObject({ id: "conn-1" });
      // The compatibility path is loudly deprecated even when it works.
      expect(
        logger.events.find((e) => e.level === "warn" && String(e.m?.msg ?? "").includes("UNBOUND")),
      ).toBeTruthy();
    } finally {
      delete process.env.AIVO_ALLOW_UNBOUND_SYNC_JOBS;
    }
  });
});
