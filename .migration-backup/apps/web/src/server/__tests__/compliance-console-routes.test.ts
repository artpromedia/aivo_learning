/**
 * Route-handler tests for the admin compliance/trust consoles' endpoints —
 * the residency policy + data-localization gate (GET/PUT /api/residency,
 * POST /api/residency/evaluate), the IDEA Indicator 13/14 rollup
 * (GET /api/transition/compliance), and the HITL safety-review resolution
 * (POST /api/trust/review/:id/resolve). Drives the REAL Next handlers with a
 * mocked signed session cookie + an isolated PGlite store, proving
 * deny-by-default authZ (401 unauth / 403 wrong role), input validation
 * (400), not-found (404), and the happy paths end to end — the same harness
 * as route.test.ts.
 */
import { describe, it, expect, beforeAll, vi } from "vitest";
import os from "node:os";
import path from "node:path";
import type { Role } from "@/lib/contracts/types";
import type { TrustSafetyData } from "@/lib/contracts/types";

let currentCookie: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (_name: string) => (currentCookie ? { value: currentCookie } : undefined) }),
  headers: async () => ({ get: (_name: string) => null }),
}));

async function signIn(userId: string, role: Role): Promise<void> {
  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  currentCookie = await sealSession({ userId, role, tenantId: "tenant-demo" });
}
function signOut(): void { currentCookie = undefined; }

const params = <T extends Record<string, string>>(p: T) => ({ params: Promise.resolve(p) });
const req = (body?: unknown, method = "POST") =>
  new Request("http://localhost/api", body === undefined ? undefined : { method, body: JSON.stringify(body) });
async function json(res: Response): Promise<{ status: string; data?: unknown; error?: { code: string } }> { return res.json(); }

beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(os.tmpdir(), `aivo-console-route-test-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  // Warm the route DB singleton (migrate + seed) off the first test's budget.
  const { getDb } = await import("../db/client");
  await getDb();
}, 120_000);

describe("residency policy routes", () => {
  it("GET /api/residency: 401 unauth → 403 learner → 200 admin (default policy)", async () => {
    const { GET } = await import("../../app/api/residency/route");
    signOut();
    let res = await GET();
    expect(res.status).toBe(401);
    expect((await json(res)).error?.code).toBe("UNAUTHENTICATED");

    await signIn("kid-1", "learner"); // no trust:manage
    res = await GET();
    expect(res.status).toBe(403);
    expect((await json(res)).error?.code).toBe("FORBIDDEN");

    await signIn("ppl-okafor", "district_admin");
    res = await GET();
    expect(res.status).toBe(200);
    const body = await json(res);
    expect(body.status).toBe("success");
    expect((body.data as { homeRegion: string }).homeRegion).toBe("us");
  });

  it("PUT /api/residency: 400 invalid region, 200 update keeps home region allowed", async () => {
    const { PUT } = await import("../../app/api/residency/route");
    await signIn("ppl-okafor", "district_admin");
    const bad = await PUT(req({ homeRegion: "mars" }, "PUT"));
    expect(bad.status).toBe(400);

    const good = await PUT(req({ homeRegion: "eu", allowedRegions: ["eu"], enforce: true }, "PUT"));
    expect(good.status).toBe(200);
    const body = await json(good);
    const policy = body.data as { homeRegion: string; allowedRegions: string[]; enforce: boolean };
    expect(policy.homeRegion).toBe("eu");
    expect(policy.allowedRegions).toContain("eu");
    expect(policy.enforce).toBe(true);
  });

  it("POST /api/residency/evaluate: 403 teacher → 400 missing ip → allowed/blocked verdicts", async () => {
    const { POST } = await import("../../app/api/residency/evaluate/route");
    await signIn("ppl-alvarez", "teacher"); // no trust:manage
    expect((await POST(req({ ip: "8.8.8.8" }))).status).toBe(403);

    await signIn("ppl-okafor", "district_admin");
    expect((await POST(req({}))).status).toBe(400);

    // Policy is eu-only + enforced (set in the PUT test above, same store).
    const inEu = await POST(req({ ip: "81.10.10.10" })); // DE → eu
    expect(inEu.status).toBe(200);
    expect(((await json(inEu)).data as { allowed: boolean }).allowed).toBe(true);

    const inUs = await POST(req({ ip: "8.8.8.8" })); // US → us, out of policy
    expect(inUs.status).toBe(200);
    const verdict = (await json(inUs)).data as { allowed: boolean; region: string };
    expect(verdict.allowed).toBe(false);
    expect(verdict.region).toBe("us");
  });
});

describe("transition compliance rollup route", () => {
  it("GET /api/transition/compliance: 401 unauth → 403 non-oversight staff → 200 admin rollup", async () => {
    const { GET } = await import("../../app/api/transition/compliance/route");
    signOut();
    expect((await GET()).status).toBe(401);

    // Teacher holds iep:read but is NOT an org-oversight role — tenant-wide
    // rollups stay closed to classroom staff.
    await signIn("ppl-alvarez", "teacher");
    expect((await GET()).status).toBe(403);

    await signIn("ppl-okafor", "district_admin");
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await json(res);
    expect(body.status).toBe("success");
    const data = body.data as {
      indicator13: { eligible: number; compliant: number; pct: number };
      indicator14: { surveyed: number; engagementPct: number };
    };
    expect(typeof data.indicator13.eligible).toBe("number");
    expect(typeof data.indicator13.pct).toBe("number");
    expect(typeof data.indicator14.surveyed).toBe("number");
  });
});

describe("trust review resolution route", () => {
  it("POST /api/trust/review/:id/resolve: 401 unauth → 403 staff → 400 bad decision → 404 unknown id", async () => {
    const { POST } = await import("../../app/api/trust/review/[id]/resolve/route");
    signOut();
    expect((await POST(req({ decision: "clear" }), params({ id: "x" }))).status).toBe(401);

    await signIn("ppl-alvarez", "teacher"); // no trust:manage
    expect((await POST(req({ decision: "clear" }), params({ id: "x" }))).status).toBe(403);

    await signIn("ppl-okafor", "district_admin");
    expect((await POST(req({ decision: "shrug" }), params({ id: "x" }))).status).toBe(400);
    const missing = await POST(req({ decision: "clear" }), params({ id: "no-such-review" }));
    expect(missing.status).toBe(404);
    expect((await json(missing)).error?.code).toBe("NOT_FOUND");
  });

  it("clear closes a queued item (drops out of GET /api/trust's reviewQueue)", async () => {
    const { GET } = await import("../../app/api/trust/route");
    const { POST } = await import("../../app/api/trust/review/[id]/resolve/route");
    await signIn("ppl-okafor", "district_admin");

    const before = (await json(await GET())).data as TrustSafetyData;
    expect(before.reviewQueue.length).toBeGreaterThan(0);
    const id = before.reviewQueue[0].id;

    const res = await POST(req({ decision: "clear" }), params({ id }));
    expect(res.status).toBe(200);
    expect((await json(res)).data).toEqual({ resolved: true });

    const after = (await json(await GET())).data as TrustSafetyData;
    expect(after.reviewQueue.find((r) => r.id === id)).toBeUndefined();
    expect(after.reviewQueue.length).toBe(before.reviewQueue.length - 1);
  });

  it("escalate keeps the item open without reporting the counselor as notified", async () => {
    const { GET } = await import("../../app/api/trust/route");
    const { POST } = await import("../../app/api/trust/review/[id]/resolve/route");
    await signIn("ppl-okafor", "district_admin");

    const before = (await json(await GET())).data as TrustSafetyData;
    const item = before.reviewQueue.find((r) => !r.notifiedCounselor);
    expect(item).toBeDefined();

    const res = await POST(req({ decision: "escalate" }), params({ id: item!.id }));
    expect(res.status).toBe(200);

    const after = (await json(await GET())).data as TrustSafetyData;
    const escalated = after.reviewQueue.find((r) => r.id === item!.id);
    expect(escalated).toBeDefined(); // escalation keeps it open
    // A09: escalating enqueues delivery intents; "notified" comes from a
    // delivered/acknowledged safety_notifications row, never from the click.
    expect(escalated!.notifiedCounselor).toBe(false);
  });
});
