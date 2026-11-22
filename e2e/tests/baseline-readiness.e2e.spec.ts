/**
 * Phase 13 — Care-team baseline readiness, REAL services end-to-end
 * (ADR 0014, docs/adr/0014-baseline-readiness-and-ai-content-delivery.md).
 *
 * These scenarios drive the REAL assessment-svc + family-svc +
 * data-governance-svc Fastify apps over real HTTP against a REAL Postgres 16
 * database. No mocked success envelopes anywhere: every readiness projection,
 * gate decision, policy edit, relationship transition and outbox delivery is
 * produced by the production code paths. The stack is booted by
 * utils/baseline-stack/launcher.ts (child tsx process); seeding of canonical
 * entities that have no public creation API in these services (tenants,
 * users, learners, plan assignments) goes through the launcher's SQL sidecar,
 * and everything else — adult submissions, invitations, accept/decline,
 * suspend/revoke, policy PUT/waive, baseline start/respond/finalize — goes
 * through the services' real routes.
 *
 * Run with:  npm run test:baseline-readiness   (from e2e/; see README).
 *
 * Scenario coverage (task-list numbering) is inlined test-by-test below.
 * Scenarios 7/19/20/21 (web/mobile client truth) and 29–33/35–41 (LLM item +
 * lesson serving) are covered by the app/service suites — see the delegated
 * coverage note at the bottom of this file.
 */
import { test, expect } from "@playwright/test";
import {
  startBaselineStack,
  seedTenant,
  seedUser,
  seedLearner,
  seedPremiumPlan,
  type BaselineStack,
  type SeededUser,
} from "../utils/baseline-stack/client";

const STACK_ENABLED = process.env.E2E_BASELINE_STACK === "1";

let stack: BaselineStack;

// ─────────────────────────────────────────────────────────────────────────────
// HTTP + domain helpers (real HTTP only — no service internals)
// ─────────────────────────────────────────────────────────────────────────────

interface HttpResult {
  status: number;
  json: any;
}

