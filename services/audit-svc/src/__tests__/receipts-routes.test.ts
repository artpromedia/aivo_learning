/**
 * Packet A5 — route-level tests for the `/receipts` surface: the producer-only
 * upsert gate, tenant isolation on reads, the failed-audit ack transition
 * (409 not_failed for healthy receipts), and the blocked gate.
 *
 * Auth is exercised by injecting `enterpriseContext` exactly as the enterprise
 * hook would have set it, mirroring events-routes.test.ts.
 */
import { describe, it, expect } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../server.js";
import { InMemoryReceiptStore, type ReceiptPayload } from "../services/receipt-store.js";

type Principal =
  | { kind: "service" }
  | { kind: "platform"; actorId?: string }
  | { kind: "district"; tenantId: string; actorId?: string }
  | { kind: "contextless-tenant" };

function contextFor(principal: Principal) {
  switch (principal.kind) {
    case "service":
      return { actorId: "svc:audit-svc", actorRole: "service", serviceName:"audit-svc", requestId: "req-test" };
    case "platform":
      return {
        actorId: principal.actorId ?? "admin-1",
        actorRole: "platform_admin",
        requestId: "req-test",
      };
    case "district":
      return {
        actorId: principal.actorId ?? "district-admin-1",
        actorRole: "district_admin",
        tenant: { tenantId: principal.tenantId, role: "district_admin" },
        requestId: "req-test",
      };
    case "contextless-tenant":
      return {
        actorId: "limbo-user",
        actorRole: "district_admin",
        requestId: "req-test",
      };
  }
}

async function makeApp(store: InMemoryReceiptStore): Promise<{
  app: FastifyInstance;
  as: (p: Principal) => void;
}> {
  const app = await buildApp({ receiptStore: store, skipAuth: true });
  let principal: Principal = { kind: "service" };
  app.addHook("onRequest", async (req) => {
    (req as { enterpriseContext?: unknown }).enterpriseContext = contextFor(principal);
  });
  return {
    app,
    as: (p) => {
      principal = p;
    },
  };
}

function receipt(over: Partial<ReceiptPayload> = {}): ReceiptPayload {
  return {
    operationId: "op-1",
    actionKey: "tenant.suspend",
    actionLabel: "Suspend tenant",
    resource: { type: "tenant", id: "t_1", name: "Riverside USD" },
    scope: { org: "tenant-a" },
    actor: { id: "op_ada", name: "Ada Ops" },
    impersonator: null,
    reason: "billing dispute",
    reference: null,
    diff: [],
    result: "ok",
    at: "2026-07-25T00:00:00.000Z",
    auditStatus: "confirmed",
    auditRef: "aud_1",
    jobId: null,
    followUp: null,
    rollback: { available: false, because: "reversible via resume" },
    items: [],
    failedServices: [],
    breakGlass: false,
    ...over,
  };
}

describe("POST /receipts producer gate + validation", () => {
  it("rejects tenant principals and accepts services", async () => {
    const store = new InMemoryReceiptStore();
    const { app, as } = await makeApp(store);

    as({ kind: "district", tenantId: "tenant-a" });
    const forged = await app.inject({ method: "POST", url: "/receipts", payload: receipt() });
    expect(forged.statusCode).toBe(403);

    as({ kind: "service" });
    const ok = await app.inject({ method: "POST", url: "/receipts", payload: receipt() });
    expect(ok.statusCode).toBe(201);
    expect(ok.json().tenantId).toBe("tenant-a"); // persisted from the receipt scope
    await app.close();
  });

  it("400s on missing required fields and on an unknown auditStatus", async () => {
    const store = new InMemoryReceiptStore();
    const { app } = await makeApp(store);
    const missing = await app.inject({
      method: "POST",
      url: "/receipts",
      payload: { actionKey: "tenant.suspend" },
    });
    expect(missing.statusCode).toBe(400);
    expect(missing.json().error).toContain("operationId");

    const bogus = await app.inject({
      method: "POST",
      url: "/receipts",
      payload: receipt({ auditStatus: "banana" as ReceiptPayload["auditStatus"] }),
    });
    expect(bogus.statusCode).toBe(400);
    await app.close();
  });

  it("upserts by operationId — a retry updates the delivery state, not a new row", async () => {
    const store = new InMemoryReceiptStore();
    const { app } = await makeApp(store);
    await app.inject({
      method: "POST",
      url: "/receipts",
      payload: receipt({ auditStatus: "delayed", auditRef: null }),
    });
    const retry = await app.inject({
      method: "POST",
      url: "/receipts",
      payload: receipt({ auditStatus: "confirmed", auditRef: "aud_2" }),
    });
    expect(retry.statusCode).toBe(201);
    expect(retry.json().auditStatus).toBe("confirmed");
    expect(retry.json().auditRef).toBe("aud_2");
    expect((await store.query({})).rows.length).toBe(1);
    await app.close();
  });
});

