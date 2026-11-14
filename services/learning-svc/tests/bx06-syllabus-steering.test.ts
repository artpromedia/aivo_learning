/**
 * BX06 — the teacher's syllabus chooses the lesson (DB-backed).
 *
 * A teacher publishes a grade-4 syllabus whose objective this week is
 * CCSS 4.NBT.B.4, mapped (confirmed) to the graph skill
 * ccss-math.4.NBT.B.4. Against a real Postgres these cases prove:
 *   1. prepare for that child (the real Lesson Shell route) → the planner's
 *      target skill IS the mapped graph skill and the persisted plan's
 *      objectiveBinding names the teacher's objective;
 *   2. the same objective for a child delivered at level 2 → a bridge skill
 *      below it (its nearest prerequisite on the child's path), the teacher
 *      objective as the destination, servedRole "bridge";
 *   3. an unmappable objective → teacher_objective_unbound: the default walk
 *      runs, nothing is validated, no class claim;
 *   4. a revoked teacher's LEARNER-scope weekly plan stops steering on the
 *      next resolution (canonical tombstone over a still-ACCEPTED legacy
 *      link), while it steered before;
 *   5. teacherAlignment 'off' (parent setting, or the tenant default) →
 *      teacher-sourced targets do not steer and provenance records
 *      teacherTarget {visible: true, steering: false, reason:
 *      'teacher_alignment_off'}; a learner 'on' overrides a tenant 'off';
 *   6. contract B on rows learning-svc reads itself: a PROPOSED mapping
 *      steers only under tenants.settings.teacherObjectiveProposedMappingsSteer.
 *
 * The brain-svc resolver is stubbed at the HTTP boundary with the context
 * brain-svc builds from these same rows (objectiveDetails carrying the
 * flattened STEERING skillRefs + mappingStatus — contract C).
 *
 * Skipped when DATABASE_URL is unset.
 */
process.env.INTERNAL_SERVICE_TOKEN ??= "test-internal-token";
process.env.AIVO_FEATURE_WHY_LESSON_PANEL ??= "true";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { signJWT } from "@aivo/security";
import { buildLessonInstructionContract, checkLessonConformance } from "@aivo/pedagogy";
import { resolveInstructionalTarget, fetchObjectiveDetail } from "../src/services/instructional-target.js";
import { planAdaptiveLesson } from "../src/services/adaptive-lesson-planner.js";
import { flattenSkillRefs, mappingSteers, normalizeMappingStatus } from "../src/services/objective-skill-mapping.js";

import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1
const RUN = randomUUID().slice(0, 8);

type FetchFn = typeof fetch;
const originalFetch: FetchFn = globalThis.fetch;
function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" }, ...init });
}
function installBrainStub(context: () => Record<string, unknown>) {
  globalThis.fetch = (async (input: any) => {
    const url = typeof input === "string" ? input : (input?.url ?? String(input));
    if (url.includes("/curriculum-context")) return jsonResponse(context());
    return jsonResponse({}, { status: 404 });
  }) as FetchFn;
}
function restoreFetch() {
  globalThis.fetch = originalFetch;
}
function isoDay(offset: number): string {
  return new Date(Date.now() + offset * 24 * 3600_000).toISOString().slice(0, 10);
}

let db: any;
let closeDbFn: any;
let app: any;
const ids: Record<string, string> = {};

const NBT_TEXT = "Fluently add and subtract multi-digit whole numbers.";
const UNMAPPED_TEXT = "Talk about how numbers show up in your family's recipes.";

