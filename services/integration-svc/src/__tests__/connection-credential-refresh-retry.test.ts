/**
 * LMS connector credential refresh and bounded retry, on persisted
 * connection state (real Postgres).
 *
 * The production queue handler (createSyncJobHandler) runs instructional
 * jobs against real integration_connections rows, real AES-GCM credential
 * envelopes, real per-connection advisory locks and real sync-log rows.
 * Only Google (OAuth token endpoint + Classroom API) is simulated, by
 * helpers/fake-google-provider.ts at the fetch boundary.
 *
 *   1. An expired grant is refreshed once. The rotation is persisted as an
 *      encrypted envelope, and the NEXT job runs on the stored rotation
 *      without refreshing and without being skipped. No advisory lock is
 *      left held once the jobs finish.
 *   2. A refused refresh is non-destructive. The stored grant stays
 *      byte-identical, each attempt fails REAUTH_REQUIRED, and the job is
 *      re-enqueued with growing backoff within the production policy's
 *      bound, then dead-lettered. Between attempts the sync log the admin
 *      polls reads `pending` with the reason, and it ends `failed`; it never
 *      reads `running` forever.
 *   3. Two worker replicas (two connection pools) race one expired,
 *      single-use refresh token. The advisory lock admits exactly one
 *      exchange, so the token is never replayed into invalid_grant. The
 *      loser's attempt fails on the stale grant, and its bounded retry
 *      succeeds on the winner's persisted rotation.
 *
 * Certified by the P07 leg db-certification-integration. Ordinary runs
 * without a database skip; under AIVO_REQUIRE_DB_CERTIFICATION=1 a missing
 * DATABASE_URL fails the suite (helpers/db-gate.ts).
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import {
  closeDb,
  createDb,
  externalCourseMappings,
  externalCourses,
  integrationConnections,
  integrationSyncLogs,
  provisionTestDatabase,
  tenants,
} from "@aivo/db";
import { createSyncJobHandler } from "../queue/sync-job-handler.js";
import { DEFAULT_BACKOFF, InMemorySyncQueue, shouldRetry, type SyncJob } from "../queue/retry.js";
import { decryptConnectionCredentials, encryptConnectionCredentials } from "../lib/credentials.js";
import { createFakeGoogleProvider, type FakeGoogleProvider } from "./helpers/fake-google-provider.js";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

const CLIENT_ID = "aivo-test-google-client";
const COURSES_SCOPE = "https://www.googleapis.com/auth/classroom.courses.readonly";
const CONNECTED_AT = new Date("2026-09-01T00:00:00.000Z");
// The production policy with jitter removed, so the growing delays are exact.
const POLICY = { ...DEFAULT_BACKOFF, jitter: 0 };
// retry.ts re-enqueues attempt n only while shouldRetry(n) (n < maxAttempts),
// so the last attempt that executes is maxAttempts - 1.
const LAST_ATTEMPT = POLICY.maxAttempts - 1;

type Db = ReturnType<typeof createDb>;

function makeLogger() {
  const events: Array<{ level: string; m: any }> = [];
  return {
    events,
    info: (m: any) => events.push({ level: "info", m }),
    warn: (m: any) => events.push({ level: "warn", m }),
    error: (m: any) => events.push({ level: "error", m }),
  };
}

describe.skipIf(SKIP)("connector credential refresh + bounded retry on persisted connection state (real Postgres)", () => {
  let db: Db;
  let teardown: () => Promise<void>;
  let replica2: Db;
  // One connection, so the probe's own queries never land on a pooled sibling.
  let lockProbe: Db;
  let tenantId: string;
  let provider: FakeGoogleProvider;

  beforeAll(async () => {
    ({ db, teardown } = await provisionTestDatabase());
    // A second worker replica: its own pool, as a second process would have.
    replica2 = createDb(process.env.DATABASE_URL as string);
    lockProbe = createDb(process.env.DATABASE_URL as string, { max: 1 });
    // A worker that has served concurrent jobs holds several idle pooled
    // connections, and postgres-js rotates consecutive queries across them.
    // Warm both pools the same way, so a session-level lock taken by one
    // query and released by a later one is exercised as in production.
    for (const pool of [db, replica2]) {
      await Promise.all(Array.from({ length: 6 }, () => pool.execute(sql`SELECT pg_sleep(0.05)`)));
    }
    const [tenant] = await db
      .insert(tenants)
      .values({ name: "Credential refresh tenant", type: "B2B_DISTRICT" })
      .returning();
    tenantId = tenant.id;
  });

  afterAll(async () => {
    await closeDb(lockProbe);
    await closeDb(replica2);
    await teardown?.();
  });

  beforeEach(() => {
    vi.stubEnv("AIVO_FEATURE_CLASSROOM_SYNC", "true");
    vi.stubEnv("GOOGLE_CLIENT_ID", CLIENT_ID);
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "aivo-test-google-secret");
    provider = createFakeGoogleProvider({ clientId: CLIENT_ID });
    vi.stubGlobal("fetch", provider.fetch);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  async function connectionWith(creds: Record<string, unknown>) {
    const [row] = await db
      .insert(integrationConnections)
      .values({
        tenantId,
        connectorId: "google_classroom",
        connectorName: "Google Classroom",
        connectorType: "lms",
        status: "active",
        connectedAt: CONNECTED_AT,
        config: { syncMode: "classwork" },
        credentials: encryptConnectionCredentials({ scope: COURSES_SCOPE, ...creds }),
      })
      .returning();
    return row;
  }

  /** What the API tier does at enqueue: open the sync-log row the admin polls. */
  async function openSyncLog(connectionId: string, syncType: string): Promise<string> {
    const [log] = await db
      .insert(integrationSyncLogs)
      .values({ connectionId, syncType, status: "pending" })
      .returning();
    return log.id;
  }

  function boundJob(connection: any, syncLogId: string): SyncJob {
    return {
      type: "instructional.discovery",
      tenantId: connection.tenantId,
      connectorId: connection.connectorId,
      connectionId: connection.id,
      grantGeneration: CONNECTED_AT.toISOString(),
      syncLogId,
      attempt: 1,
    };
  }

  async function storedCredentials(connectionId: string) {
    const [row] = await db
      .select({ credentials: integrationConnections.credentials })
      .from(integrationConnections)
      .where(eq(integrationConnections.id, connectionId));
    return { raw: row.credentials as any, plain: decryptConnectionCredentials(row.credentials) as any };
  }

  async function syncLog(id: string) {
    const [row] = await db.select().from(integrationSyncLogs).where(eq(integrationSyncLogs.id, id));
    return row as any;
  }

  /** Run every job the handler (re-)enqueues, in order; returns what ran. */
  async function drain(handler: (job: SyncJob) => Promise<void>, queue: InMemorySyncQueue) {
    const ran: Array<{ attempt: number; delayMs: number }> = [];
    for (let guard = 0; queue.jobs.length > 0; guard++) {
      expect(guard, "the retry loop must be bounded").toBeLessThan(POLICY.maxAttempts);
      const { job, delayMs } = queue.jobs.shift()!;
      ran.push({ attempt: job.attempt, delayMs });
      await handler(job);
    }
    return ran;
  }

  /** Session-level advisory locks still held on this connection's keys, by ANY session. */
  async function heldLocks(connectionId: string): Promise<number> {
    const credentialsKey = `classroom-sync:credentials:${connectionId}`;
    const discoveryKey = `classroom-sync:${connectionId}:instructional.discovery:`;
    const fullKey = `classroom-sync:${connectionId}:instructional.full:`;
    const [row] = (await lockProbe.execute(sql`
      SELECT count(*)::int AS n FROM pg_locks l
      WHERE l.locktype = 'advisory' AND l.objsubid = 1 AND l.granted
        AND ((l.classid::bigint << 32) | l.objid::bigint) IN (
          hashtextextended(${credentialsKey}, 42),
          hashtextextended(${discoveryKey}, 42),
          hashtextextended(${fullKey}, 42))`)) as unknown as Array<{ n: number }>;
    return row.n;
  }

  it("the lock probe sees a held per-connection advisory lock (self-check of the leak assertion)", async () => {
    const id = randomUUID();
    const key = `classroom-sync:credentials:${id}`;
    const holder = createDb(process.env.DATABASE_URL as string, { max: 1 });
    try {
      await holder.execute(sql`SELECT pg_advisory_lock(hashtextextended(${key}, 42))`);
      expect(await heldLocks(id)).toBe(1);
      await holder.execute(sql`SELECT pg_advisory_unlock(hashtextextended(${key}, 42))`);
      expect(await heldLocks(id)).toBe(0);
    } finally {
      await closeDb(holder);
    }
  });

  it("refreshes an expired grant once, persists the rotation encrypted, and runs the next job on the stored rotation", async () => {
    const connection = await connectionWith({
      accessToken: "at-expired-1",
      refreshToken: "rt-1",
      expiresAt: new Date(Date.now() - 60_000).toISOString(),
    });
    provider.refreshGrants.set("rt-1", { accessToken: "at-fresh-1", refreshToken: "rt-rotated-1", expiresInSeconds: 3600 });
    provider.courses = [{ id: `gc-${connection.id.slice(0, 8)}`, name: "Grade 5 Science", courseState: "ACTIVE" }];

    const queue = new InMemorySyncQueue();
    const logger = makeLogger();
    const handler = createSyncJobHandler({ db, queue, logger, policy: POLICY });

    const firstLog = await openSyncLog(connection.id, "instructional.discovery");
    await handler(boundJob(connection, firstLog));

    expect(provider.tokenRequests).toEqual([{ refreshToken: "rt-1", clientId: CLIENT_ID, outcome: "granted" }]);
    expect(provider.providerRequests.map((r) => [r.path, r.authorization, r.status])).toEqual([
      ["/courses", "Bearer at-fresh-1", 200],
    ]);
    // The rotation is persisted as an AES-GCM envelope, never as plaintext.
    const afterFirst = await storedCredentials(connection.id);
    expect(afterFirst.raw.enc).toBe("v1");
    expect(JSON.stringify(afterFirst.raw)).not.toMatch(/at-fresh-1|rt-rotated-1/);
    expect(afterFirst.plain).toMatchObject({ accessToken: "at-fresh-1", refreshToken: "rt-rotated-1", scope: COURSES_SCOPE });
    expect(Date.parse(afterFirst.plain.expiresAt)).toBeGreaterThan(Date.now() + 50 * 60_000);
    expect((await syncLog(firstLog)).status).toBe("completed");
    const [course] = await db.select().from(externalCourses).where(eq(externalCourses.connectionId, connection.id));
    expect(course?.name).toBe("Grade 5 Science");

    // The next job starts from the persisted grant: no second exchange, and
    // it really runs. A lock stranded by the first run would skip it.
    const secondLog = await openSyncLog(connection.id, "instructional.discovery");
    await handler(boundJob(connection, secondLog));
    expect(provider.tokenRequests).toHaveLength(1);
    expect(provider.providerRequests.map((r) => r.authorization)).toEqual(["Bearer at-fresh-1", "Bearer at-fresh-1"]);
    const second = await syncLog(secondLog);
    expect(second.status).toBe("completed");
    expect(second.details?.skipped).toBe(false);

    expect(queue.jobs).toHaveLength(0);
    expect(await heldLocks(connection.id)).toBe(0);
    expect(provider.unexpected).toEqual([]);
  });

  it("a refused refresh keeps the stored grant; REAUTH_REQUIRED is retried with growing backoff within the policy bound, then dead-lettered and recorded failed", async () => {
    expect(shouldRetry(LAST_ATTEMPT, POLICY)).toBe(true);
    expect(shouldRetry(LAST_ATTEMPT + 1, POLICY)).toBe(false);
    const connection = await connectionWith({
      accessToken: "at-dead-2",
      refreshToken: "rt-revoked-2",
      expiresAt: new Date(Date.now() - 60_000).toISOString(),
    });
    const seeded = await storedCredentials(connection.id);
    // No grant is configured for rt-revoked-2: the provider answers invalid_grant.

    const queue = new InMemorySyncQueue();
    const logger = makeLogger();
    const handler = createSyncJobHandler({ db, queue, logger, policy: POLICY });
    const logId = await openSyncLog(connection.id, "instructional.discovery");

    await handler(boundJob(connection, logId));
    // Between attempts the admin sees a scheduled retry with the reason, not "running".
    const between = await syncLog(logId);
    expect(between.status).toBe("pending");
    expect(JSON.stringify(between.errors)).toMatch(/REAUTH|401|rejected/i);
    expect(between.details).toMatchObject({ attempt: 1, retryScheduled: true, nextAttempt: 2 });
    const ran = await drain(handler, queue);

    // Bounded: attempts 2..LAST_ATTEMPT ran once each, with strictly growing delays under the cap.
    expect(ran.map((r) => r.attempt)).toEqual(Array.from({ length: LAST_ATTEMPT - 1 }, (_, i) => i + 2));
    for (let i = 1; i < ran.length; i++) expect(ran[i].delayMs).toBeGreaterThan(ran[i - 1].delayMs);
    for (const r of ran) expect(r.delayMs).toBeLessThanOrEqual(POLICY.maxMs);
    expect(queue.jobs).toHaveLength(0);
    const deadLettered = logger.events.filter((e) => e.m?.msg === "sync job dead-lettered");
    expect(deadLettered).toHaveLength(1);
    expect(deadLettered[0].m.attempt).toBe(LAST_ATTEMPT);

    // Every attempt re-read the persisted grant and tried exactly one exchange;
    // none of them destroyed it.
    expect(provider.tokenRequests).toHaveLength(LAST_ATTEMPT);
    expect(new Set(provider.tokenRequests.map((t) => `${t.refreshToken}:${t.outcome}`))).toEqual(new Set(["rt-revoked-2:invalid_grant"]));
    expect(provider.providerRequests.every((r) => r.authorization === "Bearer at-dead-2" && r.status === 401)).toBe(true);
    expect((await storedCredentials(connection.id)).raw).toEqual(seeded.raw);

    const final = await syncLog(logId);
    expect(final.status).toBe("failed");
    expect(final.completedAt).not.toBeNull();
    expect(final.details).toMatchObject({ attempt: LAST_ATTEMPT, deadLettered: true });
    expect(JSON.stringify(final.errors)).toMatch(/REAUTH|401|rejected/i);
    expect(await heldLocks(connection.id)).toBe(0);
    expect(provider.unexpected).toEqual([]);
  });

  it("two worker replicas race one single-use refresh token: one exchange, and the loser's bounded retry runs on the persisted rotation", async () => {
    const connection = await connectionWith({
      accessToken: "at-stale-3",
      refreshToken: "rt-once-3",
      expiresAt: new Date(Date.now() - 60_000).toISOString(),
    });
    provider.refreshGrants.set("rt-once-3", { accessToken: "at-new-3", refreshToken: "rt-next-3", expiresInSeconds: 3600 });

    const queueA = new InMemorySyncQueue();
    const queueB = new InMemorySyncQueue();
    const loggerA = makeLogger();
    const loggerB = makeLogger();
    const workerA = createSyncJobHandler({ db, queue: queueA, logger: loggerA, policy: POLICY });
    const workerB = createSyncJobHandler({ db: replica2, queue: queueB, logger: loggerB, policy: POLICY });
    const logA = await openSyncLog(connection.id, "instructional.discovery");
    const logB = await openSyncLog(connection.id, "instructional.discovery");

    // Worker A takes the credential lock and is mid-exchange with Google...
    const held = provider.holdTokenResponses();
    const runA = workerA(boundJob(connection, logA));
    await held.requested;
    // ...while worker B runs to completion. It must not exchange the same
    // single-use token. Its stored grant is still the stale one, so this
    // attempt fails and is re-enqueued.
    await workerB(boundJob(connection, logB));
    expect(provider.tokenRequests).toHaveLength(0);
    expect(queueB.jobs.map((j) => j.job.attempt)).toEqual([2]);
    expect((await syncLog(logB)).status).toBe("pending");

    held.release();
    await runA;
    expect((await syncLog(logA)).status).toBe("completed");

    // B's retry starts from the persisted rotation.
    const ranB = await drain(workerB, queueB);
    expect(ranB.map((r) => r.attempt)).toEqual([2]);
    expect((await syncLog(logB)).status).toBe("completed");

    expect(provider.tokenRequests).toEqual([{ refreshToken: "rt-once-3", clientId: CLIENT_ID, outcome: "granted" }]);
    expect(provider.providerRequests.map((r) => [r.authorization, r.status])).toEqual([
      ["Bearer at-stale-3", 401], // B's first attempt, on the stale stored grant
      ["Bearer at-new-3", 200], // A, on the grant it minted
      ["Bearer at-new-3", 200], // B's retry, on A's persisted rotation
    ]);
    const stored = await storedCredentials(connection.id);
    expect(stored.plain).toMatchObject({ accessToken: "at-new-3", refreshToken: "rt-next-3" });
    expect(queueA.jobs).toHaveLength(0);
    expect(loggerA.events.concat(loggerB.events).some((e) => e.m?.msg === "sync job dead-lettered")).toBe(false);
    expect(await heldLocks(connection.id)).toBe(0);
    expect(provider.unexpected).toEqual([]);
  });

  it("a full sync that records its own per-course failure keeps that record while its retry is scheduled", async () => {
    // A grant revoked at the provider before its expiry: no refresh is due,
    // and every course pull is refused.
    const connection = await connectionWith({
      accessToken: "at-revoked-5",
      refreshToken: "rt-5",
      expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
      scope: `${COURSES_SCOPE} https://www.googleapis.com/auth/classroom.coursework.students.readonly`,
    });
    const courseKey = `gc-full-${connection.id.slice(0, 8)}`;
    const [course] = await db
      .insert(externalCourses)
      .values({ tenantId, connectionId: connection.id, provider: "google_classroom", externalId: courseKey, name: "Mapped course" })
      .returning();
    await db.insert(externalCourseMappings).values({ tenantId, externalCourseId: course.id, mappingStatus: "CONFIRMED" });

    const queue = new InMemorySyncQueue();
    const handler = createSyncJobHandler({ db, queue, logger: makeLogger(), policy: POLICY });
    const logId = await openSyncLog(connection.id, "instructional.full");
    await handler({ ...boundJob(connection, logId), type: "instructional.full" });

    expect(provider.tokenRequests).toEqual([]);
    expect(provider.providerRequests.length).toBeGreaterThan(0);
    expect(provider.providerRequests.every((r) => r.status === 401)).toBe(true);
    expect(queue.jobs.map((j) => j.job.attempt)).toEqual([2]);
    const log = await syncLog(logId);
    expect(log.status).toBe("pending");
    // The run's own per-course record (course + typed code) survives, and the
    // retry outcome is merged into the run's details instead of replacing them.
    expect(log.errors).toEqual([expect.objectContaining({ courseId: courseKey, code: "REAUTH_REQUIRED" })]);
    expect(log.details).toMatchObject({ domain: "instructional.full", attempt: 1, retryScheduled: true, nextAttempt: 2 });
    expect(log.completedAt).toBeNull();
    expect(await heldLocks(connection.id)).toBe(0);
  });

  it("tenant scoping holds: a rotation is written only to the connection that owns the grant", async () => {
    const [otherTenant] = await db
      .insert(tenants)
      .values({ name: "Credential refresh other tenant", type: "B2B_DISTRICT" })
      .returning();
    const [bystander] = await db
      .insert(integrationConnections)
      .values({
        tenantId: otherTenant.id,
        connectorId: "google_classroom",
        connectorName: "Google Classroom",
        connectorType: "lms",
        status: "active",
        connectedAt: CONNECTED_AT,
        config: { syncMode: "classwork" },
        credentials: encryptConnectionCredentials({
          scope: COURSES_SCOPE,
          accessToken: "at-bystander-4",
          refreshToken: "rt-bystander-4",
          expiresAt: new Date(Date.now() - 60_000).toISOString(),
        }),
      })
      .returning();
    const bystanderBefore = await storedCredentials(bystander.id);
    const connection = await connectionWith({
      accessToken: "at-expired-4",
      refreshToken: "rt-4",
      expiresAt: new Date(Date.now() - 60_000).toISOString(),
    });
    provider.refreshGrants.set("rt-4", { accessToken: "at-fresh-4", expiresInSeconds: 3600 });

    const queue = new InMemorySyncQueue();
    const handler = createSyncJobHandler({ db, queue, logger: makeLogger(), policy: POLICY });
    const logId = await openSyncLog(connection.id, "instructional.discovery");
    await handler(boundJob(connection, logId));

    expect((await syncLog(logId)).status).toBe("completed");
    // Google kept the refresh token (no rotation in the response): it is retained.
    expect((await storedCredentials(connection.id)).plain).toMatchObject({ accessToken: "at-fresh-4", refreshToken: "rt-4" });
    expect((await storedCredentials(bystander.id)).raw).toEqual(bystanderBefore.raw);
    expect(provider.tokenRequests.map((t) => t.refreshToken)).toEqual(["rt-4"]);
    const [bystanderLog] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(integrationSyncLogs)
      .where(eq(integrationSyncLogs.connectionId, bystander.id));
    expect(bystanderLog.n).toBe(0);
  });
});
