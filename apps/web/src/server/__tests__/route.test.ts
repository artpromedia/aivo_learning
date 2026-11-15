/**
 * Route-handler integration tests (PROMPT 1 + PROMPT 2) — drive the real Next route handlers with a
 * mocked session cookie + an isolated PGlite store. Proves deny-by-default authZ (401 unauth / 403
 * wrong role), the {status,data} envelope, and input validation — the HTTP boundary, end to end.
 */
import { describe, it, expect, beforeAll, vi } from "vitest";
import os from "node:os";
import path from "node:path";
import type { Role } from "@/lib/contracts/types";

// Mock the session cookie + header sources; swapped per test. `currentBearer` exercises the
// cookieless native-client (mobile) path that getActor now also accepts.
let currentCookie: string | undefined;
let currentBearer: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (_name: string) => (currentCookie ? { value: currentCookie } : undefined) }),
  headers: async () => ({
    get: (name: string) => (name.toLowerCase() === "authorization" && currentBearer ? `Bearer ${currentBearer}` : null),
  }),
}));

// The session cookie is now a SIGNED JWS (F-01) — getActor rejects unsigned
// base64, so tests must mint a real cookie via the production sealing helper.
// Tests need a real tenantId too: getActor denies a tenant-less session in
// production (F-13); NODE_ENV is unset here (dev) so the demo tenant is fine,
// but we pin one explicitly so the intent is clear and prod-safe.
async function signIn(userId: string, role: Role): Promise<void> {
  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  currentCookie = await sealSession({ userId, role, tenantId: "tenant-demo" });
}
function signOut(): void { currentCookie = undefined; currentBearer = undefined; }

const params = <T extends Record<string, string>>(p: T) => ({ params: Promise.resolve(p) });
const req = (body?: unknown) => new Request("http://localhost/api", body ? { method: "POST", body: JSON.stringify(body) } : undefined);
async function json(res: Response): Promise<{ status: string; data?: unknown; error?: { code: string } }> { return res.json(); }

