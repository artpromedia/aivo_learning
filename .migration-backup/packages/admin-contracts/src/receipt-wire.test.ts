import { describe, expect, it } from "vitest";
import { displayLabel, toOperationReceiptWire, type OperationReceipt } from "./receipt.js";

const ACTOR_ID = "0b6f7c1e-6a3d-4c2b-9f5e-1a2b3c4d5e6f";

function stored(overrides: Partial<OperationReceipt> = {}): OperationReceipt {
  return {
    operationId: "op-1",
    actionKey: "platform.config.apply",
    actionLabel: "Apply platform configuration",
    resource: { type: "platform_config_domain", id: "operational", name: "Operational" },
    scope: {},
    // runAdminOperation stores the id when no name/email was on the claims.
    actor: { id: ACTOR_ID, name: ACTOR_ID },
    impersonator: null,
    reason: "Raise retries",
    reference: "CHG-1",
    diff: [],
    result: "ok",
    at: "2026-11-02T10:00:00.000Z",
    auditStatus: "confirmed",
    delivery: { queued: 0, accepted: 0, failed: 0, retryable: false },
    auditRef: "audit-1",
    jobId: null,
    followUp: null,
    rollback: { available: false, because: "n/a" },
    items: [],
    failedServices: [],
    breakGlass: false,
    ...overrides,
  };
}

describe("toOperationReceiptWire (addendum C2)", () => {
  it("projects the addendum fields and prefers the resolved display name", () => {
    const wire = toOperationReceiptWire(stored(), {
      actorDisplayName: "Wren Operator",
      receiptPath: "/api/admin-svc/platform/receipts/op-1",
    });
    expect(wire).toEqual({
      operationId: "op-1",
      actionKey: "platform.config.apply",
      actor: { id: ACTOR_ID, displayName: "Wren Operator" },
      impersonator: null,
      at: "2026-11-02T10:00:00.000Z",
      result: "ok",
      auditStatus: "confirmed",
      auditRef: "audit-1",
      reason: "Raise retries",
      reference: "CHG-1",
      deliveryStatus: "none",
      resource: { type: "platform_config_domain", id: "operational" },
      scope: {},
      receiptPath: "/api/admin-svc/platform/receipts/op-1",
    });
  });

  it("accepts a resolved-name map (district/school callers) and defaults receiptPath to the customer read", () => {
    const wire = toOperationReceiptWire(stored({ scope: { school: "school-1" } }), new Map([[ACTOR_ID, "Dana District"]]));
    expect(wire.actor.displayName).toBe("Dana District");
    expect(wire.scope).toEqual({ schoolId: "school-1" });
    expect(wire.receiptPath).toBe("/admin/receipts/op-1");
  });

  it("derives deliveryStatus from the delivery counts, not just 'queued or none'", () => {
    const at = (delivery: { queued: number; accepted: number; failed: number }) =>
      toOperationReceiptWire(stored({ delivery: { ...delivery, retryable: delivery.failed > 0 } }), new Map()).deliveryStatus;
    expect(at({ queued: 0, accepted: 0, failed: 0 })).toBe("none");
    expect(at({ queued: 2, accepted: 0, failed: 0 })).toBe("queued");
    expect(at({ queued: 0, accepted: 3, failed: 0 })).toBe("delivered");
    expect(at({ queued: 0, accepted: 2, failed: 1 })).toBe("partial");
    expect(at({ queued: 0, accepted: 0, failed: 2 })).toBe("failed");
  });

  it("never uses an id as the display name: falls back to null", () => {
    const wire = toOperationReceiptWire(stored(), { actorDisplayName: null, receiptPath: null });
    expect(wire.actor.displayName).toBeNull();
    const uuidName = toOperationReceiptWire(stored(), {
      actorDisplayName: "11111111-2222-4333-8444-555555555555",
      receiptPath: null,
    });
    expect(uuidName.actor.displayName).toBeNull();
  });

  it("uses a real stored label when nothing was resolved, and keeps the impersonator separate", () => {
    const wire = toOperationReceiptWire(
      stored({
        actor: { id: ACTOR_ID, name: "dana@district.org" },
        impersonator: { id: "op-9", name: "op-9" },
      }),
      { actorDisplayName: null, impersonatorDisplayName: "Ops Person", receiptPath: null },
    );
    expect(wire.actor.displayName).toBe("dana@district.org");
    expect(wire.impersonator).toEqual({ id: "op-9", displayName: "Ops Person" });
  });

  it("displayLabel rejects empty, id-equal and uuid-shaped candidates", () => {
    expect(displayLabel("  ", "x")).toBeNull();
    expect(displayLabel("x", "x")).toBeNull();
    expect(displayLabel(ACTOR_ID, "other")).toBeNull();
    expect(displayLabel(42, "x")).toBeNull();
    expect(displayLabel(" Ana ", "x")).toBe("Ana");
  });
});
