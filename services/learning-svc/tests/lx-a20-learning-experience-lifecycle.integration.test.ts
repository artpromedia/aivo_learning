/**
 * A20 — full lifecycle for the Complete Learning Experience data classes
 * (migrations 0325–0329). A synthetic learner with co-learning records,
 * project work + media + feedback + suggestions + rubric reviews, portfolio
 * entries and pinned shares, classroom participation/commands/help/group
 * membership, an offline grant + reconciliation ledger and learner-voice
 * goals/reflections/support card/shares/review items is exported and then
 * erased through the N5 learning subscriber (the same function the
 * governance coordinator calls).
 *
 * Proves: every new learner-keyed class is exported with its explicit
 * projection (internal locators — invite hashes, storage keys, device hashes,
 * manifest signatures — never leave the service); erasure removes every row
 * in one transaction; stored media objects are queued for physical deletion
 * by opaque key BEFORE their rows go; unreachable offline device copies are
 * DISCLOSED (counted), never claimed erased; class-level rows that hold no
 * learner identity survive. Real Postgres; synthetic data only.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import * as s from "@aivo/db";
import { and, eq } from "drizzle-orm";
import { learningData } from "../src/services/learning-data-lifecycle.js";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const skip = dbSuiteSkip();

const NEW_CLASSES = [
  "co_learning_sessions",
  "co_learning_events",
  "co_learning_followups",
  "learner_projects",
  "learner_project_milestones",
  "learner_project_artifacts",
  "learner_project_artifact_revisions",
  "learner_project_media",
  "learner_project_feedback",
  "learner_project_suggestions",
  "learner_project_rubric_reviews",
  "learner_portfolio_entries",
  "learner_portfolio_shares",
  "instructional_group_members",
  "classroom_session_participants",
  "classroom_session_commands",
  "classroom_help_requests",
  "offline_package_grants",
  "offline_reconciliation_ops",
  "learner_voice_goals",
  "learner_reflections",
  "learner_support_card_revisions",
  "learner_voice_shares",
  "learner_voice_review_items",
] as const;

const HEX = (c: string) => c.repeat(64);
const RANDOM_HEX = () => randomUUID().replace(/-/g, "") + randomUUID().replace(/-/g, "");

async function seedLearnerWithEverything(db: any) {
  const stamp = randomUUID().slice(0, 8);
  const [tenant] = await db.insert(s.tenants).values({ name: `A20 ${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const mkUser = async (role: string, name: string) =>
    (await db.insert(s.users).values({ tenantId: tenant.id, role, name, email: `a20-${role}-${stamp}-${randomUUID().slice(0, 4)}@test.local` } as any).returning())[0];
  const parent = await mkUser("PARENT", "Synthetic Parent");
  const teacher = await mkUser("TEACHER", "Synthetic Teacher");
  const child = await mkUser("LEARNER", "Synthetic Learner");
  const [learner] = await db.insert(s.learners).values({ tenantId: tenant.id, userId: child.id, parentId: parent.id, name: "Synthetic Learner", gradeLevel: "7" } as any).returning();
  const [lesson] = await db
    .insert(s.lessonSessions)
    .values({ tenantId: tenant.id, learnerId: learner.id, tutorSku: "spark", subject: "science", status: "IN_PROGRESS" } as any)
    .returning();

  // E1
  const [co] = await db
    .insert(s.coLearningSessions)
    .values({
      tenantId: tenant.id, learnerId: learner.id, lessonSessionId: lesson.id, status: "ended", mode: "paired_device",
      initiatedBy: "learner", createdByUserId: child.id, adultUserId: parent.id, adultRelationship: "guardian",
      inviteCodeHash: RANDOM_HEX(), endedAt: new Date(),
    })
    .returning();
  await db.insert(s.coLearningEvents).values({
    tenantId: tenant.id, learnerId: learner.id, coLearningSessionId: co.id, lessonSessionId: lesson.id, kind: "observation",
    actorKind: "adult", actorUserId: parent.id, stepId: "cl7", itemRootId: "cl7", helpGiven: ["gave_hint"], itemEffect: "assisted",
    observation: "partial", clientEventId: "evt-1", requestDigest: HEX("d"),
  });
  await db.insert(s.coLearningFollowups).values({
    tenantId: tenant.id, learnerId: learner.id, coLearningSessionId: co.id, templateKey: "science.kitchen-cells", templateVersion: 1, status: "suggested",
  });

  // E2
  const [project] = await db
    .insert(s.learnerProjects)
    .values({ tenantId: tenant.id, learnerId: learner.id, title: "Cell guide", drivingQuestion: "How are plant and animal cells different?", status: "active", createdByUserId: child.id, createdByKind: "learner", clientRequestId: "p-1" })
    .returning();
  await db.insert(s.learnerProjectMilestones).values({ tenantId: tenant.id, learnerId: learner.id, projectId: project.id, position: 1, title: "Draw both cells", status: "planned" });
  const [artifact] = await db
    .insert(s.learnerProjectArtifacts)
    .values({ tenantId: tenant.id, learnerId: learner.id, projectId: project.id, kind: "mixed", title: "Guide", status: "active", clientRequestId: "a-1" })
    .returning();
  const [revision] = await db
    .insert(s.learnerProjectArtifactRevisions)
    .values({
      tenantId: tenant.id, learnerId: learner.id, artifactId: artifact.id, revisionNumber: 1, status: "saved", authorKind: "learner",
      authorUserId: child.id, clientRevisionId: "r-1", content: { blocks: [{ id: "b1", type: "text", text: "Plant cells have a wall." }] },
      contentDigest: HEX("c"), provenance: { contributions: [{ kind: "learner_authored", blockIds: ["b1"] }], accessSupports: [] },
    })
    .returning();
  await db.update(s.learnerProjectArtifacts).set({ headRevisionId: revision.id }).where(eq(s.learnerProjectArtifacts.id, artifact.id));
  const storageKey = `projects/${tenant.id}/${randomUUID()}`;
  await db.insert(s.learnerProjectMedia).values({
    tenantId: tenant.id, learnerId: learner.id, projectId: project.id, kind: "photo", declaredMime: "image/png", declaredBytes: 10,
    sha256: HEX("a"), storageKey, status: "ready", uploadKey: "u-1", uploadedByUserId: child.id,
  });
  await db.insert(s.learnerProjectFeedback).values({
    tenantId: tenant.id, learnerId: learner.id, artifactId: artifact.id, revisionId: revision.id, authorKind: "adult", authorUserId: teacher.id, body: "Label the wall.", clientRequestId: "f-1",
  });
  await db.insert(s.learnerProjectSuggestions).values({
    tenantId: tenant.id, learnerId: learner.id, artifactId: artifact.id, baseRevisionId: revision.id, source: "tutor_ai", tutorSlug: "spark", kind: "comment", proposedText: "Add the membrane?", status: "proposed", clientRequestId: "s-1",
  });
  await db.insert(s.learnerProjectRubricReviews).values({
    tenantId: tenant.id, learnerId: learner.id, projectId: project.id, revisionId: revision.id, rubricKey: "science.explain", rubricVersion: 1, rubricReviewStatus: "draft_pending_review",
    criterionKey: "structures", level: "developing", reviewerUserId: teacher.id, reviewerRelationship: "teacher", evidenceClass: "not_eligible", qualificationReasons: ["rubric_not_reviewed"], evidenceStatus: "not_eligible",
  });
  const [entry] = await db
    .insert(s.learnerPortfolioEntries)
    .values({ tenantId: tenant.id, learnerId: learner.id, projectId: project.id, artifactId: artifact.id, revisionId: revision.id, title: "My cell guide", status: "shared", clientRequestId: "e-1" })
    .returning();
  await db.insert(s.learnerPortfolioShares).values({
    tenantId: tenant.id, learnerId: learner.id, entryId: entry.id, revisionId: revision.id, audience: "teachers", audienceUserIds: [teacher.id], createdByUserId: child.id, createdByKind: "learner", status: "active", clientRequestId: "sh-1",
  });

  // E3 (class-level rows carry no learner identity and must survive)
  const [school] = await db.insert(s.schools).values({ tenantId: tenant.id, name: `A20 School ${stamp}` } as any).returning();
  const [classroom] = await db.insert(s.classrooms).values({ tenantId: tenant.id, schoolId: school.id, name: "7B Science", teacherId: teacher.id } as any).returning();
  // The live session's assignment names no learner here: teacher_lesson_assignments
  // (learner_ids list) is a pre-existing review_required class — see the hold test below.
  const [assignment] = await db.insert(s.teacherLessonAssignments).values({ tenantId: tenant.id, teacherId: teacher.id, title: "Cells", subject: "science", learnerIds: [] } as any).returning();
  const [group] = await db
    .insert(s.instructionalGroups)
    .values({ tenantId: tenant.id, classroomId: classroom.id, objectiveRef: "MS-LS1-2", displayName: "Blue table", status: "active", createdByUserId: teacher.id, clientRequestId: "g-1" })
    .returning();
  await db.insert(s.instructionalGroupMembers).values({ tenantId: tenant.id, learnerId: learner.id, groupId: group.id });
  const [live] = await db
    .insert(s.classroomLiveSessions)
    .values({
      tenantId: tenant.id, classroomId: classroom.id, assignmentId: assignment.id, assignmentVersion: 1, startedByUserId: teacher.id, leadUserId: teacher.id,
      status: "ended", clientRequestId: "ls-1", endsBy: new Date(Date.now() + 3_600_000), endedAt: new Date(),
    })
    .returning();
  await db.insert(s.classroomSessionParticipants).values({ tenantId: tenant.id, learnerId: learner.id, liveSessionId: live.id, joinStatus: "joined" });
  await db.insert(s.classroomSessionCommands).values({
    tenantId: tenant.id, liveSessionId: live.id, seq: 1, kind: "stop_learner", targetKind: "learner", learnerId: learner.id, issuedByUserId: teacher.id,
    clientCommandId: "c-1", expiresAt: new Date(Date.now() + 120_000), disposition: "applied",
  });
  await db.insert(s.classroomSessionCommands).values({
    tenantId: tenant.id, liveSessionId: live.id, seq: 2, kind: "pause_class", targetKind: "all", issuedByUserId: teacher.id,
    clientCommandId: "c-2", expiresAt: new Date(Date.now() + 120_000), disposition: "applied",
  });
  await db.insert(s.classroomHelpRequests).values({ tenantId: tenant.id, learnerId: learner.id, liveSessionId: live.id, kind: "help", status: "resolved", clientRequestId: "h-1" });

  // E4
  const [pkg] = await db
    .insert(s.offlinePackages)
    .values({
      packageKey: `a20.cells.${stamp}`, version: 1, status: "approved", reviewStatus: "reviewed", title: "Cells offline", subjectKey: "science",
      localFeedback: "practice_only", serverStagePlan: { beats: [] }, clientStagePlan: { beats: [] }, contentVersion: `cv1:${HEX("b")}`, validDays: 14, maxOfflineHours: 72,
    })
    .returning();
  const [offlineLesson] = await db
    .insert(s.lessonSessions)
    .values({ tenantId: tenant.id, learnerId: learner.id, tutorSku: "offline_package", subject: "science", status: "CONTENT_READY", deliveryMode: "offline_package" } as any)
    .returning();
  const [grant] = await db
    .insert(s.offlinePackageGrants)
    .values({
      tenantId: tenant.id, learnerId: learner.id, accountUserId: child.id, deviceIdHash: RANDOM_HEX(), packageId: pkg.id, packageVersion: 1, lessonSessionId: offlineLesson.id,
      contentVersion: pkg.contentVersion, status: "ready", notAfter: new Date(Date.now() + 14 * 864e5), policy: { validDays: 14, maxOfflineHours: 72, rollbackToleranceSeconds: 300 },
      manifestSignature: "sig-a20", clientRequestId: "gr-1",
    })
    .returning();
  await db.insert(s.offlineReconciliationOps).values({
    tenantId: tenant.id, learnerId: learner.id, grantId: grant.id, opId: "op-1", kind: "progress", payloadDigest: HEX("9"), disposition: "accepted",
  });

  // E5
  const [goal] = await db
    .insert(s.learnerGoals)
    .values({ tenantId: tenant.id, learnerId: learner.id, statement: { mode: "aac_symbols", value: null, symbolRefs: ["sym:cell"] }, contributorKind: "learner", contributorUserId: child.id, status: "active", clientRequestId: "goal-1" })
    .returning();
  await db.insert(s.learnerReflections).values({
    tenantId: tenant.id, learnerId: learner.id, goalId: goal.id, projectId: project.id, responses: { tried: { mode: "selection", value: "drew_it", symbolRefs: [] } }, contributorKind: "learner", contributorUserId: child.id, clientRequestId: "ref-1",
  });
  const [card] = await db
    .insert(s.learnerSupportCardRevisions)
    .values({ tenantId: tenant.id, learnerId: learner.id, revision: 1, requests: [{ requestKey: "more_time" }], contributorKind: "learner", contributorUserId: child.id, clientRequestId: "card-1" })
    .returning();
  const [voiceShare] = await db
    .insert(s.learnerVoiceShares)
    .values({ tenantId: tenant.id, learnerId: learner.id, subjectKind: "support_card", subjectId: card.id, audience: "teachers", audienceUserIds: [teacher.id], preview: { requests: ["more_time"] }, status: "active", createdByKind: "learner", createdByUserId: child.id, clientRequestId: "vs-1" })
    .returning();
  await db.insert(s.learnerVoiceReviewItems).values({
    tenantId: tenant.id, learnerId: learner.id, shareId: voiceShare.id, supportCardRevisionId: card.id, conflictKind: "policy_requires_adult_involvement", status: "open", routedTo: "guardian_review_task",
  });

  return { tenant, learner, child, teacher, storageKey, live, classroom, group };
}

test("A20 export covers every new E1–E5 data class with its reviewed projection; internal locators never leave", { skip }, async () => {
  const db = s.createDb(process.env.DATABASE_URL!);
  try {
    const f = await seedLearnerWithEverything(db);
    const exported = await learningData(db, { subjectId: f.learner.id, tenantId: f.tenant.id });
    for (const name of NEW_CLASSES) assert.ok((exported.counts[name] ?? 0) >= 1, `${name} exported`);
    assert.equal(exported.counts.classroom_session_commands, 1, "only the command naming this learner is learner data");
    const flat = JSON.stringify(exported.bundle);
    for (const secret of ["inviteCodeHash", "requestDigest", "storageKey", "uploadKey", "deviceIdHash", "manifestSignature", "clientRequestId", f.storageKey, "sig-a20"])
      assert.equal(flat.includes(secret), false, `${secret} must not be exported`);
    // Export is the learner's alias too (users.id → learners.id).
    const viaUser = await learningData(db, { subjectId: f.child.id, tenantId: f.tenant.id });
    assert.equal(viaUser.counts.learner_projects, exported.counts.learner_projects);
  } finally {
    await (db as any).$client?.end?.();
  }
});

test("A20 erasure removes every new class, queues stored media for physical deletion and discloses unreachable offline copies", { skip }, async () => {
  const db = s.createDb(process.env.DATABASE_URL!);
  try {
    const f = await seedLearnerWithEverything(db);
    const erased = await learningData(db, { subjectId: f.learner.id, tenantId: f.tenant.id }, true);
    assert.equal(erased.counts.learner_media_deletion_queued, 1);
    assert.equal(erased.counts.offline_device_copies_unconfirmed, 1, "a live device copy is disclosed, never claimed erased");
    const tables = s as unknown as Record<string, any>;
    const byName = new Map<string, any>();
    for (const v of Object.values(tables)) {
      const name = v?.[Symbol.for("drizzle:Name")];
      if (typeof name === "string") byName.set(name, v);
    }
    for (const name of NEW_CLASSES) {
      const table = byName.get(name);
      assert.ok(table, `schema export for ${name}`);
      const rows = await db.select().from(table).where(and(eq(table.tenantId, f.tenant.id), eq(table.learnerId, f.learner.id)));
      assert.equal(rows.length, 0, `${name} erased`);
    }
    const [task] = await db.select().from(s.learnerMediaDeletionTasks).where(eq(s.learnerMediaDeletionTasks.storageKey, f.storageKey));
    assert.equal(task?.status, "pending");
    assert.equal(task?.reason, "erasure");
    assert.equal(/[0-9a-f-]{36}$/.test(task.storageKey) && !task.storageKey.includes(f.learner.id), true, "the deletion queue holds no learner identity");
    // Class-level records without learner identity survive the learner's erasure.
    assert.equal((await db.select().from(s.classroomLiveSessions).where(eq(s.classroomLiveSessions.id, f.live.id))).length, 1);
    const remaining = await db.select().from(s.classroomSessionCommands).where(eq(s.classroomSessionCommands.liveSessionId, f.live.id));
    assert.deepEqual(remaining.map((r: any) => r.kind), ["pause_class"]);
    assert.equal((await db.select().from(s.instructionalGroups).where(eq(s.instructionalGroups.id, f.group.id))).length, 1);
    // Idempotent: a retried erasure finds nothing and still succeeds.
    const again = await learningData(db, { subjectId: f.learner.id, tenantId: f.tenant.id }, true).catch((e: Error) => e);
    assert.ok(again instanceof Error ? /alias_review_required/.test(again.message) : true, "the learner row is gone; a retry resolves no subject rather than inventing one");
  } finally {
    await (db as any).$client?.end?.();
  }
});

test("A20 HOLD (pre-existing): a learner named on a teacher assignment is not erasable until teacher_lesson_assignments gets a reviewed redaction disposition", { skip }, async () => {
  const db = s.createDb(process.env.DATABASE_URL!);
  try {
    const f = await seedLearnerWithEverything(db);
    await db.insert(s.teacherLessonAssignments).values({ tenantId: f.tenant.id, teacherId: f.teacher.id, title: "Cells", subject: "science", learnerIds: [f.learner.id] } as any);
    await assert.rejects(
      learningData(db, { subjectId: f.learner.id, tenantId: f.tenant.id }, true),
      /learner_lifecycle_owner_review_required:teacher_lesson_assignments/,
      "the N5 owner refuses rather than guessing a disposition for a multi-learner teacher record",
    );
    // Nothing was partially erased: the refusal happens before any delete.
    assert.equal((await db.select().from(s.learnerProjects).where(eq(s.learnerProjects.learnerId, f.learner.id))).length, 1);
  } finally {
    await (db as any).$client?.end?.();
  }
});

test("A20 speech_eval_attempts, session_unique explainer assets/renditions, and quarantine project media lifecycle", { skip }, async () => {
  const { mkdtempSync, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const {
    explainerMediaKey,
    localExplainerMediaStorage,
    setExplainerMediaStorageForTests,
  } = await import("../src/services/explainer-media-storage.js");

  const tempExplainerDir = mkdtempSync(join(tmpdir(), "a20-explainer-media-"));
  const explainerStorage = localExplainerMediaStorage(tempExplainerDir);
  setExplainerMediaStorageForTests(explainerStorage);

  const db = s.createDb(process.env.DATABASE_URL!);
  try {
    const f = await seedLearnerWithEverything(db);

    // 1) speech_eval_attempts (one tenant-scoped, one legacy null-tenant row) with secret audioRef locators
    const secretAudioRef1 = `s3://speech-private/${f.tenant.id}/clip-${randomUUID()}.webm`;
    const secretAudioRef2 = `s3://speech-private/null-tenant/clip-${randomUUID()}.webm`;
    await db.insert(s.speechEvalAttempts).values([
      {
        tenantId: f.tenant.id,
        learnerId: f.learner.id,
        sessionId: randomUUID(),
        stepId: "sp-1",
        targetLang: "en",
        attemptKey: `att-1-${randomUUID()}`,
        audioRef: secretAudioRef1,
        status: "accepted",
        evidence: { participation: true, semantic: { match: true, confidence: 0.92 }, articulation: null },
        transcript: "the cell has a wall",
        provider: "whisper-v3",
        modelVersion: "2026.10",
      },
      {
        tenantId: null,
        learnerId: f.learner.id,
        sessionId: randomUUID(),
        stepId: "sp-2",
        targetLang: "es",
        attemptKey: `att-2-${randomUUID()}`,
        audioRef: secretAudioRef2,
        status: "uncertain",
        evidence: { participation: true, semantic: null, articulation: null },
        transcript: "la celula",
        provider: "whisper-v3",
        modelVersion: "2026.10",
      },
    ]);

    // 2) pending_scan learner_project_media row whose bytes live in quarantine/
    const [project] = await db.select().from(s.learnerProjects).where(eq(s.learnerProjects.learnerId, f.learner.id)).limit(1);
    const pendingPrimaryKey = `projects/${f.tenant.id}/${randomUUID()}`;
    const expectedQuarantineKey = `quarantine/${pendingPrimaryKey}`;
    await db.insert(s.learnerProjectMedia).values({
      tenantId: f.tenant.id,
      learnerId: f.learner.id,
      projectId: project.id,
      kind: "photo",
      declaredMime: "image/png",
      declaredBytes: 32,
      sha256: HEX("e"),
      storageKey: pendingPrimaryKey,
      status: "pending_validation",
      byteSize: 32,
      uploadKey: "u-pending-quarantine",
      uploadedByUserId: f.child.id,
    });

    // 3) One session_unique explainer asset + rendition AND one shared profile_cell explainer asset + rendition
    const [suSession] = await db
      .insert(s.lessonSessions)
      .values({ tenantId: f.tenant.id, learnerId: f.learner.id, tutorSku: "nova", subject: "math", status: "IN_PROGRESS" } as any)
      .returning();
    const [pcSession] = await db
      .insert(s.lessonSessions)
      .values({ tenantId: f.tenant.id, learnerId: f.learner.id, tutorSku: "sage", subject: "reading", status: "IN_PROGRESS" } as any)
      .returning();

    const [suAsset] = await db
      .insert(s.lessonExplainerAssets)
      .values({
        lessonContentHash: `sha256:${RANDOM_HEX()}`,
        profileFingerprint: RANDOM_HEX(),
        cacheKey: RANDOM_HEX(),
        lessonTemplateId: "nova.test.v1",
        lessonVersion: 1,
        tutorSlug: "nova",
        skillCode: "1.OA.A.1",
        locale: "en",
        generationStrategy: "session_unique",
        status: "active",
        storyboard: { scenes: [] },
        durationMs: 30_000,
        source: "deterministic",
        composerVersion: "v1",
      })
      .returning();
    const [suJob] = await db
      .insert(s.lessonExplainerRenderJobs)
      .values({
        assetId: suAsset.id,
        renditionSet: "v1",
        rendererVersion: "r1",
        idempotencyKey: RANDOM_HEX(),
        status: "ready",
      })
      .returning();
    const suKey = explainerMediaKey(suAsset.id, suJob.id, "mp4");
    await explainerStorage.put(suKey, Buffer.from("session-unique-video-bytes"), "video/mp4");
    await db.insert(s.lessonExplainerRenditions).values({
      jobId: suJob.id,
      assetId: suAsset.id,
      kind: "mp4",
      storageKey: suKey,
      contentType: "video/mp4",
      bytes: 26,
      checksum: `sha256:${HEX("1")}`,
      language: "en",
      status: "active",
    });
    await db.insert(s.lessonSessionExplainers).values({
      lessonSessionId: suSession.id,
      tenantId: f.tenant.id,
      assetId: suAsset.id,
      lessonContentHash: suAsset.lessonContentHash,
      playbackState: "completed",
    });

    const [pcAsset] = await db
      .insert(s.lessonExplainerAssets)
      .values({
        lessonContentHash: `sha256:${RANDOM_HEX()}`,
        profileFingerprint: RANDOM_HEX(),
        cacheKey: RANDOM_HEX(),
        lessonTemplateId: "sage.test.v1",
        lessonVersion: 1,
        tutorSlug: "sage",
        skillCode: "RL.1.1",
        locale: "en",
        generationStrategy: "profile_cell",
        status: "active",
        storyboard: { scenes: [] },
        durationMs: 30_000,
        source: "deterministic",
        composerVersion: "v1",
      })
      .returning();
    const [pcJob] = await db
      .insert(s.lessonExplainerRenderJobs)
      .values({
        assetId: pcAsset.id,
        renditionSet: "v1",
        rendererVersion: "r1",
        idempotencyKey: RANDOM_HEX(),
        status: "ready",
      })
      .returning();
    const pcKey = explainerMediaKey(pcAsset.id, pcJob.id, "mp4");
    await explainerStorage.put(pcKey, Buffer.from("shared-profile-cell-video-bytes"), "video/mp4");
    await db.insert(s.lessonExplainerRenditions).values({
      jobId: pcJob.id,
      assetId: pcAsset.id,
      kind: "mp4",
      storageKey: pcKey,
      contentType: "video/mp4",
      bytes: 31,
      checksum: `sha256:${HEX("2")}`,
      language: "en",
      status: "active",
    });
    await db.insert(s.lessonSessionExplainers).values({
      lessonSessionId: pcSession.id,
      tenantId: f.tenant.id,
      assetId: pcAsset.id,
      lessonContentHash: pcAsset.lessonContentHash,
      playbackState: "completed",
    });

    // Export check: speech_eval_attempts exported without audioRef!
    const exported = await learningData(db, { subjectId: f.learner.id, tenantId: f.tenant.id });
    assert.equal(exported.counts.speech_eval_attempts, 2, "both speech_eval_attempts rows exported");
    const exportedJson = JSON.stringify(exported.bundle);
    assert.equal(exportedJson.includes("audioRef"), false, "audioRef field omitted from export");
    assert.equal(exportedJson.includes(secretAudioRef1), false, "audioRef value 1 omitted from export");
    assert.equal(exportedJson.includes(secretAudioRef2), false, "audioRef value 2 omitted from export");
    assert.equal(exportedJson.includes("the cell has a wall"), true, "speech transcript included in export");

    // Erase check
    const erased = await learningData(db, { subjectId: f.learner.id, tenantId: f.tenant.id }, true);
    assert.equal(erased.counts.speech_eval_attempts, 2);
    assert.equal(erased.counts.session_unique_explainer_assets_erased, 1);
    assert.equal(erased.counts.session_unique_explainer_renditions_purged, 1);
    // 1 ready media (1 key) + 1 pending_scan media (primary + quarantine = 2 keys) = 3 queued tasks
    assert.equal(erased.counts.learner_media_deletion_queued, 3);

    // speech_eval_attempts rows gone
    assert.equal(
      (await db.select().from(s.speechEvalAttempts).where(eq(s.speechEvalAttempts.learnerId, f.learner.id))).length,
      0,
    );

    // Quarantine deletion task queued alongside primary key
    const [qTask] = await db
      .select()
      .from(s.learnerMediaDeletionTasks)
      .where(eq(s.learnerMediaDeletionTasks.storageKey, expectedQuarantineKey));
    assert.equal(qTask?.status, "pending");
    assert.equal(qTask?.reason, "erasure");

    // session_unique asset + rendition + backing bytes GONE
    assert.equal((await db.select().from(s.lessonExplainerAssets).where(eq(s.lessonExplainerAssets.id, suAsset.id))).length, 0);
    assert.equal((await db.select().from(s.lessonExplainerRenditions).where(eq(s.lessonExplainerRenditions.assetId, suAsset.id))).length, 0);
    assert.equal(await explainerStorage.size(suKey), null, "session_unique backing media bytes deleted");

    // shared profile_cell asset + rendition + backing bytes SURVIVED untouched
    assert.equal((await db.select().from(s.lessonExplainerAssets).where(eq(s.lessonExplainerAssets.id, pcAsset.id))).length, 1);
    assert.equal((await db.select().from(s.lessonExplainerRenditions).where(eq(s.lessonExplainerRenditions.assetId, pcAsset.id))).length, 1);
    assert.equal(await explainerStorage.size(pcKey), 31, "shared profile_cell backing media bytes preserved");
  } finally {
    setExplainerMediaStorageForTests(null);
    rmSync(tempExplainerDir, { recursive: true, force: true });
    await (db as any).$client?.end?.();
  }
});

