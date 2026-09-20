/**
 * Authorization matrix for loadAuthorizedLearner (F03) — exercised through
 * GET /api/tutor/sessions/:learnerId (the transcript-list route the original
 * finding used as its exploit) against a fake drizzle db that EVALUATES the
 * relationship-table where-clauses against in-memory rows, so a missing
 * status/tenant filter would still match and fail the test.
 *
 * Pinned here (replacing the legacy fall-through the old gate allowed):
 *   - same-tenant membership is NEVER a relationship (unrelated parent of a
 *     "sibling" learner in the same tenant is denied);
 *   - cross-tenant callers are denied outright;
 *   - a TEACHER needs an ACCEPTED learner_teachers link — absent, PENDING
 *     and REVOKED links all deny (the legacy TEACHER/ADMIN fall-through
 *     previously allowed ALL of these);
 *   - DISTRICT_ADMIN / PLATFORM_ADMIN child-level reads require an explicit
 *     audited x-support-reason (admin_requires_reason otherwise), and a
 *     DISTRICT_ADMIN stays inside their own tenant even with one;
 *   - a service principal must present a delegation (named service via
 *     x-internal-service + tenant scope via x-tenant-id) covering the
 *     learner — a bare service token is not authority over any child;
 *   - allowed paths keep working: own parent, co-parent seat, learner self,
 *     ACCEPTED-linked teacher, correctly delegated service caller.
 */
process.env.NODE_ENV = "test";

import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";

const TENANT_A = "aaaa1111-1111-4111-8111-111111111111";
const TENANT_B = "bbbb2222-2222-4222-8222-222222222222";

// Family 1 (tenant A): parent P1 → learner SIB1 (user account U1).
const SIB1 = "11111111-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const P1 = "11111111-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const U1 = "11111111-cccc-4ccc-8ccc-cccccccccccc";
// Family 2, SAME tenant A: parent P2 → learner SIB2.
const SIB2 = "22222222-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const P2 = "22222222-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const U2 = "22222222-cccc-4ccc-8ccc-cccccccccccc";
// Learner in a second tenant.
const LRN_B = "33333333-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
// Staff / admin actors.
const TEACHER = "44444444-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const COPARENT = "55555555-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const DISTRICT_ADMIN = "66666666-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const PLATFORM_ADMIN = "77777777-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

let registerChatRoutes: (app: FastifyInstance, db: any) => void;
let dbSchema: typeof import("@aivo/db");

before(async () => {
  dbSchema = await import("@aivo/db");
  ({ registerChatRoutes } = await import("../src/routes/chat.js"));
});

// Extract (db-column, value) equality pairs from a drizzle and(eq(...), ...)
// tree. Duck-typed (Column has name+keyAsName, Param has value+encoder); an
// inArray produces an array-valued entry, matched with .includes below.
function collectEqPairs(node: any, pairs: Array<{ column: string; value: unknown }>): void {
  if (!node || !Array.isArray(node.queryChunks)) return;
  let pending: string | null = null;
  for (const chunk of node.queryChunks as any[]) {
    if (Array.isArray(chunk)) {
      // inArray(col, [...]) inlines its Params as a bare array chunk.
      const values = chunk
        .filter((c: any) => c && typeof c === "object" && "encoder" in c && "value" in c)
        .map((c: any) => c.value);
      if (pending !== null) {
        pairs.push({ column: pending, value: values });
        pending = null;
      }
    } else if (chunk && Array.isArray(chunk.queryChunks)) collectEqPairs(chunk, pairs);
    else if (chunk && typeof chunk.name === "string" && "keyAsName" in chunk) pending = chunk.name;
    else if (chunk && typeof chunk === "object" && "encoder" in chunk && "value" in chunk) {
      if (pending !== null) {
        pairs.push({ column: pending, value: chunk.value });
        pending = null;
      }
    }
  }
}

function rowMatches(row: Record<string, unknown>, pairs: Array<{ column: string; value: unknown }>): boolean {
  return pairs.every((p) =>
    Array.isArray(p.value) ? (p.value as unknown[]).includes(row[p.column]) : row[p.column] === p.value,
  );
}

interface FakeDbOptions {
  teacherLinks?: Array<Record<string, unknown>>;
  parentSeats?: Array<Record<string, unknown>>;
  grants?: Array<Record<string, unknown>>;
  auditRows?: Array<Record<string, unknown>>;
}

