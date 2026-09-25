/**
 * Round-2 — baseline policy LOCKS + EXCEPTIONS.
 *
 * Pins, against a real Postgres:
 *   - locks aggregate is tenant-scoped truth: a locked (waiver_allowed =
 *     false, org-sourced, active-set) requirement counts for ITS tenant
 *     only; the rows listing carries real requirement ids;
 *   - an exception request must point at a REAL locked row: waivable rows
 *     are refused (409), duplicates dedupe on the partial-unique index
 *     (409 exception_already_pending), and the deciders get a durable
 *     task-center notification;
 *   - approve is DISTRICT_ADMIN-only, same-tenant-only, requires a
 *     decision reason, and APPLIES the waiver on the locked row in the
 *     same transaction (waiver reason carries the exception id) — after
 *     which the locks aggregate moves the row from locked → waivedLocked;
 *   - with ADMIN_ENTERPRISE_STEP_UP_AUTH on, approve without a step-up
 *     token answers 401 STEP_UP_REQUIRED (same contract as every other
 *     baseline-policy mutation);
 *   - deny records the decision and does NOT touch the requirement.
 *
 * Skips cleanly without DATABASE_URL.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteDatabaseUrl } from "./helpers/db-gate.js";

const URL = dbSuiteDatabaseUrl() ?? "";
const SKIP = !URL;

let db: any;
let app: any;
let tenantA: any;
let tenantB: any;
let learner: any;
let lockedReqId = "";
let waivableReqId = "";
let secondLockedReqId = "";
let districtAdmin: any;
let schoolAdminToken = "";
let districtAdminToken = "";
let foreignAdminToken = "";
let exceptionId = "";

const auth = (t: string) => ({ authorization: `Bearer ${t}` });

before(async () => {
  if (SKIP) return;
  const Fastify = (await import("fastify")).default;
  const { createDb, tenants, users, learners, baselineRequirementSets, baselineRequirements } =
    await import("@aivo/db");
  const { initKeys, signJWT } = await import("@aivo/security");
  const { registerBaselinePolicyExceptionRoutes } = await import(
    "../src/routes/baseline-policy-exceptions.js"
  );
  await initKeys();
  db = createDb(URL);
  app = Fastify({ logger: false });
  (app as any).db = db;
  await registerBaselinePolicyExceptionRoutes(app);
  await app.ready();

  const stamp = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  [tenantA] = await db
    .insert(tenants)
    .values({ name: `bpe-a-${stamp}`, type: "B2B_SCHOOL" } as any)
    .returning();
  [tenantB] = await db
    .insert(tenants)
    .values({ name: `bpe-b-${stamp}`, type: "B2B_SCHOOL" } as any)
    .returning();
  const mkUser = async (tenantId: string, role: string, tag: string) => {
    const [u] = await db
      .insert(users)
      .values({ tenantId, name: tag, role, email: `bpe-${tag}-${stamp}@t.local` } as any)
      .returning();
    return u;
  };
  districtAdmin = await mkUser(tenantA.id, "DISTRICT_ADMIN", "da");
  const schoolAdmin = await mkUser(tenantA.id, "SCHOOL_ADMIN", "sa");
  const foreignAdmin = await mkUser(tenantB.id, "DISTRICT_ADMIN", "fda");
  const parent = await mkUser(tenantA.id, "PARENT", "p");
  const kid = await mkUser(tenantA.id, "LEARNER", "k");
  [learner] = await db
    .insert(learners)
    .values({
      tenantId: tenantA.id,
      userId: kid.id,
      parentId: parent.id,
      name: "Exception Learner",
      gradeLevel: "4",
    } as any)
    .returning();

  // Stamped enforcement rows, exactly as template activation writes them:
  // an ACTIVE set with a NON-waivable district row (the lock), one
  // waivable district row (the not-a-lock control) and a second lock for
  // the deny path.
  const [set] = await db
    .insert(baselineRequirementSets)
    .values({
      tenantId: tenantA.id,
      learnerId: learner.id,
      version: 1,
      status: "active",
      source: "district",
      policyHash: "sha256:bpe-test-hash",
    } as any)
    .returning();
  const insertReq = async (evidenceType: string, waiverAllowed: boolean) => {
    const [r] = await db
      .insert(baselineRequirements)
      .values({
        requirementSetId: set.id,
        learnerId: learner.id,
        evidenceType,
        requirementScope: "role_any",
        relationshipRole: "parent",
        required: true,
        source: "district",
        waiverAllowed,
      } as any)
      .returning();
    return r.id;
  };
  lockedReqId = await insertReq("parent_assessment", false);
  waivableReqId = await insertReq("teacher_assessment", true);
  secondLockedReqId = await insertReq("therapist_assessment", false);

  schoolAdminToken = await signJWT({
    sub: schoolAdmin.id,
    role: "SCHOOL_ADMIN",
    email: schoolAdmin.email,
    tenantId: tenantA.id,
  } as any);
  districtAdminToken = await signJWT({
    sub: districtAdmin.id,
    role: "DISTRICT_ADMIN",
    email: districtAdmin.email,
    tenantId: tenantA.id,
  } as any);
  foreignAdminToken = await signJWT({
    sub: foreignAdmin.id,
    role: "DISTRICT_ADMIN",
    email: foreignAdmin.email,
    tenantId: tenantB.id,
  } as any);
});

after(async () => {
  if (app) await app.close();
  if (db) {
    const { closeDb } = await import("@aivo/db");
    await closeDb(db);
  }
});

test("locks aggregate: tenant-scoped counts + real row ids; foreign tenant sees zero", { skip: SKIP }, async () => {
  const res = await app.inject({
    method: "GET",
    url: "/api/assessments/baseline-policy-locks?include=rows",
    headers: auth(schoolAdminToken),
  });
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json();
  assert.equal(body.lockedRequirements, 2, "two non-waivable org rows");
  assert.equal(body.learnersUnderOrgPolicy, 1);
  assert.equal(body.waivedLockedRequirements, 0);
  assert.equal(body.pendingExceptions, 0);
  const ids = body.rows.map((r: any) => r.requirementId).sort();
  assert.deepEqual(ids, [lockedReqId, secondLockedReqId].sort());
  assert.ok(body.rows.every((r: any) => r.pendingExceptionId === null));

  const foreign = await app.inject({
    method: "GET",
    url: "/api/assessments/baseline-policy-locks",
    headers: auth(foreignAdminToken),
  });
  assert.equal(foreign.statusCode, 200);
  assert.equal(foreign.json().lockedRequirements, 0, "other tenant sees nothing");
});

test("request: real locked row only; duplicates dedupe; deciders notified", { skip: SKIP }, async () => {
  const waivable = await app.inject({
    method: "POST",
    url: "/api/assessments/baseline-policy-exceptions",
    headers: auth(schoolAdminToken),
    payload: { requirementId: waivableReqId, reason: "should be refused" },
  });
  assert.equal(waivable.statusCode, 409);
  assert.equal(waivable.json().error, "requirement_is_waivable");

  const ok = await app.inject({
    method: "POST",
    url: "/api/assessments/baseline-policy-exceptions",
    headers: auth(schoolAdminToken),
    payload: { requirementId: lockedReqId, reason: "Family provided equivalent evidence externally" },
  });
  assert.equal(ok.statusCode, 201, ok.body);
  exceptionId = ok.json().exception.id;
  assert.equal(ok.json().exception.status, "pending");

  const dup = await app.inject({
    method: "POST",
    url: "/api/assessments/baseline-policy-exceptions",
    headers: auth(schoolAdminToken),
    payload: { requirementId: lockedReqId, reason: "again" },
  });
  assert.equal(dup.statusCode, 409);
  assert.equal(dup.json().error, "exception_already_pending");

  // The pending exception is visible on the locks rows and counts.
  const locks = await app.inject({
    method: "GET",
    url: "/api/assessments/baseline-policy-locks?include=rows",
    headers: auth(schoolAdminToken),
  });
  const body = locks.json();
  assert.equal(body.pendingExceptions, 1);
  const row = body.rows.find((r: any) => r.requirementId === lockedReqId);
  assert.equal(row.pendingExceptionId, exceptionId);

  // Durable decider notification (the topbar bell's task-center).
  const { notificationTasks } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  const tasks = await db
    .select()
    .from(notificationTasks)
    .where(
      and(
        eq(notificationTasks.kind, "policy_exception_requested"),
        eq(notificationTasks.audienceUserId, districtAdmin.id),
      ),
    );
  assert.equal(tasks.length, 1);
});

test("approve: step-up challenged when flag on; district admin same-tenant applies the waiver", { skip: SKIP }, async () => {
  // Foreign tenant admin cannot even see it.
  const foreign = await app.inject({
    method: "POST",
    url: `/api/assessments/baseline-policy-exceptions/${exceptionId}/approve`,
    headers: auth(foreignAdminToken),
    payload: { decisionReason: "cross-tenant probe" },
  });
  assert.equal(foreign.statusCode, 404);

  // School admin is not the org authority for approval.
  const wrongRole = await app.inject({
    method: "POST",
    url: `/api/assessments/baseline-policy-exceptions/${exceptionId}/approve`,
    headers: auth(schoolAdminToken),
    payload: { decisionReason: "not my call" },
  });
  assert.equal(wrongRole.statusCode, 403);

  // Flag on → step-up challenge without a token.
  const prev = process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH;
  process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH = "true";
  try {
    const challenged = await app.inject({
      method: "POST",
      url: `/api/assessments/baseline-policy-exceptions/${exceptionId}/approve`,
      headers: auth(districtAdminToken),
      payload: { decisionReason: "no token presented" },
    });
    assert.equal(challenged.statusCode, 401);
    assert.equal(challenged.json().code, "STEP_UP_REQUIRED");
  } finally {
    if (prev === undefined) delete process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH;
    else process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH = prev;
  }

  // Reason is mandatory.
  const noReason = await app.inject({
    method: "POST",
    url: `/api/assessments/baseline-policy-exceptions/${exceptionId}/approve`,
    headers: auth(districtAdminToken),
    payload: {},
  });
  assert.equal(noReason.statusCode, 400);

  // Approve (flag off) → decided AND waiver applied atomically.
  const ok = await app.inject({
    method: "POST",
    url: `/api/assessments/baseline-policy-exceptions/${exceptionId}/approve`,
    headers: auth(districtAdminToken),
    payload: { decisionReason: "Equivalent external evaluation accepted" },
  });
  assert.equal(ok.statusCode, 200, ok.body);
  const body = ok.json();
  assert.equal(body.exception.status, "approved");
  assert.equal(body.exception.decidedBy, districtAdmin.id);
  assert.ok(body.requirement, "waiver read-back present");

  const { baselineRequirements } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [req] = await db
    .select()
    .from(baselineRequirements)
    .where(eq(baselineRequirements.id, lockedReqId));
  assert.ok(req.waivedAt, "locked row is now waived");
  assert.match(String(req.waiverReason), new RegExp(`policy_exception:${exceptionId}`));

  // Locks aggregate reflects the move: locked 2→1, waivedLocked 0→1.
  const locks = await app.inject({
    method: "GET",
    url: "/api/assessments/baseline-policy-locks",
    headers: auth(schoolAdminToken),
  });
  assert.equal(locks.json().lockedRequirements, 1);
  assert.equal(locks.json().waivedLockedRequirements, 1);
  assert.equal(locks.json().pendingExceptions, 0);

  // Deciding twice is refused.
  const again = await app.inject({
    method: "POST",
    url: `/api/assessments/baseline-policy-exceptions/${exceptionId}/approve`,
    headers: auth(districtAdminToken),
    payload: { decisionReason: "twice" },
  });
  assert.equal(again.statusCode, 409);
});

test("deny: records the decision, requirement untouched", { skip: SKIP }, async () => {
  const filed = await app.inject({
    method: "POST",
    url: "/api/assessments/baseline-policy-exceptions",
    headers: auth(schoolAdminToken),
    payload: { requirementId: secondLockedReqId, reason: "asking for the second lock" },
  });
  assert.equal(filed.statusCode, 201, filed.body);
  const id = filed.json().exception.id;

  const denied = await app.inject({
    method: "POST",
    url: `/api/assessments/baseline-policy-exceptions/${id}/deny`,
    headers: auth(districtAdminToken),
    payload: { decisionReason: "Org mandate stands for this evidence type" },
  });
  assert.equal(denied.statusCode, 200, denied.body);
  assert.equal(denied.json().exception.status, "denied");

  const { baselineRequirements } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [req] = await db
    .select()
    .from(baselineRequirements)
    .where(eq(baselineRequirements.id, secondLockedReqId));
  assert.equal(req.waivedAt, null, "denied exception leaves the lock enforced");

  const list = await app.inject({
    method: "GET",
    url: "/api/assessments/baseline-policy-exceptions?status=denied",
    headers: auth(schoolAdminToken),
  });
  assert.equal(list.statusCode, 200);
  assert.equal(list.json().exceptions.length, 1);
  assert.equal(list.json().exceptions[0].id, id);
});
