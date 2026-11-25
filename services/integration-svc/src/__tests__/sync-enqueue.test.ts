/**
 * PR3-P1-01 — the API tier hands accepted sync requests to the DURABLE queue:
 * with a Redis-backed (non-in-memory) queue the trigger route enqueues a
 * SyncJob carrying the caller-visible sync-log id and does NOT run the sync
 * in-process; the in-memory queue keeps the dev inline path; an enqueue
 * failure is surfaced (503) with a terminal failed log — never a silent
 * accept that a restart would lose.
 */
import { beforeAll, describe, expect, it } from "vitest";
import Fastify from "fastify";
import { signJWT } from "@aivo/security";
import { integrationConnections, integrationSyncLogs } from "@aivo/db";
import { registerConnectorRoutes } from "../routes/connectors.js";
import { InMemorySyncQueue, type SyncJob, type SyncQueue } from "../queue/retry.js";

const TENANT = "11111111-1111-4111-8111-111111111111";
const CONNECTION = {
  id: "33333333-3333-4333-8333-333333333333",
  tenantId: TENANT,
  connectorId: "clever",
  status: "active",
  credentials: {},
  config: {},
};

/** Durable-queue double (NOT InMemorySyncQueue — triggers the enqueue path). */
class FakeBullQueue implements SyncQueue {
  readonly jobs: SyncJob[] = [];
  failNext = false;
  async enqueue(job: SyncJob): Promise<void> {
    if (this.failNext) throw new Error("redis down");
    this.jobs.push(job);
  }
}

function makeDb() {
  const syncLogs: any[] = [];
  const updates: { table: unknown; set: any }[] = [];
  return {
    syncLogs,
    updates,
    // resolvePublishedProviderPolicy now reads the workforce connector hold
    // (workforce_runtime_policy via db.execute) before the registry row; no
    // operator hold exists in these scenarios.
    execute: async () => [{ held: false }],
    select() {
      const q: any = {
        _table: null as unknown,
        from(t: unknown) {
          q._table = t;
          return q;
        },
        where() {
          return q;
        },
        orderBy() {
          return q;
        },
        limit() {
          return q;
        },
        then(resolve: any, reject: any) {
          const rows = q._table === integrationConnections ? [CONNECTION] : [];
          return Promise.resolve(rows).then(resolve, reject);
        },
      };
      return q;
    },
    insert(table: unknown) {
      return {
        values(v: any) {
          return {
            returning: async () => {
              if (table === integrationSyncLogs) {
                const row = { id: `sl-${syncLogs.length + 1}`, startedAt: new Date(), ...v };
                syncLogs.push(row);
                return [row];
              }
              return [v];
            },
          };
        },
      };
    },
    update(table: unknown) {
      return {
        set(setArg: any) {
          updates.push({ table, set: setArg });
          return { where: async () => undefined };
        },
      };
    },
  };
}

let adminToken: string;
beforeAll(async () => {
  adminToken = await signJWT({ sub: "admin-1", role: "DISTRICT_ADMIN", tenantId: TENANT });
});

async function appWith(db: any, queue: SyncQueue | null) {
  const app = Fastify({ logger: false });
  registerConnectorRoutes(app as any, db, queue);
  await app.ready();
  return app;
}

const trigger = (app: any) =>
  app.inject({
    method: "POST",
    url: `/api/integrations/sync/${CONNECTION.id}`,
    headers: { authorization: `Bearer ${adminToken}` },
    payload: { syncType: "full" },
  });

describe("POST /api/integrations/sync/:connectionId", () => {
  it("durable queue → the job is ENQUEUED (not run in-process) with the caller's syncId", async () => {
    const db = makeDb();
    const queue = new FakeBullQueue();
    const app = await appWith(db, queue);
    const res = await trigger(app);
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.status).toBe("sync_queued");
    expect(queue.jobs).toHaveLength(1);
    expect(queue.jobs[0]).toMatchObject({
      type: "sync.full",
      tenantId: TENANT,
      connectorId: "clever",
      syncLogId: body.syncId,
      attempt: 1,
    });
    // The log the caller polls is the row the worker will write into.
    expect(db.syncLogs[0].id).toBe(body.syncId);
    expect(db.syncLogs[0].status).toBe("pending");
    await app.close();
  });

  it("enqueue failure → 503, terminal failed log, connection flagged — never a silent accept", async () => {
    const db = makeDb();
    const queue = new FakeBullQueue();
    queue.failNext = true;
    const app = await appWith(db, queue);
    const res = await trigger(app);
    expect(res.statusCode).toBe(503);
    const failedUpdate = db.updates.find(
      (u) => u.table === integrationSyncLogs && u.set.status === "failed",
    );
    expect(failedUpdate).toBeTruthy();
    expect(String(failedUpdate!.set.errors[0])).toContain("redis down");
    await app.close();
  });

  it("in-memory queue (dev/test) → inline path, response is sync_started", async () => {
    const db = makeDb();
    const app = await appWith(db, new InMemorySyncQueue());
    const res = await trigger(app);
    expect(res.statusCode).toBe(200);
    expect(res.json().status).toBe("sync_started");
    await app.close();
  });
});
