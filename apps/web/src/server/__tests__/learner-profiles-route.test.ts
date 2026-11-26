/**
 * F-07 — per-device learner-profile registry route + F-06 consent guardianId default.
 *
 * Drives the real /api/auth/learner-profiles handlers against an isolated PGlite store. The device's
 * known profiles live in an httpOnly cookie; we thread the Set-Cookie value from one response into the
 * next request's cookie jar to prove the registry actually persists across calls (no empty stub).
 */
import { describe, it, expect, beforeAll, vi } from "vitest";
import os from "node:os";
import path from "node:path";

// A cookie jar the mocked next/headers reads from; each test seeds/threads it explicitly.
let jar: Record<string, string> = {};
let currentCookie: string | undefined; // aivo_session (auth) for the consent-route test
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => {
      if (name === "aivo_session") return currentCookie ? { value: currentCookie } : undefined;
      return jar[name] !== undefined ? { value: jar[name] } : undefined;
    },
  }),
  headers: async () => ({ get: () => null }),
}));

/** Pull a cookie value out of a NextResponse's Set-Cookie into the jar (mimics the browser). */
function threadSetCookie(res: Response, name: string) {
  const setCookie = res.headers.get("set-cookie");
  if (!setCookie) return;
  const m = new RegExp(`${name}=([^;]*)`).exec(setCookie);
  if (m) jar[name] = decodeURIComponent(m[1]);
}

const req = (body?: unknown) => new Request("http://localhost/api/auth/learner-profiles", body ? { method: "POST", body: JSON.stringify(body) } : undefined);
async function json(res: Response) { return res.json() as Promise<{ status: string; data?: unknown; error?: { code: string } }>; }

