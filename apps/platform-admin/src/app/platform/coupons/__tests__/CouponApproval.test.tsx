import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { SUPPORTED_LOCALES } from "@aivo/i18n-contract";
import * as platformApi from "@/lib/platform-api";
import { clientMessages } from "@/i18n/messages";
import messages from "../../../../../messages/en.json";
import { CouponReceipt, submitCoupon, type CouponAttempt } from "../CouponApproval";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const operator = { name: "Finance desk", email: "", initials: "FD", role: "finance" as const, canReadAudit: false };
const single: CouponAttempt = {
  key: "coupon-test-single", input: { code: "TRIAL", couponType: "SUBSCRIPTION", grantsDurationDays: 15 },
};

describe("Coupon approval", () => {
  it("never starts a write without a verification grant", async () => {
    const send = vi.fn();
    vi.stubGlobal("fetch", send);
    await expect(submitCoupon(single, "")).resolves.toMatchObject({ status: "error" });
    expect(send).not.toHaveBeenCalled();
  });

  it("keeps the request body and key across an uncertain write with a fresh proof", async () => {
    const create = vi.spyOn(platformApi, "createCoupon");
    const send = vi.fn<typeof fetch>()
      .mockRejectedValueOnce(new TypeError("offline"))
      .mockResolvedValueOnce(Response.json({ ok: true, code: "TRIAL", replayed: true, auditDelivered: true }));
    vi.stubGlobal("fetch", send);
    expect(await submitCoupon(single, "first-proof")).toMatchObject({ status: "error", error: "NETWORK" });
    expect(await submitCoupon(single, "fresh-proof")).toMatchObject({
      status: "success", data: { code: "TRIAL", auditDelivered: true, replayed: true },
    });
    expect(create).toHaveBeenNthCalledWith(1, single.input, "first-proof", single.key);
    expect(create).toHaveBeenNthCalledWith(2, single.input, "fresh-proof", single.key);
    expect(send).toHaveBeenCalledTimes(2);
    for (const [index, [url, init]] of send.mock.calls.entries()) {
      expect(url).toBe("/api/bff/billing/api/billing/admin/coupons");
      expect(init?.method).toBe("POST");
      expect(JSON.parse(String(init?.body))).toEqual(single.input);
      const headers = new Headers(init?.headers);
      expect(headers.get("idempotency-key")).toBe(single.key);
      expect(headers.get("x-step-up-token")).toBe(index ? "fresh-proof" : "first-proof");
    }
  });

  it("sends the proof and key on bulk and retains all codes even after a failed audit", async () => {
    const input = { couponType: "PROVISIONING" as const, count: 2, prefix: "PILOT" };
    const data = { ok: true, count: 2, codes: ["PILOT-ONE", "PILOT-TWO"], auditDelivered: false };
    const generate = vi.spyOn(platformApi, "bulkGenerateCoupons");
    const send = vi.fn<typeof fetch>().mockResolvedValue(Response.json(data, { status: 201 }));
    vi.stubGlobal("fetch", send);
    expect(await submitCoupon({ key: "coupon-test-bulk", input }, "bulk-proof")).toMatchObject({ status: "success", data });
    expect(generate).toHaveBeenCalledWith(input, "bulk-proof", "coupon-test-bulk");
    expect(send).toHaveBeenCalledTimes(1);
    const [url, init] = send.mock.calls[0]!;
    expect(url).toBe("/api/bff/billing/api/billing/admin/coupons/bulk");
    expect(JSON.parse(String(init?.body))).toEqual(input);
    expect(new Headers(init?.headers).get("idempotency-key")).toBe("coupon-test-bulk");
    expect(new Headers(init?.headers).get("x-step-up-token")).toBe("bulk-proof");
  });

  it("does not report a mismatched or missing result as success", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(Response.json({ ok: true, code: "OTHER" }))
      .mockResolvedValueOnce(Response.json({ ok: true, count: 2, codes: ["PILOT-ONE"] })));
    expect((await submitCoupon(single, "proof")).status).toBe("error");
    const input = { couponType: "PROVISIONING" as const, count: 2 };
    expect((await submitCoupon({ key: "coupon-test-bulk", input }, "new-proof")).status).toBe("error");
  });

  it.each([true, false, undefined])("shows only the recorded audit outcome (%s), including on replay", (auditDelivered) => {
    const markup = renderToStaticMarkup(
      <NextIntlClientProvider locale="en" messages={clientMessages(messages) as typeof messages} timeZone="UTC">
        <CouponReceipt operator={operator} receipt={{
          key: single.key, receivedAt: 0, code: "TRIAL", auditDelivered, replayed: true,
        }} />
      </NextIntlClientProvider>,
    );
    expect(markup).toContain(single.key);
    expect(markup).toContain("TRIAL");
    expect(markup).toContain(messages.paA.coupons.replayed);
    const t = messages.paA.coupons;
    expect(markup).toContain(auditDelivered == null ? t.auditUnknown : auditDelivered ? t.auditWritten : t.auditMissing);
    expect(markup.includes('role="alert"')).toBe(auditDelivered !== true);
    expect(markup).not.toContain('href="/platform/audit"');
  });

  it.each([...SUPPORTED_LOCALES])("ships the approval copy in the %s client payload", async (locale) => {
    const catalog = (await import(`../../../../../messages/${locale}.json`)).default;
    const payload = clientMessages(catalog) as typeof messages;
    const labels = payload.paA.coupons;
    for (const key of [
      "review", "verifyCreate", "created", "auditWritten", "auditMissing", "auditUnknown", "requestRef",
      "received", "copy", "discountNotice", "unconfirmed", "replayed", "verifyAndRetry", "auditLink",
      "bulkUnconfirmed", "codeUnconfirmed", "checkCodes",
    ] as const) expect(labels[key], key).toBeTruthy();
    expect(payload.operatorLifecycle.outcome.stepUpExpired).toBeTruthy();
    expect(payload.confirmDialog.failedFallback).toBeTruthy();
    expect(payload.confirmDialog.supportReference).toBeTruthy();
    const errors = vi.fn();
    const markup = renderToStaticMarkup(
      <NextIntlClientProvider locale={locale} messages={payload} timeZone="UTC" onError={errors}>
        <CouponReceipt operator={{ ...operator, role: "super", canReadAudit: true }} receipt={{
          key: single.key, receivedAt: 0, code: "TRIAL", auditDelivered: true, replayed: true,
        }} />
      </NextIntlClientProvider>,
    );
    expect(errors).not.toHaveBeenCalled();
    expect(markup).toContain('href="/platform/audit"');
    expect(markup).toContain(labels.auditLink);
    expect(markup).toContain(labels.replayed);
  });
});
