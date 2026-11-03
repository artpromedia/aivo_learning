/**
 * Redesign addendum C8 (WS5 mobile Classwork) — providerConnection on
 * GET /api/classroom-sync/learner/:learnerId/classwork.
 *
 *   - pure: deriveProviderConnection collapses connection rows into
 *     connected | disconnected | unknown (+ reason);
 *   - real Postgres: the state follows the connection behind the learner's own
 *     synced assignments; with none, the tenant's classroom connections; with
 *     none at all, `unknown` / `no_provider_linked`;
 *   - an unreadable feed is a typed 503, never `entries: []`; denials typed.
 *
 * WS5_FIXTURES=1 prints the captured payloads for docs/redesign/addendum/ws5-mobile.md.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { deriveProviderConnection } from "../routes/classroom-sync.js";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();
const fx = (label: string, body: unknown) => {
  if (process.env.WS5_FIXTURES === "1") console.log(`WS5_FIXTURE ${label} ${JSON.stringify(body)}`);
};

describe("deriveProviderConnection (pure)", () => {
  it("no rows → unknown / no_provider_linked", () => {
    expect(deriveProviderConnection([])).toMatchObject({ providerConnection: "unknown", providerConnectionReason: "no_provider_linked", providers: [] });
  });
  it("any live provider → connected", () => {
    const out = deriveProviderConnection([
      { connectorId: "google_classroom", status: "error", lastSyncAt: null },
      { connectorId: "canvas_lms", status: "active", lastSyncAt: new Date("2026-11-01T00:00:00Z") },
    ]);
    expect(out.providerConnection).toBe("connected");
    expect(out.providers[1]).toEqual({ provider: "canvas_lms", status: "active", lastSyncAt: "2026-11-01T00:00:00.000Z" });
  });
  it("all disconnected/error → disconnected; pending only → unknown", () => {
    expect(deriveProviderConnection([{ connectorId: "g", status: "disconnected", lastSyncAt: null }, { connectorId: "c", status: "error", lastSyncAt: null }]).providerConnection).toBe("disconnected");
    expect(deriveProviderConnection([{ connectorId: "g", status: "pending", lastSyncAt: null }])).toMatchObject({ providerConnection: "unknown", providerConnectionReason: "pending_authorization" });
  });
});

function failingOn(real: any, tables: unknown[]): any {
  const wrapBuilder = (builder: any) =>
    new Proxy(builder, {
      get(target, prop, receiver) {
        const value = Reflect.get(target, prop, receiver);
        if (prop === "from") {
          return (table: unknown, ...rest: unknown[]) => {
            if (tables.includes(table)) throw new Error("simulated read outage");
            return value.call(target, table, ...rest);
          };
        }
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
  return new Proxy(real, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver);
      if (prop === "select" || prop === "selectDistinct") return (...args: unknown[]) => wrapBuilder(value.apply(target, args));
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

let h: any = null;

beforeAll(async () => {
  if (SKIP) return;
  process.env.AIVO_FEATURE_CLASSROOM_SYNC = "true";
  const Fastify = (await import("fastify")).default;
  const s = await import("@aivo/db");
  const { initKeys, signJWT } = await import("@aivo/security");
  const { registerClassroomSyncRoutes } = await import("../routes/classroom-sync.js");
  const { randomUUID } = await import("node:crypto");
  await initKeys();
  const { db, teardown } = await s.provisionTestDatabase();
  const mkApp = async (handle: any) => {
    const a = Fastify({ logger: false });
    registerClassroomSyncRoutes(a as any, handle, null as any);
    await a.ready();
    return a;
  };
  const app = await mkApp(db);
  const broken = await mkApp(failingOn(db, [s.learnerInstructionalQueue]));

  const mkTenant = async () => {
    const id = randomUUID();
    await db.insert(s.tenants).values({ id, name: `WS5 ${id.slice(0, 6)}`, slug: `ws5-${id.slice(0, 8)}` });
    return id;
  };
  const mkFamily = async (tenantId: string) => {
    const [parent] = await db.insert(s.users).values({ tenantId, name: "WS5 Parent", role: "PARENT", email: `p-${randomUUID().slice(0, 8)}@test.local` } as any).returning();
    const [lu] = await db.insert(s.users).values({ tenantId, name: "WS5 Learner", role: "LEARNER", email: `l-${randomUUID().slice(0, 8)}@test.local` } as any).returning();
    const [learner] = await db.insert(s.learners).values({ tenantId, userId: lu.id, parentId: parent.id, name: "WS5 Learner" } as any).returning();
    return { learnerId: learner.id as string, parentToken: await signJWT({ sub: parent.id, role: "PARENT", tenantId }, "10m") };
  };

  const tenantId = await mkTenant();
  const connectionId = randomUUID();
  await db.insert(s.integrationConnections).values({
    id: connectionId, tenantId, connectorId: "google_classroom", connectorName: "Google Classroom", connectorType: "lms",
    status: "active", connectedAt: new Date(), lastSyncAt: new Date("2026-11-01T08:00:00Z"), credentials: {}, config: {},
  } as any);
  const [course] = await db.insert(s.externalCourses).values({ tenantId, connectionId, provider: "google_classroom", externalId: `c-${randomUUID().slice(0, 8)}`, name: "Math" } as any).returning();
  const [item] = await db.insert(s.externalClassworkItems).values({ tenantId, connectionId, provider: "google_classroom", externalCourseId: course.id, externalId: `i-${randomUUID().slice(0, 8)}`, itemKind: "ASSIGNMENT", title: "Fractions" } as any).returning();
  const synced = await mkFamily(tenantId);
  await db.insert(s.externalLearnerAssignments).values({ tenantId, classworkItemId: item.id, learnerId: synced.learnerId, providerUserId: "p1", sourceState: "ASSIGNED" } as any);
  const unsynced = await mkFamily(tenantId);

  const lonelyTenant = await mkTenant();
  const lonely = await mkFamily(lonelyTenant);

  h = { app, broken, db, s, teardown, connectionId, synced, unsynced, lonely, signJWT, tenantId };
});

afterAll(async () => {
  delete process.env.AIVO_FEATURE_CLASSROOM_SYNC;
  if (!h) return;
  await h.app.close();
  await h.broken.close();
  await h.teardown();
});

async function feed(app: any, fam: { learnerId: string; parentToken: string }, token = fam.parentToken) {
  const res = await app.inject({ method: "GET", url: `/api/classroom-sync/learner/${fam.learnerId}/classwork`, headers: { authorization: `Bearer ${token}` } });
  return { status: res.statusCode, body: res.json() };
}

describe.skipIf(SKIP)("learner classwork providerConnection (real Postgres)", () => {
  it("connected via the learner's own synced assignment; legacy fields unchanged", async () => {
    const res = await feed(h.app, h.synced);
    expect(res.status).toBe(200);
    expect(res.body.learnerId).toBe(h.synced.learnerId);
    expect(Array.isArray(res.body.entries)).toBe(true);
    expect(res.body.providerConnection).toBe("connected");
    expect(res.body.providerConnectionReason).toBeNull();
    expect(res.body.providers).toEqual([{ provider: "google_classroom", status: "active", lastSyncAt: "2026-11-01T08:00:00.000Z" }]);
    expect(Date.parse(res.body.readAt)).not.toBeNaN();
    fx("classwork.connected", res.body);
  });

  it("falls back to the tenant's classroom connection when nothing synced for the learner", async () => {
    const res = await feed(h.app, h.unsynced);
    expect(res.body.providerConnection).toBe("connected");
  });

  it("disconnected when the provider behind the learner is disconnected", async () => {
    const { eq } = await import("drizzle-orm");
    await h.db.update(h.s.integrationConnections).set({ status: "disconnected" }).where(eq(h.s.integrationConnections.id, h.connectionId));
    try {
      const res = await feed(h.app, h.synced);
      expect(res.body.providerConnection).toBe("disconnected");
      fx("classwork.disconnected", res.body);
    } finally {
      await h.db.update(h.s.integrationConnections).set({ status: "active" }).where(eq(h.s.integrationConnections.id, h.connectionId));
    }
  });

  it("unknown / no_provider_linked when the tenant has no classroom connection", async () => {
    const res = await feed(h.app, h.lonely);
    expect(res.status).toBe(200);
    expect(res.body.entries).toEqual([]);
    expect(res.body.providerConnection).toBe("unknown");
    expect(res.body.providerConnectionReason).toBe("no_provider_linked");
  });

  it("an unreadable feed is a typed 503; a foreign parent gets a typed 403", async () => {
    const down = await feed(h.broken, h.synced);
    expect(down.status).toBe(503);
    expect(down.body).toEqual({ error: "temporarily_unavailable", code: "temporarily_unavailable", retryable: true });
    fx("classwork.503", down.body);
    const denied = await feed(h.app, h.synced, h.unsynced.parentToken);
    expect(denied.status).toBe(403);
    expect(denied.body.code).toBe("learner_access_denied");
  });
});
