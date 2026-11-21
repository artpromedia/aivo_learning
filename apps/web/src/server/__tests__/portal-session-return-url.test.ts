/**
 * BFF billing-portal fallback — return URL validation. The portal's "Return"
 * button used to send the parent to ANY http(s) URL the caller supplied (an
 * open redirect through a first-party Stripe session). A caller URL is now
 * honored only when same-origin and under a parent/onboarding path; anything
 * else uses the billing settings default.
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";
import os from "node:os";
import path from "node:path";

let currentCookie: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "aivo_session" && currentCookie ? { value: currentCookie } : undefined),
  }),
  headers: async () => ({ get: () => null }),
}));

const ORIG_ENV = { ...process.env };
const req = (body: unknown) =>
  new Request("http://localhost/api/billing/portal/session", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(os.tmpdir(), `aivo-portal-test-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const { getDb } = await import("../db/client");
  const { DEFAULT_TENANT_ID } = await import("../core/rbac");
  const db = await getDb();
  const s = await import("../db/schema");
  await db.insert(s.paymentIntents).values({
    tenantId: DEFAULT_TENANT_ID,
    actorId: "parent-1",
    country: "us",
    gateway: "stripe",
    plan: "pro",
    amountCents: 11900,
    currency: "USD",
    status: "succeeded",
    gatewayRef: "cs_test_portal",
    idempotencyKey: "portal-test-intent",
  });
  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  currentCookie = await sealSession({ userId: "parent-1", role: "parent", tenantId: DEFAULT_TENANT_ID, permissions: ["billing:manage"] });
}, 120_000);

beforeEach(() => {
  delete process.env.BILLING_SVC_URL;
  delete process.env.APP_URL;
  delete process.env.NEXT_PUBLIC_APP_URL;
  process.env.STRIPE_SECRET_KEY = "sk_test_dummy";
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  process.env = { ...ORIG_ENV };
});

function stubStripe(): { url: string; init?: RequestInit }[] {
  const calls: { url: string; init?: RequestInit }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: unknown, init?: RequestInit) => {
      calls.push({ url: String(url), init });
      const body = String(url).includes("/v1/checkout/sessions/")
        ? { id: "cs_test_portal", customer: "cus_portal_1" }
        : { url: "https://billing.stripe.com/p/session/test" };
      return { ok: true, status: 200, json: async () => body } as unknown as Response;
    }),
  );
  return calls;
}

const portalReturnUrl = (calls: { url: string; init?: RequestInit }[]) => {
  const post = calls.find((c) => c.url.endsWith("/v1/billing_portal/sessions"));
  return new URLSearchParams(String(post?.init?.body)).get("return_url");
};

describe("billing portal fallback return URL", () => {
  it("honors a same-origin parent page", async () => {
    const calls = stubStripe();
    const { POST } = await import("../../app/api/billing/portal/session/route");
    const res = await POST(req({ returnUrl: "http://localhost/parent/billing?tab=plan" }));
    expect(res.status).toBe(200);
    expect(portalReturnUrl(calls)).toBe("http://localhost/parent/billing?tab=plan");
  });

  it("ignores an off-origin URL and uses the billing settings default", async () => {
    const calls = stubStripe();
    const { POST } = await import("../../app/api/billing/portal/session/route");
    const res = await POST(req({ returnUrl: "https://evil.example/parent/billing" }));
    expect(res.status).toBe(200);
    expect(portalReturnUrl(calls)).toBe("http://localhost/parent/settings?tab=billing");
  });

  it("ignores a same-origin URL outside parent/onboarding paths", async () => {
    const calls = stubStripe();
    const { POST } = await import("../../app/api/billing/portal/session/route");
    await POST(req({ returnUrl: "http://localhost/admin/district" }));
    expect(portalReturnUrl(calls)).toBe("http://localhost/parent/settings?tab=billing");
  });
});