/**
 * Fake db: learners keyed by id (both tenants seeded); learner_teachers /
 * learner_parents / learner_access_grants where-clauses evaluated for real
 * against the given rows; tutor_sessions empty (the route then returns []).
 * db.transaction supports the audit-chain append so drilldown audit rows
 * land in opts.auditRows.
 */
function makeDb(opts: FakeDbOptions = {}) {
  const LEARNER_ROWS: Record<string, Record<string, unknown>> = {
    [SIB1]: { id: SIB1, tenantId: TENANT_A, parentId: P1, userId: U1, schoolId: null, districtId: null },
    [SIB2]: { id: SIB2, tenantId: TENANT_A, parentId: P2, userId: U2, schoolId: null, districtId: null },
    [LRN_B]: { id: LRN_B, tenantId: TENANT_B, parentId: P2, userId: U2, schoolId: null, districtId: null },
  };
  const thenable = (rows: any[]): any => {
    const p: any = Promise.resolve(rows);
    p.limit = () => Promise.resolve(rows);
    p.orderBy = () => thenable(rows);
    return p;
  };
  return {
    select() {
      return {
        from(table: unknown) {
          return {
            where(cond: unknown) {
              const pairs: Array<{ column: string; value: unknown }> = [];
              collectEqPairs(cond, pairs);
              if (table === dbSchema.learners) {
                const id = pairs.find((p) => p.column === "id")?.value as string | undefined;
                const row = id ? LEARNER_ROWS[id] : undefined;
                return thenable(row ? [row] : []);
              }
              if (table === dbSchema.learnerTeachers) {
                return thenable((opts.teacherLinks ?? []).filter((r) => rowMatches(r, pairs)));
              }
              if (table === dbSchema.learnerParents) {
                return thenable((opts.parentSeats ?? []).filter((r) => rowMatches(r, pairs)));
              }
              if (table === dbSchema.learnerAccessGrants) {
                return thenable((opts.grants ?? []).filter((r) => rowMatches(r, pairs)));
              }
              return thenable([]);
            },
          };
        },
      };
    },
    // Audit-chain append (emitTutorAudit → appendAudit) runs inside a
    // transaction; capture the inserted row so tests can pin the drilldown
    // audit without a real database.
    async transaction(cb: (tx: any) => Promise<unknown>) {
      const tx = {
        execute: async () => [],
        insert: () => ({
          values: (v: Record<string, unknown>) => {
            (opts.auditRows ?? []).push(v);
            return { returning: async () => [v] };
          },
        }),
      };
      return cb(tx);
    },
  } as any;
}

async function requestSessions(
  auth: Record<string, unknown>,
  learnerId: string,
  dbOpts: FakeDbOptions = {},
  headers: Record<string, string> = {},
): Promise<{ status: number; body: any }> {
  const app = Fastify({ logger: false });
  app.addHook("onRequest", async (req) => {
    (req as any).auth = auth;
  });
  registerChatRoutes(app, makeDb(dbOpts));
  await app.ready();
  try {
    const res = await app.inject({
      method: "GET",
      url: `/api/tutor/sessions/${learnerId}`,
      headers,
    });
    return { status: res.statusCode, body: res.body ? JSON.parse(res.body) : null };
  } finally {
    await app.close();
  }
}

describe("loadAuthorizedLearner — same-tenant is not a relationship", () => {
  it("denies a parent reading the OTHER family's learner in the same tenant", async () => {
    const res = await requestSessions({ sub: P1, role: "PARENT", tenantId: TENANT_A }, SIB2);
    assert.equal(res.status, 403);
    assert.equal(res.body.code, "no_active_relationship");
  });

  it("allows the learner's own parent (learners.parentId)", async () => {
    const res = await requestSessions({ sub: P1, role: "PARENT", tenantId: TENANT_A }, SIB1);
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, []);
  });

  it("allows a co-parent with an ACCEPTED learner_parents seat", async () => {
    const res = await requestSessions({ sub: COPARENT, role: "PARENT", tenantId: TENANT_A }, SIB1, {
      parentSeats: [{ id: "seat-1", learner_id: SIB1, user_id: COPARENT, status: "ACCEPTED" }],
    });
    assert.equal(res.status, 200);
  });

  it("denies a co-parent whose seat was REVOKED", async () => {
    const res = await requestSessions({ sub: COPARENT, role: "PARENT", tenantId: TENANT_A }, SIB1, {
      parentSeats: [{ id: "seat-1", learner_id: SIB1, user_id: COPARENT, status: "REVOKED" }],
    });
    assert.equal(res.status, 403);
  });

  it("allows the learner reading their own data (learners.userId)", async () => {
    const res = await requestSessions({ sub: U1, role: "LEARNER", tenantId: TENANT_A }, SIB1);
    assert.equal(res.status, 200);
  });
});

