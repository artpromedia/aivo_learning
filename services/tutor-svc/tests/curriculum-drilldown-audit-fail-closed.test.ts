/**
 * X29/X30 class, legacy curriculum routes (routes/curriculum.ts). The
 * single-learner ownership check follows the rules homework.ts adopted in
 * c166d6836, 0209b4bf0 and fb5c132f0:
 *
 *   - a DISTRICT_ADMIN's learner lookups run inside the admin's own tenant
 *     context (SET LOCAL app.tenant_id), so they see the district's learner
 *     under the non-bypassing app_runtime role; a non-UUID tenant claim never
 *     reaches the database;
 *   - an admitted admin drilldown (PLATFORM_ADMIN, or a same-tenant
 *     DISTRICT_ADMIN, with x-support-reason) whose durable
 *     TUTOR_SUPPORT_ACCESS_READ row cannot be written answers 503 "Audit
 *     trail unavailable" and serves, writes or deletes nothing (it used to
 *     be served unaudited);
 *   - a DISTRICT_ADMIN is refused a learner the district has released;
 *   - a parent's own read is unaffected by an audit outage.
 *
 * Real (ephemeral-key) JWTs; the db is a table-aware drizzle fake.
 */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";
import { auditEvents, curriculumUploads, learners } from "@aivo/db";
import { registerCurriculumRoutes } from "../src/routes/curriculum.js";

let signJWT: (payload: object, expiresIn?: string) => Promise<string>;
const priorFallback = process.env.AIVO_LEGACY_CURRICULUM_UPLOADS_FALLBACK;
before(async () => {
  ({ signJWT } = await import("@aivo/security"));
  // The upload route is sunset (410) unless a tenant opts into the window.
  process.env.AIVO_LEGACY_CURRICULUM_UPLOADS_FALLBACK = "on";
});
after(() => {
  if (priorFallback === undefined) delete process.env.AIVO_LEGACY_CURRICULUM_UPLOADS_FALLBACK;
  else process.env.AIVO_LEGACY_CURRICULUM_UPLOADS_FALLBACK = priorFallback;
});

const LEARNER = "11111111-1111-4111-8111-111111111111";
const TENANT = "33333333-3333-4333-8333-333333333333";
const OTHER_TENANT = "99999999-9999-4999-8999-999999999999";
const ADMIN = "44444444-4444-4444-8444-444444444444";
const PARENT = "55555555-5555-4555-8555-555555555555";
const UPLOAD = "77777777-7777-4777-8777-777777777777";
const UPLOADER = "88888888-8888-4888-8888-888888888888";

interface FakeOpts {
  failAudit?: boolean;
  released?: boolean;
}

interface Trace {
  audits: Record<string, unknown>[];
  /** "tenant:<id>" when a SET LOCAL ran, "learners:<ctx>" for each learners read. */
  events: string[];
  deletes: number;
  inserts: number;
}

function rowChain(get: () => unknown[]): any {
  const chain: any = {
    where: () => chain,
    orderBy: () => chain,
    limit: () => chain,
    then: <R>(res: (v: unknown[]) => R, rej?: (e: unknown) => R) => Promise.resolve().then(get).then(res, rej),
  };
  return chain;
}

function sqlText(q: any): string {
  const chunks = q?.queryChunks ?? [];
  return chunks
    .map((c: any) => (typeof c === "string" ? c : Array.isArray(c?.value) ? c.value.join("") : ""))
    .join("");
}