describe("GET /receipts tenant isolation", () => {
  it("a district principal only sees its own tenant's receipts (forced scope)", async () => {
    const store = new InMemoryReceiptStore();
    await store.upsert(receipt({ operationId: "op-a", scope: { org: "tenant-a" } }));
    await store.upsert(receipt({ operationId: "op-b", scope: { org: "tenant-b" } }));
    const { app, as } = await makeApp(store);

    as({ kind: "district", tenantId: "tenant-a" });
    const res = await app.inject({ method: "GET", url: "/receipts?tenantId=tenant-b" });
    expect(res.statusCode).toBe(200);
    const rows = res.json().rows as Array<{ operationId: string }>;
    expect(rows.map((r) => r.operationId)).toEqual(["op-a"]); // forced scope beat the query param

    as({ kind: "platform" });
    const all = await app.inject({ method: "GET", url: "/receipts" });
    expect(all.statusCode).toBe(403);

    as({ kind: "contextless-tenant" });
    const limbo = await app.inject({ method: "GET", url: "/receipts" });
    expect(limbo.statusCode).toBe(403);
    await app.close();
  });

  it("filters by actor and pages with a cursor", async () => {
    const store = new InMemoryReceiptStore();
    for (let i = 0; i < 3; i++) {
      await store.upsert(receipt({ operationId: `op-${i}`, actor: { id: "op_ada" } }));
    }
    await store.upsert(receipt({ operationId: "op-other", actor: { id: "op_bob" } }));
    const { app } = await makeApp(store);
    const page1 = await app.inject({ method: "GET", url: "/receipts?actor=op_ada&limit=2" });
    expect((page1.json().rows as unknown[]).length).toBe(2);
    const cursor = page1.json().nextCursor as string;
    expect(cursor).toBeTruthy();
    const page2 = await app.inject({
      method: "GET",
      url: `/receipts?actor=op_ada&limit=2&cursor=${cursor}`,
    });
    expect((page2.json().rows as unknown[]).length).toBe(1);
    expect(page2.json().nextCursor).toBeNull();
    await app.close();
  });

  it("cross-tenant operation ids 404 for tenant principals", async () => {
    const store = new InMemoryReceiptStore();
    await store.upsert(receipt({ operationId: "op-b", scope: { org: "tenant-b" } }));
    const { app, as } = await makeApp(store);

    as({ kind: "district", tenantId: "tenant-a" });
    const res = await app.inject({ method: "GET", url: "/receipts/op-b" });
    expect(res.statusCode).toBe(404);

    as({ kind: "district", tenantId: "tenant-b" });
    const own = await app.inject({ method: "GET", url: "/receipts/op-b" });
    expect(own.statusCode).toBe(200);
    expect(own.json().operationId).toBe("op-b");

    const missing = await app.inject({ method: "GET", url: "/receipts/never-existed" });
    expect(missing.statusCode).toBe(404);
    await app.close();
  });
});

