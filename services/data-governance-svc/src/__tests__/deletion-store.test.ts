/**
 * Persistence + scope/audit tests for deletion-requests.
 *
 * - InMemoryDeletionStore: persists the workflow shape end-to-end and survives
 *   across `get/approve/markReady/finalize` calls (the prior in-memory Map in
 *   the route lost requests on restart; this store has the same lifecycle).
 * - selectDeletionStore: fail-closed in production without a db (compliance).
 * - Route gate: any authenticated principal may create, but body actor is no
 *   longer trusted — the audit/store record records the verified actor.
 */
import { afterEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import {
  InMemoryDeletionStore,
  selectDeletionStore,
} from "../services/deletion-store.js";
import { buildApp } from "../server.js";
import { clearDeletionStoreForTest, getDeletionStoreForTest } from "../routes/deletion-requests.js";

describe("InMemoryDeletionStore", () => {
  it("persists a request and walks the full lifecycle", async () => {
    const store = new InMemoryDeletionStore();
    const created = await Promise.resolve(
      store.create({
        learnerId: "11111111-1111-1111-1111-111111111111",
        requesterId: "22222222-2222-2222-2222-222222222222",
        requesterRole: "parent",
        retentionHolds: [],
      }),
    );
    expect(created.status).toBe("PENDING_REVIEW");
    expect(store.get(created.id)?.status).toBe("PENDING_REVIEW");

    const approved = await Promise.resolve(store.approve(created.id));
    expect(approved?.status).toBe("SOFT_DELETED");

    const ready = await Promise.resolve(store.markReady(created.id));
    expect(ready?.status).toBe("READY_FOR_HARD_DELETE");

    const done = await Promise.resolve(store.finalize(created.id));
    expect(done?.status).toBe("HARD_DELETED");
  });

  it("listForLearner returns only that learner's requests", async () => {
    const store = new InMemoryDeletionStore();
    await store.create({
      learnerId: "11111111-1111-1111-1111-111111111111",
      requesterId: "22222222-2222-2222-2222-222222222222",
      requesterRole: "parent",
      retentionHolds: [],
    });
    await store.create({
      learnerId: "33333333-3333-3333-3333-333333333333",
      requesterId: "22222222-2222-2222-2222-222222222222",
      requesterRole: "parent",
      retentionHolds: [],
    });
    const rows = await Promise.resolve(
      store.listForLearner("11111111-1111-1111-1111-111111111111"),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].learnerId).toBe("11111111-1111-1111-1111-111111111111");
  });
});

describe("selectDeletionStore production gate", () => {
  const original = process.env.NODE_ENV;
  afterEach(() => {
    process.env.NODE_ENV = original;
  });

  it("throws in production when no db is wired", () => {
    process.env.NODE_ENV = "production";
    expect(() => selectDeletionStore(null)).toThrow(/DATABASE_URL/);
  });

  it("returns the in-memory store outside production", () => {
    process.env.NODE_ENV = "test";
    const store = selectDeletionStore(null);
    expect(store).toBeInstanceOf(InMemoryDeletionStore);
  });
});