describe("loadAuthorizedLearner — cross-tenant is denied outright", () => {
  it("denies a parent from a second tenant", async () => {
    const res = await requestSessions({ sub: P1, role: "PARENT", tenantId: TENANT_A }, LRN_B);
    assert.equal(res.status, 403);
    assert.equal(res.body.code, "cross_tenant_denied");
  });

  it("denies a teacher from a second tenant even with an ACCEPTED link row", async () => {
    const res = await requestSessions({ sub: TEACHER, role: "TEACHER", tenantId: TENANT_A }, LRN_B, {
      teacherLinks: [{ id: "l1", learner_id: LRN_B, teacher_user_id: TEACHER, status: "ACCEPTED" }],
    });
    assert.equal(res.status, 403);
    assert.equal(res.body.code, "cross_tenant_denied");
  });
});

describe("loadAuthorizedLearner — teacher link status (fall-through removed)", () => {
  it("denies an UNLINKED teacher in the learner's own tenant (was allowed by the legacy fall-through)", async () => {
    const res = await requestSessions({ sub: TEACHER, role: "TEACHER", tenantId: TENANT_A }, SIB1);
    assert.equal(res.status, 403);
    assert.equal(res.body.code, "no_active_relationship");
  });

  it("denies a teacher whose link is REVOKED", async () => {
    const res = await requestSessions({ sub: TEACHER, role: "TEACHER", tenantId: TENANT_A }, SIB1, {
      teacherLinks: [{ id: "l1", learner_id: SIB1, teacher_user_id: TEACHER, status: "REVOKED" }],
    });
    assert.equal(res.status, 403);
  });

  it("denies a teacher whose invite is still PENDING", async () => {
    const res = await requestSessions({ sub: TEACHER, role: "TEACHER", tenantId: TENANT_A }, SIB1, {
      teacherLinks: [{ id: "l1", learner_id: SIB1, teacher_user_id: TEACHER, status: "PENDING" }],
    });
    assert.equal(res.status, 403);
  });

  it("allows a teacher with an ACCEPTED link (control — the evaluator matches)", async () => {
    const res = await requestSessions({ sub: TEACHER, role: "TEACHER", tenantId: TENANT_A }, SIB1, {
      teacherLinks: [{ id: "l1", learner_id: SIB1, teacher_user_id: TEACHER, status: "ACCEPTED" }],
    });
    assert.equal(res.status, 200);
  });

  it("the legacy 'ADMIN' role gets no fall-through either", async () => {
    const res = await requestSessions({ sub: TEACHER, role: "ADMIN", tenantId: TENANT_A }, SIB1);
    assert.equal(res.status, 403);
  });
});