before(async () => {
  if (SKIP) return;
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const dbmod = await import("@aivo/db");
  closeDbFn = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const {
    tenants, users, learners, learnerTeachers, brainStates, learnerProfiles, subscriptions,
    curriculumSources, curriculumVersions, curriculumVersionUnits, curriculumUnitObjectives, curriculumObjectiveStandards,
  } = dbmod as any;

  const [tenant] = await db.insert(tenants).values({ name: `BX06 ${RUN}`, type: "B2C_FAMILY" }).returning();
  const [teacher] = await db.insert(users).values({ tenantId: tenant.id, name: "BX06 Teacher", role: "TEACHER", email: `bx06-t-${RUN}@test.local` }).returning();
  const [parent] = await db.insert(users).values({ tenantId: tenant.id, name: "BX06 Parent", role: "PARENT", email: `bx06-p-${RUN}@test.local` }).returning();
  const [child] = await db.insert(users).values({ tenantId: tenant.id, name: "BX06 Learner", role: "LEARNER", email: `bx06-l-${RUN}@test.local` }).returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: tenant.id, userId: child.id, parentId: parent.id, name: "BX06 Learner", gradeLevel: "4", schoolingMode: "in_school" })
    .returning();
  await db.insert(learnerTeachers).values({
    tenantId: tenant.id,
    learnerId: learner.id,
    teacherEmail: `bx06-t-${RUN}@test.local`,
    teacherUserId: teacher.id,
    invitedBy: parent.id,
    status: "ACCEPTED",
  });
  await db.insert(brainStates).values({
    tenantId: tenant.id,
    learnerId: learner.id,
    masteryLevels: { math: 0.5 },
    functioningLevelProfile: { level: "STANDARD" },
    activeAccommodations: [],
    curriculumAlignment: { grade_band: "4" },
    approvalStatus: "approved",
    version: 1,
  });
  await db.insert(learnerProfiles).values({ learnerId: learner.id, tenantId: tenant.id, thetaPlacement: 0, subjectThetas: { math: 0 } });
  await db.insert(subscriptions).values({
    tenantId: tenant.id,
    userId: parent.id,
    plan: "premium",
    stripeStatus: "active",
    currentPeriodEnd: new Date(Date.now() + 30 * 24 * 3600 * 1000),
  });

  // The teacher's published grade-4 syllabus: this week's unit and objectives.
  const [source] = await db
    .insert(curriculumSources)
    .values({ tenantId: tenant.id, authorityType: "classroom_teacher", authorityRef: teacher.id, authorityName: "BX06 Teacher", sourceType: "teacher_supplied" })
    .returning();
  const [version] = await db
    .insert(curriculumVersions)
    .values({ sourceId: source.id, tenantId: tenant.id, subject: "math", gradeLevel: "4", title: `Grade 4 Math ${RUN}`, status: "PUBLISHED", createdBy: teacher.id })
    .returning();
  const [unit] = await db
    .insert(curriculumVersionUnits)
    .values({ versionId: version.id, termNumber: 1, orderIndex: 0, title: "Multi-digit addition", durationWeeks: 2 })
    .returning();
  const [nbt] = await db
    .insert(curriculumUnitObjectives)
    .values({
      unitId: unit.id,
      orderIndex: 0,
      objectiveText: NBT_TEXT,
      skillRefs: [{ graph: "ccss-math-1-8", skillId: "ccss-math.4.NBT.B.4" }],
      mappingSource: "standard",
      mappingStatus: "confirmed",
      mappedAt: new Date(),
    })
    .returning();
  await db.insert(curriculumObjectiveStandards).values({ objectiveId: nbt.id, standardCode: "4.NBT.B.4", validationStatus: "valid" });
  const [unmapped] = await db
    .insert(curriculumUnitObjectives)
    .values({ unitId: unit.id, orderIndex: 1, objectiveText: UNMAPPED_TEXT, mappingSource: "teacher", mappingStatus: "unmapped" })
    .returning();
  const [proposed] = await db
    .insert(curriculumUnitObjectives)
    .values({
      unitId: unit.id,
      orderIndex: 2,
      objectiveText: "Add within 1000 using place value.",
      skillRefs: ["ccss-math.2.NBT.B.5"],
      mappingSource: "model",
      mappingStatus: "proposed",
      mappingConfidence: 0.71,
    })
    .returning();

  Object.assign(ids, {
    tenantId: tenant.id,
    teacherId: teacher.id,
    parentId: parent.id,
    learnerId: learner.id,
    versionId: version.id,
    unitId: unit.id,
    sourceId: source.id,
    nbtObjectiveId: nbt.id,
    unmappedObjectiveId: unmapped.id,
    proposedObjectiveId: proposed.id,
    parentToken: await signJWT({ sub: parent.id, tenantId: tenant.id, role: "PARENT" }),
  });
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
});

after(async () => {
  restoreFetch();
  if (app) await app.close();
  if (!db) return;
  const dbmod = await import("@aivo/db");
  const { eq, inArray } = await import("drizzle-orm");
  const d = dbmod as any;
  const sessions = await db.select({ id: d.lessonSessions.id }).from(d.lessonSessions).where(eq(d.lessonSessions.learnerId, ids.learnerId));
  const sessionIds = sessions.map((r: any) => r.id);
  const safe = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
    } catch {
      /* best-effort cleanup: unique-run fixtures never collide */
    }
  };
  if (sessionIds.length) {
    for (const t of [d.adaptiveExplainabilityEvents, d.adaptiveLessonPlans, d.adaptiveNextActionDecisions]) {
      await safe(() => db.delete(t).where(inArray(t.lessonSessionId, sessionIds)));
    }
  }
  await safe(() => db.delete(d.lessonSessions).where(eq(d.lessonSessions.learnerId, ids.learnerId)));
  await safe(() => db.delete(d.weeklyPlans).where(eq(d.weeklyPlans.tenantId, ids.tenantId)));
  await safe(() => db.delete(d.learnerSettings).where(eq(d.learnerSettings.learnerId, ids.learnerId)));
  await safe(() => db.delete(d.learnerAccessGrants).where(eq(d.learnerAccessGrants.learnerId, ids.learnerId)));
  await safe(() => db.delete(d.learnerTeachers).where(eq(d.learnerTeachers.learnerId, ids.learnerId)));
  await safe(() =>
    db.delete(d.curriculumObjectiveStandards).where(inArray(d.curriculumObjectiveStandards.objectiveId, [ids.nbtObjectiveId, ids.unmappedObjectiveId, ids.proposedObjectiveId])),
  );
  await safe(() => db.delete(d.curriculumUnitObjectives).where(eq(d.curriculumUnitObjectives.unitId, ids.unitId)));
  await safe(() => db.delete(d.curriculumVersionUnits).where(eq(d.curriculumVersionUnits.versionId, ids.versionId)));
  await safe(() => db.delete(d.curriculumVersions).where(eq(d.curriculumVersions.id, ids.versionId)));
  await safe(() => db.delete(d.curriculumSources).where(eq(d.curriculumSources.id, ids.sourceId)));
  await safe(() => closeDbFn(db));
});

