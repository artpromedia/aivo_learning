/**
 * Canonical baseline-readiness resolver (ADR 0014) — pure core + DB loader.
 *
 * Pure (no DB): fail-closed completion ladder per evidence type —
 * caregiver rows never satisfy parent requirements, partial teacher rows
 * never satisfy, member/discipline anchors enforced, role_any accepts any
 * qualifying member, waive/reinstate flow, revoked relationships stop
 * satisfying, optional never blocks, legacy unattributed parent rows count
 * for the primary-parent anchor only.
 *
 * DB-backed (skips without AIVO_TEST_DATABASE_URL/DATABASE_URL): the loader
 * creates the system-default set on the fly, derives completion from
 * canonical rows only (a caregiver_observations row changes nothing), and
 * the waive/reinstate policy service flips the gates with snapshots+events.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  evaluateBaselineReadiness,
  computePolicyHash,
  computeSnapshotHash,
  type ReadinessPolicyInput,
  type ReadinessEvidenceInputs,
} from "../src/services/baseline-readiness.js";
import { dbSuiteDatabaseUrl } from "./helpers/db-gate.js";

const URL = dbSuiteDatabaseUrl() ?? "";
const SKIP = !URL;

// ── pure-core fixtures ──────────────────────────────────────────────────────

const L = "11111111-1111-4111-8111-000000000001";
const PARENT = "11111111-1111-4111-8111-000000000002";
const CAREGIVER = "11111111-1111-4111-8111-000000000003";
const TEACHER_A = "11111111-1111-4111-8111-000000000004";
const TEACHER_B = "11111111-1111-4111-8111-000000000005";
const OT = "11111111-1111-4111-8111-000000000006";
const SLP = "11111111-1111-4111-8111-000000000007";

function makeSet(over: Partial<ReadinessPolicyInput["set"]> = {}): ReadinessPolicyInput["set"] {
  return {
    id: "set-1",
    learnerId: L,
    version: 1,
    policyHash: "sha256:test",
    startGate: "strict",
    finalizeGate: "strict",
    allowParentWaiver: true,
    source: "system",
    ...over,
  };
}

type Req = ReadinessPolicyInput["requirements"][number];
function makeReq(over: Partial<Req>): Req {
  return {
    id: `req-${over.evidenceType ?? "x"}-${Math.random().toString(36).slice(2, 6)}`,
    evidenceType: "parent_assessment",
    relationshipRole: null,
    relationshipId: null,
    assessorUserId: null,
    requirementScope: "member_specific",
    discipline: null,
    subject: null,
    required: true,
    dueAt: null,
    source: "system",
    waiverAllowed: true,
    waivedAt: null,
    reinstatedAt: null,
    ...over,
  };
}

const parentReq = makeReq({
  id: "req-parent",
  evidenceType: "parent_assessment",
  relationshipRole: "parent",
  assessorUserId: PARENT,
  waiverAllowed: false,
});

function makeInputs(over: Partial<ReadinessEvidenceInputs> = {}): ReadinessEvidenceInputs {
  return {
    learnerId: L,
    learnerParentId: PARENT,
    relationships: [],
    parentAssessments: [],
    teacherAssessments: [],
    therapistAssessments: [],
    iepProfiles: [],
    officialEvidence: [],
    members: {},
    ...over,
  };
}

const parentRow = (over: Record<string, unknown> = {}) => ({
  id: "pa-1",
  submittedBy: PARENT as string | null,
  submitterRelationship: "parent" as string | null,
  verifiedEducationDecisionAuthority: true,
  communicationMode: "verbal",
  deviceInteraction: "independent",
  responseMethod: "touch_select",
  instrumentVersion: "parent-v3",
  responses: { a: 1 },
  completedAt: new Date("2026-07-01T00:00:00Z"),
  ...over,
});

const teacherRow = (over: Record<string, unknown> = {}) => ({
  id: "ta-1",
  submittedBy: TEACHER_A as string | null,
  instrumentVersion: "teacher-v2",
  observations: "Focused in small groups.",
  strengths: ["patterns"],
  challenges: [],
  responses: {},
  completedAt: new Date("2026-07-02T00:00:00Z"),
  ...over,
});

const acceptedTeacherRel = (userId: string, id = `rel-${userId.slice(-4)}`) => ({
  id,
  role: "teacher" as const,
  userId,
  status: "ACCEPTED",
});

// ── pure tests ──────────────────────────────────────────────────────────────

test("pure: parent-only default policy is ready with a requirement-grade parent row", () => {
  const { readiness, satisfiedEvidence } = evaluateBaselineReadiness(
    { set: makeSet(), requirements: [parentReq] },
    makeInputs({ parentAssessments: [parentRow()] }),
  );
  assert.equal(readiness.canStart, true);
  assert.equal(readiness.canFinalize, true);
  assert.equal(readiness.status, "ready");
  assert.equal(readiness.readinessVersion, "baseline-readiness-2.0");
  assert.equal(readiness.required.length, 1);
  assert.equal(readiness.required[0].completionStatus, "completed");
  assert.equal(readiness.required[0].syncStatus, "canonical_complete");
  assert.equal(readiness.blockers.length, 0);
  assert.equal(satisfiedEvidence.length, 1);
  assert.equal(satisfiedEvidence[0].canonicalSourceType, "parent_assessments");
  assert.match(satisfiedEvidence[0].contentHash, /^sha256:[0-9a-f]{64}$/);
});

test("pure: missing access trio fails requirement-grade (fail closed)", () => {
  const { readiness } = evaluateBaselineReadiness(
    { set: makeSet(), requirements: [parentReq] },
    makeInputs({ parentAssessments: [parentRow({ deviceInteraction: null })] }),
  );
  assert.equal(readiness.canStart, false);
  assert.equal(readiness.status, "waiting_for_required_inputs");
});

test("pure: a caregiver row NEVER satisfies the parent requirement", () => {
  const { readiness } = evaluateBaselineReadiness(
    { set: makeSet(), requirements: [parentReq] },
    makeInputs({
      relationships: [{ id: "rel-cg", role: "caregiver", userId: CAREGIVER, status: "ACCEPTED" }],
      parentAssessments: [
        parentRow({
          submittedBy: CAREGIVER,
          submitterRelationship: "caregiver",
          verifiedEducationDecisionAuthority: false,
        }),
      ],
    }),
  );
  assert.equal(readiness.canStart, false);
  assert.equal(readiness.canFinalize, false);
  assert.equal(readiness.required[0].completionStatus, "pending");
  assert.equal(readiness.blockers[0].code, "required_assessment_incomplete");
});

test("pure: legacy unattributed parent row counts for the primary-parent anchor ONLY", () => {
  const legacy = parentRow({
    submittedBy: null,
    submitterRelationship: null,
    verifiedEducationDecisionAuthority: false,
  });
  const primary = evaluateBaselineReadiness(
    { set: makeSet(), requirements: [parentReq] },
    makeInputs({ parentAssessments: [legacy] }),
  );
  assert.equal(primary.readiness.canStart, true);
  assert.equal(primary.readiness.required[0].validity, "legacy_unattributed");

  // The SAME legacy row does not satisfy a co-parent member-specific anchor.
  const coParentReq = makeReq({
    id: "req-coparent",
    evidenceType: "parent_assessment",
    relationshipRole: "parent",
    assessorUserId: CAREGIVER,
  });
  const coParent = evaluateBaselineReadiness(
    { set: makeSet(), requirements: [coParentReq] },
    makeInputs({ parentAssessments: [legacy] }),
  );
  assert.equal(coParent.readiness.canStart, false);
});

test("pure: teacher partial/draft rows never satisfy; requirement-grade completes", () => {
  const req = makeReq({
    id: "req-teacher",
    evidenceType: "teacher_assessment",
    relationshipRole: "teacher",
    assessorUserId: TEACHER_A,
  });
  const base = makeInputs({
    parentAssessments: [parentRow()],
    relationships: [acceptedTeacherRel(TEACHER_A)],
  });

  // No instrument version → partial (labelled in_progress, canonical_pending).
  const partial = evaluateBaselineReadiness(
    { set: makeSet(), requirements: [parentReq, req] },
    { ...base, teacherAssessments: [teacherRow({ instrumentVersion: null })] },
  );
  assert.equal(partial.readiness.canStart, false);
  const entry = partial.readiness.required.find((e) => e.evidenceType === "teacher_assessment")!;
  assert.equal(entry.assessmentStatus, "in_progress");
  assert.equal(entry.syncStatus, "canonical_pending");
  assert.equal(entry.completionStatus, "pending");

  // Empty content → still partial even with a version.
  const empty = evaluateBaselineReadiness(
    { set: makeSet(), requirements: [parentReq, req] },
    {
      ...base,
      teacherAssessments: [
        teacherRow({ observations: null, strengths: [], challenges: [], responses: {} }),
      ],
    },
  );
  assert.equal(empty.readiness.canStart, false);

  // Requirement-grade completes.
  const done = evaluateBaselineReadiness(
    { set: makeSet(), requirements: [parentReq, req] },
    { ...base, teacherAssessments: [teacherRow()] },
  );
  assert.equal(done.readiness.canStart, true);
  assert.equal(done.readiness.canFinalize, true);
});

test("pure: member-specific requirement is NOT satisfied by another accepted teacher", () => {
  const req = makeReq({
    id: "req-teacher-a",
    evidenceType: "teacher_assessment",
    relationshipRole: "teacher",
    assessorUserId: TEACHER_A,
  });
  const { readiness } = evaluateBaselineReadiness(
    { set: makeSet(), requirements: [parentReq, req] },
    makeInputs({
      parentAssessments: [parentRow()],
      relationships: [acceptedTeacherRel(TEACHER_A), acceptedTeacherRel(TEACHER_B)],
      teacherAssessments: [teacherRow({ submittedBy: TEACHER_B })],
    }),
  );
  assert.equal(readiness.canStart, false);
});

test("pure: role_any teacher requirement is satisfied by ANY accepted teacher", () => {
  const req = makeReq({
    id: "req-teacher-any",
    evidenceType: "teacher_assessment",
    relationshipRole: "teacher",
    assessorUserId: null,
    requirementScope: "role_any",
  });
  const { readiness } = evaluateBaselineReadiness(
    { set: makeSet(), requirements: [parentReq, req] },
    makeInputs({
      parentAssessments: [parentRow()],
      relationships: [acceptedTeacherRel(TEACHER_B)],
      teacherAssessments: [teacherRow({ submittedBy: TEACHER_B })],
    }),
  );
  assert.equal(readiness.canStart, true);
});

test("pure: discipline_any(speech) is NOT satisfied by an occupational therapist", () => {
  const req = makeReq({
    id: "req-speech",
    evidenceType: "therapist_assessment",
    relationshipRole: "therapist",
    requirementScope: "discipline_any",
    discipline: "speech",
    assessorUserId: null,
  });
  const otRow = {
    ...teacherRow({ id: "tha-1", submittedBy: OT }),
    therapyDiscipline: "occupational",
  };
  const blocked = evaluateBaselineReadiness(
    { set: makeSet(), requirements: [parentReq, req] },
    makeInputs({
      parentAssessments: [parentRow()],
      relationships: [
        { id: "rel-ot", role: "therapist", userId: OT, status: "ACCEPTED", discipline: "occupational" },
      ],
      therapistAssessments: [otRow],
    }),
  );
  assert.equal(blocked.readiness.canStart, false);

  const slpRow = { ...teacherRow({ id: "tha-2", submittedBy: SLP }), therapyDiscipline: "speech" };
  const ok = evaluateBaselineReadiness(
    { set: makeSet(), requirements: [parentReq, req] },
    makeInputs({
      parentAssessments: [parentRow()],
      relationships: [
        { id: "rel-slp", role: "therapist", userId: SLP, status: "ACCEPTED", discipline: "speech" },
      ],
      therapistAssessments: [slpRow],
    }),
  );
  assert.equal(ok.readiness.canStart, true);
});

test("pure: waive unblocks (non-blocking, status waived); reinstate blocks again", () => {
  const req = makeReq({
    id: "req-teacher-w",
    evidenceType: "teacher_assessment",
    relationshipRole: "teacher",
    assessorUserId: TEACHER_A,
  });
  const inputs = makeInputs({ parentAssessments: [parentRow()] });

  const waived = evaluateBaselineReadiness(
    {
      set: makeSet(),
      requirements: [parentReq, { ...req, waivedAt: new Date("2026-07-10T00:00:00Z") }],
    },
    inputs,
  );
  assert.equal(waived.readiness.canStart, true);
  const entry = waived.readiness.required.find((e) => e.evidenceType === "teacher_assessment")!;
  assert.equal(entry.completionStatus, "waived");
  assert.equal(entry.assessmentStatus, "waived");

  const reinstated = evaluateBaselineReadiness(
    {
      set: makeSet(),
      requirements: [
        parentReq,
        {
          ...req,
          waivedAt: new Date("2026-07-10T00:00:00Z"),
          reinstatedAt: new Date("2026-07-11T00:00:00Z"),
        },
      ],
    },
    inputs,
  );
  assert.equal(reinstated.readiness.canStart, false);
});

test("pure: a revoked relationship stops satisfying (fail closed) with a decision blocker", () => {
  const req = makeReq({
    id: "req-teacher-r",
    evidenceType: "teacher_assessment",
    relationshipRole: "teacher",
    relationshipId: "rel-a",
    assessorUserId: TEACHER_A,
  });
  const policy = { set: makeSet(), requirements: [parentReq, req] };
  const okInputs = makeInputs({
    parentAssessments: [parentRow()],
    relationships: [acceptedTeacherRel(TEACHER_A, "rel-a")],
    teacherAssessments: [teacherRow()],
  });
  assert.equal(evaluateBaselineReadiness(policy, okInputs).readiness.canFinalize, true);

  const revoked = evaluateBaselineReadiness(policy, {
    ...okInputs,
    relationships: [
      { ...acceptedTeacherRel(TEACHER_A, "rel-a"), status: "REVOKED", revokedAt: new Date() },
    ],
  });
  assert.equal(revoked.readiness.canFinalize, false);
  assert.equal(revoked.readiness.status, "needs_parent_decision");
  const entry = revoked.readiness.required.find((e) => e.evidenceType === "teacher_assessment")!;
  assert.equal(entry.assessmentStatus, "revoked");
  assert.equal(entry.completionStatus, "invalid");
  assert.ok(revoked.readiness.blockers.some((b) => b.code === "required_relationship_revoked"));
});

test("pure: optional rows and derived optional members NEVER block", () => {
  const optionalTeacher = makeReq({
    id: "req-teacher-opt",
    evidenceType: "teacher_assessment",
    relationshipRole: "teacher",
    assessorUserId: TEACHER_A,
    required: false,
  });
  const { readiness } = evaluateBaselineReadiness(
    { set: makeSet(), requirements: [parentReq, optionalTeacher] },
    makeInputs({
      parentAssessments: [parentRow()],
      // Accepted caregiver with NO requirement row → derived optional entry.
      relationships: [{ id: "rel-cg2", role: "caregiver", userId: CAREGIVER, status: "ACCEPTED" }],
      members: { [CAREGIVER]: { displayName: "Aunt J", role: "caregiver" } },
    }),
  );
  assert.equal(readiness.canStart, true);
  assert.equal(readiness.canFinalize, true);
  assert.equal(readiness.status, "ready_optional_pending");
  assert.equal(readiness.optional.length, 2);
  const derived = readiness.optional.find((e) => e.requirementId === null)!;
  assert.equal(derived.evidenceType, "caregiver_assessment");
  assert.equal(derived.member?.displayName, "Aunt J");
  assert.equal(readiness.blockers.length, 0);
});

test("pure: advisory start still needs a complete canonical primary-parent assessment", () => {
  const policy = { set: makeSet({ startGate: "advisory" }), requirements: [parentReq] };
  for (const parentAssessments of [
    [], // A local draft or a failed sync has no canonical row.
    [parentRow({ completedAt: null })],
    [parentRow({ responseMethod: null })],
    [parentRow({
      submittedBy: CAREGIVER,
      submitterRelationship: "caregiver",
      verifiedEducationDecisionAuthority: false,
    })],
  ]) {
    const { readiness, satisfiedEvidence } = evaluateBaselineReadiness(
      policy,
      makeInputs({ parentAssessments, guardianConsent: { active: true } }),
    );
    assert.equal(readiness.canStart, false);
    assert.equal(readiness.canFinalize, false);
    assert.equal(readiness.status, "waiting_for_required_inputs");
    assert.ok(readiness.blockers.some((b) => b.requirementId === parentReq.id));
    assert.deepEqual(satisfiedEvidence, []);
  }
  const { readiness } = evaluateBaselineReadiness(
    policy,
    makeInputs({ parentAssessments: [parentRow()], guardianConsent: { active: true } }),
  );
  assert.equal(readiness.required[0].syncStatus, "canonical_complete");
  assert.equal(readiness.canStart, true);
});

test("pure: advisory startGate lists blockers but canStart=true; finalize stays strict", () => {
  const req = makeReq({
    id: "req-teacher-adv",
    evidenceType: "teacher_assessment",
    relationshipRole: "teacher",
    assessorUserId: TEACHER_A,
  });
  const { readiness } = evaluateBaselineReadiness(
    { set: makeSet({ startGate: "advisory" }), requirements: [parentReq, req] },
    makeInputs({ parentAssessments: [parentRow()] }),
  );
  assert.equal(readiness.canStart, true);
  assert.equal(readiness.canFinalize, false);
  assert.ok(readiness.blockers.length >= 1);
});

test("pure: policy + snapshot hashes are deterministic and order-independent", () => {
  const a = computePolicyHash(
    { learnerId: L, startGate: "strict", finalizeGate: "strict", allowParentWaiver: true },
    [parentReq, makeReq({ id: "x", evidenceType: "teacher_assessment", assessorUserId: TEACHER_A })],
  );
  const b = computePolicyHash(
    { learnerId: L, startGate: "strict", finalizeGate: "strict", allowParentWaiver: true },
    [makeReq({ id: "y", evidenceType: "teacher_assessment", assessorUserId: TEACHER_A }), parentReq],
  );
  assert.equal(a, b);
  assert.match(a, /^sha256:[0-9a-f]{64}$/);

  const evaluation = evaluateBaselineReadiness(
    { set: makeSet(), requirements: [parentReq] },
    makeInputs({ parentAssessments: [parentRow()], now: new Date("2026-07-20T00:00:00Z") }),
  );
  const h1 = computeSnapshotHash(evaluation.readiness);
  const h2 = computeSnapshotHash(evaluation.readiness);
  assert.equal(h1, h2);
  assert.match(h1, /^sha256:[0-9a-f]{64}$/);
});

// ── DB-backed loader tests ──────────────────────────────────────────────────

let db: any;
let teardown: (() => Promise<void>) | null = null;

before(async () => {
  if (SKIP) return;
  const { provisionTestDatabase } = await import("@aivo/db");
  const provisioned = await provisionTestDatabase(URL);
  db = provisioned.db;
  teardown = provisioned.teardown;
});

after(async () => {
  if (teardown) await teardown();
});

async function seedFamily(opts: { withConsent?: boolean } = {}) {
  const { tenants, users, learners, consents } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `brr-${stamp}`, type: "B2C_FAMILY" } as any)
    .returning();
  const mkUser = async (role: string, name: string) => {
    const [u] = await db
      .insert(users)
      .values({
        tenantId: tenant.id,
        name,
        role,
        email: `brr-${name.toLowerCase()}-${stamp}@test.local`,
      } as any)
      .returning();
    return u;
  };
  const parent = await mkUser("PARENT", "Parent");
  const learnerUser = await mkUser("LEARNER", "Kid");
  const [learner] = await db
    .insert(learners)
    .values({
      tenantId: tenant.id,
      userId: learnerUser.id,
      parentId: parent.id,
      name: "Kid",
      gradeLevel: "3",
    } as any)
    .returning();
  // Guardian consent is part of the real onboarding journey (the web consent
  // step mirrors to the governance ledger); readiness now fails closed
  // without it (BD-1 item 2), so the fixture records it like onboarding does.
  if (opts.withConsent !== false) {
    await db.insert(consents).values({
      tenantId: tenant.id,
      subjectId: learner.id,
      subjectType: "learner",
      consentType: "child_data_collection",
      granted: true,
      actorId: parent.id,
      actorRole: "parent",
      method: "in_app_attestation",
    } as any);
  }
  return { tenant, parent, learnerUser, learner, mkUser };
}

function requirementGradeParentValues(tenantId: string, learnerId: string, parentId: string) {
  return {
    tenantId,
    learnerId,
    submittedBy: parentId,
    submitterRelationship: "parent",
    verifiedEducationDecisionAuthority: true,
    communicationMode: "verbal",
    deviceInteraction: "independent",
    responseMethod: "touch_select",
    responses: {},
    completedAt: new Date(),
  };
}

test("db: loader creates the system-default set on the fly; parent row → ready", { skip: SKIP }, async () => {
  const { parentAssessments, baselineRequirementSets } = await import("@aivo/db");
  const { eq, and } = await import("drizzle-orm");
  const { loadBaselineReadiness } = await import("../src/services/baseline-readiness.js");
  const { tenant, parent, learner } = await seedFamily();

  const first = await loadBaselineReadiness(db, { learnerId: learner.id });
  assert.equal(first.readiness.canStart, false, "no parent assessment yet — fail closed");
  assert.equal(first.readiness.requirementSetVersion, 1);
  assert.match(first.readiness.policyHash, /^md5:/, "backfill-shaped default digest");
  const [activeSet] = await db
    .select()
    .from(baselineRequirementSets)
    .where(
      and(
        eq(baselineRequirementSets.learnerId, learner.id),
        eq(baselineRequirementSets.status, "active"),
      ),
    );
  assert.equal(activeSet.source, "system");

  await db
    .insert(parentAssessments)
    .values(requirementGradeParentValues(tenant.id, learner.id, parent.id) as any);
  const second = await loadBaselineReadiness(db, { learnerId: learner.id });
  assert.equal(second.readiness.canStart, true);
  assert.equal(second.readiness.canFinalize, true);
  assert.equal(second.readiness.status, "ready");
  assert.equal(second.readiness.required[0].member?.displayName, "Parent");
  // Idempotent: a second load reuses the same active set (no duplicate).
  const sets = await db
    .select()
    .from(baselineRequirementSets)
    .where(eq(baselineRequirementSets.learnerId, learner.id));
  assert.equal(sets.length, 1);
});

test("db: caregiver_observations never satisfy a caregiver requirement; the canonical caregiver row does", { skip: SKIP }, async () => {
  const {
    parentAssessments,
    caregiverObservations,
    learnerCaregivers,
    baselineRequirements,
  } = await import("@aivo/db");
  const { loadBaselineReadiness } = await import("../src/services/baseline-readiness.js");
  const { getActiveSet } = await import("../src/services/baseline-requirement-policy.js");
  const { tenant, parent, learner, mkUser } = await seedFamily();
  const caregiver = await mkUser("CAREGIVER", "Caregiver");

  await db
    .insert(parentAssessments)
    .values(requirementGradeParentValues(tenant.id, learner.id, parent.id) as any);
  const [rel] = await db
    .insert(learnerCaregivers)
    .values({
      tenantId: tenant.id,
      learnerId: learner.id,
      caregiverEmail: "cg@test.local",
      caregiverUserId: caregiver.id,
      invitedBy: parent.id,
      status: "ACCEPTED",
    } as any)
    .returning();

  const set = await getActiveSet(db, learner);
  await db.insert(baselineRequirements).values({
    requirementSetId: set.id,
    learnerId: learner.id,
    evidenceType: "caregiver_assessment",
    relationshipRole: "caregiver",
    relationshipId: rel.id,
    assessorUserId: caregiver.id,
    requirementScope: "member_specific",
    required: true,
    source: "parent",
    waiverAllowed: true,
  } as any);

  // An observation is NOT the structured instrument — still blocked.
  await db.insert(caregiverObservations).values({
    tenantId: tenant.id,
    learnerId: learner.id,
    submittedBy: caregiver.id,
    category: "General",
    notes: "Great day at the park.",
  } as any);
  const blocked = await loadBaselineReadiness(db, { learnerId: learner.id });
  assert.equal(blocked.readiness.canStart, false);

  // The canonical caregiver submission (parent_assessments row attributed to
  // the accepted caregiver) satisfies it.
  await db.insert(parentAssessments).values({
    ...requirementGradeParentValues(tenant.id, learner.id, caregiver.id),
    submittedBy: caregiver.id,
    submitterRelationship: "caregiver",
    verifiedEducationDecisionAuthority: false,
  } as any);
  const ok = await loadBaselineReadiness(db, { learnerId: learner.id });
  assert.equal(ok.readiness.canStart, true, JSON.stringify(ok.readiness.blockers));
});

test("db: waive/reinstate via the policy service flips gates, snapshots and events", { skip: SKIP }, async () => {
  const {
    parentAssessments,
    learnerTeachers,
    baselineRequirements,
    baselineReadinessSnapshots,
    adaptiveEventOutbox,
  } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const { loadBaselineReadiness } = await import("../src/services/baseline-readiness.js");
  const { getActiveSet, waiveRequirement, reinstateRequirement } = await import(
    "../src/services/baseline-requirement-policy.js"
  );
  const { tenant, parent, learner, mkUser } = await seedFamily();
  const teacher = await mkUser("TEACHER", "Teacher");
  await db
    .insert(parentAssessments)
    .values(requirementGradeParentValues(tenant.id, learner.id, parent.id) as any);
  const [rel] = await db
    .insert(learnerTeachers)
    .values({
      tenantId: tenant.id,
      learnerId: learner.id,
      teacherEmail: "t@test.local",
      teacherUserId: teacher.id,
      invitedBy: parent.id,
      status: "ACCEPTED",
    } as any)
    .returning();
  const set = await getActiveSet(db, learner);
  const [teacherReq] = await db
    .insert(baselineRequirements)
    .values({
      requirementSetId: set.id,
      learnerId: learner.id,
      evidenceType: "teacher_assessment",
      relationshipRole: "teacher",
      relationshipId: rel.id,
      assessorUserId: teacher.id,
      requirementScope: "member_specific",
      required: true,
      source: "parent",
      waiverAllowed: true,
    } as any)
    .returning();

  const blocked = await loadBaselineReadiness(db, { learnerId: learner.id });
  assert.equal(blocked.readiness.canStart, false);

  const fakeReq: any = { headers: {}, ip: "127.0.0.1", log: { warn() {} }, user: { sub: parent.id, role: "PARENT" } };
  const waived = await waiveRequirement(db, {
    learner,
    actor: { sub: parent.id, role: "PARENT", tenantId: tenant.id },
    requirementId: teacherReq.id,
    reason: "Teacher on leave",
    request: fakeReq,
  });
  assert.equal(waived.readiness.canStart, true);
  assert.equal(
    waived.readiness.required.find((e) => e.evidenceType === "teacher_assessment")!
      .completionStatus,
    "waived",
  );

  // Snapshot persisted + readiness_changed enqueued (gates flipped).
  const snaps = await db
    .select()
    .from(baselineReadinessSnapshots)
    .where(eq(baselineReadinessSnapshots.learnerId, learner.id));
  assert.ok(snaps.some((s: any) => s.trigger === "requirements_changed" && s.canStart === true));
  const outbox = await db
    .select()
    .from(adaptiveEventOutbox)
    .where(eq(adaptiveEventOutbox.learnerId, learner.id));
  assert.ok(outbox.some((r: any) => r.eventType === "baseline.readiness_changed"));
  assert.ok(outbox.some((r: any) => r.eventType === "baseline.requirements_changed"));

  const reinstated = await reinstateRequirement(db, {
    learner,
    actor: { sub: parent.id, role: "PARENT", tenantId: tenant.id },
    requirementId: teacherReq.id,
    request: fakeReq,
  });
  assert.equal(reinstated.readiness.canStart, false, "reinstate blocks again");
});

test("db: revoked teacher relationship invalidates satisfaction on the next evaluation", { skip: SKIP }, async () => {
  const { parentAssessments, teacherAssessments, learnerTeachers, baselineRequirements } =
    await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const { loadBaselineReadiness } = await import("../src/services/baseline-readiness.js");
  const { getActiveSet } = await import("../src/services/baseline-requirement-policy.js");
  const { tenant, parent, learner, mkUser } = await seedFamily();
  const teacher = await mkUser("TEACHER", "Teacher");
  await db
    .insert(parentAssessments)
    .values(requirementGradeParentValues(tenant.id, learner.id, parent.id) as any);
  const [rel] = await db
    .insert(learnerTeachers)
    .values({
      tenantId: tenant.id,
      learnerId: learner.id,
      teacherEmail: "t2@test.local",
      teacherUserId: teacher.id,
      invitedBy: parent.id,
      status: "ACCEPTED",
    } as any)
    .returning();
  const set = await getActiveSet(db, learner);
  await db.insert(baselineRequirements).values({
    requirementSetId: set.id,
    learnerId: learner.id,
    evidenceType: "teacher_assessment",
    relationshipRole: "teacher",
    relationshipId: rel.id,
    assessorUserId: teacher.id,
    requirementScope: "member_specific",
    required: true,
    source: "parent",
    waiverAllowed: true,
  } as any);
  await db.insert(teacherAssessments).values({
    tenantId: tenant.id,
    learnerId: learner.id,
    submittedBy: teacher.id,
    instrumentVersion: "teacher-v2",
    observations: "Strong verbal reasoning.",
    completedAt: new Date(),
  } as any);

  const ok = await loadBaselineReadiness(db, { learnerId: learner.id });
  assert.equal(ok.readiness.canFinalize, true);

  await db
    .update(learnerTeachers)
    .set({ status: "REVOKED", revokedAt: new Date() })
    .where(eq(learnerTeachers.id, rel.id));
  const revoked = await loadBaselineReadiness(db, { learnerId: learner.id });
  assert.equal(revoked.readiness.canFinalize, false);
  assert.ok(
    revoked.readiness.blockers.some((b) => b.code === "required_relationship_revoked"),
    JSON.stringify(revoked.readiness.blockers),
  );
});

// ── guardian consent (BD-1 item 2) ──────────────────────────────────────────

test("pure: missing guardian consent blocks start — even under an advisory start gate", () => {
  const inputs = makeInputs({
    parentAssessments: [parentRow()],
    guardianConsent: { active: false },
  });
  for (const startGate of ["strict", "advisory"] as const) {
    const { readiness } = evaluateBaselineReadiness(
      { set: makeSet({ startGate }), requirements: [parentReq] },
      inputs,
    );
    assert.equal(readiness.canStart, false, `startGate=${startGate}`);
    assert.ok(
      readiness.blockers.some((b) => b.code === "required_guardian_consent"),
      JSON.stringify(readiness.blockers),
    );
    assert.equal(readiness.status, "waiting_for_required_inputs");
    assert.ok(readiness.nextActions.some((a) => a.action === "record_consent"));
    // Consent blocks START only; an already-started run still finalizes.
    assert.equal(readiness.canFinalize, true);
  }
});

test("pure: active guardian consent (and unevaluated consent) never blocks", () => {
  const withConsent = evaluateBaselineReadiness(
    { set: makeSet(), requirements: [parentReq] },
    makeInputs({ parentAssessments: [parentRow()], guardianConsent: { active: true } }),
  );
  assert.equal(withConsent.readiness.canStart, true);
  assert.equal(withConsent.readiness.status, "ready");

  // Undefined = the caller did not evaluate consent (legacy/pure callers):
  // today's behavior exactly.
  const unevaluated = evaluateBaselineReadiness(
    { set: makeSet(), requirements: [parentReq] },
    makeInputs({ parentAssessments: [parentRow()] }),
  );
  assert.equal(unevaluated.readiness.canStart, true);
  assert.ok(!unevaluated.readiness.blockers.some((b) => b.code === "required_guardian_consent"));
});

test("db: loader fails closed without a consent row; granting consent flips; revoking re-blocks", { skip: SKIP }, async () => {
  const { parentAssessments, consents } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const { loadBaselineReadiness } = await import("../src/services/baseline-readiness.js");
  const { tenant, parent, learner } = await seedFamily({ withConsent: false });
  await db
    .insert(parentAssessments)
    .values(requirementGradeParentValues(tenant.id, learner.id, parent.id));

  const blocked = await loadBaselineReadiness(db, { learnerId: learner.id });
  assert.equal(blocked.readiness.canStart, false, "no consent row — fail closed");
  assert.ok(
    blocked.readiness.blockers.some((b) => b.code === "required_guardian_consent"),
    JSON.stringify(blocked.readiness.blockers),
  );

  const [consent] = await db
    .insert(consents)
    .values({
      tenantId: tenant.id,
      subjectId: learner.id,
      subjectType: "learner",
      consentType: "child_data_collection",
      granted: true,
      actorId: parent.id,
      actorRole: "parent",
      method: "in_app_attestation",
    } as any)
    .returning();
  const ready = await loadBaselineReadiness(db, { learnerId: learner.id });
  assert.equal(ready.readiness.canStart, true, JSON.stringify(ready.readiness.blockers));

  await db.update(consents).set({ revokedAt: new Date() }).where(eq(consents.id, consent.id));
  const revoked = await loadBaselineReadiness(db, { learnerId: learner.id });
  assert.equal(revoked.readiness.canStart, false);
  assert.ok(revoked.readiness.blockers.some((b) => b.code === "required_guardian_consent"));
});