describe("POST /receipts/:operationId/ack + GET /receipts/blocked", () => {
  it("409s not_failed for a healthy receipt", async () => {
    const store = new InMemoryReceiptStore();
    await store.upsert(receipt({ operationId: "op-ok", auditStatus: "confirmed" }));
    const { app } = await makeApp(store);
    const res = await app.inject({ method: "POST", url: "/receipts/op-ok/ack", payload: {} });
    expect(res.statusCode).toBe(409);
    expect(res.json().error).toBe("not_failed");
    await app.close();
  });

  it("acks a failed receipt (ackedBy falls back to the caller) and unblocks the actor", async () => {
    const store = new InMemoryReceiptStore();
    await store.upsert(
      receipt({ operationId: "op-bad", auditStatus: "failed", auditRef: null }),
    );
    const { app, as } = await makeApp(store);
    as({kind:"district",tenantId:"tenant-a",actorId:"op_ada"});

    const blockedBefore = await app.inject({ method: "GET", url: "/receipts/blocked?actor=op_ada" });
    expect(blockedBefore.json()).toEqual({ blocked: true });

    const ack = await app.inject({ method: "POST", url: "/receipts/op-bad/ack", payload: {} });
    expect(ack.statusCode).toBe(200);
    expect(ack.json()).toEqual({ ok: true });
    const row = await store.getByOperationId("op-bad");
    expect(row?.ackedBy).toBe("op_ada"); // fell back to the caller's actorId
    expect(row?.ackedAt).not.toBeNull();

    const blockedAfter = await app.inject({ method: "GET", url: "/receipts/blocked?actor=op_ada" });
    expect(blockedAfter.json()).toEqual({ blocked: false });
    await app.close();
  });

  it("rejects an impersonated ackedBy body and 404s unknown/cross-tenant operations", async () => {
    const store = new InMemoryReceiptStore();
    await store.upsert(
      receipt({ operationId: "op-bad", auditStatus: "failed", scope: { org: "tenant-b" } }),
    );
    const { app, as } = await makeApp(store);

    as({ kind: "district", tenantId: "tenant-a" });
    const cross = await app.inject({ method: "POST", url: "/receipts/op-bad/ack", payload: {} });
    expect(cross.statusCode).toBe(404);

    as({kind:"district",tenantId:"tenant-b",actorId:"op_ada"});
    const named = await app.inject({
      method: "POST",
      url: "/receipts/op-bad/ack",
      payload: { ackedBy: "supervisor-9" },
    });
    expect(named.statusCode).toBe(403);
    expect((await store.getByOperationId("op-bad"))?.ackedBy).toBeNull();

    const gone = await app.inject({ method: "POST", url: "/receipts/never/ack", payload: {} });
    expect(gone.statusCode).toBe(404);
    await app.close();
  });

  it("blocked falls back to the caller's actorId and is tenant-pinned for tenant principals", async () => {
    const store = new InMemoryReceiptStore();
    await store.upsert(
      receipt({
        operationId: "op-bad",
        auditStatus: "failed",
        scope: { org: "tenant-b" },
        actor: { id: "district-admin-1" },
      }),
    );
    const { app, as } = await makeApp(store);

    as({kind:"district",tenantId:"tenant-b",actorId:"district-admin-1"});
    const self = await app.inject({ method: "GET", url: "/receipts/blocked" });
    expect(self.json()).toEqual({ blocked: true });

    // Same actor asked from tenant-a scope: the failed receipt lives in
    // tenant-b, so tenant-a's view is not blocked.
    as({ kind: "district", tenantId: "tenant-a", actorId: "district-admin-1" });
    const pinned = await app.inject({ method: "GET", url: "/receipts/blocked" });
    expect(pinned.json()).toEqual({ blocked: false });

    as({ kind: "district", tenantId: "tenant-b", actorId: "district-admin-1" });
    const inTenant = await app.inject({ method: "GET", url: "/receipts/blocked" });
    expect(inTenant.json()).toEqual({ blocked: true });
    await app.close();
  });
});