/**
 * What brain-svc's resolver serves for this learner (contract C): the
 * active unit's objectives, each with ONLY its steering skill refs
 * (flattened) and its mapping status. `first` puts one objective first.
 */
async function brainContext(first: string, opts: { proposedMappingsSteer?: boolean } = {}): Promise<Record<string, unknown>> {
  const { curriculumUnitObjectives } = (await import("@aivo/db")) as any;
  const { eq } = await import("drizzle-orm");
  const rows = await db.select().from(curriculumUnitObjectives).where(eq(curriculumUnitObjectives.unitId, ids.unitId));
  rows.sort((a: any, b: any) => (a.id === first ? -1 : b.id === first ? 1 : a.orderIndex - b.orderIndex));
  const objectiveDetails = rows.map((o: any) => {
    const refs = flattenSkillRefs(o.skillRefs);
    const status = normalizeMappingStatus(o.mappingStatus, refs);
    return {
      id: o.id,
      text: o.objectiveText,
      requirement: "required",
      standardCodes: o.id === ids.nbtObjectiveId ? ["4.NBT.B.4"] : [],
      skillRefs: mappingSteers(status, opts.proposedMappingsSteer === true) ? refs : [],
      mappingStatus: status,
    };
  });
  return {
    learnerId: ids.learnerId,
    tenantId: ids.tenantId,
    subject: "math",
    schoolingMode: "in_school",
    deliveryMode: "school_sync",
    curriculumSource: "teacher_uploaded_plan",
    curriculumSourceId: ids.sourceId,
    curriculumVersionId: ids.versionId,
    sourceStatus: "published",
    gradeLevel: "4",
    activeUnit: "Multi-digit addition",
    activeUnitId: ids.unitId,
    resolutionState: "resolved",
    resolverVersion: "curriculum-resolver/2",
    resolutionHash: `sha256:${"c".repeat(64)}`,
    standards: first === ids.nbtObjectiveId ? ["4.NBT.B.4"] : [],
    objectiveDetails,
    provenance: {
      schoolingMode: "in_school",
      deliveryMode: "school_sync",
      curriculumSource: "teacher_uploaded_plan",
      gradeLevel: "4",
      unit: "Multi-digit addition",
      unitId: ids.unitId,
      objectiveIds: objectiveDetails.map((o: any) => o.id),
      curriculumVersionId: ids.versionId,
      effectiveDate: isoDay(0),
      degradationReason: null,
    },
    degradationReason: null,
    fallbackUsed: false,
  };
}

async function resolve(first: string) {
  const ctx = await brainContext(first);
  installBrainStub(() => ctx);
  try {
    return await resolveInstructionalTarget({ learnerId: ids.learnerId, subject: "math", tenantId: ids.tenantId, db, on: isoDay(0) });
  } finally {
    restoreFetch();
  }
}

function plan(canonical: any, deliveryLevel: string) {
  return planAdaptiveLesson({
    learnerId: ids.learnerId,
    tenantId: ids.tenantId,
    tutorSlug: "nova",
    subject: "math",
    alignment: { grade_band: "4", delivery_level: deliveryLevel },
    learnerGradeLevel: "4",
    functioningLevel: "STANDARD",
    activeAccommodations: [],
    scaffoldLevels: null,
    masteredSkillIds: new Set(),
    recentSkillIds: new Set(),
    canonicalCurriculumTarget: canonical,
  });
}

async function setAlignment(learnerPref: "on" | "off" | null, tenantDefault: "on" | "off" | null) {
  const d = (await import("@aivo/db")) as any;
  const { eq } = await import("drizzle-orm");
  await db.delete(d.learnerSettings).where(eq(d.learnerSettings.learnerId, ids.learnerId));
  if (learnerPref) {
    await db.insert(d.learnerSettings).values({ learnerId: ids.learnerId, alignmentPreferences: { teacherAlignment: learnerPref }, updatedBy: ids.parentId });
  }
  await db
    .update(d.tenants)
    .set({ settings: tenantDefault ? { teacherAlignmentDefault: tenantDefault } : {} })
    .where(eq(d.tenants.id, ids.tenantId));
}

