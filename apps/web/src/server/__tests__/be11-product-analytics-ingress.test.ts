/**
 * BE-11 — adult product analytics excludes learner sessions at ingress and
 * anchors retention to trusted server intake time.
 *
 * Covered through storage and expiry:
 *  - student (learner) session: nothing stored, the route acknowledges 200 so
 *    the client does not requeue, and the learner id appears in no row;
 *  - parent session: stored with the server-attached adult linkage;
 *  - anonymous: stored with no linkage;
 *  - future-dated client clock: occurred_at is clamped to intake and the row
 *    still expires on schedule (it could previously outlive the window);
 *  - a lagging client clock no longer expires a fresh row early.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createTestDb, type Db } from "../db/client";
import { productAnalyticsEvents } from "../db/schema";
import {
  PRODUCT_ANALYTICS_RETENTION_DAYS,
  ingestBatch,
  isLearnerSessionRole,
  sweepExpired,
} from "../services/analytics/productAnalytics";
import type { Actor } from "../core/rbac";

let db: Db;
let actor: Actor | null = null;

vi.mock("@/server/core/http", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/server/core/http")>();
  return { ...real, getActor: async () => actor };
});
vi.mock("@/server/db/client", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/server/db/client")>();
  return { ...real, getDb: async () => db };
});
vi.mock("@/server/core/ratelimit", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/server/core/ratelimit")>();
  return { ...real, checkRateLimitPolicy: async () => ({ ok: true, retryAfterSeconds: 0 }) };
});

beforeEach(async () => {
  db = await createTestDb();
  actor = null;
});

const LEARNER_ID = "zzq-learner-user-5b2e";
const PARENT_ID = "zzq-parent-user-81c0";
const DAY = 86_400_000;
let key = 0;

function batch(at: string, sessionId = "sess_be11_0123456789") {
  return {
    schemaVersion: 1,
    sessionId,
    platform: "web",
    appVersion: "1.0.0",
    buildNumber: "1",
    locale: "en-US",
    events: [{ name: "app_opened", at, idempotencyKey: `be11_${String(key++).padStart(8, "0")}` }],
  };
}

async function post(body: unknown) {
  const { POST } = await import("../../app/api/product-analytics/route");
  const raw = JSON.stringify(body);
  return POST(
    new Request("http://localhost/api/product-analytics", {
      method: "POST",
      headers: { "content-type": "application/json", "content-length": String(Buffer.byteLength(raw)) },
      body: raw,
    }),
  );
}

describe("BE-11 ingress", () => {
  it("drops a learner-session batch unwritten and acknowledges it", async () => {
    actor = { id: LEARNER_ID, role: "learner", tenantId: "t-1" } as Actor;
    const res = await post(batch(new Date().toISOString()));
    expect(res.status).toBe(200);
    expect((await res.json()).data).toMatchObject({ accepted: 0, excluded: true });
    const rows = await db.select().from(productAnalyticsEvents);
    expect(rows).toHaveLength(0);
    expect(JSON.stringify(rows)).not.toContain(LEARNER_ID);
  });

  it("the service refuses a learner role even when called directly", async () => {
    for (const role of ["learner", "LEARNER", " Learner "]) {
      const res = await ingestBatch(db, batch(new Date().toISOString()), LEARNER_ID, { actorRole: role });
      expect(res).toMatchObject({ accepted: 0, excludedLearnerSession: true });
    }
    expect(await db.select().from(productAnalyticsEvents)).toHaveLength(0);
    expect(isLearnerSessionRole("parent")).toBe(false);
    expect(isLearnerSessionRole(null)).toBe(false);
  });

  it("stores a parent batch with the server-attached adult linkage", async () => {
    actor = { id: PARENT_ID, role: "parent", tenantId: "t-1" } as Actor;
    const res = await post(batch(new Date().toISOString()));
    expect(res.status).toBe(200);
    const rows = await db.select().from(productAnalyticsEvents);
    expect(rows).toHaveLength(1);
    expect(rows[0].userId).toBe(PARENT_ID);
  });

  it("stores an anonymous batch with no linkage", async () => {
    const res = await post(batch(new Date().toISOString()));
    expect(res.status).toBe(200);
    const rows = await db.select().from(productAnalyticsEvents);
    expect(rows).toHaveLength(1);
    expect(rows[0].userId).toBeNull();
  });
});

describe("BE-11 retention anchored to intake time", () => {
  const intake = new Date("2026-11-30T12:00:00.000Z");

  it("clamps a future-dated event and still expires it on schedule", async () => {
    await ingestBatch(db, batch("2099-01-01T00:00:00.000Z"), null, { receivedAt: intake });
    const [row] = await db.select().from(productAnalyticsEvents);
    expect(row.occurredAt.getTime()).toBe(intake.getTime());
    expect(row.createdAt.getTime()).toBe(intake.getTime());

    const justInside = new Date(intake.getTime() + (PRODUCT_ANALYTICS_RETENTION_DAYS - 1) * DAY);
    expect((await sweepExpired(db, justInside)).deleted).toBe(0);
    const pastWindow = new Date(intake.getTime() + (PRODUCT_ANALYTICS_RETENTION_DAYS + 1) * DAY);
    expect((await sweepExpired(db, pastWindow)).deleted).toBe(1);
  });

  it("does not expire a freshly received event whose device clock lags", async () => {
    await ingestBatch(db, batch("2019-01-01T00:00:00.000Z"), null, { receivedAt: intake });
    const [row] = await db.select().from(productAnalyticsEvents);
    // A past client time is kept as-is (informational).
    expect(row.occurredAt.toISOString()).toBe("2019-01-01T00:00:00.000Z");
    expect((await sweepExpired(db, new Date(intake.getTime() + DAY))).deleted).toBe(0);
  });
});
