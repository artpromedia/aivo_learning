import { test, expect } from "@playwright/test";

/**
 * Real-Redis integration for integration-svc's BullMQ adapter (gap A of the
 * blocking-evidence assessment: the adapter's unit test mocks bullmq/ioredis,
 * so until now NO blocking CI ever pushed a job through a real broker).
 *
 * This spec imports the ACTUAL adapter source
 * (services/integration-svc/src/queue/bullmq-adapter.ts — bullmq + ioredis
 * resolve from that package's own node_modules, so the root
 * `pnpm install --frozen-lockfile` must have run) and proves against a real
 * Redis that:
 *   - `createBullMqQueueFromEnv()` activates from REDIS_URL (the exact seam
 *     production uses to switch from the in-memory port);
 *   - an enqueued SyncJob round-trips broker → worker with its payload intact;
 *   - `delayMs` is honored by the real BullMQ delayed-job machinery.
 *
 * Gated on E2E_INFRA=1 so the default (broker-less) e2e job stays green; the
 * blocking `infra-integration` job in ci.yml provides redis:7-alpine and sets
 * the gate.
 */
const INFRA = process.env.E2E_INFRA === "1";

// Unique per run so repeated local runs / retries never see stale jobs.
const QUEUE_NAME = `integration.sync.e2e-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;

function redisConnection(): { host: string; port: number } {
  const url = new URL(process.env.REDIS_URL ?? "redis://127.0.0.1:6379");
  return { host: url.hostname, port: Number(url.port || 6379) };
}

test.describe("real Redis: integration-svc BullMQ sync-queue adapter", () => {
  test.skip(!INFRA, "real-infra only — set E2E_INFRA=1 with REDIS_URL pointing at a live Redis");

  test("createBullMqQueueFromEnv activates from REDIS_URL (production seam)", async () => {
    const { createBullMqQueueFromEnv } = await import(
      "../../../services/integration-svc/src/queue/bullmq-adapter"
    );
    expect(process.env.REDIS_URL, "REDIS_URL must be set for this suite").toBeTruthy();
    const q = createBullMqQueueFromEnv({ name: `${QUEUE_NAME}.env` });
    expect(q, "REDIS_URL is set → the adapter must construct, not return null").not.toBeNull();
    // Prove the connection is real: a round-trip command must succeed.
    const counts = await q!.queue.getJobCounts();
    expect(typeof counts.waiting).toBe("number");
    await q!.queue.obliterate({ force: true });
    await q!.close();
  });

  test("a SyncJob round-trips through the real broker to a real worker, payload intact", async () => {
    const { BullMqSyncQueue, createSyncWorker } = await import(
      "../../../services/integration-svc/src/queue/bullmq-adapter"
    );
    const connection = redisConnection();
    const q = new BullMqSyncQueue(connection, { name: QUEUE_NAME });

    const received: unknown[] = [];
    let resolveFirst!: () => void;
    const firstDelivery = new Promise<void>((r) => (resolveFirst = r));
    const worker = createSyncWorker(
      connection,
      async (job) => {
        received.push(job);
        resolveFirst();
      },
      QUEUE_NAME,
    );

    const job = {
      type: "sync.row" as const,
      tenantId: "tenant-e2e",
      connectorId: "conn-e2e",
      row: { kind: "user", sourcedId: "u-e2e-1" },
      attempt: 1,
    };
    try {
      await q.enqueue(job, 0);
      await firstDelivery;
      // The exact payload came back out of Redis — not an in-memory shortcut.
      expect(received).toEqual([job]);
    } finally {
      await worker.close();
      await q.queue.obliterate({ force: true });
      await q.close();
    }
  });

  test("delayMs is honored by real BullMQ delayed-job scheduling", async () => {
    const { BullMqSyncQueue, createSyncWorker } = await import(
      "../../../services/integration-svc/src/queue/bullmq-adapter"
    );
    const connection = redisConnection();
    const name = `${QUEUE_NAME}.delay`;
    const q = new BullMqSyncQueue(connection, { name });

    let resolveDelivery!: () => void;
    const delivered = new Promise<void>((r) => (resolveDelivery = r));
    const worker = createSyncWorker(connection, async () => resolveDelivery(), name);

    const DELAY_MS = 1_500;
    const started = Date.now();
    try {
      await q.enqueue(
        { type: "sync.full" as const, tenantId: "tenant-e2e", connectorId: "conn-e2e", attempt: 1 },
        DELAY_MS,
      );
      await delivered;
      const elapsed = Date.now() - started;
      // Allow modest scheduler slack, but the job must NOT arrive before the delay window.
      expect(elapsed, `delayed job arrived after ${elapsed}ms`).toBeGreaterThanOrEqual(DELAY_MS - 100);
    } finally {
      await worker.close();
      await q.queue.obliterate({ force: true });
      await q.close();
    }
  });
});