test("1. prepare for the child: the planner's target skill IS the mapped graph skill; objectiveBinding names the teacher objective", { skip: SKIP }, async () => {
  const ctx = await brainContext(ids.nbtObjectiveId);
  installBrainStub(() => ctx);
  let body: any;
  try {
    const res = await app.inject({
      method: "POST",
      url: "/api/learning/lesson-shell/prepare",
      headers: { authorization: `Bearer ${ids.parentToken}` },
      payload: { learnerId: ids.learnerId, tutorSlug: "nova" },
    });
    assert.equal(res.statusCode, 200, res.body.slice(0, 400));
    body = res.json();
    assert.equal(body.status, "ready", JSON.stringify(body).slice(0, 400));
  } finally {
    restoreFetch();
  }
  const d = (await import("@aivo/db")) as any;
  const { eq } = await import("drizzle-orm");
  const [planRow] = await db.select().from(d.adaptiveLessonPlans).where(eq(d.adaptiveLessonPlans.lessonSessionId, body.sessionId));
  assert.ok(planRow, "the prepared plan row persisted");
  const target = planRow.targetStandard as Record<string, any>;
  assert.equal(target.targetSkillId, "ccss-math.4.NBT.B.4");
  assert.equal(target.targetStatus, "validated");
  assert.equal(target.lessonObjective, NBT_TEXT);
  assert.equal(target.objectiveBinding.state, "bound");
  assert.equal(target.objectiveBinding.objectiveId, ids.nbtObjectiveId);
  assert.deepEqual(target.objectiveBinding.mappedSkillIds, ["ccss-math.4.NBT.B.4"]);
  const [decision] = await db.select().from(d.adaptiveNextActionDecisions).where(eq(d.adaptiveNextActionDecisions.lessonSessionId, body.sessionId));
  assert.equal(decision.selectedSkillId, "ccss-math.4.NBT.B.4");
  assert.ok((decision.selectionReasonCodes as string[]).includes("canonical-target-focus"));
  // The persisted contract carries the binding; the session provenance
  // records the steering teacher target.
  assert.equal((planRow.instructionContract as any).curriculum.objectiveBinding.state, "bound");
  const [session] = await db.select().from(d.lessonSessions).where(eq(d.lessonSessions.id, body.sessionId));
  const prov = session.curriculumProvenance as Record<string, any>;
  assert.equal(prov.teacherTarget.steering, true);
  assert.equal(prov.teacherTarget.objectiveId, ids.nbtObjectiveId);
  assert.deepEqual(session.curriculumObjectiveIds[0], ids.nbtObjectiveId);
  // The planner's binding verdict is persisted with the provenance, and the
  // learner wire carries only the learner-safe subset (no path distance or
  // skill ids — those stay on adult surfaces).
  assert.equal(prov.objectiveBinding.state, "bound");
  assert.equal(prov.objectiveBinding.objectiveId, ids.nbtObjectiveId);
  assert.deepEqual(body.objectiveBinding, { state: "bound", classClaimAllowed: true });
});

test("1b. prepare with an unmappable objective: the learner wire and the persisted provenance say unbound, no class claim", { skip: SKIP }, async () => {
  const ctx = await brainContext(ids.unmappedObjectiveId);
  installBrainStub(() => ctx);
  let body: any;
  try {
    const res = await app.inject({
      method: "POST",
      url: "/api/learning/lesson-shell/prepare",
      headers: { authorization: `Bearer ${ids.parentToken}` },
      payload: { learnerId: ids.learnerId, tutorSlug: "nova" },
    });
    assert.equal(res.statusCode, 200, res.body.slice(0, 400));
    body = res.json();
    assert.equal(body.status, "ready", JSON.stringify(body).slice(0, 400));
  } finally {
    restoreFetch();
  }
  assert.deepEqual(body.objectiveBinding, { state: "unbound", classClaimAllowed: false });
  assert.equal(body.whyLesson, null, "no 'your class is working on' card for a lesson that is not the class objective");
  const d = (await import("@aivo/db")) as any;
  const { eq } = await import("drizzle-orm");
  const [session] = await db.select().from(d.lessonSessions).where(eq(d.lessonSessions.id, body.sessionId));
  const prov = session.curriculumProvenance as Record<string, any>;
  assert.equal(prov.objectiveBinding.state, "unbound");
  assert.equal(prov.objectiveBinding.classClaimAllowed, false);
  assert.equal(prov.objectiveBinding.objectiveId, ids.unmappedObjectiveId, "the teacher objective stays named for adults");
});

