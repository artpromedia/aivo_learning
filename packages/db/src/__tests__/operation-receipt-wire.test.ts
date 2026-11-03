/**
 * WS4 (redesign addendum C2): the mutation-response receipt projection.
 * displayName is a person's label or null — never an id.
 */
import { describe, expect, it } from "vitest";
import type { OperationReceipt } from "@aivo/admin-contracts";
import { toOperationReceiptWire } from "../admin-operations.js";

const ACTOR = "11111111-1111-4111-8111-111111111111";
const OPERATOR = "22222222-2222-4222-8222-222222222222";

function receipt(over: Partial<OperationReceipt> = {}): OperationReceipt {
  return {
    operationId: "33333333-3333-4333-8333-333333333333",
    actionKey: "district.staff.deactivate",
    actionLabel: "Deactivate staff member",
    resource: { type: "user", id: "44444444-4444-4444-8444-444444444444", name: "Tina" },
    scope: { org: "tenant-1", school: "school-1" },
    actor: { id: ACTOR, name: ACTOR },
    impersonator: null,
    reason: null,
    reference: null,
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
    ...over,
  } as OperationReceipt;
}

describe("toOperationReceiptWire", () => {
  it("never surfaces an id as displayName", () => {
    const w = toOperationReceiptWire(receipt());
    expect(w.actor).toEqual({ id: ACTOR, displayName: null });
  });

  it("prefers the resolved users label, then a real stored label", () => {
    expect(toOperationReceiptWire(receipt(), new Map([[ACTOR, "Dana"]])).actor.displayName).toBe("Dana");
    expect(
      toOperationReceiptWire(receipt({ actor: { id: ACTOR, name: "dana@d.org" } })).actor.displayName,
    ).toBe("dana@d.org");
  });

  it("carries the handoff minimum plus the impersonator and campus scope", () => {
    const w = toOperationReceiptWire(
      receipt({ impersonator: { id: OPERATOR, name: OPERATOR }, delivery: { queued: 1, accepted: 0, failed: 0, retryable: false } }),
      new Map([[OPERATOR, "Ops Person"]]),
    );
    expect(w).toMatchObject({
      operationId: "33333333-3333-4333-8333-333333333333",
      at: "2026-11-02T10:00:00.000Z",
      result: "ok",
      auditStatus: "confirmed",
      auditRef: "audit-1",
      impersonator: { id: OPERATOR, displayName: "Ops Person" },
      scope: { schoolId: "school-1" },
      deliveryStatus: "queued",
      receiptPath: "/admin/receipts/33333333-3333-4333-8333-333333333333",
    });
  });
});