describe("POST /api/deletion-requests scope + audit wiring", () => {
  let app: FastifyInstance | undefined;
  afterEach(async () => {
    await app?.close();
    app = undefined;
    clearDeletionStoreForTest();
  });

  async function bootApp(): Promise<FastifyInstance> {
    // `db: null` is deliberate and now load-bearing: this suite exercises
    // actor-identity wiring, not persistence, and its fixture ids are not
    // seeded anywhere. Without it, an ambient DATABASE_URL swapped the
    // in-memory store for Postgres and the inserts died on a tenant foreign
    // key — a failure about the environment, not about the behaviour asserted.
    const built = await buildApp({ skipAuth: true, db: null });
    // skipAuth bypasses the auth hook entirely, so inject the same
    // enterpriseContext shape the hook would have built. The principal is
    // forced per-request via a header so each test can swap it.
    built.addHook("onRequest", async (req) => {
      const actorId = req.headers["x-test-actor-id"] as string | undefined;
      const actorRole = req.headers["x-test-actor-role"] as string | undefined;
      const tenantId = req.headers["x-test-tenant-id"] as string | undefined;
      if (actorId) {
        (req as { enterpriseContext?: unknown }).enterpriseContext = {
          actorId,
          actorRole,
          tenant: tenantId ? { tenantId, role: actorRole } : undefined,
          requestId: "test-req",
        };
      }
    });
    return built;
  }

  it("refuses unauthenticated callers (no actor in context)", async () => {
    app = await bootApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/deletion-requests",
      payload: {
        learnerId: "11111111-1111-1111-1111-111111111111",
        requesterId: "FORGED",
        requesterRole: "platform_admin",
        retentionHolds: [],
      },
    });
    expect(res.statusCode).toBe(401);
  });

  it("records the verified actor, NOT body.requesterId", async () => {
    app = await bootApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/deletion-requests",
      headers: {
        // Platform admin bypasses the per-learner ownership lookup (which
        // needs a real db); the actor-identity wiring is the property under
        // test here.
        "x-test-actor-id": "22222222-2222-2222-2222-222222222222",
        "x-test-actor-role": "platform_admin",
      },
      payload: {
        learnerId: "11111111-1111-1111-1111-111111111111",
        // Body lies — try to forge a different requester:
        requesterId: "FORGED-ID",
        requesterRole: "service",
        retentionHolds: [],
      },
    });
    expect(res.statusCode).toBe(201);
    const body = res.json() as {
      requesterId: string;
      requesterRole: string;
      learnerId: string;
    };
    // Body forgery ignored — auth context wins.
    expect(body.requesterId).toBe("22222222-2222-2222-2222-222222222222");
    expect(body.requesterRole).toBe("platform_admin");

    // And the record survived in the active store — proves the route is
    // talking to the deletion-store, not a stale module-local Map.
    const stored = getDeletionStoreForTest();
    const rows = await Promise.resolve(
      stored.listForLearner("11111111-1111-1111-1111-111111111111"),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].requesterId).toBe("22222222-2222-2222-2222-222222222222");
  });

  it("refuses non-admin approvals", async () => {
    app = await bootApp();
    const created = await app.inject({
      method: "POST",
      url: "/api/deletion-requests",
      headers: {
        "x-test-actor-id": "22222222-2222-2222-2222-222222222222",
        "x-test-actor-role": "platform_admin",
      },
      payload: {
        learnerId: "11111111-1111-1111-1111-111111111111",
        retentionHolds: [],
      },
    });
    const { id } = created.json() as { id: string };

    // Parent (the requester) is NOT the approver — only admins approve.
    const parentApprove = await app.inject({
      method: "POST",
      url: `/api/deletion-requests/${id}/approve`,
      headers: {
        "x-test-actor-id": "22222222-2222-2222-2222-222222222222",
        "x-test-actor-role": "parent",
        "x-test-tenant-id": "44444444-4444-4444-4444-444444444444",
      },
    });
    expect(parentApprove.statusCode).toBe(403);
  });

  it("an admin ROLE alone no longer authorizes an approval (GL-F01)", async () => {
    // This suite boots with `db: null`, so the subject's tenant/district
    // cannot be resolved. Pre-fix, a district admin's approval succeeded
    // here on role alone — the F01 defect. The scoped handler fails CLOSED
    // instead; the authorized path is covered end to end against a seeded
    // learners table in deletion-authorization.test.ts.
    app = await bootApp();
    const created = await app.inject({
      method: "POST",
      url: "/api/deletion-requests",
      headers: {
        "x-test-actor-id": "22222222-2222-2222-2222-222222222222",
        "x-test-actor-role": "platform_admin",
      },
      payload: {
        learnerId: "11111111-1111-1111-1111-111111111111",
        retentionHolds: [],
      },
    });
    const { id } = created.json() as { id: string };

    const adminApprove = await app.inject({
      method: "POST",
      url: `/api/deletion-requests/${id}/approve`,
      headers: {
        "x-test-actor-id": "55555555-5555-5555-5555-555555555555",
        "x-test-actor-role": "district_admin",
        "x-test-tenant-id": "44444444-4444-4444-4444-444444444444",
      },
    });
    expect(adminApprove.statusCode).toBe(503);
    expect((adminApprove.json() as { error: string }).error).toBe("subject scope check unavailable");
    const stored = await Promise.resolve(getDeletionStoreForTest().get(id));
    expect(stored?.status).toBe("PENDING_REVIEW");
  });
});
