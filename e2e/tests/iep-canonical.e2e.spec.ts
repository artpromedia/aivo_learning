/**
 * Real-infrastructure canonical IEP legal-record lifecycle (Phase 12
 * §Real-infrastructure, docs/iep-platform/RELEASE_PLAN.md#e2e-scenarios).
 *
 * ONE continuous flow, driven over REAL HTTP against the REAL iep-svc
 * (spawned as its own `node dist/index.js` OS process —
 * iep-canonical/launcher.ts) and a REAL PostgreSQL 16 database (scratch
 * cluster, initdb'd + started by iep-canonical/scripts/run.sh — no Docker in
 * this sandbox). No mocked persistence, no stubbed routes: everything the
 * suite asserts is produced by iep-svc's own production code paths.
 *
 * CURRENT RESULT: all 23 scenarios run for real and pass. Two defects this
 * suite originally proved are now fixed upstream in services/iep-svc:
 *   - D1 (outbox uuid correlation): `sped_outbox.correlation_id` was a
 *     strictly-typed Postgres `uuid` column, but every domain-event-
 *     publishing write passed Fastify's own `req.id` ("req-N") into it —
 *     100% reproducible 22P02 failure, rolling back the whole transaction.
 *     Fixed by migration 0220 (`correlation_id`/`causation_id` → text). S2
 *     now asserts plan creation SUCCEEDS and keeps a direct regression
 *     assertion that a non-uuid correlationId round-trips into
 *     `sped_outbox.correlation_id`.
 *   - Guardian-signing defect: `routes/signatures.ts` gated EVERY signer —
 *     including its own explicitly-coded `parent_guardian` branch — behind
 *     `requireStaffOnLearner`, which a bare guardian never satisfies. Fixed
 *     by checking `requireGuardianOnLearner` for a `parent_guardian` signer
 *     specifically (staff signers unchanged). S10 now asserts the guardian
 *     CAN sign.
 * Every previously-SQL-seeded write this suite needed only because iep-svc
 * had no route — `sped_team_memberships`, `sped_present_levels`,
 * `sped_placements`, `sped_assessment_participation`, the first
 * `sped_service_prescriptions` row on a draft version, `sped_service_deliveries`,
 * and (as of this run) `sped_idea_events` — now goes through the real HTTP
 * routes added to close those gaps (S1, S5, S10, S13 below). `POST
 * /api/iep/learners/:learnerId/idea-events` (`createIepIdeaEvent`,
 * `services/iep-svc/src/routes/idea-events.ts`) closed the last one: S1
 * records its IDEA events over real HTTP (case-manager token) and reads
 * them straight back via `GET .../idea-events` and `GET .../timeline`. The
 * suite has ZERO SQL-seeded domain-record writes left — the only SQL this
 * spec still issues is identity fixture setup (tenants/schools/users/
 * learners/access-grants have no public creation API, by design) and S22's
 * deliberate single outbox-row seed (a controllable, isolated target for its
 * forced-publish-failure mechanism test — not a route gap; see that
 * scenario's own doc comment).
 *
 * Scope: iep-svc + real Postgres only — no apps/web, no brain-svc, no live
 * model (AI_SVC_URL is deliberately pointed at a dead port for the whole
 * run; see launcher.ts). Phase-12 items that need those (district sync,
 * dashboard updates, Ed-Fi/export parity with a live sync pipeline,
 * web/mobile client parity) are out of scope here by the task's own
 * instruction and are not claimed.
 *
 * Scenario numbering (S1..S23, referenced in every assertion message):
 *   S1  identity + referral/consent-to-evaluate IDEA events over HTTP, timeline open-deadline check
 *   S2  plan creation (evidence_collecting) over HTTP + D1 regression proof
 *   S3  lifecycle transitions to draft
 *   S4  draft version + goal + team-approved measurement plan over HTTP
 *   S5  present levels / placement / assessment participation / service
 *       prescription over HTTP (draft-version content-section routes)
 *   S6  lifecycle transitions to approved
 *   S7  meeting scheduling + participants + role readiness
 *   S8  activation gate FAILS first (named checks)
 *   S9  consent request + guardian decision
 *   S10 signature bound to version hash — guardian signs for real, team
 *       roster created over HTTP, case-manager signs
 *   S11 activation gate satisfied + activates
 *   S12 teacher/staff implementation read model
 *   S13 service prescription + delivery logging incl. provider-cancelled +
 *       make-up flag, all over real HTTP
 *   S14 observations idempotent replay + progress insufficient_data → a rule status
 *   S15 progress report create + release
 *   S16 recommendation (typed patch) → decision approve → apply saga →
 *       new immutable amendment version
 *   S17 PWN typed build, blocked issuance, complete + countersign + issue
 *   S18 exports (plan JSON + transfer packet) match canonical rows
 *   S19 cross-tenant JWT denial, no content leak
 *   S20 unassigned-provider denial
 *   S21 agent turn, ai-svc down: deterministic_fallback vs model_unavailable
 *   S22 dead-letter replay recovery
 *   S23 migration rollback round-trip (scratch database)
 *
 * Run:  pnpm e2e:iep-canonical   (from the repo root — see
 * iep-canonical/scripts/run.sh, which this spec assumes already brought up
 * Postgres + migrated it before Playwright starts).
 */
import { test, expect } from "@playwright/test";
import { spawn } from "node:child_process";
import path from "node:path";
import {
  seedSchoolAdminAssignment,
  startIepCanonicalStack,
  seedTenant,
  seedSchool,
  seedUser,
  seedLearner,
  seedTeacherGrant,
  mintToken,
  type IepCanonicalStack,
} from "../iep-canonical/client";

const repoRoot = path.resolve(__dirname, "..", "..");

interface HttpResult {
  status: number;
  json: any;
  headers: Headers;
}

async function http(
  method: string,
  url: string,
  opts: { token?: string; serviceToken?: string; body?: unknown } = {},
): Promise<HttpResult> {
  const res = await fetch(url, {
    method,
    headers: {
      ...(opts.body !== undefined ? { "content-type": "application/json" } : {}),
      ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}),
      ...(opts.serviceToken ? { "x-service-token": opts.serviceToken } : {}),
    },
    ...(opts.body !== undefined ? { body: JSON.stringify(opts.body) } : {}),
  });
  let json: any = null;
  try {
    json = await res.json();
  } catch {
    /* empty/non-JSON body (e.g. CSV exports) */
  }
  return { status: res.status, json, headers: res.headers };
}

let stack: IepCanonicalStack;
const A = () => stack.iepSvcUrl;

/**
 * Async (never `spawnSync`) child-process runner for S23's packages/db CLI
 * invocations. `spawnSync` blocks the Node event loop for the full duration
 * of a ~220-migration run; observed empirically in this suite to interact
 * badly with the OTHER long-lived child processes this spec manages (the
 * launcher + spawned iep-svc got torn down mid-run when a blocking
 * `spawnSync` shared the same event loop) — async `spawn` avoids the whole
 * class of issue.
 */
function runCommand(cmd: string, args: string[], opts: { cwd: string; env: NodeJS.ProcessEnv }): Promise<{ status: number | null; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd: opts.cwd, env: opts.env });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => (stdout += String(d)));
    child.stderr.on("data", (d) => (stderr += String(d)));
    child.on("error", reject);
    child.on("close", (status) => resolve({ status, stdout, stderr }));
  });
}

// ── shared fixture state, populated as the flow advances ───────────────────
let tenantId: string;
let districtId: string; // = tenantId, per plans.ts's own convention (no separate district table)
let schoolId: string;
let learnerId: string;
let guardian: { id: string; token: string };
let caseManager: { id: string; token: string };
let provider: { id: string; token: string };
/** SPED lead with a DURABLE assignment on the school — names the case manager (S5). */
let spedLead: { id: string; token: string };
/** Classroom teacher on the roster (ACCEPTED grant) with NO team membership — never an author. */
let classroomTeacher: { id: string; token: string };
let goalResponsibilityId: string;
let planId: string;
let versionId: string;
let versionHash: string;
let goalId: string;
let measurementPlanId: string;
let meetingId: string;
let consentId: string;
let signatureId: string;
let servicePrescriptionId: string;
let observationIds: string[] = [];
let progressReportId: string;
let recommendationId: string;
let amendmentVersionId: string;
let pwnNoticeId: string;
let pwnId: string;

test.describe.configure({ mode: "serial" });

