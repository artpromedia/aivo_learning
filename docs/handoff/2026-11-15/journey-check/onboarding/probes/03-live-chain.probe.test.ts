/**
 * Probe 3: the parent onboarding BFF routes (real handlers, PGlite local
 * store) wired to the REAL identity-svc routes (Fastify inject, real Postgres
 * on DATABASE_URL). The only stand-ins are the session (a parent seeded in
 * Postgres, with a JWT identity-svc itself verifies) and `fetch`, which hands
 * each BFF upstream request to identity-svc's router unchanged.
 * Run from apps/web:
 *   DATABASE_URL=... npx vitest run --config <dir>/vitest.probe.config.ts 03-live-chain
 */
import { createTestDb } from "@/server/db/client";

const ID = "/home/user/AIVO-LEARNING-ENTERPRISE-READY/services/identity-svc";
let web: any;
let actor: any;
let token = "";
let app: any;
let pg: any;
let helper: any;
let upstream: Array<{ method: string; path: string; status: number }> = [];
let failMode: null | "throw-before" | "throw-after" = null;

vi.mock("@/server/core/http", async (importOriginal: any) => {
  const real = await importOriginal();
  return { ...real, authorize: async () => ({ actor }), authorizeLearnerRead: async () => ({ actor }) };
});
vi.mock("@/server/db/client", async (importOriginal: any) => {
  const real = await importOriginal();
  return { ...real, getDb: async () => web };
});
vi.mock("@/lib/services/auth", async (importOriginal: any) => {
  const real = await importOriginal();
  return { ...real, getServiceSession: async () => ({ userId: actor.id, role: actor.role, tenantId: actor.tenantId, accessToken: token }) };
});

async function newParent() {
  const fam = await helper.seedParent(pg);
  actor = { id: fam.parent.id, role: "parent", tenantId: fam.tenant.id };
  token = fam.token;
  return fam;
}

beforeAll(async () => {
  web = await createTestDb();
  process.env.IDENTITY_SVC_URL = "http://identity.test";
  process.env.INTERNAL_SERVICE_TOKEN = process.env.INTERNAL_SERVICE_TOKEN || "probe-internal-key-0123456789";
  process.env.INTERNAL_SERVICE_KEY = process.env.INTERNAL_SERVICE_TOKEN;
  helper = await import(/* @vite-ignore */ `${ID}/tests/helpers/dob-grade.ts`);
  const Fastify = (await import(/* @vite-ignore */ `${ID}/node_modules/fastify/fastify.js`)).default;
  const cookie = (await import(/* @vite-ignore */ `${ID}/node_modules/@fastify/cookie/plugin.js`)).default;
  const { createDb } = await import(/* @vite-ignore */ `${ID}/node_modules/@aivo/db/dist/index.js`);
  pg = createDb(process.env.DATABASE_URL!);
  if (process.env.PROBE_FULL_APP === "1") {
    // The service's own buildApp(): global hooks, error handler, rate limit, authority recheck.
    app = await (await import(/* @vite-ignore */ `${ID}/src/index.ts`)).buildApp();
  } else {
    app = Fastify();
    await app.register(cookie);
    app.db = pg;
    await (await import(/* @vite-ignore */ `${ID}/src/routes/users.ts`)).registerUserRoutes(app);
    await (await import(/* @vite-ignore */ `${ID}/src/routes/auth.ts`)).registerAuthRoutes(app);
  }
  await app.ready();
  vi.stubGlobal("fetch", async (url: any, init: any = {}) => {
    const u = new URL(String(url));
    if (u.host !== "identity.test") return new Response("{}", { status: 404 });
    if (failMode === "throw-before") throw new TypeError("fetch failed");
    const res = await app.inject({ method: init.method ?? "GET", url: u.pathname + u.search, headers: init.headers ?? {}, payload: init.body });
    upstream.push({ method: init.method ?? "GET", path: u.pathname, status: res.statusCode });
    if (failMode === "throw-after") throw new TypeError("fetch failed");
    return new Response(res.body, { status: res.statusCode, headers: res.headers as any });
  });
}, 120_000);

