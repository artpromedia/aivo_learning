/**
 * D18 T14 (MK-4) console-to-billing-svc contract test.
 *
 * Devin's `ad7bc609` hardened `POST /api/billing/admin/coupons` and `/bulk`
 * in `services/billing-svc/src/routes/coupons.ts` to require:
 *   1. `Idempotency-Key` header (428 `idempotency_key_required` when missing);
 *   2. `x-step-up-token` header with scope `config:update` (401 `step_up_required`);
 *   3. Awaited `auditDelivered` boolean returned in the response payload.
 *
 * Pinned as expected-to-fail (`it.fails`, NEVER skipped) until Devin and Codex
 * update `createCoupon` / `bulkGenerateCoupons` in
 * `apps/platform-admin/src/lib/platform-api/index.ts:187-198` to accept trailing
 * `(stepUpToken?: string, idempotencyKey?: string)` (matching
 * `setContractCollaborationLimits` and every other step-up helper in that file)
 * and wire `CouponsClient.tsx` to pass the step-up grant + idempotency key and
 * render `auditDelivered`.
 *
 * M6 fix: both calls pass the caller's explicit `stepUpToken` and
 * `idempotencyKey` arguments so that these `it.fails` cases will immediately
 * flip RED when the fix lands, prompting conversion to positive `it(...)`
 * assertions rather than silently staying green.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { bulkGenerateCoupons, createCoupon } from "@/lib/platform-api";

type StepUpCouponMutator<TInput, TResult> = (
  input: TInput,
  stepUpToken?: string,
  idempotencyKey?: string,
) => Promise<TResult>;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("D18 T14 (MK-4) — platform-admin coupon client matches billing-svc hardened contract", () => {
  it.fails(
    "createCoupon forwards caller stepUpToken and idempotencyKey headers and exposes auditDelivered",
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

      const callCreate = createCoupon as StepUpCouponMutator<
        Parameters<typeof createCoupon>[0],
        Awaited<ReturnType<typeof createCoupon>>
      >;
      const res = await callCreate(
        { code: "SPRING20", couponType: "DISCOUNT", discountPct: 20 },
        "step-up-grant-test",
        "idem-create-coupon-test",
      );
      expect(calls).toHaveLength(1);
      expect(calls[0]!.headers.get("idempotency-key")).toBeTruthy();
      expect(calls[0]!.headers.get("x-step-up-token")).toBe("step-up-grant-test");
      expect(res.status).toBe("success");
      if (res.status === "success") {
        expect((res.data as { auditDelivered?: boolean }).auditDelivered).toBe(true);
      }
    },
  );

  it.fails(
    "bulkGenerateCoupons forwards caller stepUpToken and idempotencyKey headers and exposes auditDelivered",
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

      const callBulk = bulkGenerateCoupons as StepUpCouponMutator<
        Parameters<typeof bulkGenerateCoupons>[0],
        Awaited<ReturnType<typeof bulkGenerateCoupons>>
      >;
      const res = await callBulk(
        { count: 2, prefix: "PILOT", couponType: "PROVISIONING" },
        "step-up-grant-test",
        "idem-bulk-coupon-test",
      );
      expect(calls).toHaveLength(1);
      expect(calls[0]!.headers.get("idempotency-key")).toBeTruthy();
      expect(calls[0]!.headers.get("x-step-up-token")).toBe("step-up-grant-test");
      expect(res.status).toBe("success");
      if (res.status === "success") {
        expect((res.data as { auditDelivered?: boolean }).auditDelivered).toBe(true);
      }
    },
  );
});
