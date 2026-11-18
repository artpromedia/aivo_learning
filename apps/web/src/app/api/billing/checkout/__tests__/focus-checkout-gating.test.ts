/**
 * Focus add-on checkout gating on `isWebTenantFlagEnabled(tenantId, "focusSessions")`
 * and `STRIPE_PRICE_FOCUS` availability.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import os from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import {
  __resetWebTenantFlagCacheForTests,
  __setWebTenantFlagLoaderForTests,
} from "@/server/services/tenant-flags";

let currentCookie: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "aivo_session" && currentCookie ? { value: currentCookie } : undefined),
  }),
  headers: async () => ({ get: () => null }),
}));

const ORIG_ENV = { ...process.env };
let T: string;

beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(
    os.tmpdir(),
    `aivo-focus-checkout-gate-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );
  const { getDb } = await import("@/server/db/client");
  const { DEFAULT_TENANT_ID } = await import("@/server/core/rbac");
  T = DEFAULT_TENANT_ID;
  await getDb();
  const { sealSession } = await import("@/lib/auth/cookie-crypto");
  // ppl-sarah is a seeded guardian of learner "liam".
  currentCookie = await sealSession({ userId: "ppl-sarah", role: "parent", tenantId: T });
}, 120_000);

beforeEach(() => {
  process.env = { ...ORIG_ENV, PGLITE_DATA_DIR: process.env.PGLITE_DATA_DIR };
  delete process.env.BILLING_SVC_URL;
  delete process.env.AIVO_KILL_FOCUS;
  process.env.STRIPE_SECRET_KEY = "sk_test_focus_gate";
  process.env.STRIPE_PRICE_FOCUS = "price_focus_gate_test";
  __resetWebTenantFlagCacheForTests();
});

afterEach(() => {
  __setWebTenantFlagLoaderForTests(null);
  __resetWebTenantFlagCacheForTests();
  vi.restoreAllMocks();
  process.env = { ...ORIG_ENV, PGLITE_DATA_DIR: process.env.PGLITE_DATA_DIR };
});

const addonReq = (over: Record<string, unknown> = {}) =>
  new Request("http://localhost/api/billing/checkout/session", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      tenantId: T,
      purchaseKind: "addon",
      addOnId: "focus",
      learnerId: "liam",
      termsAccepted: true,
      ...over,
    }),
  });

describe("Focus add-on checkout gating (POST /api/billing/checkout/session)", () => {
  it("blocks Focus add-on checkout (403 FOCUS_UNAVAILABLE) when tenant focusSessions is false", async () => {
    __setWebTenantFlagLoaderForTests(async () => ({ focusSessions: false }));
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const { getDb } = await import("@/server/db/client");
    const s = await import("@/server/db/schema");
    const db = await getDb();
    const beforeIntents = await db.select().from(s.paymentIntents);

    const { POST } = await import("../session/route");
    const res = await POST(addonReq());
    const body = (await res.json()) as { error?: { code: string; message: string } };

    expect(res.status).toBe(403);
    expect(body.error?.code).toBe("FOCUS_UNAVAILABLE");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await db.select().from(s.paymentIntents)).toEqual(beforeIntents);
  });

  it("blocks Focus add-on checkout (403 FOCUS_UNAVAILABLE) when AIVO_KILL_FOCUS=1 even if tenant override is true", async () => {
    __setWebTenantFlagLoaderForTests(async () => ({ focusSessions: true }));
    process.env.AIVO_KILL_FOCUS = "1";
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const { POST } = await import("../session/route");
    const res = await POST(addonReq());
    const body = (await res.json()) as { error?: { code: string } };

    expect(res.status).toBe(403);
    expect(body.error?.code).toBe("FOCUS_UNAVAILABLE");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("surfaces a clear 503 STRIPE_PRICE_UNCONFIGURED unavailable error when STRIPE_PRICE_FOCUS is empty", async () => {
    __setWebTenantFlagLoaderForTests(async () => ({ focusSessions: true }));
    process.env.STRIPE_PRICE_FOCUS = "   ";
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const { POST } = await import("../session/route");
    const res = await POST(addonReq());
    const body = (await res.json()) as { error?: { code: string; message: string } };

    expect(res.status).toBe(503);
    expect(body.error?.code).toBe("STRIPE_PRICE_UNCONFIGURED");
    expect(body.error?.message).toContain("STRIPE_PRICE_FOCUS");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("allows Focus add-on checkout (200) when tenant focusSessions is true and STRIPE_PRICE_FOCUS is configured", async () => {
    __setWebTenantFlagLoaderForTests(async () => ({ focusSessions: true }));
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          id: "cs_focus_gate_ok",
          url: "https://checkout.stripe.com/c/cs_focus_gate_ok",
        }),
      })) as unknown as typeof fetch,
    );

    const { POST } = await import("../session/route");
    const res = await POST(addonReq());
    const body = (await res.json()) as { status: string; data?: { checkoutUrl?: string; sessionId?: string } };

    expect(res.status).toBe(200);
    expect(body.status).toBe("success");
    expect(body.data?.checkoutUrl).toBe("https://checkout.stripe.com/c/cs_focus_gate_ok");

    const { getDb } = await import("@/server/db/client");
    const s = await import("@/server/db/schema");
    const db = await getDb();
    const intents = await db
      .select()
      .from(s.paymentIntents)
      .where(eq(s.paymentIntents.gatewayRef, "cs_focus_gate_ok"));
    expect(intents).toHaveLength(1);
    expect(intents[0].status).toBe("pending");
  });
});
