/**
 * D18 T14 (MK-4) console-to-billing-svc contract test.
 *
 * Devin's `ad7bc609` hardened `POST /api/billing/admin/coupons` and `/bulk`
 * in `services/billing-svc/src/routes/coupons.ts` to require:
 *   1. `Idempotency-Key` header (428 `idempotency_key_required` when missing);
 *   2. `x-step-up-token` header with scope `config:update` (401 `step_up_required`);
 *   3. Awaited `auditDelivered` boolean returned in the response payload.
 *
 * Pinned as expected-to-fail (`it.fails`, NEVER skipped) until Devin updates
 * `createCoupon` / `bulkGenerateCoupons` in `apps/platform-admin/src/lib/platform-api/index.ts:187-198`
 * and `CouponsClient.tsx` passes step-up + idempotency key and renders `auditDelivered`.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { bulkGenerateCoupons, createCoupon } from "@/lib/platform-api";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("D18 T14 (MK-4) — platform-admin coupon client matches billing-svc hardened contract", () => {
  it.fails(
    "createCoupon sends Idempotency-Key and x-step-up-token headers and exposes auditDelivered",
    async () => {
      const calls: Array<{ url: string; headers: Headers }> = [];
      vi.stubGlobal(
        "fetch",
        vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
          const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
          const headers = new Headers(init?.headers);
          calls.push({ url, headers });

          if (!headers.get("idempotency-key")) {
            return new Response(JSON.stringify({ error: "idempotency_key_required" }), { status: 428 });
          }
          if (!headers.get("x-step-up-token")) {
            return new Response(JSON.stringify({ error: "step_up_required", scope: "config:update" }), { status: 401 });
          }
          return new Response(JSON.stringify({ ok: true, code: "SPRING20", auditDelivered: true }), {
            status: 201,
            headers: { "content-type": "application/json" },
          });
        }),
      );

      const res = await createCoupon({ code: "SPRING20", couponType: "DISCOUNT", discountPct: 20 });
      expect(calls).toHaveLength(1);
      expect(calls[0]!.headers.get("idempotency-key")).toBeTruthy();
      expect(calls[0]!.headers.get("x-step-up-token")).toBeTruthy();
      expect(res.status).toBe("success");
      if (res.status === "success") {
        expect((res.data as { auditDelivered?: boolean }).auditDelivered).toBe(true);
      }
    },
  );

  it.fails(
    "bulkGenerateCoupons sends Idempotency-Key and x-step-up-token headers and exposes auditDelivered",
    async () => {
      const calls: Array<{ url: string; headers: Headers }> = [];
      vi.stubGlobal(
        "fetch",
        vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
          const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
          const headers = new Headers(init?.headers);
          calls.push({ url, headers });

          if (!headers.get("idempotency-key")) {
            return new Response(JSON.stringify({ error: "idempotency_key_required" }), { status: 428 });
          }
          if (!headers.get("x-step-up-token")) {
            return new Response(JSON.stringify({ error: "step_up_required", scope: "config:update" }), { status: 401 });
          }
          return new Response(
            JSON.stringify({ ok: true, count: 2, codes: ["PILOT-A", "PILOT-B"], auditDelivered: true }),
            { status: 201, headers: { "content-type": "application/json" } },
          );
        }),
      );

      const res = await bulkGenerateCoupons({ count: 2, prefix: "PILOT", couponType: "PROVISIONING" });
      expect(calls).toHaveLength(1);
      expect(calls[0]!.headers.get("idempotency-key")).toBeTruthy();
      expect(calls[0]!.headers.get("x-step-up-token")).toBeTruthy();
      expect(res.status).toBe("success");
      if (res.status === "success") {
        expect((res.data as { auditDelivered?: boolean }).auditDelivered).toBe(true);
      }
    },
  );
});
