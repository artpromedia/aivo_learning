import { describe, expect, it } from "vitest";
import { noticeCountsAsGiven, validateDeliveryReport } from "./notice-delivery.js";

describe("notice delivery states", () => {
  it("refuses a delivery report on a notice that was never issued", () => {
    expect(validateDeliveryReport("draft", "delivered")).toEqual({ ok: false, code: "not_issued" });
  });

  it("moves forward only: issued -> delivered -> viewed -> acknowledged", () => {
    expect(validateDeliveryReport("issued", "delivered")).toEqual({ ok: true, changes: true });
    expect(validateDeliveryReport("delivered", "viewed")).toEqual({ ok: true, changes: true });
    expect(validateDeliveryReport("viewed", "acknowledged")).toEqual({ ok: true, changes: true });
    expect(validateDeliveryReport("issued", "acknowledged")).toEqual({ ok: true, changes: true });
    expect(validateDeliveryReport("acknowledged", "delivered")).toEqual({ ok: false, code: "delivery_regression" });
    expect(validateDeliveryReport("viewed", "delivered")).toEqual({ ok: false, code: "delivery_regression" });
  });

  it("a repeated report is accepted and changes nothing", () => {
    expect(validateDeliveryReport("delivered", "delivered")).toEqual({ ok: true, changes: false });
    expect(validateDeliveryReport("delivery_failed", "delivery_failed")).toEqual({ ok: true, changes: false });
  });

  it("a failure is recorded only while nothing confirmed arrival, and a later success replaces it", () => {
    expect(validateDeliveryReport("issued", "delivery_failed")).toEqual({ ok: true, changes: true });
    expect(validateDeliveryReport("delivered", "delivery_failed")).toEqual({ ok: false, code: "delivery_regression" });
    expect(validateDeliveryReport("acknowledged", "delivery_failed")).toEqual({ ok: false, code: "delivery_regression" });
    expect(validateDeliveryReport("delivery_failed", "delivered")).toEqual({ ok: true, changes: true });
    expect(validateDeliveryReport("delivery_failed", "acknowledged")).toEqual({ ok: true, changes: true });
  });

  it("a draft or a failed delivery is not notice; issued and beyond is", () => {
    expect(["draft", "delivery_failed"].map(noticeCountsAsGiven)).toEqual([false, false]);
    expect(["issued", "delivered", "viewed", "acknowledged"].map(noticeCountsAsGiven)).toEqual([true, true, true, true]);
  });
});