function makeFakeDb(opts: FakeOpts, trace: Trace) {
  const learnerRow = {
    id: LEARNER,
    tenantId: TENANT,
    schoolId: null,
    districtId: null,
    parentId: PARENT,
    userId: "66666666-6666-4666-8666-666666666666",
    districtReleasedAt: opts.released ? new Date("2026-10-01T00:00:00Z") : null,
  };
  const uploadRow = {
    id: UPLOAD,
    learnerId: LEARNER,
    tenantId: TENANT,
    uploadedBy: UPLOADER,
    subject: "math",
    title: "Fractions",
    status: "ACTIVE",
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  const make = (ctx: string | null): any => {
    const db: any = {
      select() {
        return {
          from(table: unknown) {
            if (table === learners) {
              return rowChain(() => {
                trace.events.push(`learners:${ctx ?? "none"}`);
                return [learnerRow];
              });
            }
            if (table === curriculumUploads) return rowChain(() => [uploadRow]);
            return rowChain(() => []);
          },
        };
      },
      insert(table: unknown) {
        return {
          values(v: Record<string, unknown> | Record<string, unknown>[]) {
            if (table === auditEvents) {
              if (opts.failAudit) {
                const err = Promise.reject(new Error("synthetic audit store failure"));
                err.catch(() => {});
                return { returning: () => err };
              }
              trace.audits.push(v as Record<string, unknown>);
              return { returning: () => Promise.resolve([{ id: "audit-1", ...(v as object) }]) };
            }
            trace.inserts += 1;
            const rows = (Array.isArray(v) ? v : [v]).map((r, i) => ({ id: `row-${i}`, ...r }));
            return { returning: () => Promise.resolve(rows) };
          },
        };
      },
      update: () => ({ set: () => ({ where: () => ({ returning: () => Promise.resolve([]) }) }) }),
      delete: () => ({
        where: () => {
          trace.deletes += 1;
          return Promise.resolve([]);
        },
      }),
      transaction: async (fn: (tx: any) => Promise<unknown>) => fn(make(ctx)),
      execute: async (q: any) => {
        const m = /SET LOCAL app\.tenant_id = '([^']+)'/.exec(sqlText(q));
        if (m) {
          trace.events.push(`tenant:${m[1]}`);
          ctx = m[1]!;
        }
        return [];
      },
    };
    return db;
  };
  return make(null);
}

function makeApp(opts: FakeOpts = {}) {
  const trace: Trace = { audits: [], events: [], deletes: 0, inserts: 0 };
  const app: FastifyInstance = Fastify({ logger: false });
  registerCurriculumRoutes(app, makeFakeDb(opts, trace));
  return { app, trace };
}

const ROUTES: Array<{ method: "GET" | "POST" | "DELETE"; url: string; payload?: Record<string, unknown> }> = [
  { method: "GET", url: `/api/tutors/curriculum/learner/${LEARNER}` },
  { method: "GET", url: `/api/tutors/curriculum/learner/${LEARNER}/active` },
  {
    method: "POST",
    url: `/api/tutors/curriculum/upload`,
    payload: { learnerId: LEARNER, subject: "math", parsedFocus: { title: "Fractions", topics: ["fractions"] } },
  },
  { method: "DELETE", url: `/api/tutors/curriculum/${UPLOAD}` },
];

const REASON = { "x-support-reason": "parent ticket #4821" };

async function call(app: FastifyInstance, token: string, route: (typeof ROUTES)[number], headers: Record<string, string> = {}) {
  return app.inject({
    method: route.method,
    url: route.url,
    headers: { authorization: `Bearer ${token}`, ...headers },
    ...(route.payload ? { payload: route.payload } : {}),
  });
}