test.describe("real-infra: canonical IEP legal-record lifecycle", () => {
  test.beforeAll(async () => {
    stack = await startIepCanonicalStack();
  });

  test.afterAll(async () => {
    await stack?.stop();
  });

  test("S1: identity seeded (tenant/school/learner/guardian/case-manager/provider) + IDEA events over real HTTP + timeline open-deadline check", async () => {
    tenantId = await seedTenant(stack, "iep-canonical-district");
    districtId = tenantId;
    schoolId = await seedSchool(stack, tenantId, "iep-canonical-school");

    const guardianUser = await seedUser(stack, tenantId, "PARENT", "E2E Guardian");
    const caseManagerUser = await seedUser(stack, tenantId, "TEACHER", "E2E Case Manager", { schoolId });
    const providerUser = await seedUser(stack, tenantId, "THERAPIST", "E2E Provider", { schoolId });
    const spedLeadUser = await seedUser(stack, tenantId, "SPED_LEAD", "E2E SPED Lead", { schoolId });
    const classroomTeacherUser = await seedUser(stack, tenantId, "TEACHER", "E2E Classroom Teacher", { schoolId });

    learnerId = await seedLearner(stack, tenantId, schoolId, guardianUser.id, "E2E Learner");

    guardian = { id: guardianUser.id, token: await mintToken(stack, { sub: guardianUser.id, tenantId, role: "PARENT" }) };
    caseManager = {
      id: caseManagerUser.id,
      token: await mintToken(stack, { sub: caseManagerUser.id, tenantId, role: "CASE_MANAGER" }),
    };
    provider = {
      id: providerUser.id,
      token: await mintToken(stack, { sub: providerUser.id, tenantId, role: "OCCUPATIONAL_THERAPIST" }),
    };
    spedLead = { id: spedLeadUser.id, token: await mintToken(stack, { sub: spedLeadUser.id, tenantId, role: "SPED_LEAD" }) };
    classroomTeacher = { id: classroomTeacherUser.id, token: await mintToken(stack, { sub: classroomTeacherUser.id, tenantId, role: "TEACHER" }) };
    await seedSchoolAdminAssignment(stack, { tenantId, userId: spedLeadUser.id, schoolId, role: "SPED_LEAD" });

    // Base-platform staff relationship (learner_access_grants, ACCEPTED) —
    // needed for plan CREATION itself, since sped_team_memberships is
    // plan-scoped and cannot exist before a plan does. See
    // iep-canonical/client.ts#seedTeacherGrant doc comment.
    await seedTeacherGrant(stack, { tenantId, learnerId, grantedBy: guardianUser.id, userId: caseManagerUser.id, relationship: "district_teacher", schoolId });
    await seedTeacherGrant(stack, { tenantId, learnerId, grantedBy: guardianUser.id, userId: providerUser.id, relationship: "district_therapist", schoolId });
    await seedTeacherGrant(stack, { tenantId, learnerId, grantedBy: guardianUser.id, userId: classroomTeacherUser.id, relationship: "district_teacher", schoolId });

    // Least privilege (red-team P0-01, design handoff S1/S5): a roster teacher
    // — the future case manager included — cannot open the legal record. The
    // school-scoped SPED lead NAMES the case manager; that bootstrap also
    // creates the plan head (S2 proves the persisted row + outbox event).
    const rosterTeacherReferral = await http("POST", `${A()}/api/iep/learners/${learnerId}/idea-events`, {
      token: classroomTeacher.token,
      body: { eventType: "referral", occurredAt: new Date(Date.now() - 91 * 24 * 3600 * 1000).toISOString(), note: "e2e teacher-raised referral" },
    });
    expect(rosterTeacherReferral.status, "[S1] a classroom teacher may raise a referral (timeline.record)").toBe(201);
    const selfBootstrap = await http("POST", `${A()}/api/iep/learners/${learnerId}/case-manager`, { token: caseManager.token, body: { personId: caseManager.id } });
    expect(selfBootstrap.status, "[S1] a roster teacher cannot make themself case manager").toBe(403);
    expect(selfBootstrap.json.code, "[S1] stable denial code, no existence leak").toBe("IEP_CAPABILITY_REQUIRED");
    const bootstrap = await http("POST", `${A()}/api/iep/learners/${learnerId}/case-manager`, {
      token: spedLead.token,
      body: { personId: caseManager.id, reason: "e2e initial assignment" },
    });
    expect(bootstrap.status, `[S1] the assigned SPED lead names the case manager: ${JSON.stringify(bootstrap.json)}`).toBe(201);
    expect(bootstrap.json.createdPlan, "[S1] first assignment creates the plan head").toBe(true);
    expect(bootstrap.json.membership.role).toBe("case_manager");
    expect(bootstrap.json.receipt.authorityBasis, "[S1] receipt names the durable school assignment as the authority basis").toBe("sped_lead");
    planId = bootstrap.json.plan.id;

    // The suite's last SQL-seeded domain write is gone: `POST
    // /api/iep/learners/:learnerId/idea-events` (`createIepIdeaEvent`,
    // services/iep-svc/src/routes/idea-events.ts) is the ONLY write path
    // onto `sped_idea_events`, and this records the case's opening referral
    // through it, over real HTTP, case-manager token — exactly like every
    // other domain write in this suite.
    const referralRes = await http("POST", `${A()}/api/iep/learners/${learnerId}/idea-events`, {
      token: caseManager.token,
      body: {
        eventType: "referral",
        occurredAt: new Date(Date.now() - 90 * 24 * 3600 * 1000).toISOString(),
        note: "e2e referral",
      },
    });
    expect(referralRes.status, `[S1] createIepIdeaEvent (referral) should succeed: ${JSON.stringify(referralRes.json)}`).toBe(201);
    const ideaEventId = referralRes.json.id;
    expect(ideaEventId, "[S1] referral IDEA event must be recorded").toBeTruthy();

    // The federal baseline's 60-day initial-evaluation clock (FB-TL-EVAL-60,
    // services/iep-svc/src/domain/compliance/packs/federal-baseline.ts)
    // starts on informed parental CONSENT to evaluate, not the referral
    // itself — record that consent too, so the open-deadline check below
    // proves something the real timeline engine actually computed, not a
    // deadline this suite merely asserts exists.
    const consentRes = await http("POST", `${A()}/api/iep/learners/${learnerId}/idea-events`, {
      token: caseManager.token,
      body: {
        eventType: "consent_received",
        occurredAt: new Date(Date.now() - 10 * 24 * 3600 * 1000).toISOString(),
        note: "e2e consent to evaluate",
      },
    });
    expect(consentRes.status, `[S1] createIepIdeaEvent (consent_received) should succeed: ${JSON.stringify(consentRes.json)}`).toBe(201);
    const consentEventId = consentRes.json.id;
    expect(consentEventId, "[S1] consent-to-evaluate IDEA event must be recorded").toBeTruthy();

    const listRes = await http("GET", `${A()}/api/iep/learners/${learnerId}/idea-events`, { token: caseManager.token });
    expect(listRes.status, "[S1] listIepLearnerIdeaEvents should succeed").toBe(200);
    expect(
      listRes.json.map((e: any) => e.id),
      "[S1] both recorded events must read back over the real GET route",
    ).toEqual(expect.arrayContaining([ideaEventId, consentEventId]));

    const timelineRes = await http("GET", `${A()}/api/iep/learners/${learnerId}/timeline`, { token: caseManager.token });
    expect(timelineRes.status, `[S1] getIepLearnerTimeline should succeed: ${JSON.stringify(timelineRes.json)}`).toBe(200);
    const evalDeadline = timelineRes.json.open.find((d: any) => d.ruleId === "FB-TL-EVAL-60");
    expect(evalDeadline, `[S1] consent-to-evaluate must open the federal 60-day initial-evaluation deadline: ${JSON.stringify(timelineRes.json.open)}`).toBeTruthy();
    expect(evalDeadline.startedByEventId, "[S1] the open deadline must be tied to the consent event just recorded").toBe(consentEventId);
    expect(evalDeadline.overdue, "[S1] the 60-day clock has not lapsed yet in this fixture").toBe(false);

    const rows = await stack.sql<{ id: string }>("SELECT id FROM learners WHERE id = $1", [learnerId]);
    expect(rows.length, "[S1] learner must exist in real Postgres").toBe(1);
  });

  test("S2: referral → plan head over HTTP — writes commit for real (D1 fixed) + correlation-id regression proof", async () => {
    // The plan head was created by the case-manager bootstrap in S1
    // (`team.bootstrap_case_manager`). Re-running the bootstrap for the SAME
    // holder is idempotent (200, same membership, no second head); a roster
    // teacher creating a plan directly is refused.
    const again = await http("POST", `${A()}/api/iep/learners/${learnerId}/case-manager`, { token: spedLead.token, body: { personId: caseManager.id } });
    expect(again.status, "[S2] bootstrap is idempotent for the current holder").toBe(200);
    expect(again.json.plan.id, "[S2] no duplicate plan head").toBe(planId);
    const teacherCreates = await http("POST", `${A()}/api/iep/plans`, { token: classroomTeacher.token, body: { learnerId } });
    expect(teacherCreates.status, "[S2] a classroom teacher never creates the legal record").toBe(403);

    const res = await http("GET", `${A()}/api/iep/plans/${planId}`, { token: caseManager.token });
    expect(res.status, `[S2] getIepPlan should succeed: ${JSON.stringify(res.json)}`).toBe(200);
    expect(res.json.lifecycleState, "[S2] a freshly created plan head starts evidence_collecting").toBe("evidence_collecting");
    expect(res.json.districtId, "[S2] plan.districtId stamps to the tenant (no separate district entity)").toBe(tenantId);

    const rows = await stack.sql<{ n: string }>("SELECT count(*)::text AS n FROM sped_iep_plans WHERE id = $1", [planId]);
    expect(rows[0].n, "[S2] the plan row must actually be persisted, in the SAME transaction as its outbox event").toBe("1");

    // D1 was: Fastify's own `req.id` (format "req-<n>") passed as
    // `correlationId` into `sped_outbox.correlation_id`, a strictly-typed
    // Postgres `uuid` column — 100% reproducible 22P02 on every domain-
    // event-publishing write. Migration 0220 retyped the column to text.
    // Two independent proofs that the real write path is healthy now:
    const outboxRows = await stack.sql<{ correlation_id: string | null }>(
      "SELECT correlation_id FROM sped_outbox WHERE event_type = 'iep.plan.created' AND envelope->'payload'->>'planId' = $1",
      [planId],
    );
    expect(outboxRows.length, "[S2] plan creation must enqueue its outbox event in the SAME transaction as the plan row").toBe(1);
    expect(
      outboxRows[0].correlation_id,
      "[S2] the REAL correlationId this write used is Fastify's own req.id (\"req-N\") — it must have round-tripped, not been silently coerced/dropped",
    ).toMatch(/^req-/);

    // Direct regression proof with the EXACT repro string D1's original
    // report used, independent of whatever req.id Fastify happened to
    // assign this particular request.
    const regression = await stack.sql<{ id: string }>(
      `INSERT INTO sped_outbox (tenant_id, event_type, envelope, correlation_id) VALUES ($1, 'iep.plan.created', '{}'::jsonb, $2) RETURNING id`,
      [tenantId, "req-2"],
    );
    expect(regression.length, "[S2] DEFECT D1 REGRESSION: a non-uuid correlationId (\"req-2\") must round-trip into sped_outbox.correlation_id now that the column is text (migration 0220)").toBe(1);
  });

  test("S3: lifecycle transitions evidence_collecting → draft over HTTP", async () => {
    const path_ = ["ready_for_generation", "generating", "draft"];
    let from = "evidence_collecting";
    for (const to of path_) {
      const res = await http("POST", `${A()}/api/iep/plans/${planId}/transition`, {
        token: caseManager.token,
        body: { toState: to, reason: `e2e: ${from} -> ${to}`, expectedFromState: from },
      });
      expect(res.status, `[S3] transition ${from} -> ${to} should succeed: ${JSON.stringify(res.json)}`).toBe(200);
      expect(res.json.lifecycleState, `[S3] plan should now be "${to}"`).toBe(to);
      from = to;
    }

    // Illegal transition proof: draft cannot jump straight to "active".
    const illegal = await http("POST", `${A()}/api/iep/plans/${planId}/transition`, {
      token: caseManager.token,
      body: { toState: "active", reason: "illegal jump" },
    });
    expect(illegal.status, "[S3] draft -> active is not a legal ADR-0010 transition").toBe(400);
  });

  test("S4: draft immutable version + goal + team-approved measurement plan over HTTP", async () => {
    const versionRes = await http("POST", `${A()}/api/iep/plans/${planId}/versions`, {
      token: caseManager.token,
      body: { reason: "initial", effectivePeriod: { start: new Date().toISOString().slice(0, 10) } },
    });
    expect(versionRes.status, `[S4] createIepVersion should succeed: ${JSON.stringify(versionRes.json)}`).toBe(201);
    versionId = versionRes.json.id;
    expect(versionRes.json.state, "[S4] a fresh version starts draft").toBe("draft");
    expect(versionRes.json.versionNumber, "[S4] the first version is v1").toBe(1);

    const goalRes = await http("POST", `${A()}/api/iep/versions/${versionId}/goals`, {
      token: caseManager.token,
      body: {
        statement: "Given a grade-level nonfiction passage, the learner will identify the main idea with 80% accuracy across three consecutive probes.",
        domain: "reading_comprehension",
        baselineStatement: "The learner currently identifies the main idea in 2 of 5 probes (40%).",
        targetStatement: "Main idea identified with 80% accuracy across three consecutive probes.",
        objectivesRequired: false,
      },
    });
    expect(goalRes.status, `[S4] createIepGoal should succeed: ${JSON.stringify(goalRes.json)}`).toBe(201);
    goalId = goalRes.json.id;

    const now = Date.now();
    const mpRes = await http("POST", `${A()}/api/iep/goals/${goalId}/measurement-plans`, {
      token: caseManager.token,
      body: {
        instrument: "reading-cbm-probe",
        metricType: "percent_correct",
        unit: "%",
        direction: "increase",
        baseline: { value: 40, asOf: new Date(now - 60 * 24 * 3600 * 1000).toISOString().slice(0, 10) },
        target: { value: 80, by: new Date(now + 60 * 24 * 3600 * 1000).toISOString().slice(0, 10) },
        decisionRule: { kind: "consecutive_vs_aimline", params: { consecutive: 3, tolerance: 0 } },
        cadence: { period: "weekly", perPeriod: 1 },
        responsibleCollector: { personId: caseManager.id, role: "case_manager" },
        minimumObservations: 3,
        channels: ["independent"],
        // Team-approved: the goal step explicitly asks for "team-approved
        // measurement plans" — stamped here since wave 1 records team
        // approval as a caller-supplied timestamp, not a separate workflow.
        approvedByTeamAt: new Date().toISOString(),
        effectivePeriod: { start: new Date(now - 90 * 24 * 3600 * 1000).toISOString().slice(0, 10) },
      },
    });
    expect(mpRes.status, `[S4] createIepMeasurementPlan should succeed: ${JSON.stringify(mpRes.json)}`).toBe(201);
    measurementPlanId = mpRes.json.id;

    const goalAfter = await http("GET", `${A()}/api/iep/goals/${goalId}`, { token: caseManager.token });
    expect(goalAfter.json.measurementPlanId, "[S4] the goal must now point at its team-approved measurement plan").toBe(measurementPlanId);

    // Implementation responsibility (design handoff S12 / red-team P0-08): a
    // measured goal must be assigned to an implementer before activation.
    // The classroom teacher holds it; a teacher cannot assign, and the
    // case manager's retry with the same key returns the same row.
    const teacherAssigns = await http("POST", `${A()}/api/iep/versions/${versionId}/responsibilities`, {
      token: classroomTeacher.token,
      body: { personId: classroomTeacher.id, staffRole: "general_education_teacher", subjectKind: "goal_measure", subjectId: goalId },
    });
    expect(teacherAssigns.status, "[S4] a classroom teacher cannot assign responsibilities").toBe(403);
    const idemKey = `e2e-resp-${goalId}`;
    const assign = await http("POST", `${A()}/api/iep/versions/${versionId}/responsibilities`, {
      token: caseManager.token,
      body: { personId: classroomTeacher.id, staffRole: "general_education_teacher", subjectKind: "goal_measure", subjectId: goalId, classContext: "Grade 5 homeroom", idempotencyKey: idemKey },
    });
    expect(assign.status, `[S4] assignIepResponsibility should succeed: ${JSON.stringify(assign.json)}`).toBe(201);
    goalResponsibilityId = assign.json.responsibility.id;
    expect(assign.json.responsibility.state).toBe("pending_ack");
    const assignAgain = await http("POST", `${A()}/api/iep/versions/${versionId}/responsibilities`, {
      token: caseManager.token,
      body: { personId: classroomTeacher.id, staffRole: "general_education_teacher", subjectKind: "goal_measure", subjectId: goalId, idempotencyKey: idemKey },
    });
    expect(assignAgain.status, "[S4] a retried assignment is idempotent").toBe(200);
    expect(assignAgain.json.responsibility.id).toBe(goalResponsibilityId);
    // Not deliverable before activation.
    const earlyAck = await http("POST", `${A()}/api/iep/responsibilities/${goalResponsibilityId}/acknowledge`, { token: classroomTeacher.token, body: {} });
    expect(earlyAck.status, "[S4] responsibilities are delivered only by activation").toBe(409);
    expect(earlyAck.json.code).toBe("not_yet_delivered");
  });

  test("S5: present levels / placement / assessment participation / service prescription over HTTP", async () => {
    const hashBeforeRes = await http("GET", `${A()}/api/iep/versions/${versionId}`, { token: caseManager.token });
    const hashBefore = hashBeforeRes.json.contentHash;

    const plRes = await http("POST", `${A()}/api/iep/versions/${versionId}/present-levels`, {
      token: caseManager.token,
      body: {
        area: "reading",
        narrative: "The learner reads grade-level nonfiction with support; independent comprehension of main idea is inconsistent.",
      },
    });
    expect(plRes.status, `[S5] createIepPresentLevel should succeed: ${JSON.stringify(plRes.json)}`).toBe(201);

    const placementRes = await http("POST", `${A()}/api/iep/versions/${versionId}/placements`, {
      token: caseManager.token,
      body: {
        placementDescription: "General education classroom with pull-out specialized reading instruction.",
        lreStatement: "The learner participates in general education for at least 80% of the school day.",
        nonparticipationExplanation: "Pull-out specialized reading instruction (45 min, 5x/week) occurs outside the general education classroom.",
      },
    });
    expect(placementRes.status, `[S5] createIepPlacement should succeed: ${JSON.stringify(placementRes.json)}`).toBe(201);

    const apRes = await http("POST", `${A()}/api/iep/versions/${versionId}/assessment-participation`, {
      token: caseManager.token,
      body: { assessmentProgram: "state-ela-assessment", participation: "with_accommodations" },
    });
    expect(apRes.status, `[S5] createIepAssessmentParticipation should succeed: ${JSON.stringify(apRes.json)}`).toBe(201);

    const spRes = await http("POST", `${A()}/api/iep/versions/${versionId}/service-prescriptions`, {
      token: caseManager.token,
      body: {
        serviceType: "specialized_reading_instruction",
        category: "special_education",
        providerRole: "special_education_teacher",
        providerId: provider.id,
        frequencyCount: 5,
        frequencyPeriod: "weekly",
        sessionMinutes: 45,
        location: "resource_room",
        groupSize: "small_group",
        startDate: new Date().toISOString().slice(0, 10),
        endDate: new Date(Date.now() + 300 * 24 * 3600 * 1000).toISOString().slice(0, 10),
      },
    });
    expect(spRes.status, `[S5] createIepServicePrescription should succeed: ${JSON.stringify(spRes.json)}`).toBe(201);
    servicePrescriptionId = spRes.json.id;

    // Every draft-section write must re-stamp the version's content hash.
    const hashAfterRes = await http("GET", `${A()}/api/iep/versions/${versionId}`, { token: caseManager.token });
    expect(hashAfterRes.json.contentHash, "[S5] adding draft content must change the version's content hash").not.toBe(hashBefore);

    // Draft prescriptions are not deliverable and must not appear in the provider's current services.
    const check = await http("GET", `${A()}/api/iep/providers/me/services`, { token: provider.token });
    expect(check.status, "[S5] provider service read model should succeed").toBe(200);
    expect(check.json.prescriptions.some((p: any) => p.id === servicePrescriptionId), "[S5] draft prescriptions must not appear as current services").toBe(false);
  });

  test("S6: lifecycle transitions draft → approved over HTTP", async () => {
    const path_ = ["team_review", "approval_pending", "signature_pending", "approved"];
    let from = "draft";
    for (const to of path_) {
      const res = await http("POST", `${A()}/api/iep/plans/${planId}/transition`, {
        token: caseManager.token,
        body: { toState: to, reason: `e2e: ${from} -> ${to}`, expectedFromState: from },
      });
      expect(res.status, `[S6] transition ${from} -> ${to} should succeed: ${JSON.stringify(res.json)}`).toBe(200);
      from = to;
    }
    const plan = await http("GET", `${A()}/api/iep/plans/${planId}`, { token: caseManager.token });
    expect(plan.json.lifecycleState, "[S6] plan must be approved before the activation gate can run").toBe("approved");
  });

  test("S7: meeting scheduling + participants + role readiness", async () => {
    const created = await http("POST", `${A()}/api/iep/plans/${planId}/meetings`, {
      token: caseManager.token,
      body: { meetingType: "initial_iep", purpose: "Initial IEP eligibility + development meeting", timezone: "America/New_York" },
    });
    expect(created.status, `[S7] createIepMeeting should succeed: ${JSON.stringify(created.json)}`).toBe(201);
    meetingId = created.json.id;

    const readinessBefore = await http("GET", `${A()}/api/iep/meetings/${meetingId}/readiness`, { token: caseManager.token });
    expect(readinessBefore.status, "[S7] readiness read should succeed").toBe(200);
    expect(readinessBefore.json.ready, "[S7] readiness must be false before any required role is seated").toBe(false);

    const roles: { personId?: string; displayRole: string }[] = [
      { personId: guardian.id, displayRole: "parent_guardian" },
      { personId: caseManager.id, displayRole: "special_education_teacher" },
      { displayRole: "general_education_teacher" },
      { displayRole: "lea_representative" },
    ];
    for (const r of roles) {
      const p = await http("POST", `${A()}/api/iep/meetings/${meetingId}/participants`, {
        token: caseManager.token,
        body: { ...r, required: true, attendance: "attended" },
      });
      expect(p.status, `[S7] adding participant ${r.displayRole} should succeed: ${JSON.stringify(p.json)}`).toBe(201);
    }

    const readinessAfter = await http("GET", `${A()}/api/iep/meetings/${meetingId}/readiness`, { token: caseManager.token });
    expect(readinessAfter.json.ready, `[S7] readiness must be true once every required role is seated: ${JSON.stringify(readinessAfter.json.checks)}`).toBe(true);

    const held = await http("PATCH", `${A()}/api/iep/meetings/${meetingId}`, { token: caseManager.token, body: { status: "held", agreedTime: new Date().toISOString() } });
    expect(held.status, "[S7] marking the meeting held should succeed").toBe(200);
    expect(held.json.status, "[S7] meeting.status must now be held").toBe("held");
  });

  test("S8: activation gate FAILS first, with named blocking checks", async () => {
    const res = await http("POST", `${A()}/api/iep/plans/${planId}/activate`, { token: caseManager.token, body: {} });
    expect(res.status, "[S8] the activation route itself always returns 200 with a report").toBe(200);
    expect(res.json.canActivate, `[S8] activation must FAIL before consent + signature exist: ${JSON.stringify(res.json.checks)}`).toBe(false);
    const failedRuleIds: string[] = res.json.checks.filter((c: any) => !c.passed).map((c: any) => c.ruleId);
    expect(failedRuleIds, "[S8] the report must NAME the failing checks (never a bare boolean)").toContain("WAVE1-SIGNATURES-VALID");
    expect(failedRuleIds, "[S8] the report must NAME the missing initial-services consent").toContain("FB-CONSENT-SERVICES");

    const planAfter = await http("GET", `${A()}/api/iep/plans/${planId}`, { token: caseManager.token });
    expect(planAfter.json.lifecycleState, "[S8] a failed activation must never move the plan off approved").toBe("approved");
  });

  test("S9: consent request + guardian decision", async () => {
    const requested = await http("POST", `${A()}/api/iep/learners/${learnerId}/consents`, {
      token: caseManager.token,
      body: { kind: "initial_services", consentText: "I consent to the initial provision of special education and related services as described in this IEP.", planId },
    });
    expect(requested.status, `[S9] requestIepConsent should succeed: ${JSON.stringify(requested.json)}`).toBe(201);
    consentId = requested.json.id;
    expect(requested.json.state, "[S9] a fresh consent request starts pending").toBe("pending");

    // Deny-by-default proof: case manager (staff, not guardian) cannot decide consent.
    const staffAttempt = await http("POST", `${A()}/api/iep/consents/${consentId}/decision`, { token: caseManager.token, body: { decision: "granted" } });
    expect(staffAttempt.status, "[S9] consent DECISIONS are guardian-only — staff must be denied").toBe(403);

    const decided = await http("POST", `${A()}/api/iep/consents/${consentId}/decision`, { token: guardian.token, body: { decision: "granted", decisionMethod: "app" } });
    expect(decided.status, `[S9] guardian consent decision should succeed: ${JSON.stringify(decided.json)}`).toBe(200);
    expect(decided.json.state, "[S9] consent must now be granted").toBe("granted");
  });

  test("S10: signature bound to version's exact content hash — guardian signs for real (defect fixed), team roster over HTTP, case manager signs", async () => {
    const versionBefore = await http("GET", `${A()}/api/iep/versions/${versionId}`, { token: caseManager.token });
    expect(versionBefore.status, "[S10] reading the version should succeed").toBe(200);
    versionHash = versionBefore.json.contentHash;
    expect(versionHash, "[S10] the version must carry a computed content hash").toBeTruthy();

    // DEFECT FIXED: routes/signatures.ts used to gate EVERY signer —
    // including its own explicitly-coded parent_guardian branch — behind
    // requireStaffOnLearner(), which strips the guardian relationship
    // before that branch is ever reached. It now checks
    // requireGuardianOnLearner() for a parent_guardian signer specifically,
    // matching the route's own doc comment ("...OR the verified guardian
    // relationship for a parent_guardian signer") — a bare guardian signs
    // successfully here.
    const guardianSigned = await http("POST", `${A()}/api/iep/versions/${versionId}/signatures`, {
      token: guardian.token,
      body: {
        signerRole: "parent_guardian",
        intent: "agreement",
        consentEstablishing: false,
        signedText: "I agree to this IEP as written.",
        signatureKind: "typed",
        typedName: "E2E Guardian",
        versionHash,
      },
    });
    expect(guardianSigned.status, `[S10] guardian signature should succeed now that the defect is fixed: ${JSON.stringify(guardianSigned.json)}`).toBe(201);
    expect(guardianSigned.json.authorityBasis, "[S10] a parent_guardian signature's authority basis is the verified guardian relationship, never team membership").toBe(
      "verified guardian relationship",
    );
    expect(guardianSigned.json.versionHash, "[S10] the guardian's signature must bind to the exact content hash").toBe(versionHash);

    // A guardian attempting to sign under a STAFF role is still denied —
    // the fix narrows to the parent_guardian branch only.
    const guardianAsStaff = await http("POST", `${A()}/api/iep/versions/${versionId}/signatures`, {
      token: guardian.token,
      body: { signerRole: "case_manager", intent: "agreement", signedText: "x", signatureKind: "typed", typedName: "x", versionHash },
    });
    expect(guardianAsStaff.status, "[S10] a guardian signing under a STAFF role is still denied — the fix is scoped to parent_guardian only").toBe(403);

    // The case manager's roster row came from the S1 bootstrap — the generic
    // roster insert REFUSES to mint a second `case_manager` row (409), and a
    // classroom teacher has no signing authority at all.
    const teamRes = await http("POST", `${A()}/api/iep/plans/${planId}/team`, {
      token: caseManager.token,
      body: { personId: caseManager.id, role: "case_manager", relationshipBasis: "e2e duplicate", canApprove: true, signatureRequired: true },
    });
    expect(teamRes.status, "[S10] case_manager rows come only from the school-scoped bootstrap").toBe(409);
    expect(teamRes.json.code).toBe("use_case_manager_assignment");
    const teacherSigns = await http("POST", `${A()}/api/iep/versions/${versionId}/signatures`, {
      token: classroomTeacher.token,
      body: { signerRole: "case_manager", intent: "agreement", signedText: "x", signatureKind: "typed", typedName: "x", versionHash },
    });
    expect(teacherSigns.status, "[S10] a classroom teacher cannot sign").toBe(403);
    expect(teacherSigns.json.code).toBe("IEP_CAPABILITY_REQUIRED");

    const stale = await http("POST", `${A()}/api/iep/versions/${versionId}/signatures`, {
      token: caseManager.token,
      body: { signerRole: "case_manager", intent: "agreement", signedText: "I agree.", signatureKind: "typed", typedName: "E2E Case Manager", versionHash: "stale-hash-not-matching" },
    });
    expect(stale.status, "[S10] a signature presenting a stale/mismatched version hash must be rejected").toBe(409);

    const captured = await http("POST", `${A()}/api/iep/versions/${versionId}/signatures`, {
      token: caseManager.token,
      body: { signerRole: "case_manager", intent: "agreement", signedText: "I agree to this IEP as the case manager.", signatureKind: "typed", typedName: "E2E Case Manager", versionHash },
    });
    expect(captured.status, `[S10] case-manager signature should succeed: ${JSON.stringify(captured.json)}`).toBe(201);
    signatureId = captured.json.id;
    expect(captured.json.versionHash, "[S10] the captured signature must bind to the exact content hash").toBe(versionHash);
    expect(captured.json.validity, "[S10] a freshly captured signature is valid").toBe("valid");

    const allSignatures = await http("GET", `${A()}/api/iep/versions/${versionId}/signatures`, { token: caseManager.token });
    expect(allSignatures.status).toBe(200);
    const signerRoles = allSignatures.json.map((s: any) => s.signerRole);
    expect(signerRoles, "[S10] both the guardian's and the case manager's signatures must be on record").toEqual(expect.arrayContaining(["parent_guardian", "case_manager"]));
  });

  test("S11: activation gate satisfied → plan + version activate", async () => {
    // Only the case manager activates: oversight and roster relationships
    // are refused with the stable code (red-team P0-01).
    for (const [label, token] of [["classroom teacher", classroomTeacher.token], ["SPED lead", spedLead.token], ["provider", provider.token]] as const) {
      const denied = await http("POST", `${A()}/api/iep/plans/${planId}/activate`, { token, body: {} });
      expect(denied.status, `[S11] ${label} cannot activate the legal version`).toBe(403);
      expect(denied.json.code, `[S11] ${label} denial is the stable capability code`).toBe("IEP_CAPABILITY_REQUIRED");
    }
    const res = await http("POST", `${A()}/api/iep/plans/${planId}/activate`, { token: caseManager.token, body: {} });
    expect(res.status, "[S11] the activation route should return 200").toBe(200);
    expect(res.json.canActivate, `[S11] activation must now succeed: ${JSON.stringify(res.json.checks)}`).toBe(true);
    expect(res.json.plan.lifecycleState, "[S11] plan must now be active").toBe("active");
    expect(res.json.receipt.responsibilitiesDelivered, "[S11] activation delivers the assigned goal measure + the named provider's prescription").toBe(2);
    expect(res.json.receipt.contentHash, "[S11] the receipt pins the exact content hash").toBe(versionHash);
    expect(res.json.version.state, "[S11] the version must now be active").toBe("active");
    expect(res.json.plan.activeVersionId, "[S11] plan.activeVersionId must point at the activated version").toBe(versionId);
  });

  test("S12: teacher/staff implementation read model over real HTTP", async () => {
    const res = await http("GET", `${A()}/api/iep/learners/${learnerId}/implementation`, { token: caseManager.token });
    expect(res.status, "[S12] implementation read model should succeed for staff on this learner").toBe(200);
    expect(
      res.json.goals.some((g: any) => g.id === goalId),
      "[S12] the active version's real goal must appear in the implementation read model",
    ).toBe(true);
    expect(Array.isArray(res.json.responsibilities), "[S12] responsibilities must be an array").toBe(true);

    // Classroom-teacher projection (design handoff S7/S13; red-team P0-05):
    // the rostered teacher sees the learner ONLY now that a version is
    // active, with their own delivered duty; acknowledgment is one tap,
    // idempotent, and yields the receipt-not-consent statement.
    const inbox = await http("GET", `${A()}/api/iep/teachers/me/implementation`, { token: classroomTeacher.token });
    expect(inbox.status, `[S12] teacher projection should succeed: ${JSON.stringify(inbox.json)}`).toBe(200);
    const mine = inbox.json.learners.find((l: any) => l.learnerId === learnerId);
    expect(mine, "[S12] the rostered learner appears with the active version").toBeTruthy();
    expect(mine.activeVersion.id).toBe(versionId);
    expect(mine.pendingAcknowledgmentCount).toBe(1);
    expect(mine.caseManager.personId).toBe(caseManager.id);
    const detail = await http("GET", `${A()}/api/iep/teachers/me/implementation/${learnerId}`, { token: classroomTeacher.token });
    expect(detail.status).toBe(200);
    expect(detail.json.measures.length, "[S12] only the assigned measure is projected").toBe(1);
    expect(detail.json.measures[0].goalId).toBe(goalId);
    expect(JSON.stringify(detail.json), "[S12] no present levels / meeting notes in the classroom projection").not.toContain("presentLevels");

    const otherAck = await http("POST", `${A()}/api/iep/responsibilities/${goalResponsibilityId}/acknowledge`, { token: provider.token, body: {} });
    expect(otherAck.status, "[S12] only the assignee acknowledges").toBe(403);
    const ack = await http("POST", `${A()}/api/iep/responsibilities/${goalResponsibilityId}/acknowledge`, { token: classroomTeacher.token, body: { note: "Received." } });
    expect(ack.status, `[S12] acknowledgment should succeed: ${JSON.stringify(ack.json)}`).toBe(200);
    expect(ack.json.responsibility.state).toBe("acknowledged");
    expect(ack.json.receipt.statement).toBe("This confirms you've received and read these responsibilities. It isn't a signature, consent, or a promise of compliance.");
    const ackAgain = await http("POST", `${A()}/api/iep/responsibilities/${goalResponsibilityId}/acknowledge`, { token: classroomTeacher.token, body: {} });
    expect(ackAgain.status).toBe(200);
    expect(ackAgain.json.idempotent, "[S12] a retried acknowledgment is idempotent").toBe(true);
    expect(ackAgain.json.receipt.acknowledgedAt).toBe(ack.json.receipt.acknowledgedAt);

    // "I can't implement this" notifies the case manager and never pauses the plan.
    const blocker = await http("POST", `${A()}/api/iep/responsibilities/${goalResponsibilityId}/blockers`, {
      token: classroomTeacher.token,
      body: { reasonCode: "scheduling", reason: "Probe window collides with specials.", urgency: "this_week", contextCode: "classroom", temporaryMitigation: "Run the probe during morning work." },
    });
    expect(blocker.status, `[S12] blocker should be recorded: ${JSON.stringify(blocker.json)}`).toBe(201);
    expect(blocker.json.blocker.notifiedCaseManagerId).toBe(caseManager.id);
    const planAfter = await http("GET", `${A()}/api/iep/plans/${planId}`, { token: caseManager.token });
    expect(planAfter.json.lifecycleState, "[S12] a blocker never pauses the active plan").toBe("active");
    const responded = await http("POST", `${A()}/api/iep/blockers/${blocker.json.blocker.id}/respond`, { token: caseManager.token, body: { response: "Moved to 9:10.", resolve: true } });
    expect(responded.status).toBe(200);
    expect(responded.json.blocker.state).toBe("resolved");
  });

  test("S13: service delivery logging incl. provider-cancelled + make-up flag, all over real HTTP", async () => {
    const today = new Date().toISOString().slice(0, 10);
    const scheduled = today + "T08:00:00Z";
    const makeupTime = today + "T09:00:00Z";

    // Provider-cancelled ⇒ makeupRequired must be forced true SERVER-SIDE —
    // deliberately sent `false` here to prove the contract rule is enforced
    // by iep-svc, never trusted from the caller.
    const cancelledRes = await http("POST", `${A()}/api/iep/service-deliveries`, {
      token: provider.token,
      body: {
        servicePrescriptionId,
        scheduledFor: scheduled,
        outcome: "missed_provider_cancelled",
        deliveredMinutes: 0,
        learnerAttended: false,
        providerAttended: false,
        cancellationReason: "Provider was out sick.",
        makeupRequired: false,
        sourceEventId: `e2e-delivery-${Date.now()}-cancelled`,
      },
    });
    expect(cancelledRes.status, `[S13] logging the provider-cancelled session should succeed: ${JSON.stringify(cancelledRes.json)}`).toBe(201);
    expect(cancelledRes.json.makeupRequired, "[S13] provider-cancelled must force makeupRequired=true server-side regardless of client input").toBe(true);
    const cancelledId = cancelledRes.json.id;

    const outstanding = await http("GET", `${A()}/api/iep/providers/me/services`, { token: provider.token });
    expect(outstanding.status).toBe(200);
    expect(outstanding.json.makeupLedger.map((s: { id: string }) => s.id)).toContain(cancelledId);

    const makeupRes = await http("POST", `${A()}/api/iep/service-deliveries`, {
      token: provider.token,
      body: {
        servicePrescriptionId,
        scheduledFor: makeupTime,
        outcome: "delivered",
        deliveredMinutes: 45,
        learnerAttended: true,
        providerAttended: true,
        makeupOfDeliveryId: cancelledId,
        sourceEventId: `e2e-delivery-${Date.now()}-makeup`,
      },
    });
    expect(makeupRes.status, `[S13] logging the make-up session should succeed: ${JSON.stringify(makeupRes.json)}`).toBe(201);
    const makeupId = makeupRes.json.id;

    // Idempotent replay: the SAME sourceEventId returns the SAME row, not a duplicate.
    const replay = await http("POST", `${A()}/api/iep/service-deliveries`, {
      token: provider.token,
      body: {
        servicePrescriptionId,
        scheduledFor: scheduled,
        outcome: "missed_provider_cancelled",
        deliveredMinutes: 0,
        learnerAttended: false,
        providerAttended: false,
        cancellationReason: "Provider was out sick.",
        sourceEventId: cancelledRes.json.sourceEventId,
      },
    });
    expect(replay.status, "[S13] a replayed sourceEventId must not error").toBe(200);
    expect(replay.json.id, "[S13] the replay must return the SAME delivery id, not a duplicate").toBe(cancelledId);

    const res = await http("GET", `${A()}/api/iep/providers/me/services`, { token: provider.token });
    expect(res.status, "[S13] provider service read model should succeed").toBe(200);
    expect(res.json.prescriptions.some((p: any) => p.id === servicePrescriptionId), "[S13] the activated provider prescription must be visible").toBe(true);
    const sessionIds = res.json.sessions.map((s: any) => s.id);
    expect(sessionIds, "[S13] the provider-cancelled session must appear in the week's sessions").toContain(cancelledId);
    expect(sessionIds, "[S13] the make-up session must appear in the week's sessions").toContain(makeupId);
    const ledgerIds = res.json.makeupLedger.map((s: any) => s.id);
    expect(ledgerIds, "[S13] the completed make-up must clear the obligation").not.toContain(cancelledId);

    // Staff-scoped learner ledger (the new GET route) must show both rows too.
    const learnerLedger = await http("GET", `${A()}/api/iep/learners/${learnerId}/service-deliveries`, { token: caseManager.token });
    expect(learnerLedger.status, "[S13] the staff-scoped learner service-delivery ledger should succeed").toBe(200);
    const learnerLedgerIds = learnerLedger.json.map((s: any) => s.id);
    expect(learnerLedgerIds).toEqual(expect.arrayContaining([cancelledId, makeupId]));
    const makeupRow = learnerLedger.json.find((s: any) => s.id === makeupId);
    expect(makeupRow.makeupOfDeliveryId, "[S13] the make-up delivery must point back at the cancelled one").toBe(cancelledId);
  });

  test("S14: observations idempotent replay + progress insufficient_data → a rule status", async () => {
    const sourceEventId = `e2e-obs-${Date.now()}-1`;
    const observedAt = new Date(Date.now() - 20 * 24 * 3600 * 1000).toISOString();
    const body = {
      learnerId,
      goalId,
      sourceKind: "probe" as const,
      instrument: "reading-cbm-probe",
      observerRole: "case_manager",
      setting: "classroom",
      channel: "independent" as const,
      value: { raw: 20 },
      quality: "high" as const,
      observedAt,
      sourceEventId,
    };
    const first = await http("POST", `${A()}/api/iep/observations`, { token: caseManager.token, body });
    expect(first.status, `[S14] first observation POST should succeed: ${JSON.stringify(first.json)}`).toBe(200);
    expect(first.json.linked, "[S14] the observation must link to the goal via explicit goalId").toBe(true);
    const firstObsId = first.json.observations[0].id;

    // Idempotent replay: same sourceEventId twice must yield exactly one row.
    const replay = await http("POST", `${A()}/api/iep/observations`, { token: caseManager.token, body });
    expect(replay.status, "[S14] the idempotent replay POST should also return 200").toBe(200);
    const replayObsId = replay.json.observations[0].id;
    expect(replayObsId, "[S14] the replay must return the SAME observation id, not a duplicate").toBe(firstObsId);

    const rows = await stack.sql<{ n: string }>("SELECT count(*)::text AS n FROM sped_goal_observations WHERE source_event_id = $1", [sourceEventId]);
    expect(rows[0].n, "[S14] exactly one row must exist for the replayed sourceEventId").toBe("1");
    observationIds.push(firstObsId);

    const progress1 = await http("GET", `${A()}/api/iep/goals/${goalId}/progress`, { token: caseManager.token });
    expect(progress1.status, "[S14] progress computation should succeed").toBe(200);
    expect(progress1.json.status, "[S14] with 1 of 3 required observations, progress must be insufficient_data").toBe("insufficient_data");

    // Add two more observations, consistently well below the aim line, to
    // reach the plan's minimumObservations (3) and force a decisive status.
    for (let i = 2; i <= 3; i++) {
      const obsRes = await http("POST", `${A()}/api/iep/observations`, {
        token: caseManager.token,
        body: {
          ...body,
          value: { raw: 20 },
          observedAt: new Date(Date.now() - (20 - i * 5) * 24 * 3600 * 1000).toISOString(),
          sourceEventId: `e2e-obs-${Date.now()}-${i}`,
        },
      });
      expect(obsRes.status, `[S14] observation #${i} POST should succeed`).toBe(200);
      observationIds.push(obsRes.json.observations[0].id);
    }

    const progress2 = await http("GET", `${A()}/api/iep/goals/${goalId}/progress?asOf=${encodeURIComponent(new Date().toISOString())}`, { token: caseManager.token });
    expect(progress2.status, "[S14] the second progress computation should succeed").toBe(200);
    expect(
      progress2.json.status,
      `[S14] with enough observations the engine must reach a decisive rule status, never stay insufficient_data: ${JSON.stringify(progress2.json.decisionTrace)}`,
    ).not.toBe("insufficient_data");
    expect(progress2.json.observationCount, "[S14] all 3 included observations must be counted").toBe(3);
  });

  test("S15: progress report create + release", async () => {
    const created = await http("POST", `${A()}/api/iep/plans/${planId}/progress-reports`, {
      token: caseManager.token,
      body: {
        reportingPeriod: { start: new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString().slice(0, 10), end: new Date().toISOString().slice(0, 10), label: "e2e reporting period" },
        goals: [{ goalId, narrative: "The learner is making measured progress toward the main-idea goal; see linked observations." }],
      },
    });
    expect(created.status, `[S15] createIepProgressReport should succeed: ${JSON.stringify(created.json)}`).toBe(201);
    progressReportId = created.json.id;
    expect(created.json.goals[0].narrativeProvenance, "[S15] wave-1 report narratives are always team-authored, never AI").toBe("team");

    const released = await http("POST", `${A()}/api/iep/progress-reports/${progressReportId}/release`, { token: caseManager.token, body: {} });
    expect(released.status, `[S15] releasing the progress report should succeed: ${JSON.stringify(released.json)}`).toBe(200);
    expect(released.json.releasedAt, "[S15] the released report must carry a releasedAt timestamp").toBeTruthy();

    const family = await http("GET", `${A()}/api/iep/family/progress-reports/${progressReportId}`, { token: guardian.token });
    expect(family.status).toBe(200);
    expect(family.json.contentHash).toBe(released.json.contentHash);
    expect(family.json.delivery.viewedAt).toBeTruthy();
    expect(family.json.services).toContainEqual(expect.objectContaining({
      serviceType: "specialized_reading_instruction", deliveredMinutes: 45, deliveredSessions: 1, missedSessions: 1,
    }));

    const again = await http("POST", `${A()}/api/iep/progress-reports/${progressReportId}/release`, { token: caseManager.token, body: {} });
    expect(again.status, "[S15] releasing an already-released report a second time must be rejected").toBe(409);
  });

  test("S16: recommendation (typed patch) → decision approve → apply saga → new immutable amendment version", async () => {
    const goalBefore = await http("GET", `${A()}/api/iep/goals/${goalId}`, { token: caseManager.token });
    const priorTarget = goalBefore.json.targetStatement;

    const recRes = await http("POST", `${A()}/api/iep/plans/${planId}/recommendations`, {
      token: caseManager.token,
      body: {
        baseVersionId: versionId,
        title: "Raise the main-idea accuracy target to 90%",
        rationale: "Independent probes are consistently at or near the target; raising it keeps the goal ambitious.",
        sufficiency: "Three independent probes considered.",
        materiality: "minor",
        patches: [
          {
            kind: "update_goal_target",
            goalId,
            from: { targetStatement: priorTarget },
            to: { targetStatement: "Main idea identified with 90% accuracy across three consecutive probes." },
          },
        ],
        evidence: [{ evidenceId: observationIds[0], kind: "goal_observation" }],
        impact: "Raises the goal's target only; no service or placement change.",
        idempotencyKey: `e2e-rec-${Date.now()}`,
      },
    });
    expect(recRes.status, `[S16] createIepRecommendation should succeed: ${JSON.stringify(recRes.json)}`).toBe(201);
    recommendationId = recRes.json.id;
    expect(recRes.json.requiredChain.map((c: any) => c.step), "[S16] a minor recommendation requires only staff_approval + parent_notification").toEqual([
      "staff_approval",
      "parent_notification",
    ]);

    // Parent notification: an ISSUED notice linked to this recommendation.
    const notice = await http("POST", `${A()}/api/iep/learners/${learnerId}/notices`, {
      token: caseManager.token,
      body: { noticeType: "meeting_notice", planId, linkedRecommendationId: recommendationId },
    });
    expect(notice.status, `[S16] creating the linked parent-notification notice should succeed: ${JSON.stringify(notice.json)}`).toBe(201);
    const issued = await http("POST", `${A()}/api/iep/notices/${notice.json.id}/issue`, { token: caseManager.token, body: {} });
    expect(issued.status, `[S16] issuing the linked notice should succeed: ${JSON.stringify(issued.json)}`).toBe(200);

    const decision = await http("POST", `${A()}/api/iep/recommendations/${recommendationId}/decision`, {
      token: caseManager.token,
      body: { outcome: "approved", reason: "Team agrees the target should be raised." },
    });
    expect(decision.status, `[S16] the decision route should succeed: ${JSON.stringify(decision.json)}`).toBe(201);
    expect(decision.json.saga, "[S16] an approved, chain-complete minor recommendation must start (and finish) the apply saga inline").toBeTruthy();
    expect(decision.json.saga.state, `[S16] the apply saga must complete: ${JSON.stringify(decision.json.saga)}`).toBe("completed");
    amendmentVersionId = decision.json.saga.resultingVersionId;
    expect(amendmentVersionId, "[S16] the completed saga must report a resulting amendment version id").toBeTruthy();
    expect(amendmentVersionId, "[S16] the amendment must be a NEW version, distinct from the base").not.toBe(versionId);

    const newVersion = await http("GET", `${A()}/api/iep/versions/${amendmentVersionId}`, { token: caseManager.token });
    expect(newVersion.json.state, "[S16] a minor amendment activates immediately (no re-signature wait)").toBe("active");
    expect(newVersion.json.reason, "[S16] the new version's reason must be amendment").toBe("amendment");
    expect(newVersion.json.amendmentOfVersionId, "[S16] the new version must record what it amends").toBe(versionId);

    const oldVersion = await http("GET", `${A()}/api/iep/versions/${versionId}`, { token: caseManager.token });
    expect(oldVersion.json.state, "[S16] the base version must now be superseded").toBe("superseded");

    const newGoals = await http("GET", `${A()}/api/iep/versions/${amendmentVersionId}/goals`, { token: caseManager.token });
    const amendedGoal = newGoals.json[0];
    expect(amendedGoal.targetStatement, "[S16] the amended version's copy of the goal must carry the patched target").toBe(
      "Main idea identified with 90% accuracy across three consecutive probes.",
    );
    expect(amendedGoal.id, "[S16] the amendment copies goals forward under FRESH ids").not.toBe(goalId);
  });

  test("S17: PWN typed build — blocked issuance on missing fields, then complete + countersign + issue", async () => {
    const notice = await http("POST", `${A()}/api/iep/learners/${learnerId}/notices`, {
      token: caseManager.token,
      body: { noticeType: "prior_written_notice", planId, linkedVersionId: amendmentVersionId },
    });
    expect(notice.status, `[S17] creating the PWN-carrier notice should succeed: ${JSON.stringify(notice.json)}`).toBe(201);
    pwnNoticeId = notice.json.id;

    const pwnRes = await http("POST", `${A()}/api/iep/notices/${pwnNoticeId}/pwn`, {
      token: caseManager.token,
      body: {
        actionKind: "proposed",
        actionDescription: "Raise the main-idea accuracy target to 90%.",
        explanation: "Independent probe data supports a more ambitious target.",
        issuingAgency: "E2E School District",
      },
    });
    expect(pwnRes.status, `[S17] creating the (deliberately incomplete) PWN should succeed: ${JSON.stringify(pwnRes.json)}`).toBe(201);
    pwnId = pwnRes.json.id;

    const narrativeBlocked = await http("POST", `${A()}/api/iep/pwn/${pwnId}/narrative`, { token: caseManager.token, body: {} });
    expect(narrativeBlocked.status, "[S17] narrative drafting must be BLOCKED while required fields are missing").toBe(409);
    expect(narrativeBlocked.json.issues, "[S17] the block must NAME the missing fields").toEqual(
      expect.arrayContaining(["pwn-missing:evidenceReliedUpon", "pwn-missing:proceduralSafeguardsStatement", "pwn-missing:assistanceResources", "pwn-missing:optionsConsidered"]),
    );

    const issueBlocked = await http("POST", `${A()}/api/iep/notices/${pwnNoticeId}/issue`, { token: caseManager.token, body: {} });
    expect(issueBlocked.status, "[S17] notice issuance must be BLOCKED while the PWN is incomplete").toBe(409);

    const completed = await http("PATCH", `${A()}/api/iep/pwn/${pwnId}`, {
      token: caseManager.token,
      body: {
        evidenceReliedUpon: [{ evidenceId: observationIds[0], kind: "goal_observation" }],
        proceduralSafeguardsStatement: "You have the right to request an independent evaluation and to file a due process complaint.",
        assistanceResources: ["State Parent Training and Information Center: 1-800-555-0100"],
        optionsConsidered: [{ option: "Keep the current 80% target", rejectedReason: "Data shows the learner has already exceeded it." }],
      },
    });
    expect(completed.status, `[S17] completing the PWN fields should succeed: ${JSON.stringify(completed.json)}`).toBe(200);

    const narrativeOk = await http("POST", `${A()}/api/iep/pwn/${pwnId}/narrative`, { token: caseManager.token, body: {} });
    expect(narrativeOk.status, `[S17] narrative drafting should now succeed: ${JSON.stringify(narrativeOk.json)}`).toBe(200);
    expect(narrativeOk.json.narrativeText, "[S17] the deterministic narrative must be assembled from the typed fields").toContain("E2E School District proposes");

    const selfCountersign = await http("POST", `${A()}/api/iep/pwn/${pwnId}/countersign`, { token: caseManager.token, body: {} });
    expect(selfCountersign.status, "[S17] the author cannot countersign their own PWN").toBe(409);

    // A countersign is a legal review (`notice.issue` authority): the service
    // provider implements services on this plan but holds no notice
    // authority, so their countersign is the stable denial — never a
    // "different human" shortcut (P0-01).
    const providerCountersign = await http("POST", `${A()}/api/iep/pwn/${pwnId}/countersign`, { token: provider.token, body: {} });
    expect(providerCountersign.status, `[S17] a provider without notice authority must be denied: ${JSON.stringify(providerCountersign.json)}`).toBe(403);
    expect(providerCountersign.json.code, "[S17] the denial must be the stable capability code").toBe("IEP_CAPABILITY_REQUIRED");

    // The SPED lead's durable school scope is oversight only — it never
    // unlocks a legal write by role (spec matrix: PWN release = named
    // capability only).
    const leadByRole = await http("POST", `${A()}/api/iep/pwn/${pwnId}/countersign`, { token: spedLead.token, body: {} });
    expect(leadByRole.status, `[S17] a SPED lead with no named capability must be denied: ${JSON.stringify(leadByRole.json)}`).toBe(403);

    // The case manager names the SPED lead as a reviewer on the team with the
    // `canApprove` capability (team.manage) — THAT is what authorizes the
    // second-human countersign, and the receipt records who reviewed.
    const reviewer = await http("POST", `${A()}/api/iep/plans/${planId}/team`, {
      token: caseManager.token,
      body: { personId: spedLead.id, role: "lea_representative", relationshipBasis: "named PWN reviewer (E2E)", canApprove: true, canReview: true },
    });
    expect(reviewer.status, `[S17] rostering the named reviewer should succeed: ${JSON.stringify(reviewer.json)}`).toBe(201);

    const countersigned = await http("POST", `${A()}/api/iep/pwn/${pwnId}/countersign`, { token: spedLead.token, body: {} });
    expect(countersigned.status, `[S17] the named reviewer's countersign should succeed: ${JSON.stringify(countersigned.json)}`).toBe(200);
    expect(countersigned.json.reviewerId, "[S17] the reviewer must be recorded").toBe(spedLead.id);

    const issued = await http("POST", `${A()}/api/iep/notices/${pwnNoticeId}/issue`, { token: caseManager.token, body: {} });
    expect(issued.status, `[S17] notice issuance should now succeed: ${JSON.stringify(issued.json)}`).toBe(200);
    expect(issued.json.deliveryState, "[S17] the notice must now be issued").toBe("issued");
  });

  test("S18: exports (plan JSON + transfer packet) match canonical rows", async () => {
    const planJson = await http("GET", `${A()}/api/iep/plans/${planId}/export/json`, { token: caseManager.token });
    expect(planJson.status, "[S18] plan JSON export should succeed").toBe(200);
    expect(planJson.headers.get("x-export-receipt-id"), "[S18] every export must carry a receipt id").toBeTruthy();
    expect(planJson.json.plan.id, "[S18] the export's plan id must match the canonical plan").toBe(planId);
    expect(planJson.json.goals.length, "[S18] the export must include the real goal row(s)").toBeGreaterThanOrEqual(1);
    expect(planJson.json.versions.length, "[S18] the export must include both the initial and amendment versions").toBeGreaterThanOrEqual(2);
    expect(planJson.json.signatures.some((s: any) => s.id === signatureId), "[S18] the captured signature must appear verbatim in the export").toBe(true);

    const dbGoalCount = await stack.sql<{ n: string }>("SELECT count(*)::text AS n FROM sped_goals WHERE plan_id = $1", [planId]);
    expect(String(planJson.json.goals.length), "[S18] the export's goal count must match the real row count in Postgres").toBe(dbGoalCount[0].n);

    const packet = await http("GET", `${A()}/api/iep/learners/${learnerId}/export/transfer-packet`, { token: caseManager.token });
    expect(packet.status, "[S18] transfer-packet export should succeed").toBe(200);
    expect(packet.json.learnerId, "[S18] the transfer packet must be scoped to the correct learner").toBe(learnerId);
    expect(packet.json.planCount, "[S18] the transfer packet must report every plan the learner has ever had").toBe(1);
    expect(packet.json.plans[0].plan.id, "[S18] the transfer packet's plan bundle must match the canonical plan").toBe(planId);
  });

  test("S19: cross-tenant JWT reading the learner → 403, no content leak", async () => {
    const otherTenantId = await seedTenant(stack, "iep-canonical-other-district");
    const otherSchoolId = await seedSchool(stack, otherTenantId, "iep-canonical-other-school");
    const attacker = await seedUser(stack, otherTenantId, "TEACHER", "E2E Attacker", { schoolId: otherSchoolId });
    const attackerToken = await mintToken(stack, { sub: attacker.id, tenantId: otherTenantId, role: "TEACHER" });

    const res = await http("GET", `${A()}/api/iep/learners/${learnerId}/plans`, { token: attackerToken });
    expect(res.status, "[S19] a cross-tenant caller must be denied").toBe(403);
    expect(Object.keys(res.json), "[S19] the denial body must carry NOTHING beyond a generic error — no plan data, no distinguishing detail").toEqual(["error"]);
    expect(res.json.error, "[S19] the denial must be the generic Forbidden message").toBe("Forbidden");
  });

  test("S19b: same-tenant SPED lead on ANOTHER campus cannot read this school's queues or name its case manager (P0-04)", async () => {
    const otherSchoolId = await seedSchool(stack, tenantId, "iep-canonical-other-campus");
    const otherLead = await seedUser(stack, tenantId, "SPED_LEAD", "E2E Other-Campus Lead", { schoolId: otherSchoolId });
    await seedSchoolAdminAssignment(stack, { tenantId, userId: otherLead.id, schoolId: otherSchoolId, role: "SPED_LEAD" });
    const otherLeadToken = await mintToken(stack, { sub: otherLead.id, tenantId, role: "SPED_LEAD" });
    const queues = await http("GET", `${A()}/api/iep/schools/${schoolId}/sped/queues`, { token: otherLeadToken });
    expect(queues.status, "[S19b] aggregate queue counts are campus-bound too").toBe(403);
    const ownQueues = await http("GET", `${A()}/api/iep/schools/${otherSchoolId}/sped/queues`, { token: otherLeadToken });
    expect(ownQueues.status, "[S19b] the same lead reads their OWN campus").toBe(200);
    const assign = await http("POST", `${A()}/api/iep/learners/${learnerId}/case-manager`, { token: otherLeadToken, body: { personId: provider.id } });
    expect(assign.status, "[S19b] wrong-campus oversight cannot name this learner's case manager").toBe(403);
    expect(assign.json.code).toBe("IEP_CAPABILITY_REQUIRED");
    const districtAdminToken = await mintToken(stack, { sub: (await seedUser(stack, tenantId, "DISTRICT_ADMIN", "E2E District Admin")).id, tenantId, role: "DISTRICT_ADMIN" });
    const districtAssign = await http("POST", `${A()}/api/iep/learners/${learnerId}/case-manager`, { token: districtAdminToken, body: { personId: provider.id } });
    expect(districtAssign.status, "[S19b] a district admin never names a case manager by role").toBe(403);
    const districtQueues = await http("GET", `${A()}/api/iep/schools/${schoolId}/sped/queues`, { token: districtAdminToken });
    expect(districtQueues.status, "[S19b] own-tenant aggregates are readable by the district admin").toBe(200);
  });

  test("S20: unassigned provider on this learner → denied", async () => {
    const unassigned = await seedUser(stack, tenantId, "THERAPIST", "E2E Unassigned Therapist", { schoolId });
    const unassignedToken = await mintToken(stack, { sub: unassigned.id, tenantId, role: "THERAPIST" });

    const res = await http("GET", `${A()}/api/iep/learners/${learnerId}/implementation`, { token: unassignedToken });
    expect(res.status, "[S20] a staff actor with NO team membership and NO service prescription on this learner must be denied").toBe(403);
  });

  test("S21: agent turn with ai-svc DOWN — deterministic_fallback vs honest model_unavailable", async () => {
    const progressSession = await http("POST", `${A()}/api/iep/learners/${learnerId}/agent/sessions`, {
      token: caseManager.token,
      body: { mode: "progress_review", planId },
    });
    expect(progressSession.status, `[S21] opening a progress_review agent session should succeed: ${JSON.stringify(progressSession.json)}`).toBe(201);

    const progressTurn = await http("POST", `${A()}/api/iep/agent/sessions/${progressSession.json.id}/turns`, {
      token: caseManager.token,
      body: { input: "How is the reading goal progressing?", requestKey: `e2e-turn-${Date.now()}`, baseVersionId: amendmentVersionId, mode: "progress_review" },
    });
    expect(progressTurn.status, `[S21] the progress_review turn should succeed: ${JSON.stringify(progressTurn.json)}`).toBe(200);
    expect(progressTurn.json.state, "[S21] with ai-svc unreachable, a deterministic-capable mode must degrade to deterministic_fallback").toBe("deterministic_fallback");
    expect(progressTurn.json.deterministicFallback, "[S21] deterministicFallback must be true").toBe(true);
    expect(progressTurn.json.answer.length, "[S21] the deterministic fallback must still answer from real structured data").toBeGreaterThan(0);

    const draftingSession = await http("POST", `${A()}/api/iep/learners/${learnerId}/agent/sessions`, {
      token: caseManager.token,
      body: { mode: "goal_drafting", planId },
    });
    expect(draftingSession.status, "[S21] opening a goal_drafting agent session should succeed").toBe(201);

    const draftingTurn = await http("POST", `${A()}/api/iep/agent/sessions/${draftingSession.json.id}/turns`, {
      token: caseManager.token,
      body: { input: "Draft a new goal for written expression.", requestKey: `e2e-turn-${Date.now()}-drafting`, baseVersionId: amendmentVersionId, mode: "goal_drafting" },
    });
    expect(draftingTurn.status, `[S21] the goal_drafting turn should succeed: ${JSON.stringify(draftingTurn.json)}`).toBe(200);
    expect(draftingTurn.json.state, "[S21] a mode that REQUIRES generation must refuse HONESTLY as model_unavailable, never fake a draft").toBe("model_unavailable");
    expect(draftingTurn.json.deterministicFallback, "[S21] model_unavailable is not a deterministic answer").toBe(false);
    expect(draftingTurn.json.answer[0].text, "[S21] the refusal text must say nothing here is AI-generated").toContain("nothing here is AI-generated");
  });

  test("S22: dead-letter replay recovery (forced publish failure, bounded attempts, replay)", async () => {
    // This scenario SQL-seeds ONE deliberately isolated, controllable
    // sped_outbox row (a valid uuid correlationId — real HTTP producers,
    // e.g. S17's notice issuance, already exercise the genuine enqueue path
    // elsewhere in this spec) rather than reusing ambient traffic from the
    // rest of the run: the forced-publish-failure/dead-letter/replay
    // assertions below need a target they can break and reset on demand
    // without disturbing any other row already sitting in the outbox
    // (NODE_ENV=test disables the production drain cron for this whole
    // suite — see launcher.ts — so every earlier scenario's real outbox
    // rows are still pending when this one runs). drainSpedOutboxOnce/
    // replayDeadLetteredOutbox are exercised for real either way.
    const targetNoticeId = crypto.randomUUID();
    const seeded = await stack.sql<{ id: string }>(
      `INSERT INTO sped_outbox (tenant_id, event_type, envelope, correlation_id)
       VALUES ($1, 'iep.notice.issued', $2::jsonb, gen_random_uuid()) RETURNING id`,
      [tenantId, JSON.stringify({ envelopeVersion: 1, id: crypto.randomUUID(), type: "iep.notice.issued", source: "iep-svc", occurredAt: new Date().toISOString(), payload: { noticeId: targetNoticeId }, tenantId })],
    );
    expect(seeded.length, "[S22] the seeded outbox row must be inserted").toBe(1);

    // Drain once normally first — proves ordinary delivery works over the
    // REAL in-process bus (the default in this Docker-free sandbox — see
    // realtime/bus.ts) before we deliberately break it.
    const flushed = await stack.drainOutbox({ batchSize: 500 });
    expect(flushed.delivered, "[S22] the seeded row must deliver normally before we break anything").toBeGreaterThan(0);
    expect(flushed.deadLettered, "[S22] nothing should be dead-lettered on a normal drain").toBe(0);
    // Reset it back to pending so we can dead-letter it below.
    await stack.sql(`UPDATE sped_outbox SET published_at = NULL, attempts = 0, next_attempt_at = NULL WHERE id = $1`, [seeded[0].id]);

    // Force a REAL publish failure: subscribe a throwing handler onto the
    // exact subject on the REAL (default, no-Docker) in-process bus, so the
    // next drain's bus.publish() genuinely rejects — the same code path a
    // truly unreachable broker would exercise, without needing Docker/NATS.
    await stack.breakSubject("iep.notice.issued");

    let deadLettered = false;
    for (let attempt = 0; attempt < 6 && !deadLettered; attempt++) {
      await stack.drainOutbox({ maxAttempts: 3, backoffBaseMs: 1 });
      const rows = await stack.sql<{ dead_lettered_at: string | null; attempts: number }>(
        `SELECT dead_lettered_at, attempts FROM sped_outbox WHERE event_type = 'iep.notice.issued' AND envelope->'payload'->>'noticeId' = $1`,
        [targetNoticeId],
      );
      deadLettered = rows.length > 0 && rows[0].dead_lettered_at !== null;
      if (!deadLettered) await new Promise((r) => setTimeout(r, 20));
    }
    expect(deadLettered, "[S22] the row must reach dead_lettered_at after bounded retry attempts").toBe(true);

    await stack.unbreakSubject("iep.notice.issued");

    const replay = await stack.replayDeadLetter({});
    expect(replay.replayed, "[S22] the replay path must clear at least our dead-lettered row").toBeGreaterThan(0);

    const redrain = await stack.drainOutbox({ batchSize: 500 });
    expect(redrain.delivered, "[S22] the replayed row must re-publish successfully once the subscriber is fixed").toBeGreaterThan(0);

    const finalRows = await stack.sql<{ dead_lettered_at: string | null; published_at: string | null }>(
      `SELECT dead_lettered_at, published_at FROM sped_outbox WHERE event_type = 'iep.notice.issued' AND envelope->'payload'->>'noticeId' = $1`,
      [targetNoticeId],
    );
    expect(finalRows[0].dead_lettered_at, "[S22] the row must no longer be dead-lettered").toBeNull();
    expect(finalRows[0].published_at, "[S22] the row must now carry a publishedAt timestamp").toBeTruthy();
  });

  test("S23: migration rollback round-trip on a SCRATCH database (never the suite's live one)", async () => {
    test.setTimeout(180_000);
    const rollbackDbName = `aivo_e2e_iep_rollback_${Date.now()}`;
    await stack.createDatabase(rollbackDbName);

    const base = new URL(stack.databaseUrl);
    base.pathname = `/${rollbackDbName}`;
    const rollbackUrl = base.toString();

    const dbPkg = path.join(repoRoot, "packages/db");
    const runMigrate = () => runCommand("pnpm", ["run", "db:migrate"], { cwd: dbPkg, env: { ...process.env, DATABASE_URL: rollbackUrl } });
    const runDown = () => runCommand("pnpm", ["run", "db:migrate:down", "--", "--steps", "1", "--yes"], { cwd: dbPkg, env: { ...process.env, DATABASE_URL: rollbackUrl } });

    const up1 = await runMigrate();
    expect(up1.status, `[S23] the full forward migration must apply cleanly on the scratch database: ${up1.stdout}\n${up1.stderr}`).toBe(0);

    const before = await stack.sqlRemote<{ n: string }>(rollbackUrl, "SELECT count(*)::text AS n FROM drizzle.__drizzle_migrations");
    expect(Number(before[0].n), "[S23] the scratch database must have every migration applied (through 0219)").toBeGreaterThanOrEqual(220);

    const down = await runDown();
    expect(down.status, `[S23] db:migrate:down --steps 1 must apply the down file cleanly (0219's down file must exist): ${down.stdout}\n${down.stderr}`).toBe(0);

    const afterDown = await stack.sqlRemote<{ n: string }>(rollbackUrl, "SELECT count(*)::text AS n FROM drizzle.__drizzle_migrations");
    expect(Number(afterDown[0].n), "[S23] exactly one migration's bookkeeping row must be removed").toBe(Number(before[0].n) - 1);

    const up2 = await runMigrate();
    expect(up2.status, `[S23] re-applying migrations after rollback must succeed (clean round-trip): ${up2.stdout}\n${up2.stderr}`).toBe(0);

    const afterReapply = await stack.sqlRemote<{ n: string }>(rollbackUrl, "SELECT count(*)::text AS n FROM drizzle.__drizzle_migrations");
    expect(Number(afterReapply[0].n), "[S23] the migration count must return to exactly where it started — clean round-trip, no corruption").toBe(Number(before[0].n));
  });

  test("S24: multi-district cutover rehearsal — dry-run, conflict disposition, apply, parity, human adoption, stale post-parity drift gate, scoped 410 cutover, and emergency kill switch", async () => {
    test.setTimeout(180_000);
    const ID = () => stack.identitySvcUrl;

    // Seed platform operator (flags.manage) + active R7 session + two isolated districts: cutoverTenantA and legacyTenantB
    const platformTenantId = await seedTenant(stack, "iep-cutover-platform-ops");
    const platformOperator = await seedUser(stack, platformTenantId, "PLATFORM_ADMIN", "E2E Platform Operator");
    const [platformSession] = await stack.sql<{ id: string }>(
      `INSERT INTO sessions (user_id, refresh_token, expires_at) VALUES ($1, $2, (now() AT TIME ZONE 'UTC') + interval '2 hours') RETURNING id`,
      [platformOperator.id, `e2e-platform-refresh-${Date.now()}`],
    );
    const platformToken = await mintToken(stack, {
      sub: platformOperator.id,
      tenantId: platformTenantId,
      role: "PLATFORM_ADMIN",
      sid: platformSession.id,
    });

    const tenantA = await seedTenant(stack, "iep-cutover-district-a");
    const schoolA = await seedSchool(stack, tenantA, "iep-cutover-school-a");
    const adminAUser = await seedUser(stack, tenantA, "DISTRICT_ADMIN", "District A Admin");
    const adminAToken = await mintToken(stack, { sub: adminAUser.id, tenantId: tenantA, role: "DISTRICT_ADMIN" });
    const spedLeadA = await seedUser(stack, tenantA, "SPED_LEAD", "District A SPED Lead", { schoolId: schoolA });
    await seedSchoolAdminAssignment(stack, { tenantId: tenantA, userId: spedLeadA.id, schoolId: schoolA, role: "SPED_LEAD" });
    const spedLeadAToken = await mintToken(stack, { sub: spedLeadA.id, tenantId: tenantA, role: "SPED_LEAD" });
    const cmA = await seedUser(stack, tenantA, "TEACHER", "District A Case Manager", { schoolId: schoolA });
    const cmAToken = await mintToken(stack, { sub: cmA.id, tenantId: tenantA, role: "TEACHER" });
    const teacherA = await seedUser(stack, tenantA, "TEACHER", "District A GenEd Teacher", { schoolId: schoolA });
    const providerA = await seedUser(stack, tenantA, "THERAPIST", "District A SLP", { schoolId: schoolA });
    const guardianA = await seedUser(stack, tenantA, "PARENT", "District A Guardian");
    const guardianAToken = await mintToken(stack, { sub: guardianA.id, tenantId: tenantA, role: "PARENT" });
    const learnerA = await seedLearner(stack, tenantA, schoolA, guardianA.id, "District A Active Learner");
    const learnerAClosed = await seedLearner(stack, tenantA, schoolA, guardianA.id, "District A Archived Learner");

    const tenantB = await seedTenant(stack, "iep-legacy-district-b");
    const schoolB = await seedSchool(stack, tenantB, "iep-legacy-school-b");
    const adminBUser = await seedUser(stack, tenantB, "DISTRICT_ADMIN", "District B Admin");
    const adminBToken = await mintToken(stack, { sub: adminBUser.id, tenantId: tenantB, role: "DISTRICT_ADMIN" });
    const guardianB = await seedUser(stack, tenantB, "PARENT", "District B Guardian");
    const learnerB = await seedLearner(stack, tenantB, schoolB, guardianB.id, "District B Legacy Learner");

    // 1. Unready tenant cutover attempt MUST be blocked with 409 iep_cutover_not_ready
    const earlyCutover = await http("PATCH", `${ID()}/api/admin/tenants/${tenantA}/flags/iepCanonicalCutover`, {
      token: platformToken,
      body: { enabled: true },
    });
    expect(earlyCutover.status, `[S24] unready tenant cutover must be blocked: ${JSON.stringify(earlyCutover.json)}`).toBe(409);
    expect(earlyCutover.json.code).toBe("iep_cutover_not_ready");
    expect(earlyCutover.json.blockers).toContain("no_applied_migration_run");

    // Bootstrap case manager on learnerA BEFORE legacy backfill so learnerA already has a canonical plan head -> triggers version_mismatch conflict!
    await seedTeacherGrant(stack, { tenantId: tenantA, learnerId: learnerA, grantedBy: spedLeadA.id, userId: cmA.id, relationship: "district_teacher", schoolId: schoolA });
    await seedTeacherGrant(stack, { tenantId: tenantA, learnerId: learnerA, grantedBy: spedLeadA.id, userId: teacherA.id, relationship: "district_teacher", schoolId: schoolA });
    await seedTeacherGrant(stack, { tenantId: tenantA, learnerId: learnerA, grantedBy: spedLeadA.id, userId: providerA.id, relationship: "district_therapist", schoolId: schoolA });
    const bootstrapRes = await http("POST", `${A()}/api/iep/learners/${learnerA}/case-manager`, {
      token: spedLeadAToken,
      body: { personId: cmA.id },
    });
    expect(bootstrapRes.status, `[S24] case manager bootstrap should succeed: ${JSON.stringify(bootstrapRes.json)}`).toBe(201);
    const headedPlanId: string = bootstrapRes.json.plan.id;

    // Seed legacy IEP store rows (iep_profiles, iep_present_levels, iep_goals, iep_services + orphan goal) on Tenant A
    const [profActive] = await stack.sql<{ id: string }>(
      `INSERT INTO iep_profiles (learner_id, lifecycle_state, source, disability_categories, accommodations, review_date, placement)
       VALUES ($1, 'finalised', 'authored', '["specific_learning_disability"]'::jsonb, '["Extended time"]'::jsonb, '2027-05-01T00:00:00Z', 'general education') RETURNING id`,
      [learnerA],
    );
    const [plActive] = await stack.sql<{ id: string }>(
      `INSERT INTO iep_present_levels (iep_profile_id, area, narrative)
       VALUES ($1, 'reading', 'Reads grade-4 passages with guided vocabulary support.') RETURNING id`,
      [profActive.id],
    );
    await stack.sql(
      `INSERT INTO iep_goals (learner_id, iep_profile_id, goal_text, domain, baseline, target_criteria, current_progress)
       VALUES ($1, $2, 'Identify main idea in nonfiction text with 85% accuracy.', 'reading_comprehension', '45% accuracy', '85% accuracy', 50)`,
      [learnerA, profActive.id],
    );
    await stack.sql(
      `INSERT INTO iep_services (iep_profile_id, service_type, provider_role, minutes_per_week, frequency, location)
       VALUES ($1, 'Speech-language therapy', 'slp', 45, '1x weekly', 'therapy room')`,
      [profActive.id],
    );
    // Orphan goal (triggers missing_reference conflict) + archived historical IEP
    const [orphanGoal] = await stack.sql<{ id: string }>(
      `INSERT INTO iep_goals (learner_id, iep_profile_id, goal_text, domain)
       VALUES ($1, NULL, 'Unlinked legacy draft goal.', 'writing') RETURNING id`,
      [learnerA],
    );
    const [profArchived] = await stack.sql<{ id: string }>(
      `INSERT INTO iep_profiles (learner_id, lifecycle_state, source, disability_categories, review_date, placement)
       VALUES ($1, 'archived', 'authored', '["autism"]'::jsonb, '2025-05-01T00:00:00Z', 'resource support') RETURNING id`,
      [learnerAClosed],
    );
    await stack.sql(
      `INSERT INTO iep_goals (learner_id, iep_profile_id, goal_text, domain, baseline, target_criteria)
       VALUES ($1, $2, 'Archived historical communication goal.', 'communication', '1-word', '3-word')`,
      [learnerAClosed, profArchived.id],
    );

    // 2. Create migration run -> dry-run -> resolve conflicts -> apply -> parity
    const PLATFORM_SOURCE = { kind: "platform_legacy" } as const;
    const runCreated = await http("POST", `${A()}/api/iep/migration/runs`, {
      token: adminAToken,
      body: { sourceSystem: "aivo_platform_legacy_iep" },
    });
    expect(runCreated.status, `[S24] creating migration run should succeed: ${JSON.stringify(runCreated.json)}`).toBe(201);
    const runId: string = runCreated.json.id;

    const dryRun = await http("POST", `${A()}/api/iep/migration/runs/${runId}/dry-run`, {
      token: adminAToken,
      body: { source: PLATFORM_SOURCE },
    });
    expect(dryRun.status, `[S24] dry-run should succeed: ${JSON.stringify(dryRun.json)}`).toBe(200);
    expect(dryRun.json.state).toBe("conflicts_pending");
    const conflicts: Array<{ id: string; kind: string; sourceId: string }> = dryRun.json.createdConflicts;
    expect(conflicts.map((c) => `${c.kind}:${c.sourceId}`).sort()).toEqual(
      [`missing_reference:${orphanGoal.id}`, `version_mismatch:${profActive.id}`].sort(),
    );

    // Resolve both conflicts with explicit human dispositions
    for (const c of conflicts) {
      const resolution = c.kind === "version_mismatch" ? "attach_to_existing_plan" : "skip_source";
      const resolved = await http("POST", `${A()}/api/iep/migration/runs/${runId}/conflicts/${c.id}/resolve`, {
        token: adminAToken,
        body: { resolution, reason: "Reviewed and approved by District A SPED director." },
      });
      expect(resolved.status, `[S24] conflict resolution (${c.kind}) should succeed`).toBe(200);
    }

    const applied = await http("POST", `${A()}/api/iep/migration/runs/${runId}/apply`, {
      token: adminAToken,
      body: { signedByName: "District A Admin", source: PLATFORM_SOURCE },
    });
    expect(applied.status, `[S24] apply should succeed: ${JSON.stringify(applied.json)}`).toBe(200);
    expect(applied.json.receipt.dryRun).toBe(false);
    expect(applied.json.receipt.signedBy).toBe(adminAUser.id);

    const parity1 = await http("POST", `${A()}/api/iep/migration/runs/${runId}/parity`, {
      token: adminAToken,
      body: { source: PLATFORM_SOURCE },
    });
    expect(parity1.status).toBe(200);
    expect(parity1.json).toMatchObject({ clean: true, findingCount: 0, sourceChangedSinceApply: false });
    expect(parity1.json.learners.map((row: { learnerId: string }) => row.learnerId).sort()).toEqual([learnerA, learnerAClosed].sort());
    for (const row of parity1.json.learners) {
      expect(row.expectedRows).toBeGreaterThan(0);
      expect(row.canonicalRows).toBe(row.expectedRows);
      expect(row.driftCount).toBe(0);
    }

    // Before human adoption of the in-force IEP, readiness AND cutover PATCH must block with adoption_required:1
    const preAdoptReadiness = await http("GET", `${A()}/api/iep/migration/cutover-readiness`, { token: adminAToken });
    expect(preAdoptReadiness.json).toMatchObject({ ready: false, blockers: ["adoption_required:1"] });
    const preAdoptPatch = await http("PATCH", `${ID()}/api/admin/tenants/${tenantA}/flags/iepCanonicalCutover`, {
      token: platformToken,
      body: { enabled: true },
    });
    expect(preAdoptPatch.status).toBe(409);
    expect(preAdoptPatch.json.blockers).toContain("adoption_required:1");

    // 3. Human adoption of migrated record -> govern through to active canonical version
    const adopted = await http("POST", `${A()}/api/iep/learners/${learnerA}/draft`, {
      token: cmAToken,
      body: {},
    });
    expect(adopted.status, `[S24] human adoption draft should succeed: ${JSON.stringify(adopted.json)}`).toBe(201);
    expect(adopted.json.adoptedFromVersionId).toBeTruthy();
    const adoptedVersionId: string = adopted.json.version.id;
    const adoptedGoalId: string = adopted.json.content.goals[0].id;
    const adoptedAccomId: string = adopted.json.content.accommodations[0].id;

    const nowMs = Date.now();
    expect(
      (
        await http("POST", `${A()}/api/iep/goals/${adoptedGoalId}/measurement-plans`, {
          token: cmAToken,
          body: {
            instrument: "reading-cbm-probe",
            metricType: "percent_correct",
            unit: "%",
            direction: "increase",
            baseline: { value: 45, asOf: new Date(nowMs - 30 * 86_400_000).toISOString().slice(0, 10) },
            target: { value: 85, by: new Date(nowMs + 180 * 86_400_000).toISOString().slice(0, 10) },
            decisionRule: { kind: "consecutive_vs_aimline", params: { consecutive: 3, tolerance: 0 } },
            cadence: { period: "weekly", perPeriod: 1 },
            responsibleCollector: { personId: cmA.id, role: "case_manager" },
            minimumObservations: 3,
            channels: ["independent"],
            approvedByTeamAt: new Date().toISOString(),
            effectivePeriod: { start: new Date(nowMs - 30 * 86_400_000).toISOString().slice(0, 10) },
          },
        })
      ).status,
    ).toBe(201);
    expect(
      (
        await http("POST", `${A()}/api/iep/versions/${adoptedVersionId}/responsibilities`, {
          token: cmAToken,
          body: {
            personId: teacherA.id,
            staffRole: "general_education_teacher",
            subjectKind: "goal_measure",
            subjectId: adoptedGoalId,
            classContext: "Grade 5 ELA",
            idempotencyKey: `s24-resp-${adoptedGoalId}`,
          },
        })
      ).status,
    ).toBe(201);
    expect(
      (
        await http("POST", `${A()}/api/iep/versions/${adoptedVersionId}/responsibilities`, {
          token: cmAToken,
          body: {
            personId: teacherA.id,
            staffRole: "general_education_teacher",
            subjectKind: "accommodation",
            subjectId: adoptedAccomId,
            classContext: "Grade 5 ELA",
            idempotencyKey: `s24-resp-accom-${adoptedAccomId}`,
          },
        })
      ).status,
    ).toBe(201);
    expect(
      (
        await http("POST", `${A()}/api/iep/versions/${adoptedVersionId}/placements`, {
          token: cmAToken,
          body: {
            placementDescription: "General education classroom with specialized reading and SLP pull-out support.",
            lreStatement: "Learner participates in general education >80% of the school day.",
            nonparticipationExplanation: "Pull-out specialized reading and weekly SLP sessions occur outside general education.",
          },
        })
      ).status,
    ).toBe(201);
    expect(
      (
        await http("POST", `${A()}/api/iep/versions/${adoptedVersionId}/assessment-participation`, {
          token: cmAToken,
          body: { assessmentProgram: "state-ela", participation: "with_accommodations" },
        })
      ).status,
    ).toBe(201);
    expect(
      (
        await http("POST", `${A()}/api/iep/versions/${adoptedVersionId}/service-prescriptions`, {
          token: cmAToken,
          body: {
            serviceType: "specialized_reading_instruction",
            category: "special_education",
            providerRole: "special_education_teacher",
            providerId: cmA.id,
            frequencyCount: 3,
            frequencyPeriod: "weekly",
            sessionMinutes: 45,
            location: "resource_room",
            groupSize: "small_group",
            startDate: new Date().toISOString().slice(0, 10),
            endDate: new Date(nowMs + 300 * 86_400_000).toISOString().slice(0, 10),
          },
        })
      ).status,
    ).toBe(201);
    expect(
      (
        await http("POST", `${A()}/api/iep/versions/${adoptedVersionId}/service-prescriptions`, {
          token: cmAToken,
          body: {
            serviceType: "speech_language_therapy",
            category: "related_service",
            providerRole: "speech_language_pathologist",
            providerId: providerA.id,
            frequencyCount: 1,
            frequencyPeriod: "weekly",
            sessionMinutes: 45,
            location: "therapy_room",
            groupSize: "small_group",
            startDate: new Date().toISOString().slice(0, 10),
            endDate: new Date(nowMs + 300 * 86_400_000).toISOString().slice(0, 10),
          },
        })
      ).status,
    ).toBe(201);

    // Note: bootstrap created plan in evidence_collecting or migration set it to draft — inspect current state first
    const planStateRes = await http("GET", `${A()}/api/iep/plans/${headedPlanId}`, { token: cmAToken });
    let curState: string = planStateRes.json.lifecycleState;
    const transitions =
      curState === "evidence_collecting"
        ? ["draft", "team_review", "approval_pending", "signature_pending", "approved"]
        : ["team_review", "approval_pending", "signature_pending", "approved"];
    for (const nextState of transitions) {
      const tr = await http("POST", `${A()}/api/iep/plans/${headedPlanId}/transition`, {
        token: cmAToken,
        body: { toState: nextState, reason: `s24: ${curState} -> ${nextState}`, expectedFromState: curState },
      });
      expect(tr.status, `[S24] transition ${curState} -> ${nextState} failed: ${JSON.stringify(tr.json)}`).toBe(200);
      curState = nextState;
    }

    const mtg = await http("POST", `${A()}/api/iep/plans/${headedPlanId}/meetings`, {
      token: cmAToken,
      body: { meetingType: "initial_iep", purpose: "Adopt migrated IEP into canonical active plan", timezone: "America/New_York" },
    });
    expect(mtg.status).toBe(201);
    for (const part of [
      { personId: guardianA.id, displayRole: "parent_guardian" },
      { personId: cmA.id, displayRole: "special_education_teacher" },
      { displayRole: "general_education_teacher" },
      { displayRole: "lea_representative" },
    ]) {
      expect(
        (
          await http("POST", `${A()}/api/iep/meetings/${mtg.json.id}/participants`, {
            token: cmAToken,
            body: { ...part, required: true, attendance: "attended" },
          })
        ).status,
      ).toBe(201);
    }
    expect(
      (await http("PATCH", `${A()}/api/iep/meetings/${mtg.json.id}`, { token: cmAToken, body: { status: "held", agreedTime: new Date().toISOString() } })).status,
    ).toBe(200);

    const consentReq = await http("POST", `${A()}/api/iep/learners/${learnerA}/consents`, {
      token: cmAToken,
      body: { kind: "initial_services", consentText: "I consent to special education services.", planId: headedPlanId },
    });
    expect(consentReq.status).toBe(201);
    expect(
      (await http("POST", `${A()}/api/iep/consents/${consentReq.json.id}/decision`, { token: guardianAToken, body: { decision: "granted", decisionMethod: "app" } })).status,
    ).toBe(200);

    const verRead = await http("GET", `${A()}/api/iep/versions/${adoptedVersionId}`, { token: cmAToken });
    const adoptedHash: string = verRead.json.contentHash;
    expect(
      (
        await http("POST", `${A()}/api/iep/versions/${adoptedVersionId}/signatures`, {
          token: guardianAToken,
          body: { signerRole: "parent_guardian", intent: "agreement", consentEstablishing: false, signedText: "Agreed.", signatureKind: "typed", typedName: "District A Guardian", versionHash: adoptedHash },
        })
      ).status,
    ).toBe(201);
    expect(
      (
        await http("POST", `${A()}/api/iep/versions/${adoptedVersionId}/signatures`, {
          token: cmAToken,
          body: { signerRole: "case_manager", intent: "agreement", signedText: "Agreed.", signatureKind: "typed", typedName: "District A Case Manager", versionHash: adoptedHash },
        })
      ).status,
    ).toBe(201);

    const actRes = await http("POST", `${A()}/api/iep/plans/${headedPlanId}/activate`, { token: cmAToken, body: {} });
    expect(actRes.status).toBe(200);
    expect(actRes.json.canActivate, `[S24] adopted plan must activate cleanly: ${JSON.stringify(actRes.json.checks)}`).toBe(true);

    // 4. Fresh readiness is now ready: true!
    const freshReady = await http("GET", `${A()}/api/iep/migration/cutover-readiness`, { token: adminAToken });
    expect(freshReady.json).toMatchObject({ ready: true, blockers: [], cutoverFlagOn: false });

    // 5. Post-parity legacy mutation MUST immediately trip stale_parity_source_changed on BOTH iep-svc and identity-svc
    await stack.sql(`UPDATE iep_present_levels SET updated_at = (now() AT TIME ZONE 'UTC') + interval '15 seconds' WHERE id = $1`, [plActive.id]);
    const staleReady = await http("GET", `${A()}/api/iep/migration/cutover-readiness`, { token: adminAToken });
    expect(staleReady.json.ready).toBe(false);
    expect(staleReady.json.blockers).toContain(`stale_parity_source_changed:${runId}`);

    const stalePatch = await http("PATCH", `${ID()}/api/admin/tenants/${tenantA}/flags/iepCanonicalCutover`, {
      token: platformToken,
      body: { enabled: true },
    });
    expect(stalePatch.status, "[S24] cutover PATCH must reject stale parity with 409").toBe(409);
    expect(stalePatch.json.blockers).toContain(`stale_parity_source_changed:${runId}`);

    // Restore pre-parity timestamp and re-verify fresh readiness -> cut over Tenant A while Tenant B remains on legacy
    await stack.sql(`UPDATE iep_present_levels SET updated_at = (now() AT TIME ZONE 'UTC') - interval '60 seconds' WHERE id = $1`, [plActive.id]);
    const reParity = await http("POST", `${A()}/api/iep/migration/runs/${runId}/parity`, {
      token: adminAToken,
      body: { source: PLATFORM_SOURCE },
    });
    expect(reParity.json.clean).toBe(true);

    const cutoverOk = await http("PATCH", `${ID()}/api/admin/tenants/${tenantA}/flags/iepCanonicalCutover`, {
      token: platformToken,
      body: { enabled: true },
    });
    expect(cutoverOk.status, `[S24] cutover PATCH on ready Tenant A must succeed: ${JSON.stringify(cutoverOk.json)}`).toBe(200);
    expect(cutoverOk.json.cutoverEvidence.appliedRunIds).toContain(runId);

    const postCutoverReadyA = await http("GET", `${A()}/api/iep/migration/cutover-readiness`, { token: adminAToken });
    expect(postCutoverReadyA.json.cutoverFlagOn).toBe(true);
    const postCutoverReadyB = await http("GET", `${A()}/api/iep/migration/cutover-readiness`, { token: adminBToken });
    expect(postCutoverReadyB.json.cutoverFlagOn).toBe(false);

    // 6. Scoped cutover: Tenant A legacy writes return 410; Tenant B legacy writes STILL SUCCEED; Tenant A canonical reads/writes work
    const legacyWriteA = await http("POST", `${ID()}/api/district/iep`, {
      token: adminAToken,
      body: { learnerId: learnerA, startDate: "2026-09-01", reviewDate: "2027-09-01" },
    });
    expect(legacyWriteA.status, "[S24] cut-over Tenant A must retire legacy IEP writes with 410").toBe(410);
    expect(legacyWriteA.json).toMatchObject({
      error: "iep-legacy-write-retired",
      canonical: "POST /api/iep/migration/runs",
    });

    const legacyWriteB = await http("POST", `${ID()}/api/district/iep`, {
      token: adminBToken,
      body: { learnerId: learnerB, startDate: "2026-09-01", reviewDate: "2027-09-01" },
    });
    expect([200, 201], `[S24] non-cut-over Tenant B must continue accepting legacy IEP writes: ${JSON.stringify(legacyWriteB.json)}`).toContain(
      legacyWriteB.status,
    );

    const canonicalPlansA = await http("GET", `${A()}/api/iep/learners/${learnerA}/plans`, { token: cmAToken });
    expect(canonicalPlansA.status).toBe(200);
    expect(canonicalPlansA.json[0].activeVersionId).toBe(adoptedVersionId);

    // 7. Emergency-off kill switch (AIVO_KILL_IEP_CANONICAL_CUTOVER): immediately overrides DB true without losing canonical data
    await stack.setCutoverKillSwitch(true);
    try {
      const readinessDuringKill = await http("GET", `${A()}/api/iep/migration/cutover-readiness`, { token: adminAToken });
      expect(readinessDuringKill.json.cutoverFlagOn, "[S24] kill switch must immediately override DB true to false").toBe(false);

      const emergencyLegacyWriteA = await http("POST", `${ID()}/api/district/iep`, {
        token: adminAToken,
        body: { learnerId: learnerA, startDate: "2026-10-01", reviewDate: "2027-10-01" },
      });
      expect(
        [200, 201],
        `[S24] emergency kill switch must immediately restore legacy write fallback on Tenant A: ${JSON.stringify(emergencyLegacyWriteA.json)}`,
      ).toContain(emergencyLegacyWriteA.status);

      // Canonical plans, active version, goals, and signatures survive intact!
      const exportAfterKill = await http("GET", `${A()}/api/iep/plans/${headedPlanId}/export/json`, { token: cmAToken });
      expect(exportAfterKill.status).toBe(200);
      expect(exportAfterKill.json.plan.activeVersionId).toBe(adoptedVersionId);
      expect(exportAfterKill.json.versions.length).toBeGreaterThanOrEqual(2);
      expect(exportAfterKill.json.signatures.length).toBe(2);
    } finally {
      await stack.setCutoverKillSwitch(false);
    }
  });
});

