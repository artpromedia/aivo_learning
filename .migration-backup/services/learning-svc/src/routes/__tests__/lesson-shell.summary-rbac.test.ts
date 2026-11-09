/**
 * Spec 4 — SERVER-SIDE RBAC audience trimming on the SessionSummary read
 * routes (specs/05 §1: one payload, five audiences — trimmed at the read
 * layer, never hidden client-side).
 *
 * Drives the REAL route handlers against a table-aware fake db with REAL
 * signed JWTs per role, and proves:
 *   - parent: full payload;
 *   - teacher: allowlist projection (a memories-adjacent key stored on the
 *     row never rides along);
 *   - therapist: gentle projection — graded mastery numbers and itemized
 *     evidence strings absent, regulation/supports/counts kept;
 *   - district: the payload contains NO learner name anywhere (the route
 *     test the design demands) and no free-text observation strings;
 *   - the list route applies the SAME projection;
 *   - audience derives from the VERIFIED identity, never a query param.
 */
process.env.NODE_ENV = "test";

import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";
import { signJWT, initKeys } from "@aivo/security";
import { learnerAccessGrants, learners, lessonSessionSummaries } from "@aivo/db";

const TENANT = "00000000-0000-0000-0000-000000000001";
const LEARNER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const SESSION = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const STORED_SUMMARY = {
  learnerId: LEARNER,
  learner: "Maya Shell",
  tutorSlug: "nova",
  tutorName: "Nova",
  subject: "Math",
  lesson: "Comparing fractions",
  skillCode: "3.NF.d",
  completed: true,
  date: "2026-08-10T15:00:00.000Z",
  mins: 18,
  hintsUsed: 2,
  breaks: 1,
  stars: 3,
  masteryFrom: 40,
  masteryTo: 55,
  confidence: { start: "okay", end: "good" },
  flagsUsed: ["Got 2 of 3 show-what-you-know checks right", "Used 2 hints"],
  supportsActive: ["Read-aloud"],
  nextUp: "Compare fractions",
  homeworkTie: null,
  scaffoldsUsed: [{ name: "hint", count: 2 }],
  independent: { solo: 3, supported: 1 },
  agentActionCount: 5,
  servedTier: "full",
  templateId: "nova.comparing-fractions.v1",
  profileVersion: "1.2.0",
  contentSource: "authored",
  // A memories-adjacent key that must NEVER survive a non-family projection.
  tutorMemories: [{ content: "loves trains" }],
};

const SUMMARY_ROW = {
  lessonSessionId: SESSION,
  tenantId: TENANT,
  learnerId: LEARNER,
  tutorSlug: "nova",
  subject: "Math",
  skillCode: "3.NF.d",
  completed: true,
  summary: STORED_SUMMARY,
  createdAt: new Date("2026-08-10T15:20:00Z"),
};

/**
 * Table-aware fake db: learner scope lookups (the relationship resolver's
 * learner row + ACCEPTED teacher/therapist grants, so every reader holds a
 * real relationship) + stored summary rows.
 */
const LEARNER_ROW = { id: LEARNER, tenantId: TENANT, parentId: "u-parent", userId: "u-learner", schoolId: null, districtId: null };
const GRANT_ROWS = [{ relationship: "district_teacher" }, { relationship: "district_therapist" }];

function makeDb() {
  const chain = (rows: unknown[]) => {
    const q: Record<string, unknown> = {
      orderBy: () => q,
      limit: () => q,
      then: (res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) => Promise.resolve(rows).then(res, rej),
    };
    return q;
  };
  return {
    select() {
      return {
        from(table: unknown) {
          return {
            where: () => {
              if (table === learners) return chain([LEARNER_ROW]);
              if (table === learnerAccessGrants) return chain(GRANT_ROWS);
              if (table === lessonSessionSummaries) return chain([SUMMARY_ROW]);
              return chain([]);
            },
          };
        },
      };
    },
    insert() {
      return { values: () => ({ returning: () => Promise.resolve([]), onConflictDoNothing: () => Promise.resolve() }) };
    },
    update() {
      return { set: () => ({ where: () => Promise.resolve(undefined) }) };
    },
  } as any;
}

let app: FastifyInstance;
let tokens: Record<string, string>;