test("2. the same objective at delivery level 2 → a bridge skill below it, servedRole bridge, teacher objective as destination", { skip: SKIP }, async () => {
  const bundle = await resolve(ids.nbtObjectiveId);
  assert.deepEqual(bundle.canonicalForPlanner?.skillRefs, ["ccss-math.4.NBT.B.4"]);
  const p = plan(bundle.canonicalForPlanner, "2")!;
  assert.equal(p.skill?.skillId, "ccss-math.2.NBT.A.1");
  assert.equal(p.curriculumTarget?.targetStatus, "bridge_only");
  assert.equal(p.curriculumTarget?.creditsTargetGrade, false);
  assert.equal(p.objectiveBinding?.state, "bridge");
  assert.equal(p.objectiveBinding?.objectiveId, ids.nbtObjectiveId);
  assert.equal(p.objectiveBinding?.destinationSkillId, "ccss-math.4.NBT.B.4");
  assert.equal(p.curriculumTarget?.lessonObjective, `Building toward this week's class topic: ${NBT_TEXT}`);
  const contract = buildLessonInstructionContract({
    builtAt: new Date().toISOString(),
    scope: {
      tenantId: ids.tenantId, learnerId: ids.learnerId, tutorSlug: "nova", subject: "math", subjectKey: "math", mode: "lesson",
      profileRevisionId: null, profileVersion: null, profileReviewStatus: null, brainStateId: null, brainVersion: null, brainApprovalStatus: null, consentEffective: null,
    },
    curriculum: {
      target: p.curriculumTarget, enrolledGrade: "4", targetGrade: "4", deliveryLevel: "2", gradeTargetSource: p.targets.source,
      curriculumVersionId: ids.versionId, unitId: ids.unitId, objectiveId: ids.nbtObjectiveId, sourceType: "teacher_uploaded_plan", plannerTargetSource: bundle.plannerTargetSource,
    },
    skills: {
      targetSkill: { id: p.skill!.skillId, title: p.skill!.title, gradeBand: p.skill!.gradeBand, standardCode: p.skill!.frameworkRefs[0]?.code ?? null },
      bridgeSkills: p.prerequisiteBridge.map((b) => ({ id: b.skillId, title: b.title, gradeBand: b.gradeBand ?? "", standardCode: b.standardCode, reason: b.reason })),
    },
    access: { plan: p.accessPlan, scaffoldRung: p.scaffoldRung },
    language: { instructionLanguage: "en" },
    sequence: { scoringMode: "graded" },
    provenance: { plannerVersion: p.plannerVersion, sequencerVersion: p.skillDecision.sequencerVersion, selectionReasonCodes: p.skillDecision.selectionReasonCodes, scriptMode: "llm_preferred" },
  });
  const served = checkLessonConformance(contract, { skillCode: "ccss-math.2.NBT.A.1", locale: "en", contentSource: "generated" });
  assert.equal(served.servedRole, "bridge");
  assert.equal(contract.curriculum.objectiveBinding?.destinationSkillId, "ccss-math.4.NBT.B.4");
});

test("3. an unmappable objective → teacher_objective_unbound: default walk, never validated, no class claim", { skip: SKIP }, async () => {
  const bundle = await resolve(ids.unmappedObjectiveId);
  assert.equal(bundle.canonicalForPlanner?.objectiveId, ids.unmappedObjectiveId);
  assert.equal(bundle.canonicalForPlanner?.unboundReason, "teacher_objective_unbound");
  assert.deepEqual(bundle.canonicalForPlanner?.skillRefs, []);
  assert.equal(bundle.teacherTarget?.steering, false);
  assert.equal(bundle.teacherTarget?.reason, "teacher_objective_unbound");
  assert.equal((bundle.provenance.curriculumProvenance.teacherTarget as any).reason, "teacher_objective_unbound");
  const p = plan(bundle.canonicalForPlanner, "4")!;
  assert.equal(p.skillDecision.canonicalFocus, undefined, "nothing steered the walk");
  assert.notEqual(p.curriculumTarget?.targetStatus, "validated");
  assert.notEqual(p.curriculumTarget?.lessonObjective, UNMAPPED_TEXT);
  assert.equal(p.objectiveBinding?.state, "unbound");
  assert.equal(p.objectiveBinding?.reason, "teacher_objective_unbound");
  assert.equal(p.objectiveBinding?.objectiveId, ids.unmappedObjectiveId, "the teacher objective stays named in provenance");
});

