/**
 * AIVO Pad waitlist + deposits (design_handoff_aivo_pad).
 *
 * Drives the real route handlers against an isolated PGlite store:
 *   - POST /api/waitlist: validation fails closed, honeypot drops silently,
 *     consent is required, a normalized duplicate email returns 409
 *     {code:'duplicate'};
 *   - POST /api/waitlist/deposit: sub-minimum amounts are rejected; a valid
 *     deposit charges via the sandbox gateway seam and persists a `held`
 *     reservation with the country's gateway;
 *   - reservations feed the parent panel (masked email, own-email scoping)
 *     and the admin view (KPIs, color mix); a provider-confirmed refund
 *     moves held → refunded exactly once and never touches someone else's
 *     deposit (the B05 failure/concurrency matrix is in
 *     pad-deposit-refunds.test.ts).
 */
import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
import os from "node:os";
import path from "node:path";

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
  headers: async () => ({ get: () => null }),
}));

const ORIG_ENV = { ...process.env };
afterEach(() => {
  vi.restoreAllMocks();
  process.env = { ...ORIG_ENV };
});

// Distinct forwarded IP per request so the per-IP rate limit (5/min) never
// couples unrelated test cases.
let ipCounter = 0;
const post = (url: string, body: unknown) =>
  new Request(`http://localhost${url}`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": `10.0.0.${++ipCounter}` },
    body: JSON.stringify(body),
  });

const validBody = (email: string, extra: Record<string, unknown> = {}) => ({
  productId: "aivo-pad",
  firstName: "Ada",
  lastName: "Lovelace",
  email,
  country: "US",
  relationship: "parent",
  organization: "",
  preferredColor: "aivo-violet",
  estimatedQuantity: "",
  intendedUse: "home",
  comments: "",
  marketingConsent: true,
  marketingSource: "search",
  plan: "free",
  website: "",
  source: { pageUrl: "http://localhost/aivo-pad/reserve", referrer: "", utmSource: "", utmMedium: "", utmCampaign: "", utmContent: "", utmTerm: "" },
  timestamp: new Date().toISOString(),
  locale: "en-US",
  ...extra,
});

async function envelope(res: Response) {
  return (await res.json()) as {
    status: string;
    data?: Record<string, unknown>;
    error?: { code: string; message: string };
  };
}

beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(
    os.tmpdir(),
    `aivo-pad-waitlist-test-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );
  const { getDb } = await import("../db/client");
  await getDb();
}, 120_000);

describe("POST /api/waitlist", () => {
  it("rejects a malformed body (missing email) with a 400 validation error", async () => {
    const { POST } = await import("../../app/api/waitlist/route");
    const res = await POST(post("/api/waitlist", { firstName: "A" }));
    expect(res.status).toBe(400);
  });

  it("requires marketing consent", async () => {
    const { POST } = await import("../../app/api/waitlist/route");
    const res = await POST(post("/api/waitlist", validBody("consent@example.com", { marketingConsent: false })));
    expect(res.status).toBe(400);
    expect((await envelope(res)).error?.code).toBe("CONSENT_REQUIRED");
  });

  it("drops honeypot submissions silently with a fake success and stores nothing", async () => {
    const { POST } = await import("../../app/api/waitlist/route");
    const res = await POST(post("/api/waitlist", validBody("bot@example.com", { website: "http://spam" })));
    expect(res.status).toBe(200);
    const body = await envelope(res);
    expect(body.status).toBe("success");
    expect(body.data?.waitlistId).toBe("");
    // Nothing persisted: the same email joins fresh afterwards (no 409).
    const again = await POST(post("/api/waitlist", validBody("bot@example.com")));
    expect(again.status).toBe(200);
  });

  it("creates a sign-up, then 409s the same email normalized differently", async () => {
    const { POST } = await import("../../app/api/waitlist/route");
    const first = await POST(post("/api/waitlist", validBody("dup@example.com")));
    expect(first.status).toBe(200);
    expect((await envelope(first)).data?.waitlistId).toBeTruthy();

    const dup = await POST(post("/api/waitlist", validBody("  DUP@Example.com ")));
    expect(dup.status).toBe(409);
    expect((await envelope(dup)).error?.code).toBe("duplicate");
  });

  it("deposit-plan duplicate returns the existing sign-up id (upgrade path) and honors the new color", async () => {
    process.env.AIVO_FEATURE_FOCUS_SESSIONS = "true";
    process.env.AIVO_FEATURE_FOCUS_MANAGED_ANDROID = "true";
    process.env.NEXT_PUBLIC_AIVO_PAD_DEPOSITS_ENABLED = "true";
    const { POST } = await import("../../app/api/waitlist/route");
    const first = await POST(post("/api/waitlist", validBody("upgrade@example.com")));
    const firstId = String((await envelope(first)).data?.waitlistId);
    expect(firstId).toBeTruthy();

    const upgrade = await POST(
      post("/api/waitlist", validBody("upgrade@example.com", { plan: "deposit", preferredColor: "orchid-purple" })),
    );
    expect(upgrade.status).toBe(200);
    const body = await envelope(upgrade);
    expect(body.data?.duplicate).toBe(true);
    expect(body.data?.waitlistId).toBe(firstId);

    const { getDb } = await import("../db/client");
    const { getPadSignup } = await import("../services/marketing/pad-waitlist");
    const row = await getPadSignup(await getDb(), firstId);
    expect(row?.preferredColor).toBe("orchid-purple");
  });
});

describe("POST /api/waitlist/deposit", () => {
  async function signup(email: string, country = "US") {
    const { POST } = await import("../../app/api/waitlist/route");
    const res = await POST(post("/api/waitlist", validBody(email, { plan: "deposit", country })));
    expect(res.status).toBe(200);
    return String((await envelope(res)).data?.waitlistId);
  }

  it("fails closed with 503 DEPOSITS_CLOSED while production Focus / managed Android deposit flags are off", async () => {
    delete process.env.AIVO_FEATURE_FOCUS_SESSIONS;
    delete process.env.AIVO_FEATURE_FOCUS_MANAGED_ANDROID;
    delete process.env.NEXT_PUBLIC_AIVO_PAD_DEPOSITS_ENABLED;
    const { POST } = await import("../../app/api/waitlist/deposit/route");
    const res = await POST(post("/api/waitlist/deposit", { waitlistId: "any", amount: 100 }));
    expect(res.status).toBe(503);
    expect((await envelope(res)).error?.code).toBe("DEPOSITS_CLOSED");
  });

  it("blocks amounts under the minimum deposit", async () => {
    process.env.AIVO_FEATURE_FOCUS_SESSIONS = "true";
    process.env.AIVO_FEATURE_FOCUS_MANAGED_ANDROID = "true";
    process.env.NEXT_PUBLIC_AIVO_PAD_DEPOSITS_ENABLED = "true";
    const id = await signup("lowball@example.com");
    const { POST } = await import("../../app/api/waitlist/deposit/route");
    const res = await POST(post("/api/waitlist/deposit", { waitlistId: id, amount: 50 }));
    expect(res.status).toBe(400);
    expect((await envelope(res)).error?.code).toBe("AMOUNT_TOO_LOW");
  });

  it("holds a sandbox deposit with the country's gateway (KE → mpesa) and correct cents", async () => {
    process.env.AIVO_FEATURE_FOCUS_SESSIONS = "true";
    process.env.AIVO_FEATURE_FOCUS_MANAGED_ANDROID = "true";
    process.env.NEXT_PUBLIC_AIVO_PAD_DEPOSITS_ENABLED = "true";
    const id = await signup("kenya@example.com", "KE");
    const { POST } = await import("../../app/api/waitlist/deposit/route");
    const res = await POST(post("/api/waitlist/deposit", { waitlistId: id, amount: 100 }));
    expect(res.status).toBe(200);
    const body = await envelope(res);
    expect(body.data?.status).toBe("held");
    expect(body.data?.gateway).toBe("mpesa");
    expect(body.data?.amountCents).toBe(10_000);
    expect(String(body.data?.code)).toMatch(/^RSV-/);
  });

  it("404s an unknown waitlistId", async () => {
    process.env.AIVO_FEATURE_FOCUS_SESSIONS = "true";
    process.env.AIVO_FEATURE_FOCUS_MANAGED_ANDROID = "true";
    process.env.NEXT_PUBLIC_AIVO_PAD_DEPOSITS_ENABLED = "true";
    const { POST } = await import("../../app/api/waitlist/deposit/route");
    const res = await POST(post("/api/waitlist/deposit", { waitlistId: "nope", amount: 100 }));
    expect(res.status).toBe(404);
  });
});

describe("reservation reads + refunds", () => {
  it("lists own deposits masked, scoped by email, and refunds exactly once", async () => {
    process.env.AIVO_FEATURE_FOCUS_SESSIONS = "true";
    process.env.AIVO_FEATURE_FOCUS_MANAGED_ANDROID = "true";
    process.env.NEXT_PUBLIC_AIVO_PAD_DEPOSITS_ENABLED = "true";
    const { POST: signupRoute } = await import("../../app/api/waitlist/route");
    const { POST: depositRoute } = await import("../../app/api/waitlist/deposit/route");
    const sign = await signupRoute(post("/api/waitlist", validBody("owner@example.com", { plan: "deposit", preferredColor: "midnight-navy" })));
    const waitlistId = String((await envelope(sign)).data?.waitlistId);
    const dep = await depositRoute(post("/api/waitlist/deposit", { waitlistId, amount: 150 }));
    expect(dep.status).toBe(200);

    const { getDb } = await import("../db/client");
    const db = await getDb();
    const { listOwnPadDeposits, normalizePadEmail, padWaitlistAdminView } = await import(
      "../services/marketing/pad-waitlist"
    );
    const { requestPadDepositRefund } = await import("../services/marketing/pad-deposit-refunds");
    const parentRefund = (email: string) =>
      requestPadDepositRefund(db, {
        reservationId: mine[0].id,
        actor: { id: "u1", role: "parent" },
        via: "parent",
        ownerEmailNorm: normalizePadEmail(email),
      });

    const mine = await listOwnPadDeposits(db, "OWNER@example.com");
    expect(mine.length).toBe(1);
    expect(mine[0].status).toBe("held");
    expect(mine[0].state).toBe("held");
    expect(mine[0].refundable).toBe(true);
    expect(mine[0].maskedEmail).toBe("ow•••@example.com");
    expect(mine[0].colorName).toBe("Midnight Navy");
    expect(await listOwnPadDeposits(db, "someone-else@example.com")).toEqual([]);

    // A stranger's email cannot refund it, and learns nothing about it.
    const denied = await parentRefund("stranger@example.com");
    expect(denied).toEqual({ outcome: "not_found", receipt: null });

    // Sandbox gateway: the provider seam confirms synchronously.
    const refunded = await parentRefund("owner@example.com");
    expect(refunded.outcome).toBe("refunded");
    expect(refunded.receipt?.state).toBe("refunded");
    expect(refunded.receipt?.sandbox).toBe(true);
    const twice = await parentRefund("owner@example.com");
    expect(twice.outcome).toBe("not_refundable");
    expect(twice.receipt?.state).toBe("refunded");

    const after = await listOwnPadDeposits(db, "owner@example.com");
    expect(after[0].status).toBe("refunded");
    expect(after[0].state).toBe("refunded");
    expect(after[0].refundable).toBe(false);

    // Admin view aggregates: this refund is no longer counted as held value.
    const admin = await padWaitlistAdminView(db);
    expect(admin.kpis.signups).toBeGreaterThan(0);
    const ownerRow = admin.rows.find((r) => r.maskedEmail === "ow•••@example.com");
    expect(ownerRow?.status).toBe("refunded");
    expect(ownerRow?.plan).toBe("deposit");
    expect(admin.colorMix.find((c) => c.color === "midnight-navy")?.count).toBeGreaterThan(0);
  });
});
