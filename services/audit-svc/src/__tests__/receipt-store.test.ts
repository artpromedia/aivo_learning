/**
 * Packet A5 — in-memory receipt store lifecycle: upsert-by-operationId
 * idempotency, ack transitions, and the unacked-failed blocked gate that
 * backs highRiskAllowedAfter server-side.
 */
import { describe, it, expect } from "vitest";
import { InMemoryReceiptStore, type ReceiptPayload } from "../services/receipt-store.js";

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

describe("InMemoryReceiptStore upsert", () => {
  it("persists the column projection from the payload", async () => {
    const store = new InMemoryReceiptStore();
    const row = await store.upsert(receipt());
    expect(row.operationId).toBe("op-1");
    expect(row.tenantId).toBe("tenant-a"); // from scope.org
    expect(row.actorId).toBe("op_ada");
    expect(row.actionKey).toBe("tenant.suspend");
    expect(row.auditStatus).toBe("confirmed");
    expect(row.auditRef).toBe("aud_1");
    expect(row.ackedBy).toBeNull();
    expect(row.ackedAt).toBeNull();
    expect(row.receipt.actionLabel).toBe("Suspend tenant");
  });

  it("is idempotent by operationId — a retry updates auditStatus/auditRef in place", async () => {
    const store = new InMemoryReceiptStore();
    const first = await store.upsert(receipt({ auditStatus: "delayed", auditRef: null }));
    const second = await store.upsert(receipt({ auditStatus: "confirmed", auditRef: "aud_9" }));
    expect(second.id).toBe(first.id);
    expect(second.createdAt).toBe(first.createdAt);
    expect(second.auditStatus).toBe("confirmed");
    expect(second.auditRef).toBe("aud_9");
    const page = await store.query({});
    expect(page.rows.length).toBe(1);
  });

  it("a retry never resets an existing acknowledgement", async () => {
    const store = new InMemoryReceiptStore();
    await store.upsert(receipt({ auditStatus: "failed", auditRef: null }));
    await store.ack("op-1", "op_ada");
    const retried = await store.upsert(receipt({ auditStatus: "failed", auditRef: null }));
    expect(retried.ackedBy).toBe("op_ada");
    expect(retried.ackedAt).not.toBeNull();
  });

  it("a payload without a tenant scope stores tenantId null (platform-scoped)", async () => {
    const store = new InMemoryReceiptStore();
    const row = await store.upsert(receipt({ scope: {} }));
    expect(row.tenantId).toBeNull();
  });
});

describe("InMemoryReceiptStore query", () => {
  it("filters by actor/actionKey/tenant and keyset-pages newest first", async () => {
    const store = new InMemoryReceiptStore();
    for (let i = 0; i < 5; i++) {
      await store.upsert(
        receipt({
          operationId: `op-${i}`,
          actor: { id: i % 2 === 0 ? "op_even" : "op_odd" },
          actionKey: i === 4 ? "tenant.delete" : "tenant.suspend",
        }),
      );
    }
    const byActor = await store.query({ actorId: "op_even" });
    expect(byActor.rows.map((r) => r.operationId).sort()).toEqual(["op-0", "op-2", "op-4"]);

    const byAction = await store.query({ actionKey: "tenant.delete" });
    expect(byAction.rows.map((r) => r.operationId)).toEqual(["op-4"]);

    const page1 = await store.query({ limit: 2 });
    expect(page1.rows.length).toBe(2);
    expect(page1.nextCursor).toBe(page1.rows[1].id);
    const page2 = await store.query({ limit: 2, cursor: page1.nextCursor! });
    expect(page2.rows.length).toBe(2);
    // No overlap between pages; newest-first order holds across the boundary.
    const ids = new Set([...page1.rows, ...page2.rows].map((r) => r.id));
    expect(ids.size).toBe(4);
    const page3 = await store.query({ limit: 2, cursor: page2.nextCursor! });
    expect(page3.rows.length).toBe(1);
    expect(page3.nextCursor).toBeNull();
  });
});

describe("InMemoryReceiptStore ack + blocked gate", () => {
  it("hasUnackedFailed is true only for an unacked failed receipt, and clears on ack", async () => {
    const store = new InMemoryReceiptStore();
    await store.upsert(receipt({ operationId: "op-ok", auditStatus: "confirmed" }));
    expect(await store.hasUnackedFailed("op_ada")).toBe(false);

    await store.upsert(receipt({ operationId: "op-bad", auditStatus: "failed", auditRef: null }));
    expect(await store.hasUnackedFailed("op_ada")).toBe(true);
    expect(await store.hasUnackedFailed("someone_else")).toBe(false);
    // Tenant-pinned variant only sees the actor's receipts in that tenant.
    expect(await store.hasUnackedFailed("op_ada", "tenant-a")).toBe(true);
    expect(await store.hasUnackedFailed("op_ada", "tenant-b")).toBe(false);

    expect(await store.ack("op-bad","op_supervisor")).toBeNull();
    const acked = await store.ack("op-bad", "op_ada");
    expect(acked?.ackedBy).toBe("op_ada");
    expect(acked?.ackedAt).not.toBeNull();
    expect(await store.hasUnackedFailed("op_ada")).toBe(false);
  });

  it("ack on an unknown operation id returns null", async () => {
    const store = new InMemoryReceiptStore();
    expect(await store.ack("nope", "op_ada")).toBeNull();
  });
});
