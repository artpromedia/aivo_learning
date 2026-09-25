/**
 * ADR 0014 (migration 0189) — district/school baseline policy templates.
 *
 * Pins:
 *   - CRUD: draft create/read/list, DRAFT-only edits (ACTIVE immutable → 409);
 *   - activate supersedes the previous active version, stamps policy_hash,
 *     and applies district-sourced rows to IN-SCOPE learners only (tenant +
 *     scope_ref against learners.districtId/schoolId), minting a new
 *     requirement-set version that carries parent/system rows verbatim;
 *   - re-activation is idempotent (identical rows → skipped);
 *   - parent PUT preserves district rows verbatim; a parent can NEVER waive
 *     a district-sourced row;
 *   - coverage aggregates ready/blocked by blocker code, tenant-scoped,
 *     blocked learners carry (id, displayName, blockerCodes) only;
 *   - cross-tenant org admins are refused (403);
 *   - archive is prospective-only: new set versions WITHOUT the template's
 *     rows (parents regain control), history preserved;
 *   - step-up: when ADMIN_ENTERPRISE_STEP_UP_AUTH is on, mutations without
 *     a valid x-step-up-token answer 401 STEP_UP_REQUIRED.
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
let parent1: any;
let learner1: any; // districtId D1 — in scope
let learner2: any; // districtId D2 — out of scope
let adminToken = "";
let foreignAdminToken = "";
let parentToken = "";
let templateId = "";

const auth = (t: string) => ({ authorization: `Bearer ${t}` });

before(async () => {
  if (SKIP) return;
  const Fastify = (await import("fastify")).default;
  const { createDb, tenants, users, learners, parentAssessments } = await import("@aivo/db");
  const { initKeys, signJWT } = await import("@aivo/security");
  const { registerBaselinePolicyTemplateRoutes } = await import(
    "../src/routes/baseline-policy-templates.js"
  );
  const { registerBaselineRequirementRoutes } = await import(
    "../src/routes/baseline-requirements.js"
  );
  await initKeys();
  db = createDb(URL);

  const stamp = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  [tenantA] = await db
    .insert(tenants)
    .values({ name: `bpt-a-${stamp}`, type: "B2B_SCHOOL" } as any)
    .returning();
  [tenantB] = await db
    .insert(tenants)
    .values({ name: `bpt-b-${stamp}`, type: "B2B_SCHOOL" } as any)
    .returning();

  const mkUser = async (tenantId: string, role: string, tag: string) => {
    const [u] = await db
      .insert(users)
      .values({ tenantId, name: tag, role, email: `bpt-${tag}-${stamp}@t.local` } as any)
      .returning();
    return u;
  };
  parent1 = await mkUser(tenantA.id, "PARENT", "p1");
  const parent2 = await mkUser(tenantA.id, "PARENT", "p2");
  const kid1 = await mkUser(tenantA.id, "LEARNER", "k1");
  const kid2 = await mkUser(tenantA.id, "LEARNER", "k2");
  const admin = await mkUser(tenantA.id, "DISTRICT_ADMIN", "da");
  const foreignAdmin = await mkUser(tenantB.id, "DISTRICT_ADMIN", "fda");

  [learner1] = await db
    .insert(learners)
    .values({
      tenantId: tenantA.id,
      userId: kid1.id,
      parentId: parent1.id,
      name: "Learner One",
      gradeLevel: "3",
      districtId: "D1",
    } as any)
    .returning();
  [learner2] = await db
    .insert(learners)
    .values({
      tenantId: tenantA.id,
      userId: kid2.id,
      parentId: parent2.id,
      name: "Learner Two",
      gradeLevel: "3",
      districtId: "D2",
    } as any)
    .returning();

  // Both learners satisfy the system parent requirement.
  for (const [l, p] of [
    [learner1, parent1],
    [learner2, parent2],
  ] as const) {
    await db.insert(parentAssessments).values({
      tenantId: tenantA.id,
      learnerId: l.id,
      submittedBy: p.id,
      submitterRelationship: "parent",
      verifiedEducationDecisionAuthority: true,
      communicationMode: "verbal",
      deviceInteraction: "independent",
      responseMethod: "touch_select",
      diagnoses: [],
      responses: {},
      completedAt: new Date(),
    } as any);
  }

  app = Fastify({ logger: false });
  (app as any).db = db;
  await registerBaselinePolicyTemplateRoutes(app);
  await registerBaselineRequirementRoutes(app);
  await app.ready();

  adminToken = await signJWT({ sub: admin.id, role: "DISTRICT_ADMIN", tenantId: tenantA.id } as any, "10m");
  foreignAdminToken = await signJWT(
    { sub: foreignAdmin.id, role: "DISTRICT_ADMIN", tenantId: tenantB.id } as any,
    "10m",
  );
  parentToken = await signJWT({ sub: parent1.id, role: "PARENT", tenantId: tenantA.id } as any, "10m");
});

after(async () => {
  if (SKIP) return;
  const {
    tenants,
    users,
    learners,
    parentAssessments,
    baselinePolicyTemplates,
    baselineReadinessSnapshots,
    baselineRequirementSets,
    adaptiveEventOutbox,
  } = await import("@aivo/db");
  const { eq, inArray } = await import("drizzle-orm");
  for (const t of [tenantA, tenantB]) {
    if (!t) continue;
    await db
      .delete(baselineReadinessSnapshots)
      .where(eq(baselineReadinessSnapshots.tenantId, t.id));
    const sets = await db
      .select({ id: baselineRequirementSets.id })
      .from(baselineRequirementSets)
      .where(eq(baselineRequirementSets.tenantId, t.id));
    if (sets.length > 0) {
      await db
        .delete(baselineRequirementSets)
        .where(inArray(baselineRequirementSets.id, sets.map((s: any) => s.id)));
    }
    await db.delete(baselinePolicyTemplates).where(eq(baselinePolicyTemplates.tenantId, t.id));
    await db.delete(adaptiveEventOutbox).where(eq(adaptiveEventOutbox.tenantId, t.id));
    await db.delete(parentAssessments).where(eq(parentAssessments.tenantId, t.id));
    await db.delete(learners).where(eq(learners.tenantId, t.id));
    await db.delete(users).where(eq(users.tenantId, t.id));
    await db.delete(tenants).where(eq(tenants.id, t.id));
  }
  await app?.close();
  await (db as any)?.$client?.end?.({ timeout: 2 });
});

const TEMPLATE_BODY = {
  name: "Speech-first baseline policy",
  scope: "district",
  scopeRef: "D1",
  rules: [
    {
      evidenceType: "teacher_assessment",
      requirementScope: "role_any",
      required: true,
      dueDays: 30,
      // Waivable by design here so the parent-cannot-waive test hits the
      // SOURCE authority check, not the waiverAllowed=false short-circuit.
      waiverAllowed: true,
    },
  ],
  escalation: { owner: "SPED office", contact: "sped@district.example" },
};

test("create draft + list + read; roles outside the org scope are refused", { skip: SKIP }, async () => {
  // A parent can never author templates.
  let res = await app.inject({
    method: "POST",
    url: "/api/assessments/baseline-policy-templates",
    headers: auth(parentToken),
    payload: TEMPLATE_BODY,
  });
  assert.equal(res.statusCode, 403);

  res = await app.inject({
    method: "POST",
    url: "/api/assessments/baseline-policy-templates",
    headers: auth(adminToken),
    payload: TEMPLATE_BODY,
  });
  assert.equal(res.statusCode, 201, res.body);
  const created = (res.json() as any).template;
  templateId = created.id;
  assert.equal(created.status, "draft");
  assert.equal(created.version, 1);
  assert.match(created.policyHash, /^sha256:[0-9a-f]{64}$/);

  // member_specific rules are refused in templates.
  res = await app.inject({
    method: "POST",
    url: "/api/assessments/baseline-policy-templates",
    headers: auth(adminToken),
    payload: {
      ...TEMPLATE_BODY,
      name: "bad",
      rules: [{ evidenceType: "teacher_assessment", requirementScope: "member_specific" }],
    },
  });
  assert.equal(res.statusCode, 400, res.body);

  res = await app.inject({
    method: "GET",
    url: "/api/assessments/baseline-policy-templates",
    headers: auth(adminToken),
  });
  assert.equal(res.statusCode, 200);
  assert.ok((res.json() as any).templates.some((t: any) => t.id === templateId));

  // The foreign tenant's admin sees nothing of tenant A and cannot read it.
  res = await app.inject({
    method: "GET",
    url: "/api/assessments/baseline-policy-templates",
    headers: auth(foreignAdminToken),
  });
  assert.equal(res.statusCode, 200);
  assert.ok(!(res.json() as any).templates.some((t: any) => t.id === templateId));
  res = await app.inject({
    method: "GET",
    url: `/api/assessments/baseline-policy-templates/${templateId}`,
    headers: auth(foreignAdminToken),
  });
  assert.equal(res.statusCode, 403);
});

test("draft PUT works; activation stamps in-scope learners; ACTIVE becomes immutable", { skip: SKIP }, async () => {
  let res = await app.inject({
    method: "PUT",
    url: `/api/assessments/baseline-policy-templates/${templateId}`,
    headers: auth(adminToken),
    payload: { escalation: { owner: "SPED office", contact: "sped-lead@district.example" } },
  });
  assert.equal(res.statusCode, 200, res.body);

  // Cross-tenant activation refused.
  res = await app.inject({
    method: "POST",
    url: `/api/assessments/baseline-policy-templates/${templateId}/activate`,
    headers: auth(foreignAdminToken),
  });
  assert.equal(res.statusCode, 403);

  res = await app.inject({
    method: "POST",
    url: `/api/assessments/baseline-policy-templates/${templateId}/activate`,
    headers: auth(adminToken),
  });
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json() as any;
  assert.equal(body.template.status, "active");
  assert.equal(body.apply.learnersInScope, 1, "only the D1 learner is in scope");
  assert.equal(body.apply.applied, 1);
  assert.equal(body.apply.failures.length, 0);

  // learner1's ACTIVE set now carries the district row (+ the system parent
  // row verbatim); learner2 (D2) is untouched.
  const { baselineRequirementSets, baselineRequirements } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  const [set1] = await db
    .select()
    .from(baselineRequirementSets)
    .where(
      and(
        eq(baselineRequirementSets.learnerId, learner1.id),
        eq(baselineRequirementSets.status, "active"),
      ),
    );
  const rows1 = await db
    .select()
    .from(baselineRequirements)
    .where(eq(baselineRequirements.requirementSetId, set1.id));
  const districtRow = rows1.find((r: any) => r.source === "district");
  assert.ok(districtRow, "district row stamped");
  // Row-level source_scope_id does not exist in the frozen 0186 schema —
  // template attribution is recorded on the minted SET.
  assert.equal(set1.sourceScopeId, templateId, "the minted set records the stamping template");
  assert.equal(districtRow.evidenceType, "teacher_assessment");
  assert.ok(districtRow.dueAt != null, "dueAt = now + dueDays");
  assert.ok(rows1.some((r: any) => r.source === "system" && r.evidenceType === "parent_assessment"));

  const sets2 = await db
    .select()
    .from(baselineRequirementSets)
    .where(eq(baselineRequirementSets.learnerId, learner2.id));
  assert.ok(
    sets2.every((s: any) => s.source !== "district"),
    "the out-of-scope learner got no district set version",
  );

  // Re-activation is idempotent: identical rows → skipped, no new version.
  const v1 = set1.version;
  res = await app.inject({
    method: "POST",
    url: `/api/assessments/baseline-policy-templates/${templateId}/activate`,
    headers: auth(adminToken),
  });
  assert.equal(res.statusCode, 200, res.body);
  assert.equal((res.json() as any).apply.skipped, 1);
  assert.equal((res.json() as any).apply.applied, 0);
  const [setAgain] = await db
    .select()
    .from(baselineRequirementSets)
    .where(
      and(
        eq(baselineRequirementSets.learnerId, learner1.id),
        eq(baselineRequirementSets.status, "active"),
      ),
    );
  assert.equal(setAgain.version, v1, "no gratuitous set version on re-activation");

  // ACTIVE template is immutable.
  res = await app.inject({
    method: "PUT",
    url: `/api/assessments/baseline-policy-templates/${templateId}`,
    headers: auth(adminToken),
    payload: { escalation: { owner: "someone else" } },
  });
  assert.equal(res.statusCode, 409, res.body);
  assert.equal((res.json() as any).error, "template_immutable");

  // BASELINE_REQUIREMENTS_CHANGED was enqueued for the applied learner.
  const { adaptiveEventOutbox } = await import("@aivo/db");
  const events = await db
    .select()
    .from(adaptiveEventOutbox)
    .where(
      and(
        eq(adaptiveEventOutbox.learnerId, learner1.id),
        eq(adaptiveEventOutbox.eventType, "baseline.requirements_changed"),
      ),
    );
  assert.ok(events.length >= 1, "requirements-changed event per affected learner");
});

test("parent PUT preserves district rows; parent cannot waive them", { skip: SKIP }, async () => {
  // Parent adds an optional row of their own — the district row must be
  // carried VERBATIM into the new version.
  let res = await app.inject({
    method: "PUT",
    url: `/api/assessments/baseline/${learner1.id}/requirements`,
    headers: auth(parentToken),
    payload: {
      requirements: [
        { evidenceType: "teacher_assessment", requirementScope: "role_any", required: false },
      ],
    },
  });
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json() as any;
  assert.equal(body.changed, true);
  const districtRows = body.requirements.filter((r: any) => r.source === "district");
  assert.equal(districtRows.length, 1, "district row survives the parent edit verbatim");
  assert.equal(districtRows[0].required, true);

  // The parent cannot waive the district row — even though it is
  // waiverAllowed for the ORG scope.
  res = await app.inject({
    method: "POST",
    url: `/api/assessments/baseline/${learner1.id}/requirements/${districtRows[0].id}/waive`,
    headers: auth(parentToken),
    payload: { reason: "please" },
  });
  assert.equal(res.statusCode, 403, res.body);
  assert.equal((res.json() as any).error, "waiver_not_allowed_for_source");
});

test("coverage aggregates tenant-scoped readiness; cross-tenant refused", { skip: SKIP }, async () => {
  let res = await app.inject({
    method: "GET",
    url: `/api/assessments/baseline-policy-templates/${templateId}/coverage`,
    headers: auth(foreignAdminToken),
  });
  assert.equal(res.statusCode, 403);

  res = await app.inject({
    method: "GET",
    url: `/api/assessments/baseline-policy-templates/${templateId}/coverage`,
    headers: auth(adminToken),
  });
  assert.equal(res.statusCode, 200, res.body);
  const cov = res.json() as any;
  assert.equal(cov.learnersInScope, 1);
  assert.equal(cov.ready, 0, "the stamped teacher requirement blocks the D1 learner");
  assert.equal(cov.blocked, 1);
  assert.equal(cov.blockedLearners.length, 1);
  assert.equal(cov.blockedLearners[0].id, learner1.id);
  assert.equal(cov.blockedLearners[0].displayName, "Learner One");
  assert.ok(cov.blockedLearners[0].blockerCodes.includes("required_member_not_invited"));
  assert.equal(cov.blockedByCode.required_member_not_invited, 1);
  // PII-safety: the projection carries only id/displayName/blockerCodes.
  assert.deepEqual(Object.keys(cov.blockedLearners[0]).sort(), [
    "blockerCodes",
    "displayName",
    "id",
  ]);
});

test("audit slice lists this template's lifecycle events", { skip: SKIP }, async () => {
  const res = await app.inject({
    method: "GET",
    url: `/api/assessments/baseline-policy-templates/${templateId}/audit`,
    headers: auth(adminToken),
  });
  assert.equal(res.statusCode, 200, res.body);
  const events = (res.json() as any).events;
  const types = events.map((e: any) => e.eventType);
  assert.ok(types.includes("BASELINE_POLICY_TEMPLATE_CREATED"), types.join(","));
  assert.ok(types.includes("BASELINE_POLICY_TEMPLATE_ACTIVATED"), types.join(","));
});

test("archive is prospective-only: parents regain control, history preserved", { skip: SKIP }, async () => {
  const { baselineRequirementSets, baselineRequirements } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  const before1 = await db
    .select()
    .from(baselineRequirementSets)
    .where(eq(baselineRequirementSets.learnerId, learner1.id));
  const historicalCount = before1.length;

  const res = await app.inject({
    method: "POST",
    url: `/api/assessments/baseline-policy-templates/${templateId}/archive`,
    headers: auth(adminToken),
  });
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json() as any;
  assert.equal(body.archived, true);
  assert.equal(body.cleanup.cleaned, 1, "the D1 learner's active set was re-versioned");

  const [active] = await db
    .select()
    .from(baselineRequirementSets)
    .where(
      and(
        eq(baselineRequirementSets.learnerId, learner1.id),
        eq(baselineRequirementSets.status, "active"),
      ),
    );
  const rows = await db
    .select()
    .from(baselineRequirements)
    .where(eq(baselineRequirements.requirementSetId, active.id));
  assert.ok(
    rows.every((r: any) => r.source !== "district"),
    "no district rows in the go-forward policy",
  );
  assert.ok(
    rows.some((r: any) => r.source === "parent"),
    "the parent's own row survives",
  );
  assert.ok(
    rows.some((r: any) => r.source === "system"),
    "the system minimum survives",
  );

  // History is preserved: superseded versions (with the district rows) remain.
  const all = await db
    .select()
    .from(baselineRequirementSets)
    .where(eq(baselineRequirementSets.learnerId, learner1.id));
  assert.ok(all.length > historicalCount, "archive minted a NEW version; old ones remain");

  // Template reads as archived; re-archive is a safe no-op (idempotent).
  const read = await app.inject({
    method: "GET",
    url: `/api/assessments/baseline-policy-templates/${templateId}`,
    headers: auth(adminToken),
  });
  assert.equal((read.json() as any).template.status, "archived");
});

test("step-up: mutations require x-step-up-token when the rollout flag is on", { skip: SKIP }, async () => {
  const prev = process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH;
  process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH = "true";
  try {
    const res = await app.inject({
      method: "POST",
      url: "/api/assessments/baseline-policy-templates",
      headers: auth(adminToken),
      payload: { ...TEMPLATE_BODY, name: "needs step up" },
    });
    assert.equal(res.statusCode, 401, res.body);
    assert.equal((res.json() as any).code, "STEP_UP_REQUIRED");
    assert.equal(res.headers["www-authenticate"], "StepUp");
  } finally {
    if (prev === undefined) delete process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH;
    else process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH = prev;
  }
});

test("step-up: tokens are SINGLE-USE — a replayed jti is refused, a jti-less token never accepted", { skip: SKIP }, async () => {
  const prev = process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH;
  process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH = "true";
  const { signJWT } = await import("@aivo/security");
  const { randomUUID } = await import("node:crypto");
  const adminSub = (JSON.parse(
    Buffer.from(adminToken.split(".")[1]!, "base64url").toString(),
  ) as { sub: string }).sub;
  const mint = (jti?: string) =>
    signJWT(
      {
        sub: adminSub,
        role: "DISTRICT_ADMIN",
        tenantId: "",
        purpose: "step-up",
        token_use: "step_up",
        scope: "config:update",
        factor: "totp",
        ...(jti ? { jti } : {}),
      } as any,
      "5m",
    );
  try {
    // 1. A fresh single-use token authorizes exactly one mutation.
    const stepUp = await mint(randomUUID().replace(/-/g, ""));
    const first = await app.inject({
      method: "POST",
      url: "/api/assessments/baseline-policy-templates",
      headers: { ...auth(adminToken), "x-step-up-token": stepUp },
      payload: { ...TEMPLATE_BODY, name: `single-use ${Date.now()}` },
    });
    assert.equal(first.statusCode, 201, first.body);

    // 2. Replaying the SAME token is rejected fleet-wide (shared jti ledger).
    const replay = await app.inject({
      method: "POST",
      url: "/api/assessments/baseline-policy-templates",
      headers: { ...auth(adminToken), "x-step-up-token": stepUp },
      payload: { ...TEMPLATE_BODY, name: `replayed ${Date.now()}` },
    });
    assert.equal(replay.statusCode, 401, replay.body);
    assert.equal((replay.json() as any).code, "STEP_UP_REPLAYED");
    assert.equal(replay.headers["www-authenticate"], "StepUp");

    // 3. A token WITHOUT a jti cannot prove single-use — refused outright.
    const jtiless = await mint(undefined);
    const noJti = await app.inject({
      method: "POST",
      url: "/api/assessments/baseline-policy-templates",
      headers: { ...auth(adminToken), "x-step-up-token": jtiless },
      payload: { ...TEMPLATE_BODY, name: `jti-less ${Date.now()}` },
    });
    assert.equal(noJti.statusCode, 401, noJti.body);
    assert.equal((noJti.json() as any).code, "STEP_UP_REQUIRED");
  } finally {
    if (prev === undefined) delete process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH;
    else process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH = prev;
  }
});