async function http(
  method: string,
  url: string,
  opts: { token?: string; serviceToken?: string; body?: unknown } = {},
): Promise<HttpResult> {
  const res = await fetch(url, {
    method,
    headers: {
      // Only declare a JSON body when one is sent — Fastify (correctly)
      // rejects content-type: application/json with an empty body as 400.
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
    /* empty/non-JSON body */
  }
  return { status: res.status, json };
}

const A = () => stack.assessmentUrl;
const F = () => stack.familyUrl;

async function readiness(learnerId: string, token: string): Promise<any> {
  const res = await http("GET", `${A()}/api/assessments/baseline/${learnerId}/readiness`, {
    token,
  });
  expect(res.status, JSON.stringify(res.json)).toBe(200);
  return res.json;
}

async function putRequirements(
  learnerId: string,
  token: string,
  requirements: unknown[],
  extra: Record<string, unknown> = {},
): Promise<any> {
  const res = await http("PUT", `${A()}/api/assessments/baseline/${learnerId}/requirements`, {
    token,
    body: { requirements, ...extra },
  });
  expect(res.status, JSON.stringify(res.json)).toBe(200);
  return res.json;
}

async function submitParentAssessment(
  learnerId: string,
  token: string,
  overrides: Record<string, unknown> = {},
): Promise<any> {
  const res = await http("POST", `${A()}/api/assessments/parent`, {
    token,
    body: {
      learnerId,
      communicationMode: "verbal",
      deviceInteraction: "independent",
      responseMethod: "touch_select",
      ...overrides,
    },
  });
  expect(res.status, JSON.stringify(res.json)).toBe(200);
  expect(res.json.assessment?.id).toBeTruthy();
  return res.json.assessment;
}

/** Invite by email through family-svc; an existing user auto-accepts. */
async function inviteTeamMember(
  learnerId: string,
  parentToken: string,
  role: "teachers" | "therapists" | "caregivers",
  email: string,
  extra: Record<string, unknown> = {},
): Promise<any> {
  const res = await http("POST", `${F()}/api/learners/${learnerId}/team/${role}/invite`, {
    token: parentToken,
    body: { email, ...extra },
  });
  expect([200, 201], JSON.stringify(res.json)).toContain(res.status);
  return res.json;
}

/** Family setup with either a consumer plan or a provisioned enterprise contract. */
async function newFamily(
  gradeLevel = "3",
  opts: { withConsent?: boolean; multiMemberTeam?: boolean } = {},
): Promise<{
  tenantId: string;
  parent: SeededUser;
  parentToken: string;
  learnerId: string;
}> {
  const tenantId = await seedTenant(stack, "baseline-e2e");
  const parent = await seedUser(stack, tenantId, "PARENT", "E2E Parent");
  const learnerId = await seedLearner(stack, tenantId, parent.id, "E2E Learner", gradeLevel);
  await seedPremiumPlan(stack, learnerId, tenantId, parent.id);
  if (opts.multiMemberTeam) {
    const [contract] = await stack.sql<{ id: string }>(
      `INSERT INTO enterprise_contracts
         (tenant_id, organization_name, status, collaboration_limits_provisioned,
          parent_invited_teachers_per_learner, parent_invited_therapists_per_learner)
       VALUES ($1, 'Baseline E2E', 'active', true, 2, 2) RETURNING id`,
      [tenantId],
    );
    await stack.sql(
      `UPDATE learner_plan_assignments
       SET plan_id = 'enterprise', sponsorship_type = 'enterprise', enterprise_contract_id = $1
       WHERE learner_id = $2`,
      [contract.id, learnerId],
    );
  }
  // Guardian consent, exactly like real onboarding records it (the web
  // consent step mirrors to the governance ledger): baseline readiness fails
  // closed without it (BD-1 item 2), so the fixture grants it durably.
  if (opts.withConsent !== false) {
    await stack.sql(
      `INSERT INTO consents (tenant_id, subject_id, subject_type, consent_type, granted, actor_id, actor_role, method)
       VALUES ($1, $2, 'learner', 'child_data_collection', true, $3, 'parent', 'in_app_attestation')`,
      [tenantId, learnerId, parent.id],
    );
  }
  const parentToken = await stack.signJwt({
    sub: parent.id,
    role: "PARENT",
    tenantId,
    email: parent.email,
  });
  return { tenantId, parent, parentToken, learnerId };
}

/** Accepted care-team member: seeded user + auto-accepted family invite. */
async function acceptedMember(
  fam: { tenantId: string; parentToken: string; learnerId: string },
  role: "TEACHER" | "THERAPIST" | "CAREGIVER",
  name: string,
  extra: Record<string, unknown> = {},
): Promise<{ user: SeededUser; relationshipId: string; token: string }> {
  const user = await seedUser(stack, fam.tenantId, role, name);
  const roleSegment =
    role === "TEACHER" ? "teachers" : role === "THERAPIST" ? "therapists" : "caregivers";
  const invite = await inviteTeamMember(fam.learnerId, fam.parentToken, roleSegment, user.email, extra);
  expect(invite.status).toBe("ACCEPTED"); // existing user ⇒ auto-accept
  const token = await stack.signJwt({
    sub: user.id,
    role,
    tenantId: fam.tenantId,
    email: user.email,
  });
  return { user, relationshipId: invite.id, token };
}

async function submitTeacherAssessment(
  learnerId: string,
  teacherToken: string,
  body: Record<string, unknown> = {},
): Promise<any> {
  const res = await http("POST", `${A()}/api/assessments/teacher`, {
    token: teacherToken,
    body: {
      learnerId,
      instrumentVersion: "teacher-v2",
      observations: "Learns best with visual anchors and short blocks.",
      strengths: ["patterns"],
      ...body,
    },
  });
  expect(res.status, JSON.stringify(res.json)).toBe(200);
  return res.json.assessment;
}

/** Drive a started run to the end of its served pool (real /respond loop). */
async function runBaselineToEnd(
  learnerId: string,
  token: string,
): Promise<{ sessionId: string; answered: number; independent: number }> {
  const start = await http("POST", `${A()}/api/baseline/${learnerId}/start`, {
    token,
    body: {},
  });
  expect(start.status, JSON.stringify(start.json)).toBe(200);
  const sessionId = start.json.sessionId as string;
  let item = start.json.item;
  let done = start.json.done as boolean;
  let answered = 0;
  // The session's itemsAnswered counts INDEPENDENT answers only: a supported
  // retest (item.support set) is recorded in the section run but is not an
  // independent item (baseline-discovery-session.ts, independentAdded).
  let independent = 0;
  let guard = 0;
  while (!done && item && guard++ < 300) {
    const r = await http("POST", `${A()}/api/baseline/${learnerId}/respond`, {
      token,
      body: {
        sessionId,
        servedActivityId: item.servedActivityId,
        ...(item.servedItemId ? { servedItemId: item.servedItemId } : {}),
        response: item.choices?.[0]?.id ?? "0",
        responseTimeMs: 900,
        supported: item.support != null,
      },
    });
    expect(r.status, JSON.stringify(r.json)).toBe(200);
    if (item.support == null) independent += 1;
    item = r.json.item;
    done = r.json.done;
    answered += 1;
  }
  expect(answered).toBeGreaterThan(0);
  return { sessionId, answered, independent };
}

function requiredEntry(view: any, evidenceType: string): any {
  const entry = view.required.find((e: any) => e.evidenceType === evidenceType);
  expect(entry, `required ${evidenceType} entry present: ${JSON.stringify(view.required)}`).toBeTruthy();
  return entry;
}

// ─────────────────────────────────────────────────────────────────────────────

test.describe("baseline readiness — real services", () => {
  test.skip(
    !STACK_ENABLED,
    "real-service stack spec — run via `npm run test:baseline-readiness` (playwright.baseline.config.ts)",
  );

  test.beforeAll(async () => {
    test.setTimeout(360_000); // first run migrates the database + imports the bank
    stack = await startBaselineStack();
  });

  test.afterAll(async () => {
    if (stack) await stack.stop();
  });

  // ═══════════════════════════════════════════════════════════════════════
  // Scenarios 1 + 2 — parent canonical submit → ready; no optional
  // contributors → canStart.
  // ═══════════════════════════════════════════════════════════════════════
  test("S1+S2: parent canonical submit flips readiness to ready; with no optional contributors canStart is true", async () => {
    const fam = await newFamily();

    // Before any submission the system-default v1 set blocks on the primary
    // parent requirement (fail closed).
    const before = await readiness(fam.learnerId, fam.parentToken);
    expect(before.readinessVersion).toBe("baseline-readiness-2.0");
    expect(before.requirementSetVersion).toBe(1);
    expect(before.canStart).toBe(false);
    expect(before.canFinalize).toBe(false);
    expect(before.status).toBe("waiting_for_required_inputs");
    expect(before.blockers.map((b: any) => b.code)).toContain("required_assessment_incomplete");
    const parentBefore = requiredEntry(before, "parent_assessment");
    expect(parentBefore.completionStatus).toBe("pending");
    expect(parentBefore.syncStatus).toBe("none");

    // REAL canonical submit through assessment-svc.
    await submitParentAssessment(fam.learnerId, fam.parentToken);

    const after = await readiness(fam.learnerId, fam.parentToken);
    expect(after.canStart).toBe(true);
    expect(after.canFinalize).toBe(true);
    // S2: no optional contributors at all → plain "ready", empty optional.
    expect(after.status).toBe("ready");
    expect(after.optional).toEqual([]);
    expect(after.blockers).toEqual([]);
    const parentAfter = requiredEntry(after, "parent_assessment");
    expect(parentAfter.completionStatus).toBe("completed");
    expect(parentAfter.syncStatus).toBe("canonical_complete");
    expect(parentAfter.assessmentStatus).toBe("completed");
  });

  test("FD-2: an unsure primary-parent access profile stays startable and starts discovery", async () => {
    const fam = await newFamily();

    // The canonical wire shape is pinned by the web builder test:
    // apps/web/src/server/__tests__/assessment-submit-outbox.test.ts, BD-1
    // "I'm not sure" on the access trio maps to explicit "unknown" values.
    // responseMethod is the canonical endpoint field for responseMethod.method.
    const submission = await http("POST", `${A()}/api/assessments/parent`, {
      token: fam.parentToken,
      body: {
        learnerId: fam.learnerId,
        additionalResponses: {
          evidenceContext: {
            "communicationMode.mode": { knowledge: "unsure" },
            "deviceInteraction.mode": { knowledge: "not_observed" },
            "responseMethod.method": { knowledge: "not_applicable" },
          },
          respondentRole: "parent",
          respondentRelationship: "parent",
        },
        clientAssessmentId: `fd2:${fam.learnerId}`,
        sourcePlatform: "web",
        communicationMode: "unknown",
        deviceInteraction: "unknown",
        responseMethod: "unknown",
        diagnoses: [],
        submitterRelationship: "parent",
      },
    });
    expect(submission.status, JSON.stringify(submission.json)).toBe(200);
    expect(submission.json.assessment.id).toBeTruthy();
    const assessment = submission.json.assessment;
    expect(assessment.communicationMode).toBe("unknown");
    expect(assessment.deviceInteraction).toBe("unknown");
    expect(assessment.responseMethod).toBe("unknown");

    const view = await readiness(fam.learnerId, fam.parentToken);
    expect(view.canStart).toBe(true);
    expect(view.blockers).toEqual([]);

    const start = await http("POST", `${A()}/api/baseline/${fam.learnerId}/start`, {
      token: fam.parentToken,
      body: {},
    });
    expect(start.status, JSON.stringify(start.json)).toBe(200);
    expect(start.json.sessionId).toBeTruthy();
  });

  // ═══════════════════════════════════════════════════════════════════════
  // FD-2 + BD-1 item 2 — guardian consent gates readiness and direct start.
  // ═══════════════════════════════════════════════════════════════════════
  test("FD-2: guardian consent blocks and then permits discovery start", async () => {
    const fam = await newFamily("3", { withConsent: false });
    await submitParentAssessment(fam.learnerId, fam.parentToken);

    const blocked = await readiness(fam.learnerId, fam.parentToken);
    expect(blocked.canStart).toBe(false);
    expect(blocked.blockers.map((b: any) => b.code)).toContain("required_guardian_consent");
    expect(blocked.nextActions.map((a: any) => a.action)).toContain("record_consent");

    const blockedStart = await http("POST", `${A()}/api/baseline/${fam.learnerId}/start`, {
      token: fam.parentToken,
      body: {},
    });
    expect(blockedStart.status).toBe(409);
    expect(blockedStart.json.code).toBe("guardian_consent_required");
    expect(blockedStart.json.readiness.canStart).toBe(false);

    // Record the grant through the real data-governance ledger, as the web
    // onboarding consent flow does.
    const consent = await http(
      "POST",
      `${stack.dgovUrl}/api/data-governance/internal/consents`,
      {
        serviceToken: stack.internalToken,
        body: {
          tenantId: fam.tenantId,
          subjectId: fam.learnerId,
          consentTypes: ["child_data_collection"],
          granted: true,
          actorId: fam.parent.id,
          actorRole: "parent",
          source: "e2e-baseline-readiness",
        },
      },
    );
    expect(consent.status, JSON.stringify(consent.json)).toBe(200);

    const ready = await readiness(fam.learnerId, fam.parentToken);
    expect(ready.canStart).toBe(true);
    expect(ready.blockers).toEqual([]);

    const start = await http("POST", `${A()}/api/baseline/${fam.learnerId}/start`, {
      token: fam.parentToken,
      body: {},
    });
    expect(start.status, JSON.stringify(start.json)).toBe(200);
    expect(start.json.sessionId).toBeTruthy();
  });

  test("FD-2: a teacher submission cannot substitute for the primary parent's required assessment", async () => {
    const fam = await newFamily();
    const teacher = await acceptedMember(fam, "TEACHER", "FD-2 Teacher");
    await putRequirements(fam.learnerId, fam.parentToken, [
      { evidenceType: "teacher_assessment", requirementScope: "role_any", required: true },
    ]);

    const beforeTeacher = await readiness(fam.learnerId, fam.parentToken);
    expect(beforeTeacher.canStart).toBe(false);
    expect(requiredEntry(beforeTeacher, "parent_assessment").completionStatus).toBe("pending");
    expect(beforeTeacher.blockers.map((b: any) => b.code)).toContain(
      "required_assessment_incomplete",
    );

    await submitTeacherAssessment(fam.learnerId, teacher.token);

    const parentView = await readiness(fam.learnerId, fam.parentToken);
    expect(parentView.canStart).toBe(false);
    expect(requiredEntry(parentView, "parent_assessment").completionStatus).toBe("pending");
    expect(requiredEntry(parentView, "teacher_assessment").completionStatus).toBe("completed");
    expect(parentView.blockers.map((b: any) => b.code)).toContain(
      "required_assessment_incomplete",
    );

    const teacherView = await readiness(fam.learnerId, teacher.token);
    expect(teacherView.canStart).toBe(false);
    expect(requiredEntry(teacherView, "teacher_assessment").completionStatus).toBe("completed");

    await submitParentAssessment(fam.learnerId, fam.parentToken);
    const ready = await readiness(fam.learnerId, fam.parentToken);
    expect(ready.canStart).toBe(true);
    expect(requiredEntry(ready, "parent_assessment").completionStatus).toBe("completed");
    expect(requiredEntry(ready, "teacher_assessment").completionStatus).toBe("completed");
  });

  test("FD-2: a caregiver's canonical submission does not overwrite the primary parent's learner access profile", async () => {
    const fam = await newFamily();
    await submitParentAssessment(fam.learnerId, fam.parentToken, {
      communicationMode: "verbal",
      deviceInteraction: "independent",
      responseMethod: "touch_select",
    });
    const [parentLearner] = await stack.sql<any>(
      `SELECT functioning_level, communication_mode FROM learners WHERE id = $1`,
      [fam.learnerId],
    );
    expect(parentLearner.functioning_level).toBe("STANDARD");
    expect(parentLearner.communication_mode).toBe("verbal");

    const caregiver = await acceptedMember(fam, "CAREGIVER", "FD-2 Caregiver");
    const submission = await http("POST", `${A()}/api/assessments/parent`, {
      token: caregiver.token,
      body: {
        learnerId: fam.learnerId,
        communicationMode: "aac_device",
        deviceInteraction: "guided",
        responseMethod: "touch_select",
        submitterRelationship: "caregiver",
      },
    });
    expect(submission.status, JSON.stringify(submission.json)).toBe(200);
    expect(submission.json.assessment.submitterRelationship).toBe("caregiver");

    const [afterCaregiver] = await stack.sql<any>(
      `SELECT functioning_level, communication_mode FROM learners WHERE id = $1`,
      [fam.learnerId],
    );
    expect(afterCaregiver.functioning_level).toBe(parentLearner.functioning_level);
    expect(afterCaregiver.communication_mode).toBe(parentLearner.communication_mode);

    const caregiverRows = await stack.sql<any>(
      `SELECT id, communication_mode, submitter_relationship FROM parent_assessments
       WHERE learner_id = $1 AND submitted_by = $2 AND submitter_relationship = 'caregiver'`,
      [fam.learnerId, caregiver.user.id],
    );
    expect(caregiverRows).toHaveLength(1);
    expect(caregiverRows[0].communication_mode).toBe("aac_device");
  });

  // ═══════════════════════════════════════════════════════════════════════
  // Scenarios 3, 4, 5, 6, 22, 8 — optional vs required teacher, the
  // completion ladder (accepted → partial → requirement-grade) and the
  // direct-API start gate.
  // ═══════════════════════════════════════════════════════════════════════
  test("S3/S4/S5/S6/S22/S8: optional teacher never blocks; required teacher gates until a requirement-grade canonical submission", async () => {
    const fam = await newFamily();
    await submitParentAssessment(fam.learnerId, fam.parentToken);
    const teacher = await acceptedMember(fam, "TEACHER", "E2E Teacher");

    // S3 — OPTIONAL stored teacher requirement: still startable.
    const optionalPut = await putRequirements(fam.learnerId, fam.parentToken, [
      {
        evidenceType: "teacher_assessment",
        requirementScope: "member_specific",
        relationshipId: teacher.relationshipId,
        assessorUserId: teacher.user.id,
        required: false,
      },
    ]);
    expect(optionalPut.requirementSet.version).toBe(2);
    expect(optionalPut.readiness.canStart).toBe(true);
    expect(optionalPut.readiness.status).toBe("ready_optional_pending");
    const optionalEntry = optionalPut.readiness.optional.find(
      (e: any) => e.evidenceType === "teacher_assessment",
    );
    expect(optionalEntry?.completionStatus).toBe("pending");
    expect(optionalPut.readiness.blockers).toEqual([]);

    // S4 — flip the same teacher to REQUIRED: blocked.
    const requiredPut = await putRequirements(fam.learnerId, fam.parentToken, [
      {
        evidenceType: "teacher_assessment",
        requirementScope: "member_specific",
        relationshipId: teacher.relationshipId,
        assessorUserId: teacher.user.id,
        required: true,
      },
    ]);
    expect(requiredPut.requirementSet.version).toBe(3);
    let view = requiredPut.readiness;
    expect(view.canStart).toBe(false);
    expect(view.canFinalize).toBe(false);
    expect(view.status).toBe("waiting_for_required_inputs");

    // S5 — accepted-but-not-submitted is an explicit, distinct state.
    const acceptedEntry = requiredEntry(view, "teacher_assessment");
    expect(acceptedEntry.relationshipStatus).toBe("accepted");
    expect(acceptedEntry.assessmentStatus).toBe("accepted");
    expect(acceptedEntry.syncStatus).toBe("none");
    expect(acceptedEntry.blockingReason).toBe("required_assessment_incomplete");

    // S22 — direct baseline-start API answers the typed 409 and creates NO
    // session row (no client in the loop at all).
    const blockedStart = await http("POST", `${A()}/api/baseline/${fam.learnerId}/start`, {
      token: fam.parentToken,
      body: {},
    });
    expect(blockedStart.status).toBe(409);
    expect(blockedStart.json.error).toBe("baseline_prerequisites_incomplete");
    expect(blockedStart.json.code).toBe("baseline_prerequisites_incomplete");
    expect(blockedStart.json.readiness.canStart).toBe(false);
    expect(blockedStart.json.readiness.readinessVersion).toBe("baseline-readiness-2.0");
    const sessions = await stack.sql(
      "SELECT id FROM adaptive_baseline_sessions WHERE learner_id = $1",
      [fam.learnerId],
    );
    expect(sessions).toHaveLength(0);
    const refusalSnaps = await stack.sql(
      `SELECT can_start FROM baseline_readiness_snapshots
       WHERE learner_id = $1 AND trigger = 'baseline_start'`,
      [fam.learnerId],
    );
    expect(refusalSnaps.length).toBeGreaterThanOrEqual(1);
    expect(refusalSnaps.every((s: any) => s.can_start === false)).toBe(true);

    // S6 — a PARTIAL canonical row (no instrument version) is visible as
    // in_progress / canonical_pending but NEVER satisfies the requirement.
    const partialRes = await http("POST", `${A()}/api/assessments/teacher`, {
      token: teacher.token,
      body: { learnerId: fam.learnerId, observations: "Partial note only." },
    });
    expect(partialRes.status, JSON.stringify(partialRes.json)).toBe(200);
    view = await readiness(fam.learnerId, fam.parentToken);
    expect(view.canStart).toBe(false);
    const partialEntry = requiredEntry(view, "teacher_assessment");
    expect(partialEntry.assessmentStatus).toBe("in_progress");
    expect(partialEntry.syncStatus).toBe("canonical_pending");
    expect(partialEntry.completionStatus).toBe("pending");

    // S8 — requirement-grade canonical teacher completion → ready.
    await submitTeacherAssessment(fam.learnerId, teacher.token);
    view = await readiness(fam.learnerId, fam.parentToken);
    expect(view.canStart).toBe(true);
    expect(view.canFinalize).toBe(true);
    const completedEntry = requiredEntry(view, "teacher_assessment");
    expect(completedEntry.completionStatus).toBe("completed");
    expect(completedEntry.syncStatus).toBe("canonical_complete");
    expect(completedEntry.member?.id).toBe(teacher.user.id);
  });

  // ═══════════════════════════════════════════════════════════════════════
  // Scenarios 9 + 10 — teacher declines → needs_parent_decision with
  // replace/waive paths; parent waives the parent-selected requirement.
  // ═══════════════════════════════════════════════════════════════════════
  test("S9/S10: declined invite parks readiness in needs_parent_decision; the parent resolves it by waiving their own requirement", async () => {
    const fam = await newFamily();
    await submitParentAssessment(fam.learnerId, fam.parentToken);

    // Invite an address with NO existing user ⇒ a genuine PENDING invite.
    const invitedEmail = `pending-teacher-${Date.now()}@e2e.test.local`;
    const invite = await inviteTeamMember(fam.learnerId, fam.parentToken, "teachers", invitedEmail);
    expect(invite.status).toBe("PENDING");

    const putRes = await putRequirements(fam.learnerId, fam.parentToken, [
      {
        evidenceType: "teacher_assessment",
        requirementScope: "member_specific",
        relationshipId: invite.id,
        required: true,
      },
    ]);
    const reqId = putRes.requirements.find(
      (r: any) => r.evidenceType === "teacher_assessment",
    ).id as string;
    expect(putRes.readiness.canStart).toBe(false);
    expect(putRes.readiness.blockers.map((b: any) => b.code)).toContain(
      "required_invite_pending",
    );

    // The invited person registers (verified email) and DECLINES via
    // family-svc's real decline route.
    const teacherUser = await seedUser(stack, fam.tenantId, "TEACHER", "Declining Teacher", {
      email: invitedEmail,
      emailVerified: true,
    });
    const teacherToken = await stack.signJwt({
      sub: teacherUser.id,
      role: "TEACHER",
      tenantId: fam.tenantId,
      email: invitedEmail,
    });
    const decline = await http("POST", `${F()}/api/family/collaboration/decline-invite`, {
      token: teacherToken,
      body: { role: "teacher", learnerId: fam.learnerId },
    });
    expect(decline.status, JSON.stringify(decline.json)).toBe(200);

    // The decline rides family-svc's durable outbox to assessment-svc's
    // internal relationship-event route (real HTTP delivery).
    const drain = await stack.drainFamilyOutbox();
    expect(drain.delivered).toBeGreaterThanOrEqual(1);
    expect(drain.deadLettered).toBe(0);

    // S9 — needs_parent_decision with actionable replace/waive paths.
    const view = await readiness(fam.learnerId, fam.parentToken);
    expect(view.canStart).toBe(false);
    expect(view.status).toBe("needs_parent_decision");
    const entry = requiredEntry(view, "teacher_assessment");
    expect(entry.relationshipStatus).toBe("declined");
    expect(entry.assessmentStatus).toBe("declined");
    expect(entry.blockingReason).toBe("required_member_declined");
    expect(entry.waiverAllowed).toBe(true); // the waive path is visible
    expect(view.blockers.map((b: any) => b.code)).toContain("required_member_declined");
    expect(view.nextActions.map((a: any) => a.action)).toContain("resolve_declined_member"); // the replace path is visible
    // The decline recompute was snapshotted server-side (event_recompute).
    const snaps = await stack.sql(
      `SELECT trigger FROM baseline_readiness_snapshots WHERE learner_id = $1`,
      [fam.learnerId],
    );
    expect(snaps.map((s: any) => s.trigger)).toContain("event_recompute");

    // S10 — the parent waives their own (parent-selected) requirement.
    const waive = await http(
      "POST",
      `${A()}/api/assessments/baseline/${fam.learnerId}/requirements/${reqId}/waive`,
      { token: fam.parentToken, body: { reason: "teacher declined; proceeding without" } },
    );
    expect(waive.status, JSON.stringify(waive.json)).toBe(200);
    expect(waive.json.requirement.waived).toBe(true);
    expect(waive.json.readiness.canStart).toBe(true);
    expect(waive.json.readiness.canFinalize).toBe(true);
    const waivedEntry = requiredEntry(waive.json.readiness, "teacher_assessment");
    expect(waivedEntry.completionStatus).toBe("waived");
  });

  // ═══════════════════════════════════════════════════════════════════════
  // Scenario 11 — a parent can NEVER waive a district-mandated requirement.
  // ═══════════════════════════════════════════════════════════════════════
  test("S11: parent waive of a district-mandated requirement is refused with 403", async () => {
    const fam = await newFamily();
    await submitParentAssessment(fam.learnerId, fam.parentToken);

    // District authority over one learner's requirements follows enrollment:
    // the learner must attend a campus of the district's tenant. Sharing a
    // tenant is not enough (brief 02 section 2), so the fixture enrolls them.
    const [campus] = await stack.sql<{ id: string }>(
      `INSERT INTO schools (tenant_id, name) VALUES ($1, 'E2E Campus') RETURNING id`,
      [fam.tenantId],
    );
    await stack.sql(`UPDATE learners SET school_id = $1 WHERE id = $2`, [
      campus.id,
      fam.learnerId,
    ]);

    const districtAdmin = await seedUser(stack, fam.tenantId, "DISTRICT_ADMIN", "E2E District");
    const districtToken = await stack.signJwt({
      sub: districtAdmin.id,
      role: "DISTRICT_ADMIN",
      tenantId: fam.tenantId,
      email: districtAdmin.email,
    });

    // District mandates a teacher assessment (role_any).
    const districtPut = await putRequirements(fam.learnerId, districtToken, [
      { evidenceType: "teacher_assessment", requirementScope: "role_any", required: true },
    ]);
    const districtReq = districtPut.requirements.find(
      (r: any) => r.evidenceType === "teacher_assessment",
    );
    expect(districtReq.source).toBe("district");
    expect(districtPut.readiness.canStart).toBe(false);

    // Parent tries to waive the district row → 403, and readiness stays
    // blocked (the org mandate is structural, not a UI convention).
    const waive = await http(
      "POST",
      `${A()}/api/assessments/baseline/${fam.learnerId}/requirements/${districtReq.id}/waive`,
      { token: fam.parentToken, body: { reason: "not needed" } },
    );
    expect(waive.status).toBe(403);
    expect(waive.json.error).toBe("waiver_not_allowed_for_source");
    const view = await readiness(fam.learnerId, fam.parentToken);
    expect(view.canStart).toBe(false);
  });

  // ═══════════════════════════════════════════════════════════════════════
  // Scenarios 13 + 14 — role_any vs member_specific anchoring.
  // ═══════════════════════════════════════════════════════════════════════
  test("S13: a role_any teacher requirement is satisfied by ANY accepted teacher's requirement-grade submission", async () => {
    const fam = await newFamily("3", { multiMemberTeam: true });
    await submitParentAssessment(fam.learnerId, fam.parentToken);
    await acceptedMember(fam, "TEACHER", "RoleAny Teacher One");
    const teacher2 = await acceptedMember(fam, "TEACHER", "RoleAny Teacher Two");

    const putRes = await putRequirements(fam.learnerId, fam.parentToken, [
      { evidenceType: "teacher_assessment", requirementScope: "role_any", required: true },
    ]);
    expect(putRes.readiness.canStart).toBe(false);

    // The SECOND teacher submits — role_any accepts any qualifying member.
    await submitTeacherAssessment(fam.learnerId, teacher2.token);
    const view = await readiness(fam.learnerId, fam.parentToken);
    expect(view.canStart).toBe(true);
    const entry = requiredEntry(view, "teacher_assessment");
    expect(entry.scope).toBe("role_any");
    expect(entry.completionStatus).toBe("completed");
  });

  test("S14: a member_specific teacher requirement is NOT satisfied by a different accepted teacher", async () => {
    const fam = await newFamily("3", { multiMemberTeam: true });
    await submitParentAssessment(fam.learnerId, fam.parentToken);
    const anchored = await acceptedMember(fam, "TEACHER", "Anchored Teacher");
    const other = await acceptedMember(fam, "TEACHER", "Other Teacher");

    await putRequirements(fam.learnerId, fam.parentToken, [
      {
        evidenceType: "teacher_assessment",
        requirementScope: "member_specific",
        relationshipId: anchored.relationshipId,
        assessorUserId: anchored.user.id,
        required: true,
      },
    ]);

    // The OTHER teacher submits a full requirement-grade assessment.
    await submitTeacherAssessment(fam.learnerId, other.token);
    let view = await readiness(fam.learnerId, fam.parentToken);
    expect(view.canStart).toBe(false);
    const entry = requiredEntry(view, "teacher_assessment");
    expect(entry.completionStatus).toBe("pending");
    expect(entry.assessmentStatus).toBe("accepted"); // the anchored member has not submitted
    // …while the other teacher's work is visible as tracked-optional.
    const derived = view.optional.find((e: any) => e.member?.id === other.user.id);
    expect(derived?.completionStatus).toBe("completed");

    // Only the ANCHORED member's submission satisfies it.
    await submitTeacherAssessment(fam.learnerId, anchored.token);
    view = await readiness(fam.learnerId, fam.parentToken);
    expect(view.canStart).toBe(true);
    expect(requiredEntry(view, "teacher_assessment").member?.id).toBe(anchored.user.id);
  });

  // ═══════════════════════════════════════════════════════════════════════
  // Scenario 15 — discipline_any(speech) is not satisfied by an OT.
  // ═══════════════════════════════════════════════════════════════════════
  test("S15: a speech-discipline therapist requirement is not satisfied by an occupational therapist", async () => {
    const fam = await newFamily("3", { multiMemberTeam: true });
    await submitParentAssessment(fam.learnerId, fam.parentToken);
    const ot = await acceptedMember(fam, "THERAPIST", "E2E OT", { specialty: "occupational" });
    const slp = await acceptedMember(fam, "THERAPIST", "E2E SLP", { specialty: "speech" });

    await putRequirements(fam.learnerId, fam.parentToken, [
      {
        evidenceType: "therapist_assessment",
        requirementScope: "discipline_any",
        discipline: "speech",
        required: true,
      },
    ]);

    // OT submits (requirement-grade, wrong discipline) → still blocked.
    const otRes = await http("POST", `${A()}/api/assessments/therapist`, {
      token: ot.token,
      body: {
        learnerId: fam.learnerId,
        therapyDiscipline: "occupational",
        instrumentVersion: "therapist-v2",
        observations: "Fine-motor observations.",
      },
    });
    expect(otRes.status, JSON.stringify(otRes.json)).toBe(200);
    let view = await readiness(fam.learnerId, fam.parentToken);
    expect(view.canStart).toBe(false);
    expect(requiredEntry(view, "therapist_assessment").completionStatus).toBe("pending");

    // The speech therapist satisfies it.
    const slpRes = await http("POST", `${A()}/api/assessments/therapist`, {
      token: slp.token,
      body: {
        learnerId: fam.learnerId,
        therapyDiscipline: "speech",
        instrumentVersion: "therapist-v2",
        observations: "Expressive language observations.",
      },
    });
    expect(slpRes.status, JSON.stringify(slpRes.json)).toBe(200);
    view = await readiness(fam.learnerId, fam.parentToken);
    expect(view.canStart).toBe(true);
    expect(requiredEntry(view, "therapist_assessment").completionStatus).toBe("completed");
  });

  // ═══════════════════════════════════════════════════════════════════════
  // Scenarios 17 + 18 — caregiver observation vs structured assessment.
  // ═══════════════════════════════════════════════════════════════════════
  test("S17/S18: a caregiver observation never satisfies the caregiver requirement; the structured caregiver assessment does", async () => {
    const fam = await newFamily();
    await submitParentAssessment(fam.learnerId, fam.parentToken);
    const caregiver = await acceptedMember(fam, "CAREGIVER", "E2E Caregiver");

    await putRequirements(fam.learnerId, fam.parentToken, [
      {
        evidenceType: "caregiver_assessment",
        requirementScope: "member_specific",
        relationshipId: caregiver.relationshipId,
        assessorUserId: caregiver.user.id,
        required: true,
      },
    ]);

    // S17 — the caregiver logs a direct observation (real family-svc route).
    const obs = await http("POST", `${F()}/api/family/observations`, {
      token: caregiver.token,
      body: { learnerId: fam.learnerId, notes: "Focused well after breakfast.", category: "Attention" },
    });
    expect([200, 201], JSON.stringify(obs.json)).toContain(obs.status);
    let view = await readiness(fam.learnerId, fam.parentToken);
    expect(view.canStart).toBe(false);
    const pendingEntry = requiredEntry(view, "caregiver_assessment");
    expect(pendingEntry.completionStatus).toBe("pending");
    expect(pendingEntry.syncStatus).toBe("none"); // an observation is not even a partial instrument

    // S18 — the caregiver submits the STRUCTURED instrument (canonical
    // parent_assessments row attributed submitterRelationship=caregiver).
    const structured = await http("POST", `${A()}/api/assessments/parent`, {
      token: caregiver.token,
      body: {
        learnerId: fam.learnerId,
        communicationMode: "verbal",
        deviceInteraction: "guided",
        responseMethod: "touch_select",
        submitterRelationship: "caregiver",
      },
    });
    expect(structured.status, JSON.stringify(structured.json)).toBe(200);
    expect(structured.json.assessment.submitterRelationship).toBe("caregiver");
    expect(structured.json.assessment.verifiedEducationDecisionAuthority).toBe(false);

    view = await readiness(fam.learnerId, fam.parentToken);
    expect(view.canStart).toBe(true);
    const doneEntry = requiredEntry(view, "caregiver_assessment");
    expect(doneEntry.completionStatus).toBe("completed");
    expect(doneEntry.member?.id).toBe(caregiver.user.id);
    // The caregiver row must NOT have leaked into the parent requirement:
    // the parent entry is satisfied by the parent's own submission.
    const parentEntry = requiredEntry(view, "parent_assessment");
    expect(parentEntry.member?.id).toBe(fam.parent.id);
  });

  // ═══════════════════════════════════════════════════════════════════════
  // Scenarios 23, 25, 26 (+27/28 contract) — start pins the policy; mid-run
  // revocation parks finalization; resolution finalizes with the stamped
  // clone job.
  // ═══════════════════════════════════════════════════════════════════════
  test("S23/S25/S26: start pins policy+snapshot; mid-run revocation parks finalize (answers preserved); waive resolves and stamps the clone job", async () => {
    const fam = await newFamily();
    await submitParentAssessment(fam.learnerId, fam.parentToken);
    const teacher = await acceptedMember(fam, "TEACHER", "Pinned Teacher");
    const putRes = await putRequirements(fam.learnerId, fam.parentToken, [
      {
        evidenceType: "teacher_assessment",
        requirementScope: "member_specific",
        relationshipId: teacher.relationshipId,
        assessorUserId: teacher.user.id,
        required: true,
      },
    ]);
    const pinnedSetId = putRes.requirementSet.id as string;
    const pinnedPolicyHash = putRes.requirementSet.policyHash as string;
    const teacherReqId = putRes.requirements.find(
      (r: any) => r.evidenceType === "teacher_assessment",
    ).id as string;
    await submitTeacherAssessment(fam.learnerId, teacher.token);

    // S23 — the allowed start pins set id/version/hash + the ALLOW snapshot.
    const { sessionId, answered, independent } = await runBaselineToEnd(fam.learnerId, fam.parentToken);
    const [session] = await stack.sql<any>(
      `SELECT requirement_set_id, requirement_set_version, policy_hash, readiness_snapshot_id
       FROM adaptive_baseline_sessions WHERE id = $1`,
      [sessionId],
    );
    expect(session.requirement_set_id).toBe(pinnedSetId);
    expect(session.requirement_set_version).toBe(2);
    expect(session.policy_hash).toBe(pinnedPolicyHash);
    expect(session.readiness_snapshot_id).toBeTruthy();
    const [startSnap] = await stack.sql<any>(
      `SELECT trigger, can_start, baseline_session_id FROM baseline_readiness_snapshots WHERE id = $1`,
      [session.readiness_snapshot_id],
    );
    expect(startSnap.trigger).toBe("baseline_start");
    expect(startSnap.can_start).toBe(true);
    expect(startSnap.baseline_session_id).toBe(sessionId);

    // S25 — mid-run the parent REVOKES the required teacher through
    // family-svc; the durable outbox delivers the event to assessment-svc.
    const revoke = await http(
      "DELETE",
      `${F()}/api/learners/${fam.learnerId}/team/members/${teacher.relationshipId}`,
      { token: fam.parentToken },
    );
    expect(revoke.status, JSON.stringify(revoke.json)).toBe(200);
    const drain = await stack.drainFamilyOutbox();
    expect(drain.delivered).toBeGreaterThanOrEqual(1);
    expect(drain.deadLettered).toBe(0);

    const finalizeBlocked = await http("POST", `${A()}/api/baseline/${fam.learnerId}/finalize`, {
      token: fam.parentToken,
      body: { sessionId },
    });
    expect(finalizeBlocked.status).toBe(409);
    expect(finalizeBlocked.json.error).toBe("baseline_prerequisites_incomplete");
    expect(finalizeBlocked.json.state).toBe("pending_resolution");
    expect(finalizeBlocked.json.readiness.canFinalize).toBe(false);
    expect(finalizeBlocked.json.readiness.blockers.map((b: any) => b.code)).toContain(
      "required_relationship_revoked",
    );

    // Nothing committed; every learner answer preserved; run resumable.
    const [parked] = await stack.sql<any>(
      `SELECT finalized_at, state FROM adaptive_baseline_sessions WHERE id = $1`,
      [sessionId],
    );
    expect(parked.finalized_at).toBeNull();
    // Every independent answer is preserved in the parked session (supported
    // retests are kept in the section runs but are not counted as items).
    expect(Number(parked.state?.itemsAnswered ?? 0)).toBe(independent);
    expect(answered).toBeGreaterThanOrEqual(independent);
    expect(
      await stack.sql(`SELECT id FROM learner_profiles WHERE learner_id = $1`, [fam.learnerId]),
    ).toHaveLength(0);
    expect(
      await stack.sql(`SELECT id FROM brain_clone_jobs WHERE learner_id = $1`, [fam.learnerId]),
    ).toHaveLength(0);

    // S26 — the parent waives the broken requirement; finalize commits and
    // the queued clone job carries the readiness pin (ADR 0014 Decision 7).
    const waive = await http(
      "POST",
      `${A()}/api/assessments/baseline/${fam.learnerId}/requirements/${teacherReqId}/waive`,
      { token: fam.parentToken, body: { reason: "teacher left the school" } },
    );
    expect(waive.status, JSON.stringify(waive.json)).toBe(200);
    expect(waive.json.readiness.canFinalize).toBe(true);

    const finalize = await http("POST", `${A()}/api/baseline/${fam.learnerId}/finalize`, {
      token: fam.parentToken,
      body: { sessionId },
    });
    expect(finalize.status, JSON.stringify(finalize.json)).toBe(200);
    expect(finalize.json.thetaPlacement).not.toBeUndefined();

    const allowSnaps = await stack.sql<any>(
      `SELECT snapshot_hash, policy_hash FROM baseline_readiness_snapshots
       WHERE learner_id = $1 AND baseline_session_id = $2
         AND trigger = 'baseline_finalize' AND can_finalize = true`,
      [fam.learnerId, sessionId],
    );
    expect(allowSnaps).toHaveLength(1);
    expect(allowSnaps[0].policy_hash).toBe(pinnedPolicyHash);

    const jobs = await stack.sql<any>(
      `SELECT status, policy_version, source_snapshot_hash FROM brain_clone_jobs WHERE learner_id = $1`,
      [fam.learnerId],
    );
    expect(jobs).toHaveLength(1);
    expect(jobs[0].status).toBe("queued");
    expect(jobs[0].policy_version).toBe(pinnedPolicyHash);
    expect(jobs[0].source_snapshot_hash).toBe(allowSnaps[0].snapshot_hash);

    // Evidence links: written for the satisfied parent requirement; a waived
    // requirement is waived, not satisfied — no teacher link.
    const links = await stack.sql<any>(
      `SELECT r.evidence_type, l.canonical_source_type, l.validated_at, l.content_hash
       FROM baseline_requirement_evidence_links l
       JOIN baseline_requirements r ON r.id = l.requirement_id
       WHERE r.learner_id = $1 AND l.invalidated_at IS NULL`,
      [fam.learnerId],
    );
    const parentLink = links.find((l: any) => l.evidence_type === "parent_assessment");
    expect(parentLink).toBeTruthy();
    expect(parentLink.canonical_source_type).toBe("parent_assessments");
    expect(parentLink.content_hash).toMatch(/^sha256:[0-9a-f]{64}$/);
    expect(links.some((l: any) => l.evidence_type === "teacher_assessment")).toBe(false);

    // Idempotent replay of finalize.
    const replay = await http("POST", `${A()}/api/baseline/${fam.learnerId}/finalize`, {
      token: fam.parentToken,
      body: { sessionId },
    });
    expect(replay.status).toBe(200);
    expect(replay.json.alreadyFinalized).toBe(true);
  });

  // ═══════════════════════════════════════════════════════════════════════
  // Scenarios 27 + 28 — brain-svc readiness recheck, CONTRACT level.
  // brain-svc is Python and not booted here; what assessment-svc OWES it is
  // pinned instead: every readiness-relevant event rides the durable outbox
  // addressed to brain-svc's internal recheck route, and the queued clone
  // job carries the policy/snapshot pin the worker rechecks against.
  // Brain-side park/recheck behaviour is covered by
  // services/brain-svc/tests/test_clone_worker_readiness.py (pytest).
  // ═══════════════════════════════════════════════════════════════════════
  test("S27/S28 (contract): readiness events are durably addressed to brain-svc's recheck route and the clone job carries the pin", async () => {
    const fam = await newFamily();
    await submitParentAssessment(fam.learnerId, fam.parentToken);
    const { sessionId } = await runBaselineToEnd(fam.learnerId, fam.parentToken);
    const finalize = await http("POST", `${A()}/api/baseline/${fam.learnerId}/finalize`, {
      token: fam.parentToken,
      body: { sessionId },
    });
    expect(finalize.status, JSON.stringify(finalize.json)).toBe(200);

    // Readiness-relevant events only — the outbox also carries unrelated
    // mirrors (e.g. the jetstream item source_served audience), which are
    // not part of the brain-svc recheck contract.
    const READINESS_EVENTS = [
      "assessment.canonical_completed",
      "baseline.readiness_changed",
      "baseline.started",
      "baseline.finalized",
    ];
    const all = await stack.sql<any>(
      `SELECT event_type, audience, target_path, payload, status
       FROM adaptive_event_outbox WHERE learner_id = $1 AND source_service = 'assessment-svc'`,
      [fam.learnerId],
    );
    const readinessRows = all.filter((r: any) => READINESS_EVENTS.includes(r.event_type));
    // Three audiences (ADR 0014, design doc 11, IEP-01): every readiness
    // event reaches brain-svc's recheck route; parent-notifiable events
    // (readiness_changed / canonical_completed) are ALSO addressed to
    // comms-svc, and canonical completions feed the IEP evidence loop.
    const brainRows = readinessRows.filter((r: any) => r.audience === "brain-svc");
    const commsRows = readinessRows.filter((r: any) => r.audience === "comms-svc");
    const iepRows = readinessRows.filter((r: any) => r.audience === "iep-svc");
    expect(readinessRows.length).toBe(brainRows.length + commsRows.length + iepRows.length);
    const brainTypes = brainRows.map((r: any) => r.event_type);
    for (const wanted of READINESS_EVENTS) expect(brainTypes).toContain(wanted);
    for (const row of brainRows) {
      expect(row.target_path).toBe("/api/brain/internal/readiness-recheck");
    }
    const commsTypes = commsRows.map((r: any) => r.event_type);
    expect(commsTypes).toContain("baseline.readiness_changed");
    expect(commsTypes).toContain("assessment.canonical_completed");
    for (const row of commsRows) {
      expect(["baseline.readiness_changed", "assessment.canonical_completed"]).toContain(
        row.event_type,
      );
      expect(row.target_path).toBe("/api/comms/internal/baseline-readiness-event");
    }
    expect(iepRows.length).toBeGreaterThan(0);
    for (const row of iepRows) {
      expect(row.event_type).toBe("assessment.canonical_completed");
      expect(row.target_path).toBe("/api/iep/internal/events");
    }
    const rows = brainRows;
    const readinessChanged = rows.find((r: any) => r.event_type === "baseline.readiness_changed");
    expect(readinessChanged.payload.learnerId).toBe(fam.learnerId);
    expect(typeof readinessChanged.payload.canStart).toBe("boolean");
    expect(typeof readinessChanged.payload.canFinalize).toBe("boolean");
    expect(Array.isArray(readinessChanged.payload.blockerCodes)).toBe(true);
    expect(readinessChanged.payload.policyHash).toMatch(/^(sha256|md5):/);
    const finalized = rows.find((r: any) => r.event_type === "baseline.finalized");
    expect(finalized.payload.sessionId).toBe(sessionId);
    expect(finalized.payload.readinessSnapshotId).toBeTruthy();

    // Clone-job parking semantics from assessment-svc data: the job the
    // worker will claim is queued with the exact policy hash + allow-snapshot
    // hash this finalization consumed.
    const [job] = await stack.sql<any>(
      `SELECT status, policy_version, source_snapshot_hash, profile_revision
       FROM brain_clone_jobs WHERE learner_id = $1`,
      [fam.learnerId],
    );
    expect(job.status).toBe("queued");
    const [allowSnap] = await stack.sql<any>(
      `SELECT snapshot_hash, policy_hash FROM baseline_readiness_snapshots
       WHERE learner_id = $1 AND baseline_session_id = $2 AND trigger = 'baseline_finalize' AND can_finalize = true`,
      [fam.learnerId, sessionId],
    );
    expect(job.policy_version).toBe(allowSnap.policy_hash);
    expect(job.source_snapshot_hash).toBe(allowSnap.snapshot_hash);
    expect(job.profile_revision).toBeGreaterThanOrEqual(1);
  });

  // ═══════════════════════════════════════════════════════════════════════
  // Scenarios 27 + 28 — LIVE Python brain-svc + live comms-svc. The REAL
  // uvicorn-served brain app rechecks the REAL assessment-svc readiness over
  // HTTP: parked jobs stay parked with structured blocker codes while a
  // required input is missing, the direct clone route cannot bypass consent
  // or readiness, and once the requirement completes the assessment outbox
  // drain (real HTTP) notifies the parent through comms and unfreezes the
  // recheck path.
  // ═══════════════════════════════════════════════════════════════════════
  test("S27/S28 (live): brain worker path parks on real readiness, clone route can't bypass, drain notifies the parent via comms", async () => {
    const fam = await newFamily();
    await submitParentAssessment(fam.learnerId, fam.parentToken);
    const teacher = await acceptedMember(fam, "TEACHER", "Live Recheck Teacher");
    await putRequirements(fam.learnerId, fam.parentToken, [
      {
        evidenceType: "teacher_assessment",
        relationshipRole: "teacher",
        requirementScope: "member_specific",
        relationshipId: teacher.relationshipId,
        assessorUserId: teacher.user.id,
        required: true,
      },
    ]);
    const blocked = await readiness(fam.learnerId, fam.parentToken);
    expect(blocked.canStart).toBe(false);

    // Real durable consent through data-governance's internal route — the
    // exact rows brain-svc's COPPA gate reads.
    const consent = await http(
      "POST",
      `${stack.dgovUrl}/api/data-governance/internal/consents`,
      {
        serviceToken: stack.internalToken,
        body: {
          subjectId: fam.learnerId,
          consentTypes: ["child_data_collection", "ai_personalization"],
          granted: true,
          source: "e2e-baseline-stack",
        },
      },
    );
    expect([200, 201], JSON.stringify(consent.json)).toContain(consent.status);

    // S28a — no consent ⇒ the direct clone route fails closed (403), so no
    // alternate path skips the COPPA gate.
    const noConsentFam = await newFamily("3", { withConsent: false });
    await submitParentAssessment(noConsentFam.learnerId, noConsentFam.parentToken);
    const noConsent = await http("POST", `${stack.brainUrl}/api/brain/clone`, {
      serviceToken: stack.internalToken,
      body: { learner_id: noConsentFam.learnerId },
    });
    expect(noConsent.status, JSON.stringify(noConsent.json)).toBe(403);
    expect(JSON.stringify(noConsent.json)).toContain("consent");

    // S28b — consent granted but canonical readiness blocked ⇒ 409 with
    // structured blocker codes; the clone route consults the SAME live
    // assessment-svc readiness the worker does.
    const bypass = await http("POST", `${stack.brainUrl}/api/brain/clone`, {
      serviceToken: stack.internalToken,
      body: { learner_id: fam.learnerId },
    });
    expect(bypass.status, JSON.stringify(bypass.json)).toBe(409);
    const bypassBody = JSON.stringify(bypass.json);
    expect(bypassBody).toContain("readiness_incomplete");
    // Blockers propagate the PII-safe blocker-code FAMILY, never member details.
    expect(bypassBody).toContain("readiness:required_assessment_incomplete");

    // S27 — a parked clone job stays parked: the internal recheck route
    // claims it and re-parks it against LIVE readiness with PII-safe codes.
    const jobId = `bcj_e2e_${Date.now()}`;
    const nowIso = new Date().toISOString();
    await stack.sql(
      `INSERT INTO brain_clone_jobs
         (id, tenant_id, learner_id, status, created_by, created_at, updated_at)
       VALUES ($1, $2, $3, 'awaiting_required_inputs', 'e2e-baseline-stack', $4, $4)`,
      [jobId, fam.tenantId, fam.learnerId, nowIso],
    );
    const recheck1 = await http(
      "POST",
      `${stack.brainUrl}/api/brain/internal/readiness-recheck`,
      { serviceToken: stack.internalToken, body: { learnerId: fam.learnerId } },
    );
    expect(recheck1.status, JSON.stringify(recheck1.json)).toBe(200);
    expect(recheck1.json.rechecked).toBeGreaterThanOrEqual(1);
    const [parked] = await stack.sql<any>(
      `SELECT status FROM brain_clone_jobs WHERE id = $1`,
      [jobId],
    );
    expect(parked.status).toBe("awaiting_required_inputs");
    const parkEvents = await stack.sql<any>(
      `SELECT failure_reason FROM brain_clone_job_events
        WHERE job_id = $1 AND failure_reason LIKE 'readiness:%'`,
      [jobId],
    );
    expect(parkEvents.length).toBeGreaterThanOrEqual(1);
    expect(
      parkEvents.some((e: any) =>
        String(e.failure_reason).includes("required_assessment_incomplete"),
      ),
    ).toBe(true);
    // PII-safe: blocker codes never carry the teacher's name or email.
    for (const e of parkEvents) {
      expect(String(e.failure_reason)).not.toContain("Live Recheck Teacher");
      expect(String(e.failure_reason)).not.toContain(teacher.user.email);
    }

    // Complete the requirement canonically (real HTTP) — readiness flips.
    await submitTeacherAssessment(fam.learnerId, teacher.token);
    const ready = await readiness(fam.learnerId, fam.parentToken);
    expect(ready.canStart).toBe(true);
    expect(ready.canFinalize).toBe(true);

    // The REAL assessment outbox drain delivers over real HTTP: readiness
    // events to brain's recheck route AND parent notifications to comms.
    // Drain to dry (bounded): earlier tests in the run legitimately leave a
    // pending backlog, and the drain claims oldest-first.
    let deliveredTotal = 0;
    for (let pass = 0; pass < 10; pass++) {
      const stats = await stack.drainAssessmentOutbox();
      deliveredTotal += stats.delivered;
      if (stats.claimed === 0) break;
    }
    expect(deliveredTotal).toBeGreaterThanOrEqual(1);
    const notes = await stack.sql<any>(
      `SELECT template FROM parent_in_app_notifications
        WHERE parent_id = $1 AND learner_id = $2`,
      [fam.parent.id, fam.learnerId],
    );
    const templates = notes.map((n: any) => n.template);
    expect(templates).toContain("baseline_evidence_confirmed");
    expect(templates).toContain("baseline_ready");

    // Recheck again: the job must NOT re-park for readiness (whatever the
    // downstream build outcome, the readiness gate is now satisfied).
    const beforeEvents = await stack.sql<any>(
      `SELECT count(*)::int AS n FROM brain_clone_job_events
        WHERE job_id = $1 AND failure_reason LIKE 'readiness:%'`,
      [jobId],
    );
    const recheck2 = await http(
      "POST",
      `${stack.brainUrl}/api/brain/internal/readiness-recheck`,
      { serviceToken: stack.internalToken, body: { learnerId: fam.learnerId } },
    );
    expect(recheck2.status, JSON.stringify(recheck2.json)).toBe(200);
    const afterEvents = await stack.sql<any>(
      `SELECT count(*)::int AS n FROM brain_clone_job_events
        WHERE job_id = $1 AND failure_reason LIKE 'readiness:%'`,
      [jobId],
    );
    expect(afterEvents[0].n).toBe(beforeEvents[0].n);

    // The internal recheck route itself is token-gated (fail closed).
    const unauth = await http(
      "POST",
      `${stack.brainUrl}/api/brain/internal/readiness-recheck`,
      { body: { learnerId: fam.learnerId } },
    );
    expect(unauth.status).toBe(401);
  });

  // ═══════════════════════════════════════════════════════════════════════
  // Scenario 12 — revoking a required teacher blocks readiness AND
  // invalidates live evidence links (history preserved, never deleted).
  // ═══════════════════════════════════════════════════════════════════════
  test("S12: revoked required teacher → blocked readiness + attribution links invalidated with a reason", async () => {
    const fam = await newFamily();
    await submitParentAssessment(fam.learnerId, fam.parentToken);
    const teacher = await acceptedMember(fam, "TEACHER", "Revocable Teacher");
    const putRes = await putRequirements(fam.learnerId, fam.parentToken, [
      {
        evidenceType: "teacher_assessment",
        requirementScope: "member_specific",
        relationshipId: teacher.relationshipId,
        assessorUserId: teacher.user.id,
        required: true,
      },
    ]);
    const teacherReqId = putRes.requirements.find(
      (r: any) => r.evidenceType === "teacher_assessment",
    ).id as string;
    const assessment = await submitTeacherAssessment(fam.learnerId, teacher.token);
    expect((await readiness(fam.learnerId, fam.parentToken)).canStart).toBe(true);

    // Attribution ledger precondition: a LIVE link counting this teacher's
    // canonical row toward the requirement, on a set no finalized session has
    // pinned. Links are only written by finalize (which immediately protects
    // its set), so this row is seeded directly in the shape a legacy
    // (null-pin) finalize produced — exactly the population the revocation
    // invalidation rule exists for. The invalidation itself runs through the
    // REAL family-svc revoke route + durable outbox + assessment-svc's
    // internal relationship-event handler.
    await stack.sql(
      `INSERT INTO baseline_requirement_evidence_links
         (requirement_id, canonical_source_type, canonical_source_id,
          source_instrument_version, respondent_user_id, relationship_id,
          completed_at, validated_at, content_hash)
       VALUES ($1, 'teacher_assessments', $2, 'teacher-v2', $3, $4, now(), now(), $5)`,
      [teacherReqId, assessment.id, teacher.user.id, teacher.relationshipId, `sha256:${"0".repeat(64)}`],
    );

    const revoke = await http(
      "DELETE",
      `${F()}/api/learners/${fam.learnerId}/team/members/${teacher.relationshipId}`,
      { token: fam.parentToken },
    );
    expect(revoke.status, JSON.stringify(revoke.json)).toBe(200);
    const drain = await stack.drainFamilyOutbox();
    expect(drain.delivered).toBeGreaterThanOrEqual(1);

    // Blocked, with the revocation surfaced member-level.
    const view = await readiness(fam.learnerId, fam.parentToken);
    expect(view.canStart).toBe(false);
    expect(view.status).toBe("needs_parent_decision");
    expect(view.blockers.map((b: any) => b.code)).toContain("required_relationship_revoked");
    const entry = requiredEntry(view, "teacher_assessment");
    expect(entry.relationshipStatus).toBe("revoked");
    expect(entry.assessmentStatus).toBe("revoked");
    expect(entry.completionStatus).toBe("invalid"); // canonical row exists but no longer counts

    // The link was INVALIDATED (reason stamped), never deleted.
    const links = await stack.sql<any>(
      `SELECT invalidated_at, invalidation_reason FROM baseline_requirement_evidence_links
       WHERE relationship_id = $1`,
      [teacher.relationshipId],
    );
    expect(links).toHaveLength(1);
    expect(links[0].invalidated_at).not.toBeNull();
    expect(links[0].invalidation_reason).toBe("relationship_revoked");

    // Internal relationship-event route contract: service-token only.
    const noToken = await http(
      "POST",
      `${A()}/api/assessments/baseline/internal/relationship-event`,
      {
        body: {
          learnerId: fam.learnerId,
          relationshipId: teacher.relationshipId,
          role: "teacher",
          kind: "revoked",
        },
      },
    );
    expect(noToken.status).toBe(401);
    const withToken = await http(
      "POST",
      `${A()}/api/assessments/baseline/internal/relationship-event`,
      {
        serviceToken: stack.internalToken,
        body: {
          learnerId: fam.learnerId,
          relationshipId: teacher.relationshipId,
          role: "teacher",
          kind: "revoked",
        },
      },
    );
    expect(withToken.status).toBe(200);
    expect(withToken.json.recomputed).toBe(true);
    expect(withToken.json.canStart).toBe(false);
  });

  // ═══════════════════════════════════════════════════════════════════════
  // Scenarios 24, 44, 45 — finalize evaluates the PINNED set; rebaseline
  // pins the NEW version; history keeps the original pin.
  // ═══════════════════════════════════════════════════════════════════════
  test("S24/S44/S45: finalize re-checks the PINNED set (not the edited active one); rebaseline pins the new version; history keeps the original", async () => {
    const fam = await newFamily();
    await submitParentAssessment(fam.learnerId, fam.parentToken);
    const teacher = await acceptedMember(fam, "TEACHER", "History Teacher");
    const caregiver = await acceptedMember(fam, "CAREGIVER", "History Caregiver");

    const teacherSpec = {
      evidenceType: "teacher_assessment",
      requirementScope: "member_specific",
      relationshipId: teacher.relationshipId,
      assessorUserId: teacher.user.id,
      required: true,
    };
    const v2 = await putRequirements(fam.learnerId, fam.parentToken, [teacherSpec]);
    const v2SetId = v2.requirementSet.id as string;
    const v2Hash = v2.requirementSet.policyHash as string;
    await submitTeacherAssessment(fam.learnerId, teacher.token);

    const { sessionId } = await runBaselineToEnd(fam.learnerId, fam.parentToken);

    // Mid-run POLICY EDIT: v3 adds a (still unmet) required caregiver input.
    const v3 = await putRequirements(fam.learnerId, fam.parentToken, [
      teacherSpec,
      {
        evidenceType: "caregiver_assessment",
        requirementScope: "member_specific",
        relationshipId: caregiver.relationshipId,
        assessorUserId: caregiver.user.id,
        required: true,
      },
    ]);
    expect(v3.requirementSet.version).toBe(3);
    expect(v3.requirementSet.policyHash).not.toBe(v2Hash);
    expect(v3.readiness.canStart).toBe(false); // the ACTIVE policy is unmet…

    // S24 — …but finalize evaluates the PINNED v2 set and COMMITS.
    const finalize = await http("POST", `${A()}/api/baseline/${fam.learnerId}/finalize`, {
      token: fam.parentToken,
      body: { sessionId },
    });
    expect(finalize.status, JSON.stringify(finalize.json)).toBe(200);
    const finalizeSnaps = await stack.sql<any>(
      `SELECT requirement_set_id, requirement_set_version, policy_hash, can_finalize
       FROM baseline_readiness_snapshots
       WHERE baseline_session_id = $1 AND trigger = 'baseline_finalize'`,
      [sessionId],
    );
    expect(finalizeSnaps).toHaveLength(1);
    expect(finalizeSnaps[0].requirement_set_id).toBe(v2SetId);
    expect(finalizeSnaps[0].requirement_set_version).toBe(2);
    expect(finalizeSnaps[0].policy_hash).toBe(v2Hash);
    expect(finalizeSnaps[0].can_finalize).toBe(true);

    // S44 — rebaseline: resolve v3 (waive the caregiver row), start again →
    // the NEW session pins the NEW requirement-set version.
    const caregiverReqId = v3.requirements.find(
      (r: any) => r.evidenceType === "caregiver_assessment",
    ).id as string;
    const waive = await http(
      "POST",
      `${A()}/api/assessments/baseline/${fam.learnerId}/requirements/${caregiverReqId}/waive`,
      { token: fam.parentToken, body: { reason: "rebaseline without caregiver input" } },
    );
    expect(waive.status, JSON.stringify(waive.json)).toBe(200);
    expect(waive.json.readiness.canStart).toBe(true);

    const restart = await http("POST", `${A()}/api/baseline/${fam.learnerId}/start`, {
      token: fam.parentToken,
      body: {},
    });
    expect(restart.status, JSON.stringify(restart.json)).toBe(200);
    const session2 = restart.json.sessionId as string;
    expect(session2).not.toBe(sessionId);
    const [pin2] = await stack.sql<any>(
      `SELECT requirement_set_id, requirement_set_version, policy_hash
       FROM adaptive_baseline_sessions WHERE id = $1`,
      [session2],
    );
    expect(pin2.requirement_set_id).toBe(v3.requirementSet.id);
    expect(pin2.requirement_set_version).toBe(3);
    expect(pin2.policy_hash).toBe(v3.requirementSet.policyHash);

    // S45 — the historical session retains its ORIGINAL policy pin and
    // provenance untouched by the later policy change.
    const [pin1] = await stack.sql<any>(
      `SELECT requirement_set_id, requirement_set_version, policy_hash, finalized_at
       FROM adaptive_baseline_sessions WHERE id = $1`,
      [sessionId],
    );
    expect(pin1.requirement_set_id).toBe(v2SetId);
    expect(pin1.requirement_set_version).toBe(2);
    expect(pin1.policy_hash).toBe(v2Hash);
    expect(pin1.finalized_at).not.toBeNull();
    // The superseded v2 set row (and its policy content) is still readable.
    const [v2Set] = await stack.sql<any>(
      `SELECT status, policy_hash FROM baseline_requirement_sets WHERE id = $1`,
      [v2SetId],
    );
    expect(v2Set.status).toBe("superseded");
    expect(v2Set.policy_hash).toBe(v2Hash);
  });

  // ═══════════════════════════════════════════════════════════════════════
  // Scenario 34 — PRE_SYMBOLIC observational parent assessment still passes
  // readiness (observational mode remains a valid canonical pathway).
  // ═══════════════════════════════════════════════════════════════════════
  test("S34: a PRE_SYMBOLIC observational parent assessment satisfies the parent requirement", async () => {
    const fam = await newFamily("K");
    const submitted = await submitParentAssessment(fam.learnerId, fam.parentToken, {
      communicationMode: "pre_symbolic",
      deviceInteraction: "partner_assisted",
      responseMethod: "partner_response",
      attentionSpan: "very_short",
      additionalResponses: {
        "observational.mode": "parent_observed",
        "observational.context": "Responses gathered by observing play.",
      },
    });
    expect(submitted.communicationMode).toBe("pre_symbolic");

    const view = await readiness(fam.learnerId, fam.parentToken);
    expect(view.canStart).toBe(true);
    expect(view.canFinalize).toBe(true);
    const entry = requiredEntry(view, "parent_assessment");
    expect(entry.completionStatus).toBe("completed");
    expect(entry.syncStatus).toBe("canonical_complete");
  });

  // ═══════════════════════════════════════════════════════════════════════
  // Scenario 42 — cross-tenant contributor can neither read nor satisfy.
  // ═══════════════════════════════════════════════════════════════════════
  test("S42: a cross-tenant teacher can neither read readiness nor satisfy a requirement", async () => {
    const fam = await newFamily();
    await submitParentAssessment(fam.learnerId, fam.parentToken);
    await putRequirements(fam.learnerId, fam.parentToken, [
      { evidenceType: "teacher_assessment", requirementScope: "role_any", required: true },
    ]);

    const tenantB = await seedTenant(stack, "baseline-e2e-foreign");
    const foreignTeacher = await seedUser(stack, tenantB, "TEACHER", "Foreign Teacher");
    const foreignToken = await stack.signJwt({
      sub: foreignTeacher.id,
      role: "TEACHER",
      tenantId: tenantB,
      email: foreignTeacher.email,
    });

    // Cannot READ the readiness projection…
    const read = await http(
      "GET",
      `${A()}/api/assessments/baseline/${fam.learnerId}/readiness`,
      { token: foreignToken },
    );
    expect(read.status).toBe(403);

    // …cannot SUBMIT a teacher assessment for the learner…
    const submit = await http("POST", `${A()}/api/assessments/teacher`, {
      token: foreignToken,
      body: { learnerId: fam.learnerId, instrumentVersion: "teacher-v2", observations: "x" },
    });
    expect(submit.status).toBe(403);

    // …and even a canonical row bearing their user id (defence in depth —
    // simulating data that bypassed the API guard) can never SATISFY the
    // requirement, because they hold no ACCEPTED relationship.
    await stack.sql(
      `INSERT INTO teacher_assessments
         (tenant_id, learner_id, submitted_by, instrument_version, observations, completed_at)
       VALUES ($1, $2, $3, 'teacher-v2', 'cross-tenant row', now())`,
      [tenantB, fam.learnerId, foreignTeacher.id],
    );
    const view = await readiness(fam.learnerId, fam.parentToken);
    expect(view.canStart).toBe(false);
    expect(requiredEntry(view, "teacher_assessment").completionStatus).not.toBe("completed");
  });

  // ═══════════════════════════════════════════════════════════════════════
  // Scenario 43 — two children of the same parent have isolated policies.
  // ═══════════════════════════════════════════════════════════════════════
  test("S43: requirement policies are isolated per child", async () => {
    const fam = await newFamily();
    const learner2 = await seedLearner(stack, fam.tenantId, fam.parent.id, "E2E Sibling", "3");
    await seedPremiumPlan(stack, learner2, fam.tenantId, fam.parent.id);
    // Guardian consent for the sibling too — readiness fails closed without
    // it (BD-1 item 2), and this scenario is about policy isolation, not
    // consent.
    await stack.sql(
      `INSERT INTO consents (tenant_id, subject_id, subject_type, consent_type, granted, actor_id, actor_role, method)
       VALUES ($1, $2, 'learner', 'child_data_collection', true, $3, 'parent', 'in_app_attestation')`,
      [fam.tenantId, learner2, fam.parent.id],
    );
    await submitParentAssessment(fam.learnerId, fam.parentToken);
    await submitParentAssessment(learner2, fam.parentToken);

    // Require a teacher for CHILD ONE only.
    await putRequirements(fam.learnerId, fam.parentToken, [
      { evidenceType: "teacher_assessment", requirementScope: "role_any", required: true },
    ]);

    const view1 = await readiness(fam.learnerId, fam.parentToken);
    const view2 = await readiness(learner2, fam.parentToken);
    expect(view1.canStart).toBe(false);
    expect(view2.canStart).toBe(true);
    expect(view1.requirementSetId).not.toBe(view2.requirementSetId);
    expect(view1.requirementSetVersion).toBe(2);
    expect(view2.requirementSetVersion).toBe(1); // sibling still on the system default
    expect(view2.required.some((e: any) => e.evidenceType === "teacher_assessment")).toBe(false);
  });
});

/**
 * Delegated coverage (verified to exist; NOT duplicated here):
 *
 * Scenarios 7 / 19 / 20 / 21 — web + mobile client truth (blocking submit,
 * canonical projection, waiting states, explicit mobile submit):
 *   apps/web/src/server/__tests__/assessment-baseline-chain.test.ts
 *   apps/web/src/server/__tests__/brain-readiness-projection.test.ts
 *   apps/web/src/server/__tests__/baseline-contributors-compose.test.ts
 *   apps/web/src/server/__tests__/assessment-submit-outbox.test.ts
 *   apps/web/src/lib/onboarding/baseline-routing.test.ts
 *   apps/web/src/lib/onboarding/contributor-step.test.ts
 *   apps/web/src/lib/readiness/model.test.ts
 *   apps/mobile/src/__tests__/assessment-submit-gate.test.ts
 *
 * Scenarios 29–33 / 35–41 — LLM item orchestration + lesson serving:
 *   services/assessment-svc/test/baseline-item-presentation.test.ts
 *   services/assessment-svc/test/baseline-safety-gate.test.ts
 *   services/assessment-svc/test/baseline-fallback.test.ts
 *   services/assessment-svc/test/baseline-feature-flag.test.ts
 *   services/assessment-svc/test/baseline-legacy-retirement.test.ts
 *   services/assessment-svc/test/bank-serving-gates.test.ts
 *   services/learning-svc/tests/lesson-source-provenance.test.ts
 *   services/learning-svc/tests/lesson-script-generator.test.ts
 *   services/learning-svc/src/routes/__tests__/sessions.provenance.test.ts
 *
 * Scenarios 27 / 28 — brain-svc worker/route readiness recheck (Python):
 *   services/brain-svc/tests/test_clone_worker_readiness.py
 *   (this spec pins the assessment-svc side of that contract above).
 */