beforeAll(async () => {
  // isolated, ephemeral PGlite store for the route singleton (seeds once)
  process.env.PGLITE_DATA_DIR = path.join(os.tmpdir(), `aivo-route-test-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  // Shared RS256 keypair for the REAL-token Bearer tests. Must be set before
  // the FIRST verifyServiceToken call anywhere in this file — the key loader
  // caches "no key configured" permanently.
  const jose = await import("jose");
  const pair = await jose.generateKeyPair("RS256", { extractable: true });
  process.env.JWT_PUBLIC_KEY = await jose.exportSPKI(pair.publicKey);
  process.env.JWT_PRIVATE_KEY = await jose.exportPKCS8(pair.privateKey);
  // Warm the route DB singleton (migrate + seed) here, NOT inside the first
  // timed `it`. Cold start runs every journaled migration (incl. 0027–0029) +
  // the demo seed on first getDb(); folding that one-time cost into beforeAll
  // (with a generous hook timeout) keeps it off the first test's 20s budget so
  // a slow CI runner can't flake it.
  const { getDb } = await import("../db/client");
  await getDb();
}, 120_000);

describe("deny-by-default authZ on the HTTP boundary", () => {
  it("GET /api/iep/[learnerId]: 401 unauth → 403 wrong role → 200 staff", async () => {
    const { GET } = await import("../../app/api/iep/[learnerId]/route");
    signOut();
    let res = await GET(req(), params({ learnerId: "liam" }));
    expect(res.status).toBe(401);
    expect((await json(res)).error?.code).toBe("UNAUTHENTICATED");

    await signIn("kid-1", "learner"); // learner has no iep:read
    res = await GET(req(), params({ learnerId: "liam" }));
    expect(res.status).toBe(403);
    expect((await json(res)).error?.code).toBe("FORBIDDEN");

    await signIn("ppl-alvarez", "teacher");
    res = await GET(req(), params({ learnerId: "liam" }));
    expect(res.status).toBe(200);
    const body = await json(res);
    expect(body.status).toBe("success");
    expect((body.data as { learnerName: string }).learnerName).toBe("Liam Hill");
  });

  it("cookieless client with an invalid Bearer token → 401 (mobile path is reached, rejects cleanly)", async () => {
    const { GET } = await import("../../app/api/iep/[learnerId]/route");
    signOut();
    currentBearer = "not.a.valid.jwt";
    const res = await GET(req(), params({ learnerId: "liam" }));
    expect(res.status).toBe(401);
    expect((await json(res)).error?.code).toBe("UNAUTHENTICATED");
    currentBearer = undefined;
  });

  /** Mint a token shaped EXACTLY like identity-svc's: UPPERCASE role enum,
   *  identity-vocabulary permission bag, issuer aivo:identity-svc. */
  async function mintIdentityToken(sub: string, role: string, permissions: string[]): Promise<string> {
    const jose = await import("jose");
    const key = await jose.importPKCS8(process.env.JWT_PRIVATE_KEY!, "RS256");
    return new jose.SignJWT({ sub, tenantId: "tenant-demo", role, availableRoles: [role], permissions })
      .setProtectedHeader({ alg: "RS256" })
      .setIssuedAt()
      .setExpirationTime("5m")
      .setIssuer("aivo:identity-svc")
      .sign(key);
  }

  it("cookieless client with a REAL identity token (UPPERCASE role) is authorized like the cookie user — the App Review 'error after login'", async () => {
    // identity-svc mints role: "PARENT" and permissions in ITS vocabulary
    // (learner:read …), not the BFF gate vocabulary (progress:read …). Before
    // the getActor role mapping, this exact token 403'd every authorized
    // route for the mobile app — sign-in worked, then the home screen's first
    // read failed, which is what App Review reported (Guideline 2.1(a)).
    const { GET } = await import("../../app/api/parent/learners/route");
    signOut();
    currentBearer = await mintIdentityToken("ppl-sarah", "PARENT", [
      "learner:read", "learner:create", "reports:read", "billing:read",
    ]);
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await json(res);
    expect(body.status).toBe("success");
    expect((body.data as Array<{ firstName: string }>).map((l) => l.firstName)).toContain("Liam");
    currentBearer = undefined;
  });

  it("cookieless client with an INTERNAL platform role token stays denied — no parent-baseline fallback", async () => {
    const { GET } = await import("../../app/api/parent/learners/route");
    signOut();
    currentBearer = await mintIdentityToken("ppl-support", "SUPPORT", [
      "platform:read", "support:read", "user:read",
    ]);
    const res = await GET();
    expect(res.status).toBe(403);
    expect((await json(res)).error?.code).toBe("FORBIDDEN");
    currentBearer = undefined;
  });

  it("GET /api/trust: 403 for staff (admin-only) → 200 for admin", async () => {
    const { GET } = await import("../../app/api/trust/route");
    await signIn("ppl-alvarez", "teacher"); // no trust:manage
    expect((await GET()).status).toBe(403);
    await signIn("ppl-okafor", "district_admin");
    const res = await GET();
    expect(res.status).toBe(200);
    expect((await json(res)).status).toBe("success");
  });

  it("GET /api/content: 403 for staff → 200 for admin", async () => {
    const { GET } = await import("../../app/api/content/route");
    await signIn("ppl-alvarez", "teacher"); // no content:manage
    expect((await GET()).status).toBe(403);
    await signIn("ppl-okafor", "district_admin");
    expect((await GET()).status).toBe(200);
  });
});

describe("input validation at the boundary", () => {
  it("POST /api/progress/[learnerId]/probe: 400 on a malformed body, 200 when valid", async () => {
    const { POST } = await import("../../app/api/progress/[learnerId]/probe/route");
    await signIn("ppl-alvarez", "teacher");
    const bad = await POST(req({ score: "not-a-number" }), params({ learnerId: "liam" }));
    expect(bad.status).toBe(400);
    const good = await POST(req({ seriesId: "cbm-liam-reading", score: 80 }), params({ learnerId: "liam" }));
    expect(good.status).toBe(200);
  });
});

describe("GET /api/parent/learners — canonical family-svc roster", () => {
  const FAMILY = "http://family-svc.test";
  async function getAs(parentId: string, fetchImpl: () => Promise<Response>) {
    const { GET } = await import("../../app/api/parent/learners/route");
    await signIn(parentId, "parent");
    process.env.FAMILY_SVC_URL = FAMILY;
    vi.stubGlobal("fetch", vi.fn(fetchImpl));
    try {
      return await GET();
    } finally {
      vi.unstubAllGlobals();
      delete process.env.FAMILY_SVC_URL;
      signOut();
    }
  }

  it("reports an unreachable family-svc as unavailable, never as an empty roster", async () => {
    const res = await getAs("ppl-roster-down", async () => { throw new Error("ECONNREFUSED"); });
    expect(res.status).toBe(503);
    expect((await json(res)).error?.code).toBe("ROSTER_UNAVAILABLE");
  });

  it("reports a failing family-svc response as unavailable", async () => {
    const res = await getAs("ppl-roster-500", async () => new Response("boom", { status: 500 }));
    expect(res.status).toBe(503);
    expect((await json(res)).error?.code).toBe("ROSTER_UNAVAILABLE");
  });

  it("reports family-svc's typed roster-read failure (D10) as unavailable, never as an empty roster", async () => {
    // family-svc answered 200 { learners: [] } when its own roster query
    // failed; it now answers this typed 503 (parent-dashboard.ts).
    const res = await getAs("ppl-roster-db-down", async () => new Response(JSON.stringify({
      error: "temporarily_unavailable", code: "temporarily_unavailable", source: "learner_roster", retryable: true,
    }), { status: 503, headers: { "content-type": "application/json" } }));
    expect(res.status).toBe(503);
    const body = await json(res);
    expect(body.error?.code).toBe("ROSTER_UNAVAILABLE");
    expect(body.data).toBeUndefined();
  });

  it("returns an empty roster only when family-svc confirms there are no learners", async () => {
    const res = await getAs("ppl-roster-empty", async () => new Response(JSON.stringify({ learners: [] }), { status: 200 }));
    expect(res.status).toBe(200);
    expect((await json(res)).data).toEqual([]);
  });

  it("returns the canonical family-svc learners when the local copy is empty", async () => {
    const res = await getAs("ppl-roster-canonical", async () =>
      new Response(JSON.stringify({ learners: [{ id: "lrn-canon-1", name: "Ada Lovelace" }] }), { status: 200 }));
    expect(res.status).toBe(200);
    const data = (await json(res)).data as Array<{ id: string; firstName: string }>;
    expect(data.map((l) => [l.id, l.firstName])).toEqual([["lrn-canon-1", "Ada"]]);
  });

  it("unions family-only learners into a nonempty local roster without duplicating local ones", async () => {
    const res = await getAs("ppl-sarah", async () =>
      new Response(JSON.stringify({ learners: [{ id: "liam", name: "Liam Hill" }, { id: "lrn-family-only", name: "Noor Hill" }] }), { status: 200 }));
    expect(res.status).toBe(200);
    const data = (await json(res)).data as Array<{ id: string; firstName: string }>;
    const ids = data.map((l) => l.id);
    expect(ids).toEqual(expect.arrayContaining(["liam", "maya", "ava", "lrn-family-only"]));
    expect(ids.filter((id) => id === "liam")).toHaveLength(1);
    expect(data.find((l) => l.id === "lrn-family-only")?.firstName).toBe("Noor");
  });

  it("reports a failing family-svc as unavailable even when the local copy has learners", async () => {
    const res = await getAs("ppl-sarah", async () => { throw new Error("ECONNREFUSED"); });
    expect(res.status).toBe(503);
    expect((await json(res)).error?.code).toBe("ROSTER_UNAVAILABLE");
  });
});

/**
 * OD-2 §1: the roster carries the canonical onboarding stage, read from
 * assessment-svc in one call. It is attached only for learners that service
 * answered for; it is never inferred, and its absence never fails the roster.
 */
describe("GET /api/parent/learners — canonical onboarding stage (OD-2 §1)", () => {
  const FAMILY = "http://family-svc.test";
  const ASSESSMENT = "http://assessment-svc.test";
  const KID_A = "11111111-1111-4111-8111-111111111111";
  const KID_B = "22222222-2222-4222-8222-222222222222";
  type Call = { url: string; body: unknown };

  async function getWith(
    parentId: string,
    family: Array<{ id: string; name: string }>,
    assessment: (body: { learnerIds: string[] }) => Response | Promise<Response>,
  ) {
    const { GET } = await import("../../app/api/parent/learners/route");
    await signIn(parentId, "parent");
    process.env.FAMILY_SVC_URL = FAMILY;
    process.env.ASSESSMENT_SVC_URL = ASSESSMENT;
    const calls: Call[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const body = init?.body ? JSON.parse(String(init.body)) : null;
        calls.push({ url, body });
        if (url.startsWith(FAMILY)) return new Response(JSON.stringify({ learners: family }), { status: 200 });
        if (url.startsWith(ASSESSMENT)) return assessment(body);
        throw new Error(`unexpected upstream ${url}`);
      }),
    );
    try {
      const res = await GET();
      return { res, calls };
    } finally {
      vi.unstubAllGlobals();
      delete process.env.FAMILY_SVC_URL;
      delete process.env.ASSESSMENT_SVC_URL;
      signOut();
    }
  }
  const twoKids = [
    { id: KID_A, name: "Ada Lovelace" },
    { id: KID_B, name: "Bo Lovelace" },
  ];
  type Row = { id: string; onboardingStage?: string; setupComplete?: boolean };

  it("attaches the stage for each learner assessment-svc answered for, and nothing for one it did not", async () => {
    const { res, calls } = await getWith("ppl-stage-ok", twoKids, () =>
      new Response(
        JSON.stringify({
          projectionVersion: "adaptive-onboarding-1.1",
          stages: [{ learnerId: KID_A, onboardingStage: "baseline", setupComplete: false, nextAction: "resume_baseline", baselineRunState: "paused" }],
          unavailable: [KID_B],
        }),
        { status: 200 },
      ));
    expect(res.status).toBe(200);
    const data = (await json(res)).data as Row[];
    expect(data.find((l) => l.id === KID_A)).toMatchObject({ onboardingStage: "baseline", setupComplete: false });
    const b = data.find((l) => l.id === KID_B)!;
    expect("onboardingStage" in b).toBe(false);
    expect("setupComplete" in b).toBe(false);

    // One call, to the batch route, for exactly the roster's learners.
    const stageCalls = calls.filter((c) => c.url.startsWith(ASSESSMENT));
    expect(stageCalls).toHaveLength(1);
    expect(stageCalls[0].url).toBe(`${ASSESSMENT}/api/assessments/onboarding/stages`);
    expect(stageCalls[0].body).toEqual({ learnerIds: [KID_A, KID_B] });
  });

  it("reports a completed setup as complete", async () => {
    const { res } = await getWith("ppl-stage-done", [twoKids[0]], () =>
      new Response(JSON.stringify({ stages: [{ learnerId: KID_A, onboardingStage: "brain_approval", setupComplete: true }], unavailable: [] }), { status: 200 }));
    const [row] = (await json(res)).data as Row[];
    expect(row).toMatchObject({ id: KID_A, onboardingStage: "brain_approval", setupComplete: true });
  });

  it("still returns the roster, with no stage, when assessment-svc is down, refuses or answers in an unknown shape", async () => {
    for (const assessment of [
      () => { throw new Error("ECONNREFUSED"); },
      () => new Response("boom", { status: 503 }),
      () => new Response(JSON.stringify({ stages: "nope" }), { status: 200 }),
      // A stage id this client does not know, and a row with no boolean: dropped, never guessed.
      () => new Response(JSON.stringify({ stages: [
        { learnerId: KID_A, onboardingStage: "something_new", setupComplete: false },
        { learnerId: KID_B, onboardingStage: "baseline" },
      ] }), { status: 200 }),
    ] as Array<() => Response>) {
      const { res } = await getWith("ppl-stage-down", twoKids, assessment);
      expect(res.status).toBe(200);
      const data = (await json(res)).data as Row[];
      expect(data.map((l) => l.id).sort()).toEqual([KID_A, KID_B]);
      for (const row of data) {
        expect("onboardingStage" in row).toBe(false);
        expect("setupComplete" in row).toBe(false);
      }
    }
  });

  it("never sends this app's seed learner ids to assessment-svc", async () => {
    // ppl-sarah's local learners (liam, maya, ava) are not canonical learner ids.
    const { res, calls } = await getWith("ppl-sarah", [{ id: "liam", name: "Liam Hill" }], () => {
      throw new Error("assessment-svc must not be called with no canonical id");
    });
    expect(res.status).toBe(200);
    expect(calls.filter((c) => c.url.startsWith(ASSESSMENT))).toHaveLength(0);
  });
});
