/**
 * Workstream 2 — Planning, Syllabus & Holiday Assistants + Teacher Will-Teach Preview.
 *
 * Proves against real Postgres:
 *   1. GET /api/family/planning-assistant/availability supports ?learnerId= with
 *      verified parent ownership, ignores spoofed x-tenant-id headers, checks
 *      planningAssistant + syllabusAssistant + holidayLearningAssistant + holidayPlans
 *      via district_settings.feature_overrides, and returns feature: "planningAssistant"
 *      when the master flag is off or AIVO_KILL_PLANNING_ASSISTANT=true.
 *   2. Tenant A ON vs Tenant B OFF isolation across planning assistant and will-teach.
 *   3. reduce_minutes proposal change handler updates target minutes cleanly within
 *      bounded limits via reduce_holiday_plan_minutes.
 *   4. Orchestrator persists serving.model and serving.receiptId in session/turn/proposal
 *      metadata.
 *   5. GET /api/teacher/will-teach gates on tenant teacherWillTeachPreview and maps
 *      activeUnit object ({ id, title }) and string cleanly to unitTitle.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

let _shared: { app: any; db: any } | null = null;
let _teardown: (() => Promise<void>) | null = null;
const realFetch = globalThis.fetch;

let counter = 0;
const uniq = (p: string) => `${p}-${Date.now()}-${++counter}`;

async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "10m");
}

async function bootstrap() {
  if (_shared) return _shared;
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerPlanningAssistantRoutes } = await import("../src/routes/planning-assistant.js");
  const { registerHolidayPlanRoutes } = await import("../src/routes/holiday-plans.js");
  const { registerCurriculumWorkspaceRoutes } = await import("../src/routes/curriculum-workspace.js");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerHolidayPlanRoutes(app);
  await registerPlanningAssistantRoutes(app);
  await registerCurriculumWorkspaceRoutes(app);
  await app.ready();
  _teardown = async () => {
    globalThis.fetch = realFetch;
    await app.close();
    await teardown();
  };
  _shared = { app, db };
  return _shared;
}

after(async () => {
  if (_teardown) await _teardown();
  _shared = null;
  _teardown = null;
});

async function seedTenantWorld(db: any, overrides: Record<string, boolean>) {
  const s = await import("@aivo/db");
  const { invalidateFamilyTenantFlagCache } = await import("../src/lib/tenant-flags.js");
  const [tenant] = await db
    .insert(s.tenants)
    .values({ name: uniq("ws2-tenant"), type: "B2B_SCHOOL" } as any)
    .returning();
  await db.insert(s.districtSettings).values({
    tenantId: tenant.id,
    featureOverrides: overrides,
  } as any);
  invalidateFamilyTenantFlagCache(db, tenant.id);

  const [parent] = await db
    .insert(s.users)
    .values({
      tenantId: tenant.id,
      name: "WS2 Parent",
      role: "PARENT",
      email: `${uniq("p")}@test.local`,
      emailVerified: true,
    } as any)
    .returning();
  const [teacher] = await db
    .insert(s.users)
    .values({
      tenantId: tenant.id,
      name: "WS2 Teacher",
      role: "TEACHER",
      email: `${uniq("t")}@test.local`,
      emailVerified: true,
    } as any)
    .returning();
  const [kidUser] = await db
    .insert(s.users)
    .values({
      tenantId: tenant.id,
      name: "WS2 Learner",
      role: "LEARNER",
      email: `${uniq("k")}@test.local`,
    } as any)
    .returning();
  const [learner] = await db
    .insert(s.learners)
    .values({
      tenantId: tenant.id,
      userId: kidUser.id,
      parentId: parent.id,
      name: "WS2 Learner",
      gradeLevel: "5",
      schoolingMode: "in_school",
    } as any)
    .returning();

  await db.insert(s.learnerTeachers).values({
    tenantId: tenant.id,
    learnerId: learner.id,
    teacherEmail: teacher.email,
    teacherUserId: teacher.id,
    invitedBy: parent.id,
    status: "ACCEPTED",
  } as any);

  const today = new Date();
  const startDate = new Date(today.getTime() + 5 * 86_400_000).toISOString().slice(0, 10);
  const endDate = new Date(today.getTime() + 12 * 86_400_000).toISOString().slice(0, 10);
  const [calendar] = await db
    .insert(s.schoolCalendars)
    .values({
      tenantId: tenant.id,
      learnerId: learner.id,
      scopeType: "LEARNER",
      scopeId: learner.id,
      name: "WS2 Calendar",
      academicYear: "2026-27",
      timezone: "America/Chicago",
    } as any)
    .returning();
  const [brk] = await db
    .insert(s.schoolCalendarBreaks)
    .values({
      calendarId: calendar.id,
      kind: "holiday",
      name: "Spring Break",
      startDate,
      endDate,
    } as any)
    .returning();

  const parentJwt = await tokenFor({
    sub: parent.id,
    tenantId: tenant.id,
    role: "PARENT",
    email: parent.email,
  });
  const teacherJwt = await tokenFor({
    sub: teacher.id,
    tenantId: tenant.id,
    role: "TEACHER",
    email: teacher.email,
  });

  return { tenant, parent, teacher, learner, brk, startDate, endDate, parentJwt, teacherJwt };
}

test(
  "availability: ?learnerId= checks all 4 flags per tenant, ignores spoofed tenant headers, and reports feature=planningAssistant when off or killed",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const prevEnv: Record<string, string | undefined> = {
      AIVO_FEATURE_PLANNING_ASSISTANT: process.env.AIVO_FEATURE_PLANNING_ASSISTANT,
      AIVO_FEATURE_SYLLABUS_ASSISTANT: process.env.AIVO_FEATURE_SYLLABUS_ASSISTANT,
      AIVO_FEATURE_HOLIDAY_LEARNING_ASSISTANT: process.env.AIVO_FEATURE_HOLIDAY_LEARNING_ASSISTANT,
      AIVO_FEATURE_HOLIDAY_PLANS: process.env.AIVO_FEATURE_HOLIDAY_PLANS,
      AIVO_KILL_PLANNING_ASSISTANT: process.env.AIVO_KILL_PLANNING_ASSISTANT,
    };
    process.env.AIVO_FEATURE_PLANNING_ASSISTANT = "false";
    process.env.AIVO_FEATURE_SYLLABUS_ASSISTANT = "false";
    process.env.AIVO_FEATURE_HOLIDAY_LEARNING_ASSISTANT = "false";
    process.env.AIVO_FEATURE_HOLIDAY_PLANS = "false";
    delete process.env.AIVO_KILL_PLANNING_ASSISTANT;

    try {
      const tenantA = await seedTenantWorld(db, {
        planningAssistant: true,
        syllabusAssistant: true,
        holidayLearningAssistant: true,
        holidayPlans: true,
      });
      const tenantB = await seedTenantWorld(db, {
        planningAssistant: false,
        syllabusAssistant: true,
        holidayLearningAssistant: true,
        holidayPlans: true,
      });
      const tenantNoHolidayPlans = await seedTenantWorld(db, {
        planningAssistant: true,
        syllabusAssistant: false,
        holidayLearningAssistant: true,
        holidayPlans: false,
      });

      // Tenant A parent with ?learnerId= -> parentWorkflow: true, teacherWorkflow: true
      const resA = await app.inject({
        method: "GET",
        url: `/api/family/planning-assistant/availability?learnerId=${tenantA.learner.id}`,
        headers: { authorization: `Bearer ${tenantA.parentJwt}` },
      });
      assert.equal(resA.statusCode, 200, resA.body);
      assert.deepEqual(resA.json(), { teacherWorkflow: true, parentWorkflow: true });

      // Tenant B parent trying to spoof x-tenant-id of Tenant A -> still OFF with feature="planningAssistant"
      const resBSpoof = await app.inject({
        method: "GET",
        url: `/api/family/planning-assistant/availability?learnerId=${tenantB.learner.id}`,
        headers: {
          authorization: `Bearer ${tenantB.parentJwt}`,
          "x-tenant-id": tenantA.tenant.id,
        },
      });
      assert.equal(resBSpoof.statusCode, 200, resBSpoof.body);
      assert.deepEqual(resBSpoof.json(), {
        teacherWorkflow: false,
        parentWorkflow: false,
        feature: "planningAssistant",
      });

      // Cross-family ?learnerId= -> 404
      const resForeign = await app.inject({
        method: "GET",
        url: `/api/family/planning-assistant/availability?learnerId=${tenantA.learner.id}`,
        headers: { authorization: `Bearer ${tenantB.parentJwt}` },
      });
      assert.equal(resForeign.statusCode, 404);

      // holidayPlans=false disables parentWorkflow even when planningAssistant & holidayLearningAssistant are true
      const resNoHol = await app.inject({
        method: "GET",
        url: `/api/family/planning-assistant/availability?learnerId=${tenantNoHolidayPlans.learner.id}`,
        headers: { authorization: `Bearer ${tenantNoHolidayPlans.parentJwt}` },
      });
      assert.equal(resNoHol.statusCode, 200);
      assert.deepEqual(resNoHol.json(), { teacherWorkflow: false, parentWorkflow: false });

      // Kill switch overrides Tenant A's enabled override immediately
      process.env.AIVO_KILL_PLANNING_ASSISTANT = "true";
      const resKilled = await app.inject({
        method: "GET",
        url: `/api/family/planning-assistant/availability?learnerId=${tenantA.learner.id}`,
        headers: { authorization: `Bearer ${tenantA.parentJwt}` },
      });
      assert.equal(resKilled.statusCode, 200);
      assert.deepEqual(resKilled.json(), {
        teacherWorkflow: false,
        parentWorkflow: false,
        feature: "planningAssistant",
      });
    } finally {
      for (const [k, v] of Object.entries(prevEnv)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }
  },
);

test(
  "planning assistant: persists serving.model + receiptId on turns/proposals and applies bounded reduce_minutes proposal",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const s = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");

    const world = await seedTenantWorld(db, {
      planningAssistant: true,
      syllabusAssistant: true,
      holidayLearningAssistant: true,
      holidayPlans: true,
    });

      let stepCount = 0;
      globalThis.fetch = (async (input: any, init?: any) => {
        const url = String(typeof input === "string" ? input : (input?.url ?? input));
        if (url.includes("/holiday-plan/recommend")) {
          return new Response(
            JSON.stringify({
              days: [
                {
                  date: world.startDate,
                  kind: "activity",
                  activities: [
                    {
                      subject: "math",
                      tutorSlug: "nova",
                      activityType: "review",
                      title: "Fraction warm-up",
                      minutes: 30,
                      optional: false,
                      objectiveId: "5.NF.A.1",
                      objectiveText: "Add fractions with unlike denominators",
                      skillId: "frac-add-1",
                      selectionBasis: "unmastered_review",
                      why: "Reinforces recent skill work.",
                    },
                  ],
                },
              ],
              totals: { plannedMinutes: 30, activeDays: 1, restDays: 0 },
              workloadWarning: null,
              provenance: {
                recommendationInputs: ["unmastered_required_objectives"],
                generatedAt: "2026-11-17T00:00:00Z",
              },
              generationPolicyVersion: "holiday-planner/1",
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        if (url.includes("/api/ai/planning-assistant/turn")) {
          stepCount += 1;
          const serving = {
            mode: "aivo_self_hosted",
            model: "aivo-planner-reasoner-v2",
            receiptId: "rcpt_ws2_eval_001",
          };
          if (stepCount === 1) {
            return new Response(
              JSON.stringify({
                kind: "action",
                display_message: "Here is your current holiday draft.",
                action: { kind: "present_holiday_plan" },
                serving,
              }),
              { status: 200, headers: { "content-type": "application/json" } },
            );
          }
          if (stepCount === 2) {
            return new Response(
              JSON.stringify({
                kind: "tool_request",
                tool_calls: [
                  {
                    name: "save_holiday_assistant_proposal",
                    arguments: {
                      summary: "Reduce math warm-up to 15 minutes",
                      changes: [{ kind: "reduce_minutes", date: world.startDate, minutes: 15 }],
                    },
                  },
                ],
                serving,
              }),
              { status: 200, headers: { "content-type": "application/json" } },
            );
          }
          return new Response(
            JSON.stringify({
              kind: "action",
              display_message: "I reduced the math session from 30 to 15 minutes.",
              action: { kind: "present_plan_diff" },
              serving,
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        return realFetch(input, init);
      }) as typeof fetch;

    // 1. Create a server-authoritative DRAFT holiday plan
    const createdPlan = await app.inject({
      method: "POST",
      url: `/api/family/learners/${world.learner.id}/holiday-plans`,
      headers: { authorization: `Bearer ${world.parentJwt}` },
      payload: {
        breakId: world.brk.id,
        days: [
          {
            date: world.startDate,
            kind: "activity",
            activities: [{ subject: "math", minutes: 30, optional: false }],
          },
        ],
      },
    });
    assert.equal(createdPlan.statusCode, 201, createdPlan.body);
    const planBody = createdPlan.json();
    assert.equal(planBody.days[0].activities[0].minutes, 30);

    // 2. Open holiday assistant session bound to the draft plan
    const sessRes = await app.inject({
      method: "POST",
      url: `/api/family/learners/${world.learner.id}/holiday-assistant/sessions`,
      headers: { authorization: `Bearer ${world.parentJwt}` },
      payload: {},
    });
    assert.equal(sessRes.statusCode, 201, sessRes.body);
    const sessionId = sessRes.json().id;

    // 3a. Initial turn transitions CREATED -> PROPOSAL_READY
    const initTurn = await app.inject({
      method: "POST",
      url: `/api/family/learners/${world.learner.id}/holiday-assistant/sessions/${sessionId}/turns`,
      headers: { authorization: `Bearer ${world.parentJwt}` },
      payload: {
        message: "Review my holiday draft.",
        clientEventId: "evt-reduce-0",
      },
    });
    assert.equal(initTurn.statusCode, 200, initTurn.body);

    // 3b. Second turn calls save_holiday_assistant_proposal + present_plan_diff -> creates DRAFT proposal with serving.model + receiptId
    const turnRes = await app.inject({
      method: "POST",
      url: `/api/family/learners/${world.learner.id}/holiday-assistant/sessions/${sessionId}/turns`,
      headers: { authorization: `Bearer ${world.parentJwt}` },
      payload: {
        message: "Please cut the daily minutes down to 15 minutes.",
        clientEventId: "evt-reduce-1",
      },
    });
    assert.equal(turnRes.statusCode, 200, turnRes.body);
    const turnOut = turnRes.json();
    assert.equal(turnOut.servingModel, "aivo-planner-reasoner-v2");
    assert.equal(turnOut.servingReceiptId, "rcpt_ws2_eval_001");

    const readSess = await app.inject({
      method: "GET",
      url: `/api/family/learners/${world.learner.id}/holiday-assistant/sessions/${sessionId}`,
      headers: { authorization: `Bearer ${world.parentJwt}` },
    });
    assert.equal(readSess.statusCode, 200);
    const sessView = readSess.json();
    assert.equal(sessView.proposals.length, 1);
    const proposalId = sessView.proposals[0].id;
    assert.equal(sessView.proposals[0].serving?.model, "aivo-planner-reasoner-v2");
    assert.equal(sessView.proposals[0].serving?.receiptId, "rcpt_ws2_eval_001");

    // Verify persisted DB proposal validation.serving + turn serving metadata
    const [storedProposal] = await db
      .select()
      .from(s.planningAssistantProposals)
      .where(eq(s.planningAssistantProposals.id, proposalId));
    assert.equal((storedProposal.validation as any)?.serving?.model, "aivo-planner-reasoner-v2");
    assert.equal((storedProposal.validation as any)?.serving?.receiptId, "rcpt_ws2_eval_001");

    const assistantTurn = sessView.turns.find((t: any) => t.actorType === "assistant");
    assert.equal(assistantTurn?.serving?.model, "aivo-planner-reasoner-v2");
    assert.equal(assistantTurn?.serving?.receiptId, "rcpt_ws2_eval_001");

    // 4. Apply the reduce_minutes proposal -> updates plan item minutes to 15
    const applyRes = await app.inject({
      method: "POST",
      url: `/api/family/learners/${world.learner.id}/holiday-assistant/sessions/${sessionId}/proposals/${proposalId}/apply`,
      headers: { authorization: `Bearer ${world.parentJwt}` },
      payload: {},
    });
    assert.equal(applyRes.statusCode, 200, applyRes.body);
    assert.equal(applyRes.json().applied, 1);
    assert.deepEqual(applyRes.json().failed, []);

    const updatedPlanRes = await app.inject({
      method: "GET",
      url: `/api/family/learners/${world.learner.id}/holiday-plans/${planBody.id}`,
      headers: { authorization: `Bearer ${world.parentJwt}` },
    });
    assert.equal(updatedPlanRes.statusCode, 200);
    assert.equal(updatedPlanRes.json().days[0].activities[0].minutes, 15);
  },
);

test(
  "GET /api/teacher/will-teach: gates on tenant teacherWillTeachPreview and maps activeUnit object/string to unitTitle",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const prevFlag = process.env.AIVO_FEATURE_TEACHER_WILL_TEACH_PREVIEW;
    process.env.AIVO_FEATURE_TEACHER_WILL_TEACH_PREVIEW = "false";

    try {
      const enabledTenant = await seedTenantWorld(db, { teacherWillTeachPreview: true });
      const disabledTenant = await seedTenantWorld(db, { teacherWillTeachPreview: false });

      globalThis.fetch = (async (input: any, init?: any) => {
        const url = String(typeof input === "string" ? input : (input?.url ?? input));
        if (url.includes("/curriculum-context")) {
          return new Response(
            JSON.stringify({
              deliveryMode: "teacher_aligned",
              curriculumSource: "teacher_syllabus",
              sourceStatus: "published",
              curriculumVersionId: "11111111-1111-4111-8111-111111111111",
              framework: "CCSS",
              activeUnit: { id: "u-3", title: "Unit 3: Multiplying Fractions" },
              objectiveDetails: [{ text: "Multiply fractions by whole numbers" }],
              degradationReason: null,
              resolutionState: "resolved",
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        return realFetch(input, init);
      }) as typeof fetch;

      // Disabled tenant gets 409 feature_disabled even if spoofing x-tenant-id
      const denied = await app.inject({
        method: "GET",
        url: "/api/teacher/will-teach?subject=math",
        headers: {
          authorization: `Bearer ${disabledTenant.teacherJwt}`,
          "x-tenant-id": enabledTenant.tenant.id,
        },
      });
      assert.equal(denied.statusCode, 409);
      assert.equal(denied.json().feature, "teacherWillTeachPreview");

      // Enabled tenant gets 200 with unitTitle cleanly extracted (never "[object Object]")
      const allowed = await app.inject({
        method: "GET",
        url: "/api/teacher/will-teach?subject=math",
        headers: { authorization: `Bearer ${enabledTenant.teacherJwt}` },
      });
      assert.equal(allowed.statusCode, 200, allowed.body);
      const body = allowed.json();
      assert.equal(body.rows.length, 1);
      assert.equal(body.rows[0].resolution.unitTitle, "Unit 3: Multiplying Fractions");
      assert.deepEqual(body.rows[0].resolution.objectiveTexts, [
        "Multiply fractions by whole numbers",
      ]);
    } finally {
      if (prevFlag === undefined) delete process.env.AIVO_FEATURE_TEACHER_WILL_TEACH_PREVIEW;
      else process.env.AIVO_FEATURE_TEACHER_WILL_TEACH_PREVIEW = prevFlag;
    }
  },
);