afterAll(async () => {
  await app?.close();
  await pg?.$client?.end?.({ timeout: 5 });
});

beforeEach(() => { upstream = []; failMode = null; });

const y = (() => { const t = new Date(); return t.getUTCMonth() + 1 >= 8 ? t.getUTCFullYear() : t.getUTCFullYear() - 1; })();
const key = () => `probe-chain-${crypto.randomUUID()}`;
async function create(body: unknown, k = key()) {
  const { POST } = await import("@/app/api/parent/learners/route");
  const res = await POST(new Request("http://x/api/parent/learners", { method: "POST", headers: { "content-type": "application/json", "idempotency-key": k }, body: JSON.stringify(body) }));
  return { status: res.status, json: (await res.json()) as any };
}
async function identityLearners(parentId: string) {
  return await pg.$client`select id, name, grade_level, grade_source, to_char(date_of_birth,'YYYY-MM-DD') dob, zip_code, country, reported_iep_status from learners where parent_id = ${parentId}::uuid order by created_at`;
}
const WEB_BODY = { firstName: "Mila", dateOfBirth: `${y - 6}-01-15`, grade: "1", iep: "no", zipCode: "90210", country: "US" };

describe("live chain: BFF -> identity-svc", () => {
  it("J1 create (web form body) -> read back -> roster -> context -> PIN set -> PIN verify", async () => {
    const fam = await newParent();
    const made = await create(WEB_BODY);
    expect(made.status, JSON.stringify(made.json)).toBe(200);
    const learner = made.json.data;
    expect(learner).toMatchObject({ firstName: "Mila", gradeLevel: "Grade 1", gradeSource: "suggested_confirmed", needsDateOfBirth: false, requiresParentConsent: true, ageBand: "prek2" });
    expect(JSON.stringify(made.json)).not.toContain(WEB_BODY.dateOfBirth);
    const rows = await identityLearners(fam.parent.id);
    expect(rows.length).toBe(1);
    expect(rows[0]).toMatchObject({ id: learner.id, grade_level: "Grade 1", dob: WEB_BODY.dateOfBirth, zip_code: "90210", country: "US", reported_iep_status: "no" });

    const detail = await (await import("@/app/api/parent/learners/[learnerId]/route")).GET(new Request(`http://x/api/parent/learners/${learner.id}`), { params: Promise.resolve({ learnerId: learner.id }) });
    expect(detail.status).toBe(200);
    expect((await detail.json()).data).toMatchObject({ id: learner.id, gradeLevel: "Grade 1" });

    const roster = await (await import("@/app/api/parent/learners/route")).GET();
    const rosterJson = (await roster.json()) as any;
    expect(roster.status, JSON.stringify(rosterJson)).toBe(200);
    expect(rosterJson.data.map((l: any) => l.id)).toEqual([learner.id]);

    const ctx = await (await import("@/app/api/parent/onboarding-context/route")).GET();
    const ctxJson = (await ctx.json()) as any;
    expect(ctx.status, JSON.stringify(ctxJson)).toBe(200);
    expect(JSON.stringify(ctxJson)).not.toContain(WEB_BODY.dateOfBirth);
    expect(ctxJson.data.learners.find((l: any) => l.id === learner.id)).toMatchObject({ grade: "1", needsDateOfBirth: false });

    const pinRoute = await import("@/app/api/parent/learners/[learnerId]/pin/route");
    const pin = await pinRoute.POST(new Request("http://x/pin", { method: "POST", body: JSON.stringify({ pin: "4821" }) }), { params: Promise.resolve({ learnerId: learner.id }) });
    const pinJson = (await pin.json()) as any;
    expect(pin.status, JSON.stringify(pinJson) + JSON.stringify(upstream)).toBe(200);

    const { verifyLearnerPinRemote } = await import("@/lib/auth/learner-pin-remote");
    expect(await verifyLearnerPinRemote(learner.id, "4821")).toMatchObject({ status: "ok", learnerId: learner.id });
    expect((await verifyLearnerPinRemote(learner.id, "0000")).status).toBe("invalid");
    console.log("J1 upstream calls:", JSON.stringify(upstream));
  });

  it("J2 native body (date only, no grade, no iep) creates with suggested_auto", async () => {
    const fam = await newParent();
    const made = await create({ firstName: "Noor", dateOfBirth: `${y - 9}-03-02`, zipCode: "73301", country: "US" });
    expect(made.status, JSON.stringify(made.json)).toBe(200);
    expect(made.json.data).toMatchObject({ gradeSource: "suggested_auto", needsDateOfBirth: false });
    expect((await identityLearners(fam.parent.id)).length).toBe(1);
  });

  it("J3 bad date of birth: typed 400 from the BFF, nothing reaches identity-svc, nothing stored", async () => {
    const fam = await newParent();
    for (const [dob, detail] of [["2019-02-30", "not_a_date"], [`${y + 2}-01-01`, "in_future"], [`${y - 30}-01-01`, "too_old"], [`${y}-01-01`, "too_young"]] as const) {
      const res = await create({ ...WEB_BODY, dateOfBirth: dob });
      expect(res.status).toBe(400);
      expect(res.json.error).toMatchObject({ code: "INVALID_DATE_OF_BIRTH", detail, retryable: false });
    }
    expect(upstream.filter((u) => u.method === "POST").length).toBe(0);
    expect((await identityLearners(fam.parent.id)).length).toBe(0);
  });

  it("J4 double submit, same operation key, in parallel: one learner", async () => {
    const fam = await newParent();
    const k = key();
    const [a, b] = await Promise.all([create(WEB_BODY, k), create(WEB_BODY, k)]);
    console.log("J4 statuses", a.status, b.status, JSON.stringify(a.json).slice(0, 120), JSON.stringify(b.json).slice(0, 120));
    const rows = await identityLearners(fam.parent.id);
    expect(rows.length).toBe(1);
    expect([a.status, b.status].sort()).toEqual([200, 200]);
    expect(a.json.data.id).toBe(b.json.data.id);
  });

  it("J5 same key, different body: 409 IDEMPOTENCY_CONFLICT, still one learner", async () => {
    const fam = await newParent();
    const k = key();
    expect((await create(WEB_BODY, k)).status).toBe(200);
    const second = await create({ ...WEB_BODY, firstName: "Other" }, k);
    expect(second.status).toBe(409);
    expect(second.json.error.code).toBe("IDEMPOTENCY_CONFLICT");
    expect((await identityLearners(fam.parent.id)).length).toBe(1);
  });

  it("J6 identity-svc unreachable: retryable 503; the retry with the same key creates exactly one learner", async () => {
    const fam = await newParent();
    const k = key();
    failMode = "throw-before";
    const down = await create(WEB_BODY, k);
    expect(down.status).toBe(503);
    expect(down.json.error).toMatchObject({ code: "IDENTITY_UNAVAILABLE", retryable: true });
    expect((await identityLearners(fam.parent.id)).length).toBe(0);
    failMode = null;
    expect((await create(WEB_BODY, k)).status).toBe(200);
    expect((await identityLearners(fam.parent.id)).length).toBe(1);
  });

  it("J7 the answer is lost after identity-svc committed: 503, then the same-key retry adopts the SAME learner", async () => {
    const fam = await newParent();
    const k = key();
    failMode = "throw-after";
    const lost = await create(WEB_BODY, k);
    expect(lost.status).toBe(503);
    expect(lost.json.error).toMatchObject({ code: "IDENTITY_UNAVAILABLE", retryable: true });
    const committed = await identityLearners(fam.parent.id);
    expect(committed.length).toBe(1);
    failMode = null;
    const retry = await create(WEB_BODY, k);
    expect(retry.status).toBe(200);
    expect(retry.json.data.id).toBe(committed[0].id);
    expect((await identityLearners(fam.parent.id)).length).toBe(1);
    // and the local mirror exists, so the PIN step finds the learner
    const pinRoute = await import("@/app/api/parent/learners/[learnerId]/pin/route");
    const pin = await pinRoute.POST(new Request("http://x/pin", { method: "POST", body: JSON.stringify({ pin: "1357" }) }), { params: Promise.resolve({ learnerId: committed[0].id }) });
    expect(pin.status).toBe(200);
  });

  it("J8 terms + guardian attestation are recorded through identity-svc and read back", async () => {
    await newParent();
    const route = await import("@/app/api/parent/onboarding/confirmations/route");
    const post = await route.POST(new Request("http://x/c", { method: "POST", body: JSON.stringify({ confirmations: [{ kind: "terms", documentVersion: "2026-01-01" }, { kind: "guardian_attestation", documentVersion: "2026-01-01" }] }) }));
    const postJson = (await post.json()) as any;
    expect(post.status, JSON.stringify(postJson)).toBe(200);
    expect(postJson.data.confirmations.map((c: any) => c.kind).sort()).toEqual(["guardian_attestation", "terms"]);
    const get = await route.GET();
    const getJson = (await get.json()) as any;
    expect(get.status).toBe(200);
    expect(getJson.data.confirmations.length).toBe(2);
  });

  it("J9 PIN edge cases through the chain", async () => {
    await newParent();
    const made = await create(WEB_BODY);
    const id = made.json.data.id;
    const pinRoute = await import("@/app/api/parent/learners/[learnerId]/pin/route");
    const set = async (pin: unknown, learnerId = id) => {
      const r = await pinRoute.POST(new Request("http://x/pin", { method: "POST", body: JSON.stringify({ pin }) }), { params: Promise.resolve({ learnerId }) });
      return { status: r.status, json: (await r.json()) as any };
    };
    const out: Record<string, unknown> = {};
    for (const p of ["123", "12345", "123456", "abcd", "12 34", "0000", "1234", 1234, null]) out[String(JSON.stringify(p))] = (await set(p)).status + ":" + ((await set(p)).json.error?.code ?? "ok");
    out["unknown learner"] = (await set("1234", crypto.randomUUID())).status;
    console.log("J9 PIN outcomes", JSON.stringify(out));
    // another parent cannot set this learner's PIN
    await newParent();
    expect((await set("9999")).status).toBe(404);
  });

  it("J10 welcome screen: the two parallel posts WelcomeScreen makes, with its real version strings, then a repeat", async () => {
    await newParent();
    const { TERMS_DOCUMENT_VERSION, GUARDIAN_ATTESTATION_DOCUMENT_VERSION } = await import("@/components/auth/clerk/WelcomeScreen");
    const route = await import("@/app/api/parent/onboarding/confirmations/route");
    const post = async (c: unknown) => { const r = await route.POST(new Request("http://x/c", { method: "POST", body: JSON.stringify({ confirmations: [c] }) })); return { status: r.status, json: (await r.json()) as any }; };
    const bodies = [{ kind: "terms", documentVersion: TERMS_DOCUMENT_VERSION }, { kind: "guardian_attestation", documentVersion: GUARDIAN_ATTESTATION_DOCUMENT_VERSION }];
    console.log("J10 versions", JSON.stringify(bodies));
    const first = await Promise.all(bodies.map(post));
    expect(first.map((r) => r.status), JSON.stringify(first)).toEqual([200, 200]);
    const again = await Promise.all([...bodies, ...bodies].map(post));
    expect(again.map((r) => r.status)).toEqual([200, 200, 200, 200]);
    const list = (await (await route.GET()).json()) as any;
    expect(list.data.confirmations.length).toBe(2);
  });

  it("J11 identity-svc down: reads stay up from the local rows; PIN and confirmations answer a typed 503", async () => {
    await newParent();
    const made = await create(WEB_BODY);
    const id = made.json.data.id;
    failMode = "throw-before";
    const roster = await (await import("@/app/api/parent/learners/route")).GET();
    const rosterJson = (await roster.json()) as any;
    expect(roster.status, JSON.stringify(rosterJson)).toBe(200);
    expect(rosterJson.data.map((l: any) => l.id)).toEqual([id]);
    const ctx = await (await import("@/app/api/parent/onboarding-context/route")).GET();
    expect(ctx.status).toBe(200);
    const pinRoute = await import("@/app/api/parent/learners/[learnerId]/pin/route");
    const pin = await pinRoute.POST(new Request("http://x/pin", { method: "POST", body: JSON.stringify({ pin: "4821" }) }), { params: Promise.resolve({ learnerId: id }) });
    const pinJson = (await pin.json()) as any;
    expect(pin.status).toBe(503);
    expect(pinJson.error.code).toBe("PIN_SERVICE_UNAVAILABLE");
    const conf = await (await import("@/app/api/parent/onboarding/confirmations/route")).POST(new Request("http://x/c", { method: "POST", body: JSON.stringify({ kind: "terms", documentVersion: "terms-2.3" }) }));
    const confJson = (await conf.json()) as any;
    expect(conf.status).toBe(503);
    expect(confJson.error).toMatchObject({ code: "IDENTITY_UNAVAILABLE", retryable: true });
    const { verifyLearnerPinRemote } = await import("@/lib/auth/learner-pin-remote");
    expect((await verifyLearnerPinRemote(id, "4821")).status).toBe("unreachable");
  });

  it("D1 a first name longer than 255 characters: what the parent gets", async () => {
    const fam = await newParent();
    const k = key();
    const body = { ...WEB_BODY, firstName: "A".repeat(256) };
    const first = await create(body, k);
    const retry = await create(body, k);
    console.log("D1 256-char name ->", first.status, JSON.stringify(first.json), "| same-key retry ->", retry.status, JSON.stringify(retry.json.error), "| upstream", JSON.stringify(upstream));
    console.log("D1 255-char name ->", (await create({ ...WEB_BODY, firstName: "A".repeat(255) })).status);
    console.log("D1 identity learners for this parent:", (await identityLearners(fam.parent.id)).length);
  });

  it("D2 the answer is lost after the commit, the page is reloaded (operation key gone) and the form is sent again", async () => {
    const fam = await newParent();
    failMode = "throw-after";
    const lost = await create(WEB_BODY, key());
    failMode = null;
    const afterReload = await create(WEB_BODY, key());
    const rows = await identityLearners(fam.parent.id);
    console.log("D2 first ->", lost.status, lost.json.error?.code, "| resubmit with a new key ->", afterReload.status, "| identity learners:", JSON.stringify(rows.map((r: any) => ({ id: r.id, name: r.name, dob: r.dob, grade: r.grade_level }))));
  });

  it("D3 the first child after a lost answer with NO retry: is it on the roster, and can its PIN be set?", async () => {
    const fam = await newParent();
    failMode = "throw-after";
    const lost = await create(WEB_BODY, key());
    failMode = null;
    const [row] = await identityLearners(fam.parent.id);
    const roster = await (await import("@/app/api/parent/learners/route")).GET();
    const rosterJson = (await roster.json()) as any;
    const pinRoute = await import("@/app/api/parent/learners/[learnerId]/pin/route");
    const pin = await pinRoute.POST(new Request("http://x/pin", { method: "POST", body: JSON.stringify({ pin: "4821" }) }), { params: Promise.resolve({ learnerId: row.id }) });
    const detail = await (await import("@/app/api/parent/learners/[learnerId]/route")).GET(new Request(`http://x/api/parent/learners/${row.id}`), { params: Promise.resolve({ learnerId: row.id }) });
    console.log("D3 create ->", lost.status, "| roster ->", roster.status, JSON.stringify(rosterJson.data?.map((l: any) => l.id)), "| identity has", row.id, "| PIN ->", pin.status, JSON.stringify((await pin.json()).error), "| detail ->", detail.status);
  });
});