before(async () => {
  await initKeys();
  const { registerLessonShellRoutes } = await import("../lesson-shell.js");
  const { extractAuth } = await import("../../lib/tenant.js");
  app = Fastify({ logger: false });
  // Mirror the production auth hook's outcome: request.auth = verified JWT.
  app.addHook("onRequest", async (req) => {
    const auth = await extractAuth(req);
    if (auth?.sub) (req as any).auth = auth;
  });
  registerLessonShellRoutes(app, makeDb());
  await app.ready();
  tokens = {
    parent: await signJWT({ sub: "u-parent", tenantId: TENANT, role: "PARENT" }),
    teacher: await signJWT({ sub: "u-teacher", tenantId: TENANT, role: "TEACHER" }),
    therapist: await signJWT({ sub: "u-therapist", tenantId: TENANT, role: "THERAPIST" }),
    district: await signJWT({ sub: "u-da", tenantId: TENANT, role: "DISTRICT_ADMIN" }),
  };
});

async function readSummary(role: keyof typeof tokens, url = `/api/learning/lesson-shell/${SESSION}/summary`) {
  // A district admin's child-level read is a drilldown: it needs the audited
  // need-to-know reason (ADR 0011), the others read through their relationship.
  const headers: Record<string, string> = { authorization: `Bearer ${tokens[role]}` };
  if (role === "district") headers["x-support-reason"] = "district progress review";
  const res = await app.inject({ method: "GET", url, headers });
  assert.equal(res.statusCode, 200, res.body);
  return res.json();
}

describe("GET /:sessionId/summary — audience trimming", () => {
  it("parent: full payload, audience=family", async () => {
    const body = await readSummary("parent");
    assert.equal(body.audience, "family");
    assert.equal(body.summary.learner, "Maya Shell");
    assert.equal(body.summary.masteryFrom, 40);
    assert.deepEqual(body.summary.flagsUsed, STORED_SUMMARY.flagsUsed);
  });

  it("teacher: full minus memories-adjacent keys (allowlist construction)", async () => {
    const body = await readSummary("teacher");
    assert.equal(body.audience, "teacher");
    assert.equal(body.summary.learner, "Maya Shell");
    assert.equal(body.summary.masteryTo, 55);
    assert.equal(body.summary.tutorMemories, undefined, "memories-adjacent key must not ride along");
  });

  it("therapist: gentle — graded numbers + itemized evidence absent; regulation/supports/counts kept", async () => {
    const body = await readSummary("therapist");
    assert.equal(body.audience, "therapist");
    const s = body.summary;
    assert.equal(s.masteryFrom, undefined);
    assert.equal(s.masteryTo, undefined);
    assert.equal(s.stars, undefined);
    assert.equal(s.flagsUsed, undefined);
    assert.equal(s.tutorMemories, undefined);
    assert.equal(s.breaks, 1);
    assert.deepEqual(s.confidence, { start: "okay", end: "good" });
    assert.deepEqual(s.supportsActive, ["Read-aloud"]);
    assert.deepEqual(s.scaffoldsUsed, [{ name: "hint", count: 2 }]);
    assert.deepEqual(s.independent, { solo: 3, supported: 1 });
    assert.equal(s.agentActionCount, 5);
  });

  it("district: the payload contains NO learner name and no free-text observations", async () => {
    const body = await readSummary("district");
    assert.equal(body.audience, "district");
    const raw = JSON.stringify(body);
    assert.ok(!raw.includes("Maya"), "learner name must be absent from the payload itself");
    assert.equal(body.summary.learner, undefined);
    assert.equal(body.summary.flagsUsed, undefined);
    assert.equal(body.summary.confidence, undefined);
    // Aggregation inputs survive.
    assert.equal(body.summary.masteryFrom, 40);
    assert.equal(body.summary.learnerId, LEARNER);
  });

  it("the trim ignores query params — identity only", async () => {
    const body = await readSummary("district", `/api/learning/lesson-shell/${SESSION}/summary?audience=family&role=PARENT`);
    assert.equal(body.audience, "district");
    assert.equal(body.summary.learner, undefined);
  });
});

describe("GET /summaries/:learnerId — same projection on the list read", () => {
  it("district list rows carry no learner name; parent list rows stay full", async () => {
    const district = await readSummary("district", `/api/learning/lesson-shell/summaries/${LEARNER}`);
    assert.equal(district.length, 1);
    assert.ok(!JSON.stringify(district).includes("Maya"));
    assert.equal(district[0].summary.learner, undefined);

    const parent = await readSummary("parent", `/api/learning/lesson-shell/summaries/${LEARNER}`);
    assert.equal(parent[0].summary.learner, "Maya Shell");
  });
});