test("4. a revoked teacher's LEARNER-scope weekly plan stops steering on the next resolution", { skip: SKIP }, async () => {
  const d = (await import("@aivo/db")) as any;
  const { eq, and } = await import("drizzle-orm");
  await setAlignment(null, null);
  const [weekly] = await db
    .insert(d.weeklyPlans)
    .values({
      tenantId: ids.tenantId,
      createdBy: ids.teacherId,
      scopeType: "LEARNER",
      scopeId: ids.learnerId,
      subject: "math",
      weekStart: isoDay(-2),
      weekEnd: isoDay(4),
      objectives: [
        {
          orderIndex: 0,
          text: "Add multi-digit numbers with regrouping",
          skillRefs: [{ graph: "ccss-math-1-8", skillId: "ccss-math.4.NBT.B.4" }],
          standardCodes: ["4.NBT.B.4"],
          mappingSource: "standard",
          mappingStatus: "confirmed",
        },
      ],
      state: "READY",
    })
    .returning();
  try {
    const live = await resolve(ids.unmappedObjectiveId);
    assert.equal(live.plannerTargetSource, "weekly_plan");
    assert.equal(live.weeklyPlan?.id, weekly.id);
    assert.equal(live.canonicalForPlanner?.objectiveText, "Add multi-digit numbers with regrouping");
    assert.deepEqual(live.canonicalForPlanner?.skillRefs, ["ccss-math.4.NBT.B.4"]);
    assert.deepEqual(live.canonicalForPlanner?.standardCodes, ["4.NBT.B.4"]);
    assert.equal(plan(live.canonicalForPlanner, "4")!.skill?.skillId, "ccss-math.4.NBT.B.4");

    // The parent revokes the teacher in the canonical grants ledger; the
    // legacy learner_teachers link is still ACCEPTED (the tombstone wins).
    await db.insert(d.learnerAccessGrants).values({
      tenantId: ids.tenantId,
      learnerId: ids.learnerId,
      grantedBy: ids.parentId,
      userId: ids.teacherId,
      relationship: "parent_invited_teacher",
      invitationSource: "parent_invited",
      status: "REVOKED",
    });
    const revoked = await resolve(ids.unmappedObjectiveId);
    assert.equal(revoked.weeklyPlan, null, "the revoked teacher's plan no longer applies");
    assert.equal(revoked.plannerTargetSource, "resolver");
    assert.equal(revoked.canonicalForPlanner?.objectiveId, ids.unmappedObjectiveId);
  } finally {
    await db.delete(d.learnerAccessGrants).where(and(eq(d.learnerAccessGrants.learnerId, ids.learnerId), eq(d.learnerAccessGrants.userId, ids.teacherId)));
    await db.delete(d.weeklyPlans).where(eq(d.weeklyPlans.id, weekly.id));
  }
});

test("5. teacherAlignment off → teacher targets do not steer; provenance records teacher_alignment_off", { skip: SKIP }, async () => {
  const d = (await import("@aivo/db")) as any;
  const { eq } = await import("drizzle-orm");
  const [weekly] = await db
    .insert(d.weeklyPlans)
    .values({
      tenantId: ids.tenantId,
      createdBy: ids.teacherId,
      scopeType: "LEARNER",
      scopeId: ids.learnerId,
      subject: "math",
      weekStart: isoDay(-2),
      weekEnd: isoDay(4),
      objectives: [{ orderIndex: 0, text: "Weekly objective", skillRefs: ["ccss-math.4.NBT.B.4"], mappingStatus: "confirmed" }],
      state: "READY",
    })
    .returning();
  try {
    // Parent turns it off.
    await setAlignment("off", null);
    const off = await resolve(ids.nbtObjectiveId);
    assert.equal(off.canonicalForPlanner, null, "neither the weekly plan nor the teacher syllabus steers");
    assert.equal(off.plannerTargetSource, "none");
    assert.ok(off.weeklyPlan, "the teacher's plan stays visible");
    assert.deepEqual(
      { visible: off.teacherTarget?.visible, steering: off.teacherTarget?.steering, reason: off.teacherTarget?.reason },
      { visible: true, steering: false, reason: "teacher_alignment_off" },
    );
    assert.equal(off.teacherTarget?.teacherAlignmentSource, "learner_setting");
    const persisted = off.provenance.curriculumProvenance.teacherTarget as any;
    assert.equal(persisted.reason, "teacher_alignment_off");
    assert.equal(persisted.steering, false);
    const p = plan(off.canonicalForPlanner, "4")!;
    assert.equal(p.objectiveBinding, null);
    assert.equal(p.skillDecision.canonicalFocus, undefined);

    // Through the real prepare route: the teacher's objective is visible,
    // not steering, so its ids are not pinned to the lesson.
    const ctx = await brainContext(ids.nbtObjectiveId);
    installBrainStub(() => ctx);
    let prepared: any;
    try {
      const res = await app.inject({
        method: "POST",
        url: "/api/learning/lesson-shell/prepare",
        headers: { authorization: `Bearer ${ids.parentToken}` },
        payload: { learnerId: ids.learnerId, tutorSlug: "nova" },
      });
      assert.equal(res.statusCode, 200, res.body.slice(0, 400));
      prepared = res.json();
      assert.equal(prepared.status, "ready", JSON.stringify(prepared).slice(0, 400));
    } finally {
      restoreFetch();
    }
    const [offSession] = await db.select().from(d.lessonSessions).where(eq(d.lessonSessions.id, prepared.sessionId));
    assert.equal((offSession.curriculumProvenance as any).teacherTarget.reason, "teacher_alignment_off");
    assert.ok(
      !offSession.curriculumObjectiveIds || !offSession.curriculumObjectiveIds.includes(ids.nbtObjectiveId),
      "alignment off: the teacher objective is not pinned to this lesson",
    );

    // Tenant default off, no learner choice → off; a learner 'on' wins.
    await setAlignment(null, "off");
    const tenantOff = await resolve(ids.nbtObjectiveId);
    assert.equal(tenantOff.teacherTarget?.reason, "teacher_alignment_off");
    assert.equal(tenantOff.teacherTarget?.teacherAlignmentSource, "tenant_default");
    await setAlignment("on", "off");
    const learnerOn = await resolve(ids.nbtObjectiveId);
    assert.equal(learnerOn.plannerTargetSource, "weekly_plan");
    assert.equal(learnerOn.teacherTarget?.steering, true);
    assert.equal(learnerOn.teacherTarget?.reason, null);
  } finally {
    await setAlignment(null, null);
    await db.delete(d.weeklyPlans).where(eq(d.weeklyPlans.id, weekly.id));
  }
});