describe("curriculum drilldown: tenant context, fail-closed audit, released learners", () => {
  for (const role of ["PLATFORM_ADMIN", "DISTRICT_ADMIN"]) {
    for (const route of ROUTES) {
      it(`${role} ${route.method} ${route.url}: audit store down → 503, nothing served or written`, async () => {
        const { app, trace } = makeApp({ failAudit: true });
        const token = await signJWT({ sub: ADMIN, role, tenantId: TENANT }, "10m");
        const res = await call(app, token, route, REASON);
        assert.equal(res.statusCode, 503, res.body);
        assert.deepEqual(res.json(), { error: "Audit trail unavailable" });
        assert.equal(trace.deletes, 0, "nothing deleted");
        assert.equal(trace.inserts, 0, "nothing written");
      });

      it(`${role} ${route.method} ${route.url}: audit store up → served, one TUTOR_SUPPORT_ACCESS_READ row`, async () => {
        const { app, trace } = makeApp();
        const token = await signJWT({ sub: ADMIN, role, tenantId: TENANT }, "10m");
        const res = await call(app, token, route, REASON);
        assert.ok(res.statusCode === 200 || res.statusCode === 201, `${res.statusCode} ${res.body}`);
        const reads = trace.audits.filter((a) => a.eventType === "TUTOR_SUPPORT_ACCESS_READ");
        assert.equal(reads.length, 1);
      });
    }
  }

  it("a DISTRICT_ADMIN's learner lookups run inside the admin's tenant context", async () => {
    const { app, trace } = makeApp();
    const token = await signJWT({ sub: ADMIN, role: "DISTRICT_ADMIN", tenantId: TENANT }, "10m");
    const res = await call(app, token, ROUTES[0]!, REASON);
    assert.equal(res.statusCode, 200, res.body);
    const firstLookup = trace.events.findIndex((e) => e.startsWith("learners:"));
    assert.ok(firstLookup > 0, `lookup ran without a tenant context: ${trace.events.join(", ")}`);
    assert.equal(trace.events[0], `tenant:${TENANT}`);
    assert.ok(
      trace.events.filter((e) => e.startsWith("learners:")).every((e) => e === `learners:${TENANT}`),
      trace.events.join(", "),
    );
  });

  it("a DISTRICT_ADMIN with a non-UUID tenant claim is refused before any lookup", async () => {
    const { app, trace } = makeApp();
    const token = await signJWT({ sub: ADMIN, role: "DISTRICT_ADMIN", tenantId: "not-a-tenant" }, "10m");
    const res = await call(app, token, ROUTES[0]!, REASON);
    assert.equal(res.statusCode, 403, res.body);
    assert.deepEqual(trace.events, []);
  });

  it("another tenant's DISTRICT_ADMIN is refused", async () => {
    const { app } = makeApp();
    const token = await signJWT({ sub: ADMIN, role: "DISTRICT_ADMIN", tenantId: OTHER_TENANT }, "10m");
    const res = await call(app, token, ROUTES[0]!, REASON);
    assert.equal(res.statusCode, 403, res.body);
  });

  for (const route of ROUTES.filter((r) => r.method !== "DELETE")) {
    it(`a DISTRICT_ADMIN is refused a released learner: ${route.method} ${route.url}`, async () => {
      const { app, trace } = makeApp({ released: true });
      const token = await signJWT({ sub: ADMIN, role: "DISTRICT_ADMIN", tenantId: TENANT }, "10m");
      const res = await call(app, token, route, REASON);
      assert.equal(res.statusCode, 403, res.body);
      assert.equal(trace.audits.length, 0);
      assert.equal(trace.inserts, 0);
    });
  }

  it("a PLATFORM_ADMIN keeps the audited read of a released learner (homework rule)", async () => {
    const { app, trace } = makeApp({ released: true });
    const token = await signJWT({ sub: ADMIN, role: "PLATFORM_ADMIN", tenantId: TENANT }, "10m");
    const res = await call(app, token, ROUTES[0]!, REASON);
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(trace.audits.length, 1);
  });

  it("a parent's own read is unaffected by an audit outage", async () => {
    const { app } = makeApp({ failAudit: true });
    const token = await signJWT({ sub: PARENT, role: "PARENT", tenantId: TENANT }, "10m");
    const res = await call(app, token, ROUTES[0]!);
    assert.equal(res.statusCode, 200, res.body);
  });

  it("the uploader still deletes their own upload during an audit outage", async () => {
    const { app, trace } = makeApp({ failAudit: true });
    const token = await signJWT({ sub: UPLOADER, role: "TEACHER", tenantId: TENANT }, "10m");
    const res = await call(app, token, ROUTES[3]!);
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(trace.deletes, 1);
  });
});
