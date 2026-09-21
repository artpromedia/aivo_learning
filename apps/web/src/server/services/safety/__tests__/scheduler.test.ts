/**
 * C09 — safety scheduling is isolated from the IEP/assessment worker.
 *
 *  - the local overlap guard: a second pass in the same process while one is
 *    running is skipped (`overlap`), never stacked;
 *  - the IEP worker pass runs safety FIRST and in its own error boundary: a
 *    throwing assessment outbox job and a hung delivery channel (bounded by
 *    the request timeout) do not stop the other due safety rows from being
 *    accepted, and the failure is reported, not swallowed and not fatal;
 *  - the safety scheduler arms independently of IEP_WORKER=off.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../../../db/client";
import * as s from "../../../db/schema";
import { DEFAULT_TENANT_ID as T } from "../../../core/rbac";
import { notifyCrisis } from "../notify";
import { _resetSafetySchedulerForTests, isSafetyDeliveryPassInFlight, registerSafetyDeliveryScheduler, runSafetyDeliveryPass } from "../scheduler";

vi.mock("../../assessment/outbox", () => ({
  recoverStalledOutboxRows: async () => {
    throw new Error("assessment outbox exploded");
  },
  processAssessmentOutbox: async () => ({ processed: 0, delivered: 0, retried: 0, failed: 0 }),
}));

const LEARNER = "liam";
const GUARDIAN = "guardian-1";
const COUNSELOR = "counselor-1";

let db: Db;
const realFetch = globalThis.fetch;

beforeEach(async () => {
  _resetSafetySchedulerForTests();
  db = await createTestDb();
  await db.insert(s.learners).values({ id: LEARNER, tenantId: T, firstName: "Liam", lastName: "Hill", guardianIds: [GUARDIAN] });
  await db.insert(s.people).values([
    { id: GUARDIAN, tenantId: T, name: "Gaby Guardian", role: "guardian", email: "gaby@test.local" },
    { id: COUNSELOR, tenantId: T, name: "Casey Counselor", role: "therapist", email: "casey@test.local" },
  ]);
  const [profile] = await db
    .insert(s.iepProfiles)
    .values({ tenantId: T, learnerId: LEARNER, status: "active", lifecycleState: "active", reviewDate: new Date() })
    .returning();
  await db.insert(s.iepServices).values({ tenantId: T, profileId: profile.id, name: "Counseling", providerId: COUNSELOR, providerName: "Casey Counselor" });
});

afterEach(() => {
  globalThis.fetch = realFetch;
  delete process.env.SAFETY_DELIVERY_WEBHOOK_URL;
  delete process.env.SAFETY_DELIVERY_TIMEOUT_MS;
  delete process.env.IEP_WORKER;
  delete process.env.SAFETY_DELIVERY_SCHEDULER;
  _resetSafetySchedulerForTests();
  vi.restoreAllMocks();
});

const rowsFor = (reviewId: string) =>
  db.select().from(s.safetyNotifications).where(and(eq(s.safetyNotifications.tenantId, T), eq(s.safetyNotifications.reviewId, reviewId)));

describe("runSafetyDeliveryPass — local overlap guard", () => {
  it("skips a second pass while one is in flight in this process, then runs again", async () => {
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId: "rev-overlap", eventKey: "e" });
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => (release = r));
    let reached: () => void = () => undefined;
    const started = new Promise<void>((r) => (reached = r));
    const channel = async () => {
      reached();
      await gate;
      return { outcome: "accepted" as const, providerMessageId: "pm-x" };
    };
    const first = runSafetyDeliveryPass(db, { channel, concurrency: 1 });
    await started;
    expect(isSafetyDeliveryPassInFlight()).toBe(true);
    const second = await runSafetyDeliveryPass(db, { channel });
    expect(second).toEqual({ ran: false, reason: "overlap" });
    release();
    const done = await first;
    expect(done.ran).toBe(true);
    expect(isSafetyDeliveryPassInFlight()).toBe(false);
    const third = await runSafetyDeliveryPass(db, { channel });
    expect(third.ran).toBe(true);
  });

  it("contains a throwing channel/database as an error outcome instead of throwing into the caller", async () => {
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId: "rev-throw", eventKey: "e" });
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const broken = { select: () => { throw new Error("db gone"); }, update: () => { throw new Error("db gone"); } } as unknown as Db;
    const out = await runSafetyDeliveryPass(broken, { channel: async () => ({ outcome: "accepted", providerMessageId: "pm" }) });
    expect(out).toEqual({ ran: false, reason: "error", error: "db gone" });
    expect(errors).toHaveBeenCalled();
    expect(isSafetyDeliveryPassInFlight()).toBe(false);
  });
});

describe("runIepWorkerPass — safety is isolated from unrelated job failure", () => {
  it("a failing assessment job and a hung channel do not starve the other due safety rows; the failure is reported", async () => {
    const { runIepWorkerPass } = await import("../../iep/worker");
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId: "rev-worker", eventKey: "e" });
    // The default channel with a configured webhook, a tight timeout, and a
    // provider that hangs on the guardian's message and answers the rest.
    process.env.SAFETY_DELIVERY_WEBHOOK_URL = "https://provider.test/deliver";
    process.env.SAFETY_DELIVERY_TIMEOUT_MS = "300";
    const seen: string[] = [];
    globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as { to: string; idempotencyKey: string };
      seen.push(body.to);
      if (body.to === "gaby@test.local") {
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
        });
      }
      return new Response(JSON.stringify({ messageId: `pm-${body.idempotencyKey}` }), { status: 200, headers: { "content-type": "application/json" } });
    }) as typeof fetch;
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);

    const started = Date.now();
    const result = await runIepWorkerPass(db);
    expect(Date.now() - started).toBeLessThan(10_000);
    expect(result.safetyPassRan).toBe(true);
    expect(result.safetyNotificationsAccepted).toBe(1);
    expect(result.errors.some((e) => e.startsWith("assessment_outbox: assessment outbox exploded"))).toBe(true);
    expect(result.errors.some((e) => e.startsWith("safety_delivery"))).toBe(false);
    expect(seen.sort()).toEqual(["casey@test.local", "gaby@test.local"]);
    const rows = await rowsFor("rev-worker");
    expect(rows.find((r) => r.recipientId === COUNSELOR)!.status).toBe("accepted");
    const g = rows.find((r) => r.recipientId === GUARDIAN)!;
    expect(g.status).toBe("queued");
    expect(g.lastError).toMatch(/timeout after 300ms/);
    expect(errors).toHaveBeenCalled();
  });

  it("reports the safety pass as skipped (not failed) when one is already in flight locally, and the other steps still run", async () => {
    const { runIepWorkerPass } = await import("../../iep/worker");
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => (release = r));
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId: "rev-busy", eventKey: "e" });
    const busy = runSafetyDeliveryPass(db, { channel: async () => { await gate; return { outcome: "accepted", providerMessageId: "pm-busy" }; }, concurrency: 1 });
    await new Promise((r) => setTimeout(r, 50));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const result = await runIepWorkerPass(db);
    expect(result.safetyPassRan).toBe(false);
    expect(result.safetyNotificationsAccepted).toBe(0);
    expect(result.errors.filter((e) => e.startsWith("safety_delivery"))).toHaveLength(0);
    expect(result.errors.some((e) => e.startsWith("assessment_outbox"))).toBe(true);
    release();
    await busy;
  });
});

describe("registerSafetyDeliveryScheduler / registerIepWorker", () => {
  it("arms the safety scheduler independently of IEP_WORKER=off, and never in tests", async () => {
    const { registerIepWorker } = await import("../../iep/worker");
    const getDb = async () => db;
    const setInterval_ = vi.spyOn(globalThis, "setInterval");
    process.env.IEP_WORKER = "off";
    // NODE_ENV=test: neither interval is armed (the guard), and the safety
    // registration is still reached before the IEP switch is consulted.
    registerIepWorker(getDb);
    expect(setInterval_).not.toHaveBeenCalled();
    // Simulate a runtime environment: only the safety scheduler arms.
    const env = process.env.NODE_ENV;
    (process.env as Record<string, string>).NODE_ENV = "development";
    try {
      registerSafetyDeliveryScheduler(getDb);
      expect(setInterval_).toHaveBeenCalledTimes(1);
      registerSafetyDeliveryScheduler(getDb); // once per process
      expect(setInterval_).toHaveBeenCalledTimes(1);
      _resetSafetySchedulerForTests();
      process.env.SAFETY_DELIVERY_SCHEDULER = "off";
      registerSafetyDeliveryScheduler(getDb);
      expect(setInterval_).toHaveBeenCalledTimes(1);
    } finally {
      (process.env as Record<string, string | undefined>).NODE_ENV = env;
    }
  });
});
