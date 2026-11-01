/**
 * D06 — AIVO Pad console: DTO normalisation and refund outcome copy.
 * Only a provider-confirmed refund reads as done; pending and reconciling read
 * as waiting; an unreachable refund service reads as unknown (re-read), never
 * as failed or refunded; every outcome reloads the row.
 */
import { describe, expect, it } from "vitest";
import { padActionOutcome, padRefund, padRefundDetail, padRowState } from "../pad-waitlist";

describe("padRowState", () => {
  it("keeps every canonical state and maps anything else to unknown", () => {
    for (const s of ["subscribed", "payment_pending", "held", "canceled", "refund_pending", "refund_reconciling", "refund_failed", "refunded", "refund_unverified", "unknown"]) {
      expect(padRowState(s)).toBe(s);
    }
    expect(padRowState("pending")).toBe("unknown");
    expect(padRowState(undefined)).toBe("unknown");
  });
});

describe("padRefundDetail", () => {
  it("summarises attempt, channel and failure reason", () => {
    expect(padRefundDetail(null)).toBeNull();
    expect(padRefundDetail(padRefund({ status: "failed", attempt: 2, requestedVia: "operator", failureReason: "provider_rejected:charge_disputed" })))
      .toBe("Attempt 2 · via operator · provider rejected:charge disputed");
    expect(padRefundDetail(padRefund({ status: "unverified", attempt: 0, requestedVia: "legacy" }))).toBe("via legacy");
  });
});

describe("padActionOutcome", () => {
  const ok = (status: string) => ({ status: "success" as const, data: { status } });
  const err = (httpStatus: number, error = `HTTP_${httpStatus}`, code?: string) => ({ status: "error" as const, error, httpStatus, code });

  it("only a confirmed refund reads as done", () => {
    expect(padActionOutcome("refund", ok("refunded"))).toMatchObject({ tone: "ok", reload: true });
    expect(padActionOutcome("refund", ok("refund_pending"))).toMatchObject({ tone: "info" });
    expect(padActionOutcome("refund", ok("refund_pending")).text).toMatch(/not settled/);
    expect(padActionOutcome("refund", ok("refund_reconciling")).text).toMatch(/not be sent twice/);
  });

  it("an unreachable service is unknown and asks for a re-read", () => {
    for (const res of [err(504, "refund_service_unavailable", "refund_service_unavailable"), { status: "error" as const, error: "NETWORK" }]) {
      const o = padActionOutcome("refund", res);
      expect(o.tone).toBe("error");
      expect(o.text).toMatch(/couldn't confirm/);
      expect(o.text).toMatch(/before trying again/);
    }
  });

  it("names provider refusal, unconfigured service, stale rows and missing references", () => {
    expect(padActionOutcome("refund", err(502)).text).toMatch(/declined.*still held/);
    expect(padActionOutcome("refund", err(503, "refund_service_unconfigured", "refund_service_unconfigured")).text).toMatch(/nothing was sent/);
    expect(padActionOutcome("refund", err(409, "not_refundable", "not_refundable")).text).toMatch(/changed since/);
    expect(padActionOutcome("refund", err(409, "payment_reference_missing", "payment_reference_missing")).text).toMatch(/no payment reference/);
    expect(padActionOutcome("refund", err(400, "reason_required", "reason_required")).text).toMatch(/reason/);
  });

  it("reports a status check without claiming a refund", () => {
    expect(padActionOutcome("reconcile", ok("held")).text).toBe("Status checked: held.");
    expect(padActionOutcome("reconcile", ok("refunded")).tone).toBe("ok");
  });
});