let T: string;
beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(os.tmpdir(), `aivo-lp-test-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const { getDb } = await import("../db/client");
  const { DEFAULT_TENANT_ID } = await import("../core/rbac");
  T = DEFAULT_TENANT_ID;
  const db = await getDb();
  const s = await import("../db/schema");
  const { hashPin } = await import("../core/learner-pin");
  // Two PIN-enabled learners + one with NO pin (must be excluded from the registry).
  await db.insert(s.learners).values([
    { id: "lp-ari", tenantId: T, firstName: "Ari", lastName: "Stone", grade: "Grade 2", guardianIds: ["lp-parent"], pinHash: await hashPin("1234"), stagePinSetAt: new Date() },
    { id: "lp-bea", tenantId: T, firstName: "Bea", lastName: "Lopez", grade: "Grade 4", guardianIds: ["lp-parent"], pinHash: await hashPin("5678"), stagePinSetAt: new Date() },
    { id: "lp-nopin", tenantId: T, firstName: "Cy", lastName: "Nunez", grade: "Grade 3", guardianIds: ["lp-parent"] },
    // Remote-PIN topology: pin lives in identity-svc, so pin_hash is NULL but the
    // store-agnostic stage_pin_set_at marker is set — must still be choosable.
    { id: "lp-remote", tenantId: T, firstName: "Del", lastName: "Rio", grade: "Grade 5", guardianIds: ["lp-parent"], stagePinSetAt: new Date() },
  ]).onConflictDoNothing();
  // POST /api/auth/learner-profiles requires a verified guardian session (it's called from the
  // authenticated Create-PIN step) and scopes the learner to the caller — so authenticate as the
  // provisioning parent, who guards all three learners above.
  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  currentCookie = await sealSession({ userId: "lp-parent", role: "parent", tenantId: T });
}, 120_000);

describe("F-07 — device learner-profile registry", () => {
  it("starts empty, then registering learners persists them across GETs", async () => {
    jar = {};
    const { GET, POST } = await import("../../app/api/auth/learner-profiles/route");

    // Empty to start (no cookie).
    let res = await GET();
    expect((await json(res)).data).toEqual([]);

    // Register Ari.
    res = await POST(req({ learnerId: "lp-ari" }));
    let body = await json(res);
    expect(body.status).toBe("success");
    expect((body.data as { id: string }[]).map((p) => p.id)).toEqual(["lp-ari"]);
    threadSetCookie(res, "aivo_learner_profiles");

    // Register Bea (prepended → most-recent first).
    res = await POST(req({ learnerId: "lp-bea" }));
    body = await json(res);
    expect((body.data as { id: string }[]).map((p) => p.id)).toEqual(["lp-bea", "lp-ari"]);
    threadSetCookie(res, "aivo_learner_profiles");

    // GET now returns both, resolved from the live learners table (real names/initials).
    res = await GET();
    const profiles = (await json(res)).data as { id: string; name: string; initials: string }[];
    expect(profiles.map((p) => p.id).sort()).toEqual(["lp-ari", "lp-bea"]);
    const bea = profiles.find((p) => p.id === "lp-bea")!;
    expect(bea.name).toBe("Bea L.");
    expect(bea.initials).toBe("BL");
  });

  it("re-registering is idempotent (no duplicate tile)", async () => {
    jar = {};
    const { POST } = await import("../../app/api/auth/learner-profiles/route");
    let res = await POST(req({ learnerId: "lp-ari" }));
    threadSetCookie(res, "aivo_learner_profiles");
    res = await POST(req({ learnerId: "lp-ari" }));
    threadSetCookie(res, "aivo_learner_profiles");
    expect(((await json(res)).data as unknown[]).length).toBe(1);
  });

  it("rejects a learner without a PIN (only PIN-enabled learners can be chosen)", async () => {
    jar = {};
    const { POST } = await import("../../app/api/auth/learner-profiles/route");
    const res = await POST(req({ learnerId: "lp-nopin" }));
    expect(res.status).toBe(409);
    expect((await json(res)).error?.code).toBe("PIN_REQUIRED");
  });

  it("rejects an unknown learner", async () => {
    jar = {};
    const { POST } = await import("../../app/api/auth/learner-profiles/route");
    const res = await POST(req({ learnerId: "does-not-exist" }));
    expect(res.status).toBe(404);
  });

  it("accepts a remote-PIN learner (pin_hash NULL but stage_pin_set_at set)", async () => {
    jar = {};
    const { GET, POST } = await import("../../app/api/auth/learner-profiles/route");
    const res = await POST(req({ learnerId: "lp-remote" }));
    expect(res.status).toBe(200);
    threadSetCookie(res, "aivo_learner_profiles");
    const list = (await json(await GET())).data as { id: string }[];
    expect(list.map((p) => p.id)).toContain("lp-remote");
  });

  it("pairs an older registry only after an explicit scoped guardian confirmation", async () => {
    vi.stubEnv("AIVO_AUTH_ENTRY_V2","true");
    vi.stubEnv("AUTH_PROVIDER","dual");
    vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY","fixture");
    const {GET,PATCH,DELETE:forget}=await import("../../app/api/auth/learner-profiles/route");
    const {sealSession}=await import("../../lib/auth/cookie-crypto");
    const oldSession=currentCookie;
    try {
      jar = {aivo_learner_profiles:JSON.stringify(["lp-ari","unknown-legacy-candidate"])};
      expect((await json(await GET())).data).toEqual([]);
      currentCookie=await sealSession({userId:"lp-parent",role:"parent",tenantId:T});
      const confirmation=await PATCH();
      expect(confirmation.status).toBe(200);
      threadSetCookie(confirmation,"aivo_paired_profiles");
      currentCookie=undefined;
      expect(((await json(await GET())).data as {id:string}[]).map(row=>row.id)).toEqual(["lp-ari"]);
      expect((await forget()).status).toBe(403);
      currentCookie=await sealSession({userId:"lp-parent",role:"parent",tenantId:T});
      const removed=await forget();
      expect(removed.status).toBe(200);
      threadSetCookie(removed,"aivo_paired_profiles");
      expect((await json(await GET())).data).toEqual([]);
    } finally {currentCookie=oldSession; vi.unstubAllEnvs();}
  });

  it("self-heals: a stored id that no longer resolves is pruned from the list", async () => {
    // Craft a cookie that references a deleted/invalid id alongside a good one.
    jar = { aivo_learner_profiles: JSON.stringify(["ghost-id", "lp-ari"]) };
    const { GET } = await import("../../app/api/auth/learner-profiles/route");
    const res = await GET();
    const profiles = (await json(res)).data as { id: string }[];
    expect(profiles.map((p) => p.id)).toEqual(["lp-ari"]);
  });
});

describe("F-06 — consent route defaults guardianId to the signed-in parent", () => {
  it("a parent granting for their own learner records consent WITHOUT passing guardianId", async () => {
    const { sealSession } = await import("../../lib/auth/cookie-crypto");
    const { hasActiveConsent } = await import("../services/compliance/consent");
    currentCookie = await sealSession({ userId: "lp-parent", role: "parent", tenantId: T });

    const { POST } = await import("../../app/api/compliance/consent/route");
    const res = await POST(new Request("http://localhost/api/compliance/consent", {
      method: "POST",
      body: JSON.stringify({ action: "grant", learnerId: "lp-ari", method: "signed_form" }),
    }));
    const body = await json(res);
    expect(res.status).toBe(200);
    expect((body.data as { status: string }).status).toBe("active");

    const { getDb } = await import("../db/client");
    const db = await getDb();
    expect(await hasActiveConsent(db, T, "lp-ari")).toBe(true);
    const s = await import("../db/schema");
    const { and, eq } = await import("drizzle-orm");
    const rows = await db.select().from(s.consents).where(and(eq(s.consents.learnerId, "lp-ari"), eq(s.consents.guardianId, "lp-parent")));
    expect(rows.length).toBeGreaterThan(0); // guardian defaulted to the signed-in parent
    currentCookie = undefined;
  });
});