test("6. contract B on rows learning-svc reads: a PROPOSED mapping steers only under the tenant policy", { skip: SKIP }, async () => {
  const strict = await fetchObjectiveDetail(db, ids.proposedObjectiveId, ids.versionId);
  assert.equal(strict?.mappingStatus, "proposed");
  assert.deepEqual(strict?.skillRefs, []);
  const lenient = await fetchObjectiveDetail(db, ids.proposedObjectiveId, ids.versionId, { proposedMappingsSteer: true });
  assert.deepEqual(lenient?.skillRefs, ["ccss-math.2.NBT.B.5"]);
  const confirmed = await fetchObjectiveDetail(db, ids.nbtObjectiveId, ids.versionId);
  assert.deepEqual(confirmed?.skillRefs, ["ccss-math.4.NBT.B.4"], "{graph, skillId} objects flatten to bare ids");
  assert.deepEqual(confirmed?.standardCodes, ["4.NBT.B.4"]);
  const unmapped = await fetchObjectiveDetail(db, ids.unmappedObjectiveId, ids.versionId, { proposedMappingsSteer: true });
  assert.deepEqual(unmapped?.skillRefs, []);
});

test("7. weekly progression: a BRIDGE session never completes the class objective; unbound practice only defers it", { skip: SKIP }, async () => {
  const d = (await import("@aivo/db")) as any;
  const { eq } = await import("drizzle-orm");
  await setAlignment(null, null);
  const [weekly] = await db
    .insert(d.weeklyPlans)
    .values({
      tenantId: ids.tenantId,
      createdBy: ids.teacherId,
      scopeType: "LEARNER",
      scopeId: ids.learnerId,
      subject: "math",
      weekStart: isoDay(-2),
      weekEnd: isoDay(4),
      objectives: [
        { orderIndex: 0, text: "Add multi-digit numbers with regrouping", skillRefs: ["ccss-math.4.NBT.B.4"], standardCodes: ["4.NBT.B.4"], mappingStatus: "confirmed" },
        { orderIndex: 1, text: "Second objective of the week", skillRefs: ["ccss-math.2.NBT.B.5"], mappingStatus: "confirmed" },
      ],
      state: "READY",
    })
    .returning();
  const sessionIds: string[] = [];
  const complete = async (objectiveIndex: number, bindingState: string | null) => {
    const [row] = await db
      .insert(d.lessonSessions)
      .values({
        tenantId: ids.tenantId,
        learnerId: ids.learnerId,
        tutorSku: "math-tutor",
        subject: "math",
        status: "COMPLETED",
        curriculumProvenance: {
          // What the lesson shell persists at launch: the plan AND the exact
          // revision. A position without its revision is not evidence (SG07).
          weeklyPlan: { id: weekly.id, revision: Number(weekly.revision), objectiveIndex },
          ...(bindingState ? { objectiveBinding: { state: bindingState } } : {}),
        },
      })
      .returning();
    sessionIds.push(row.id);
  };
  try {
    const fresh = await resolve(ids.nbtObjectiveId);
    assert.equal(fresh.weeklyPlan?.selectedObjective.index, 0);

    // A delivery-level-2 child completes a BRIDGE lesson toward objective 0:
    // the class objective is still the one selected next time.
    await complete(0, "bridge");
    const afterBridge = await resolve(ids.nbtObjectiveId);
    assert.equal(afterBridge.weeklyPlan?.selectedObjective.index, 0, "a bridge session credits nothing");
    assert.equal(afterBridge.weeklyPlan?.selectedObjective.allCompleted, false);
    assert.deepEqual(afterBridge.canonicalForPlanner?.skillRefs, ["ccss-math.4.NBT.B.4"]);

    // Unbound practice on objective 0 does not complete it — it defers it
    // behind objective 1 (no evidence), and it comes back once 1 is done.
    await complete(0, "unbound");
    const afterUnbound = await resolve(ids.nbtObjectiveId);
    assert.equal(afterUnbound.weeklyPlan?.selectedObjective.index, 1);
    assert.equal(afterUnbound.weeklyPlan?.selectedObjective.allCompleted, false);
    await complete(1, "bound");
    const back = await resolve(ids.nbtObjectiveId);
    assert.equal(back.weeklyPlan?.selectedObjective.index, 0, "the deferred objective is still open");
    assert.equal(back.weeklyPlan?.selectedObjective.allCompleted, false);

    // Only a session that TAUGHT it (bound — or a pre-BX06 row with no
    // binding) completes it.
    await complete(0, null);
    const done = await resolve(ids.nbtObjectiveId);
    assert.equal(done.weeklyPlan?.selectedObjective.allCompleted, true);
  } finally {
    for (const id of sessionIds) await db.delete(d.lessonSessions).where(eq(d.lessonSessions.id, id));
    await db.delete(d.weeklyPlans).where(eq(d.weeklyPlans.id, weekly.id));
  }
});