describe("loadAuthorizedLearner — admin child-level reads need an audited reason", () => {
  it("denies a same-tenant DISTRICT_ADMIN without x-support-reason", async () => {
    const res = await requestSessions(
      { sub: DISTRICT_ADMIN, role: "DISTRICT_ADMIN", tenantId: TENANT_A },
      SIB1,
    );
    assert.equal(res.status, 403);
    assert.equal(res.body.code, "admin_requires_reason");
  });

  it("allows the same DISTRICT_ADMIN with x-support-reason and writes the drilldown audit row", async () => {
    const auditRows: Array<Record<string, unknown>> = [];
    const res = await requestSessions(
      { sub: DISTRICT_ADMIN, role: "DISTRICT_ADMIN", tenantId: TENANT_A },
      SIB1,
      { auditRows },
      { "x-support-reason": "guardian ticket #4821" },
    );
    assert.equal(res.status, 200);
    assert.equal(auditRows.length, 1);
    assert.equal(auditRows[0].eventType, "TUTOR_SUPPORT_ACCESS_READ");
    assert.equal(auditRows[0].resourceType, "learner_scope");
    const details = auditRows[0].details as Record<string, unknown>;
    assert.equal(details.supportReason, "guardian ticket #4821");
    // Decision metadata only — never learner content.
    assert.ok(!JSON.stringify(auditRows[0]).includes("messages"));
  });

  it("denies a DISTRICT_ADMIN from another tenant even WITH a reason", async () => {
    const res = await requestSessions(
      { sub: DISTRICT_ADMIN, role: "DISTRICT_ADMIN", tenantId: TENANT_A },
      LRN_B,
      {},
      { "x-support-reason": "cross-tenant fishing" },
    );
    assert.equal(res.status, 403);
    assert.equal(res.body.code, "cross_tenant_denied");
  });

  it("denies a PLATFORM_ADMIN without a reason; allows with one", async () => {
    const denied = await requestSessions(
      { sub: PLATFORM_ADMIN, role: "PLATFORM_ADMIN", tenantId: TENANT_B },
      SIB1,
    );
    assert.equal(denied.status, 403);
    assert.equal(denied.body.code, "admin_requires_reason");

    const allowed = await requestSessions(
      { sub: PLATFORM_ADMIN, role: "PLATFORM_ADMIN", tenantId: TENANT_B },
      SIB1,
      { auditRows: [] },
      { "x-support-reason": "support escalation #99" },
    );
    assert.equal(allowed.status, 200);
  });
});

describe("loadAuthorizedLearner — service principals need explicit delegation", () => {
  it("denies a bare service token (no x-internal-service name)", async () => {
    const res = await requestSessions({ sub: "service", role: "service", tenantId: "" }, SIB1);
    assert.equal(res.status, 403);
    assert.equal(res.body.code, "service_name_missing");
  });

  it("denies a named service with no tenant scope", async () => {
    const res = await requestSessions(
      { sub: "service", role: "service", tenantId: "", serviceName: "web-bff" },
      SIB1,
    );
    assert.equal(res.status, 403);
    assert.equal(res.body.code, "tenant_scope_missing");
  });

  it("denies a delegation mismatch (tenant scope does not cover the learner)", async () => {
    const res = await requestSessions(
      { sub: "service", role: "service", tenantId: TENANT_B, serviceName: "web-bff" },
      SIB1,
    );
    assert.equal(res.status, 403);
    assert.equal(res.body.code, "tenant_scope_mismatch");
  });

  it("allows a correctly delegated service caller", async () => {
    const res = await requestSessions(
      { sub: "service", role: "service", tenantId: TENANT_A, serviceName: "web-bff" },
      SIB1,
    );
    assert.equal(res.status, 200);
  });

  it("reads the canonical service-call headers when the auth principal carries none", async () => {
    // curriculum.ts-style principals resolve delegation from the headers
    // themselves (x-internal-service + x-tenant-id).
    const res = await requestSessions(
      { sub: "service", role: "service", tenantId: "" },
      SIB1,
      {},
      { "x-internal-service": "learning-svc", "x-tenant-id": TENANT_A },
    );
    assert.equal(res.status, 200);
  });
});

describe("compute-route service pre-gate — anonymous service callers are refused", () => {
  async function requestCandidates(auth: Record<string, unknown>): Promise<{ status: number; body: any }> {
    const { registerTutorRecommendationCandidatesRoute } = await import(
      "../src/routes/recommendationCandidates.js"
    );
    const app = Fastify({ logger: false });
    app.addHook("onRequest", async (req) => {
      (req as any).auth = auth;
    });
    // Stateless compute route — the db is untouched for service callers.
    registerTutorRecommendationCandidatesRoute(app, makeDb());
    await app.ready();
    try {
      const res = await app.inject({
        method: "POST",
        url: "/api/tutor/recommendation-candidates",
        payload: { learnerId: SIB1, samples: [] },
      });
      return { status: res.statusCode, body: res.body ? JSON.parse(res.body) : null };
    } finally {
      await app.close();
    }
  }

  it("denies a service token with no x-internal-service name", async () => {
    const res = await requestCandidates({ sub: "service", role: "service", tenantId: "" });
    assert.equal(res.status, 403);
    assert.equal(res.body.code, "service_name_missing");
  });

  it("allows a named service caller (pre-authorized upstream)", async () => {
    const res = await requestCandidates({
      sub: "service",
      role: "service",
      tenantId: "",
      serviceName: "web-bff",
    });
    assert.equal(res.status, 200);
  });
});
