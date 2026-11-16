/**
 * Probe 6: the deployed topology for the parent reads. Web BFF routes (real,
 * PGlite local store) + identity-svc buildApp() + family-svc's parent roster
 * route (GET /api/family/activity-feed/:parentId), both on the same real
 * Postgres. `fetch` hands each upstream request to the right router.
 */
import { createTestDb } from "@/server/db/client";

const ROOT = "/home/user/AIVO-LEARNING-ENTERPRISE-READY/services";
let web: any, actor: any, token = "", identity: any, family: any, pg: any, helper: any;
let failMode: null | "identity-after" = null;
let upstream: string[] = [];

vi.mock("@/server/core/http", async (o: any) => ({ ...(await o()), authorize: async () => ({ actor }), authorizeLearnerRead: async () => ({ actor }) }));
vi.mock("@/server/db/client", async (o: any) => ({ ...(await o()), getDb: async () => web }));
vi.mock("@/lib/auth/session", async (o: any) => ({ ...(await o()), getSession: async () => ({ userId: actor.id, role: actor.role, tenantId: actor.tenantId, accessToken: token }) }));
vi.mock("@/lib/services/auth", async (o: any) => ({ ...(await o()), getServiceSession: async () => ({ userId: actor.id, role: actor.role, tenantId: actor.tenantId, accessToken: token }) }));

beforeAll(async () => {
  web = await createTestDb();
  process.env.IDENTITY_SVC_URL = "http://identity.test";
  process.env.FAMILY_SVC_URL = "http://family.test";
  process.env.INTERNAL_SERVICE_TOKEN = process.env.INTERNAL_SERVICE_TOKEN || "probe-internal-key-0123456789";
  helper = await import(/* @vite-ignore */ `${ROOT}/identity-svc/tests/helpers/dob-grade.ts`);
  const { createDb } = await import(/* @vite-ignore */ `${ROOT}/identity-svc/node_modules/@aivo/db/dist/index.js`);
  pg = createDb(process.env.DATABASE_URL!);
  identity = await (await import(/* @vite-ignore */ `${ROOT}/identity-svc/src/index.ts`)).buildApp();
  await identity.ready();
  const Fastify = (await import(/* @vite-ignore */ `${ROOT}/family-svc/node_modules/fastify/fastify.js`)).default;
  family = Fastify({ logger: false });
  family.db = pg;
  await (await import(/* @vite-ignore */ `${ROOT}/family-svc/src/routes/parent-dashboard.ts`)).registerParentDashboardRoutes(family);
  await family.ready();
  vi.stubGlobal("fetch", async (url: any, init: any = {}) => {
    const u = new URL(String(url));
    const target = u.host === "identity.test" ? identity : u.host === "family.test" ? family : null;
    if (!target) return new Response("{}", { status: 404 });
    const res = await target.inject({ method: init.method ?? "GET", url: u.pathname + u.search, headers: init.headers ?? {}, payload: init.body });
    upstream.push(`${u.host.split(".")[0]} ${init.method ?? "GET"} ${u.pathname.replace(/[0-9a-f-]{36}/g, ":id")} ${res.statusCode}`);
    if (failMode === "identity-after" && u.host === "identity.test" && (init.method ?? "GET") === "POST") throw new TypeError("fetch failed");
    return new Response(res.body, { status: res.statusCode, headers: res.headers as any });
  });
}, 120_000);
afterAll(async () => { await identity?.close(); await family?.close(); await pg?.$client?.end?.({ timeout: 5 }); });
beforeEach(() => { upstream = []; failMode = null; });

const y = (() => { const t = new Date(); return t.getUTCMonth() + 1 >= 8 ? t.getUTCFullYear() : t.getUTCFullYear() - 1; })();
const BODY = { firstName: "Mila", dateOfBirth: `${y - 6}-01-15`, grade: "1", iep: "no", zipCode: "90210", country: "US" };
async function newParent() { const fam = await helper.seedParent(pg); actor = { id: fam.parent.id, role: "parent", tenantId: fam.tenant.id }; token = fam.token; return fam; }
async function create(body: unknown) {
  const { POST } = await import("@/app/api/parent/learners/route");
  const res = await POST(new Request("http://x/api/parent/learners", { method: "POST", headers: { "content-type": "application/json", "idempotency-key": `probe-topology-${crypto.randomUUID()}` }, body: JSON.stringify(body) }));
  return { status: res.status, json: (await res.json()) as any };
}
async function roster() { const r = await (await import("@/app/api/parent/learners/route")).GET(); return { status: r.status, json: (await r.json()) as any }; }
async function setPin(id: string) {
  const r = await (await import("@/app/api/parent/learners/[learnerId]/pin/route")).POST(new Request("http://x/pin", { method: "POST", body: JSON.stringify({ pin: "4821" }) }), { params: Promise.resolve({ learnerId: id }) });
  return { status: r.status, json: (await r.json()) as any };
}

it("T1 a new parent with no learners: the roster is an empty 200 (not an error)", async () => {
  await newParent();
  const r = await roster();
  expect(r.status, JSON.stringify(r.json)).toBe(200);
  expect(r.json.data).toEqual([]);
});

it("T2 after a create: one roster entry with the canonical grade and age, then two children", async () => {
  await newParent();
  const a = await create(BODY);
  expect(a.status, JSON.stringify(a.json)).toBe(200);
  let r = await roster();
  expect(r.status, JSON.stringify(r.json) + upstream.join(" | ")).toBe(200);
  expect(r.json.data.length).toBe(1);
  expect(r.json.data[0]).toMatchObject({ id: a.json.data.id, firstName: "Mila", gradeLevel: "Grade 1" });
  const b = await create({ ...BODY, firstName: "Noor", dateOfBirth: `${y - 14}-05-20`, grade: "9" });
  expect(b.status).toBe(200);
  r = await roster();
  expect(r.json.data.map((l: any) => l.firstName).sort()).toEqual(["Mila", "Noor"]);
  console.log("T2 roster upstream:", upstream.join(" | "));
  console.log("T2 second child:", JSON.stringify(r.json.data.find((l: any) => l.firstName === "Noor")));
});

it("T3 lost answer, no retry: the child is on the roster as a family-only learner; PIN before and after a scope-checked read", async () => {
  await newParent();
  failMode = "identity-after";
  const lost = await create(BODY);
  failMode = null;
  expect(lost.status).toBe(503);
  const r = await roster();
  expect(r.status, JSON.stringify(r.json)).toBe(200);
  console.log("T3 roster after a lost answer:", JSON.stringify(r.json.data));
  expect(r.json.data.length).toBe(1);
  const id = r.json.data[0].id;
  const before = await setPin(id);
  const { assertCanReadLearner } = await import("@/server/core/scope");
  const readable = await assertCanReadLearner(web, actor, id);
  const after = await setPin(id);
  console.log("T3 PIN before any scope-checked read ->", before.status, before.json.error?.code, "| assertCanReadLearner ->", readable, "| PIN after ->", after.status, after.json.error?.code ?? "ok");
});