test("7b. SG07: a correction under the same plan id never lets an old completion skip the objective now at that position", { skip: SKIP }, async () => {
  const d = (await import("@aivo/db")) as any;
  const { eq } = await import("drizzle-orm");
  await setAlignment(null, null);
  const mapped = { skillRefs: ["ccss-math.4.NBT.B.4"], standardCodes: ["4.NBT.B.4"], mappingStatus: "confirmed" };
  const rev1 = d.assignWeeklyObjectiveIds(
    [
      { text: "Add multi-digit numbers with regrouping", ...mapped },
      { text: "Second objective of the week", skillRefs: ["ccss-math.2.NBT.B.5"], mappingStatus: "confirmed" },
    ],
    null,
    1,
  );
  const [weekly] = await db
    .insert(d.weeklyPlans)
    .values({
      tenantId: ids.tenantId,
      createdBy: ids.teacherId,
      scopeType: "LEARNER",
      scopeId: ids.learnerId,
      subject: "math",
      weekStart: isoDay(-2),
      weekEnd: isoDay(4),
      objectives: rev1,
      state: "READY",
      revision: 1,
    })
    .returning();
  const sessionIds: string[] = [];
  try {
    // The real resolver names the objective by its stable id + wording digest…
    const first = await resolve(ids.nbtObjectiveId);
    const picked = first.weeklyPlan?.selectedObjective;
    assert.equal(picked?.index, 0);
    assert.equal(picked?.planObjectiveId, rev1[0].id);
    assert.equal(picked?.objectiveContentHash, d.weeklyObjectiveContentHash(rev1[0].text));
    // …and the session persists exactly that (the lesson shell's block).
    const [row] = await db
      .insert(d.lessonSessions)
      .values({
        tenantId: ids.tenantId,
        learnerId: ids.learnerId,
        tutorSku: "math-tutor",
        subject: "math",
        status: "COMPLETED",
        curriculumProvenance: {
          weeklyPlan: {
            id: weekly.id,
            revision: first.weeklyPlan!.revision,
            objectiveIndex: picked!.index,
            planObjectiveId: picked!.planObjectiveId,
            objectiveContentHash: picked!.objectiveContentHash,
            objectiveText: picked!.text,
          },
          objectiveBinding: { state: "bound" },
        },
      })
      .returning();
    sessionIds.push(row.id);
    assert.equal((await resolve(ids.nbtObjectiveId)).weeklyPlan?.selectedObjective.index, 1, "objective 0 is done");

    // The teacher REPLACES objective 0 and keeps the second one (revision 2).
    const rev2 = d.assignWeeklyObjectiveIds(
      [{ text: "Subtract multi-digit numbers with regrouping", ...mapped }, { text: "Second objective of the week" }],
      rev1,
      2,
    ).map((o: any, i: number) => ({ ...rev1[i], ...o }));
    assert.notEqual(rev2[0].id, rev1[0].id);
    assert.equal(rev2[1].id, rev1[1].id);
    await db.update(d.weeklyPlans).set({ objectives: rev2, revision: 2 }).where(eq(d.weeklyPlans.id, weekly.id));
    const afterEdit = await resolve(ids.nbtObjectiveId);
    assert.equal(afterEdit.weeklyPlan?.revision, 2);
    assert.equal(afterEdit.weeklyPlan?.selectedObjective.index, 0, "the replacement is served, not skipped");
    assert.equal(afterEdit.weeklyPlan?.selectedObjective.text, "Subtract multi-digit numbers with regrouping");
    assert.equal(afterEdit.weeklyPlan?.selectedObjective.planObjectiveId, rev2[0].id);
    assert.equal(afterEdit.weeklyPlan?.selectedObjective.allCompleted, false);

    // The teacher then only REORDERS (revision 3): the old completion still
    // belongs to no current objective, and nothing moves onto position 0's occupant.
    const rev3 = d.assignWeeklyObjectiveIds([{ ...rev2[1] }, { ...rev2[0] }], rev2, 3);
    assert.deepEqual(rev3.map((o: any) => o.id), [rev2[1].id, rev2[0].id]);
    await db.update(d.weeklyPlans).set({ objectives: rev3, revision: 3 }).where(eq(d.weeklyPlans.id, weekly.id));
    const afterMove = await resolve(ids.nbtObjectiveId);
    assert.equal(afterMove.weeklyPlan?.selectedObjective.index, 0);
    assert.equal(afterMove.weeklyPlan?.selectedObjective.planObjectiveId, rev1[1].id);
  } finally {
    for (const id of sessionIds) await db.delete(d.lessonSessions).where(eq(d.lessonSessions.id, id));
    await db.delete(d.weeklyPlans).where(eq(d.weeklyPlans.id, weekly.id));
  }
});
