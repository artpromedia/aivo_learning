/** N5: explicit owner inventory, ordered children before sessions. No best-effort erasure. */
import { LEARNING_EXPORT_FIELDS } from "./learning-export-fields.js";
import { assertLearnerLifecycleCoverage } from "./learner-lifecycle-coverage.js";
import { defaultExplainerMediaStorage } from "./explainer-media-storage.js";
import { quarantineMediaStorageKey } from "./projects/media-storage.js";
import { isValidArtifactKey, keyBelongsTo } from "../lib/scratch-pad-storage.js";
import { isPointsRef, loadPageSnapshot } from "./scratch-pad-points.js";
import * as s from "@aivo/db";
import { and, eq, inArray, or, sql } from "drizzle-orm";

export const LEARNING_DATA = [
  // Family writes supports-only contributions; this shared-DB lifecycle
  // subscriber exports/erases them without feeding any learning writer.
  ["care_support_evidence", s.careSupportEvidence],
  // Complete Learning Experience E1–E5 (0325–0329), children before parents.
  // Project media bytes are physically disposed through
  // learner_media_deletion_tasks (queued in the erase transaction below).
  ["co_learning_events", s.coLearningEvents],
  ["co_learning_followups", s.coLearningFollowups],
  ["co_learning_sessions", s.coLearningSessions],
  ["learner_portfolio_shares", s.learnerPortfolioShares],
  ["learner_portfolio_entries", s.learnerPortfolioEntries],
  ["cross_domain_support_controls", s.crossDomainSupportControls],
  ["learner_project_rubric_reviews", s.learnerProjectRubricReviews],
  ["learner_project_feedback", s.learnerProjectFeedback],
  ["learner_project_suggestions", s.learnerProjectSuggestions],
  ["learner_project_artifact_revisions", s.learnerProjectArtifactRevisions],
  ["learner_project_artifacts", s.learnerProjectArtifacts],
  ["learner_project_media", s.learnerProjectMedia],
  ["learner_project_milestones", s.learnerProjectMilestones],
  ["learner_projects", s.learnerProjects],
  ["instructional_group_members", s.instructionalGroupMembers],
  ["classroom_help_requests", s.classroomHelpRequests],
  ["classroom_session_commands", s.classroomSessionCommands],
  ["classroom_session_participants", s.classroomSessionParticipants],
  ["learner_plan_task_occurrences", s.learnerPlanTaskOccurrences],
  ["learner_enrichment_sessions", s.learnerEnrichmentSessions],
  ["offline_reconciliation_ops", s.offlineReconciliationOps],
  ["offline_package_grants", s.offlinePackageGrants],
  ["learner_voice_review_items", s.learnerVoiceReviewItems],
  ["learner_voice_shares", s.learnerVoiceShares],
  ["learner_reflections", s.learnerReflections],
  ["learner_voice_goals", s.learnerGoals],
  ["learner_support_card_revisions", s.learnerSupportCardRevisions],
  ["notification_push_dispatches", s.notificationPushDispatches],
  ["tutor_outcome_receipt_claims", s.tutorOutcomeReceiptClaims],
  ["tutor_scoring_receipts", s.tutorScoringReceipts],
  ["tutor_served_surfaces", s.tutorServedSurfaces],
  ["tutor_outcome_records", s.tutorOutcomeRecords],
  ["tutor_learning_plans", s.tutorLearningPlans],
  ["tutor_agent_outcomes", s.tutorAgentOutcomes],
  // R15 / R6 (0449): kindergarten artifact reviews and photos (tutor-svc's
  // tables in the shared DB). Photo bytes are physically disposed through
  // tutor_k_photo_object_deletions, queued in the erase transaction below
  // and drained by tutor-svc's photo sweep.
  ["tutor_k_artifact_reviews", s.tutorKArtifactReviews],
  ["tutor_k_photos", s.tutorKPhotos],
  // K2 / K5 (0401): the kindergarten step answers (an artifact review above
  // points at one by answer id, so the reviews go first) and the adult's
  // try-at-home acknowledgements. tutor-svc's tables, no foreign keys; both
  // go before tutor_sessions.
  ["tutor_k_step_answers", s.tutorKStepAnswers],
  ["tutor_k_try_at_home_acks", s.tutorKTryAtHomeAcks],
  // B12 (0398): math surface ink artifacts before the attempt they belong to.
  ["math_surface_artifacts", s.mathSurfaceArtifacts],
  ["math_surface_attempts", s.mathSurfaceAttempts],
  // assessment-svc writes these learner evidence rows into the shared DB
  // (0387 baseline skill evidence, 0396/0400 PreK and K observations, 0397
  // educational speech probes, whose speech_probe_reviews children are
  // exported/erased first in learningData below).
  ["baseline_skill_evidence", s.baselineSkillEvidence],
  ["prek_observation_evidence", s.prekObservationEvidence],
  ["speech_educational_probes", s.speechEducationalProbes],
  // 0454: homework ink (tutor-svc's table). Ink objects are queued in
  // tutor_k_photo_object_deletions in the erase transaction below.
  ["homework_work_inks", s.homeworkWorkInks],
  // HW-DV1-2.3: scratch-pad rows are exported/erased in session-child order.
  ["scratch_pad_recognition_results", s.scratchPadRecognitionResults],
  ["scratch_pad_activity_links", s.scratchPadActivityLinks],
  ["scratch_pad_feedback", s.scratchPadFeedback],
  ["scratch_pad_exports", s.scratchPadExports],
  ["scratch_pad_artifacts", s.scratchPadArtifacts],
  ["scratch_pad_strokes", s.scratchPadStrokes],
  ["scratch_pad_pages", s.scratchPadPages],
  ["scratch_pad_review_events", s.scratchPadReviewEvents],
  ["scratch_pad_sessions", s.scratchPadSessions],
  // LS-3 (0428): the aivo.lesson.v1 studio format. The learner's saved step
  // work, the review records and the accepted generations go before the
  // assignment record they belong to; all go before lesson_sessions. The
  // assignment's host-held scoring key is not in its export projection.
  ["lesson_studio_step_work", s.lessonStudioStepWork],
  ["lesson_studio_reviews", s.lessonStudioReviews],
  ["lesson_studio_generations", s.lessonStudioGenerations],
  ["lesson_studio_assignments", s.lessonStudioAssignments],
  // Generated-lesson reserve (0453): lessons generated ahead. `script` (the
  // answer-bearing template) is not in its export projection.
  ["lesson_reserve_items", s.lessonReserveItems],
  ["lesson_shell_plan_revisions", s.lessonShellPlanRevisions],
  ["lesson_preparation_requests", s.lessonPreparationRequests],
  // B04: comms-owned rows in the shared DB; this lifecycle subscriber
  // exports/erases them like care_support_evidence above.
  ["lesson_readiness_subscriptions", s.lessonReadinessSubscriptions],
  // BH-04: P8 share-consent requests (0381) reference the response row and
  // the session, so they go before both.
  ["whole_learner_share_requests", s.wholeLearnerShareRequests],
  // Banked domain responses + task-support@v1 evidence receipts (0319/0331).
  // Their adult-review rows (keyed by response id, no learner column) are
  // exported/erased first as children in learningData below.
  ["domain_item_responses", s.domainItemResponses],
  // B05 / Phase 0 (0419): durable speech attempt receipts; audioRef locator is
  // withheld from export projection.
  ["speech_eval_attempts", s.speechEvalAttempts],
  ["learner_prerequisite_frontiers", s.learnerPrerequisiteFrontiers],
  ["adaptive_policy_outcomes", s.adaptivePolicyOutcomes],
  ["lesson_session_summaries", s.lessonSessionSummaries],
  ["lesson_shell_events", s.lessonShellEvents],
  ["surface_submissions", s.surfaceSubmissions],
  ["decision_traces", s.decisionTraces],
  ["standard_alignments", s.standardAlignments],
  ["teacher_objective_pins", s.teacherObjectivePins],
  ["assignment_completion_ledger", s.assignmentCompletionLedger],
  ["homework_sessions", s.homeworkSessions],
  ["homework_assignments", s.homeworkAssignments],
  ["homework_artifacts", s.homeworkArtifacts],
  ["homework_intakes", s.homeworkIntakes],
  ["tutor_agent_effects", s.tutorAgentEffects],
  ["tutor_session_evidence", s.tutorSessionEvidence],
  ["tutor_memories", s.tutorMemories],
  ["tutor_agent_decisions", s.tutorAgentDecisions],
  ["tutor_decision_traces", s.tutorDecisionTraces],
  ["adaptive_lesson_plans", s.adaptiveLessonPlans],
  ["adaptive_mastery_evidence", s.adaptiveMasteryEvidence],
  ["adaptive_explainability_events", s.adaptiveExplainabilityEvents],
  ["adaptive_next_action_decisions", s.adaptiveNextActionDecisions],
  ["access_barrier_events", s.accessBarrierEvents],
  ["lesson_explainer_events", s.lessonExplainerEvents],
  ["lesson_explainer_serve_receipts", s.lessonExplainerServeReceipts],
  ["lesson_session_explanation_requests", s.lessonSessionExplanationRequests],
  ["lesson_support_decisions", s.lessonSupportDecisions],
  ["lesson_interactions", s.lessonInteractions],
  ["lesson_parent_summaries", s.lessonParentSummaries],
] as const;

// Parents follow all their children. This list is also checked against actual
// schema FKs in n5-learning-lifecycle.test.ts.
export const LEARNING_PARENTS = [
  ["lesson_runs", s.lessonRuns],
  ["lesson_sessions", s.lessonSessions],
  ["learning_paths", s.learningPaths],
  ["gradebook_entries", s.gradebookEntries],
  ["tutor_sessions", s.tutorSessions],
] as const;

export interface LearningSubject {
  subjectId: string;
  tenantId: string | null;
  dsarId?: string | null;
}

function scratchPointKey(value: unknown): string | null {
  if (!value || typeof value !== "object" || Array.isArray(value) || !("$ref" in value)) {
    return null;
  }
  const marker = (value as { $ref?: unknown }).$ref;
  if (marker !== "scratch-pad-object/1") {
    if (typeof marker === "string" && marker.startsWith("scratch-pad-object/")) {
      throw new Error("scratch_object_scope_unverified");
    }
    return null;
  }
  if (!isPointsRef(value)) throw new Error("scratch_object_scope_unverified");
  return value.key;
}

export async function learningData(
  db: any,
  subject: LearningSubject,
  erase = false,
) {
  if (!db) throw new Error("learning_lifecycle_store_unavailable");
  return db.transaction(async (tx: any) => {
    // Older text-keyed learning records use userId; canonical UUID records use
    // learners.id. Resolve both without treating a supplied alias as another kid.
    const uid = subject.subjectId;
    if (!/^[0-9a-f-]{36}$/i.test(uid))
      throw new Error("learning_subject_resolution_required");
    const rows = await tx
      .select()
      .from(s.learners)
      .where(
        and(
          or(eq(s.learners.id, uid), eq(s.learners.userId, uid)),
          subject.tenantId
            ? eq(s.learners.tenantId, subject.tenantId)
            : undefined,
        ),
      );
    if (!rows.length) {
      // Adult DSARs fan out to every subscriber. A verified non-learner user
      // has no child learning data; unresolved/wrong-tenant aliases still fail.
      const [user] = await tx
        .select({ role: s.users.role })
        .from(s.users)
        .where(
          and(
            eq(s.users.id, uid),
            subject.tenantId
              ? eq(s.users.tenantId, subject.tenantId)
              : undefined,
          ),
        );
      if (user && user.role !== "LEARNER") return { counts: {}, bundle: {} };
      throw new Error("learning_subject_alias_review_required");
    }
    if (!subject.tenantId && new Set(rows.map((r: any) => r.tenantId)).size > 1)
      throw new Error("learning_subject_tenant_required");
    const aliases: string[] = [
      ...new Set<string>([uid, ...rows.flatMap((r: any) => [r.id, r.userId])]),
    ];
    const tenantId = subject.tenantId ?? rows[0]?.tenantId;
    if (!tenantId) throw new Error("learning_subject_tenant_required");
    // RLS-protected owner tables must see the resolved, authorized tenant.
    await tx.execute(sql`SELECT set_config('app.tenant_id', ${tenantId}, true)`);
    const covered = new Set<string>(
      [...LEARNING_DATA, ...LEARNING_PARENTS].map(([name]) => name),
    );
    for (const name of [
      "entry_check_sessions",
      "entry_check_evidence",
      "cbm_series",
    ])
      covered.add(name);
    await assertLearnerLifecycleCoverage(tx, aliases, tenantId, covered);
    const counts: Record<string, number> = {};
    const bundle: Record<string, unknown[]> = {};
    const scope = (table: any) =>
      and(
        inArray(table.learnerId, aliases),
        table.tenantId
          ? table === s.speechEvalAttempts
            ? or(eq(table.tenantId, tenantId), sql`${table.tenantId} IS NULL`)
            : eq(table.tenantId, tenantId)
          : undefined,
      );
    const collect = async (name: string, table: any, predicate: any) => {
      const fields = LEARNING_EXPORT_FIELDS[name];
      if (!fields)
        throw new Error("learning_export_projection_review_required:" + name);
      const projection = Object.fromEntries(
        fields.map((key) => [key, table[key]]),
      );
      const found = erase
        ? await tx
            .delete(table)
            .where(predicate)
            // math_surface_artifacts is keyed by its attempt id.
            .returning({ id: table.id ?? table.attemptId })
        : await tx.select(projection).from(table).where(predicate);
      counts[name] = found.length;
      if (!erase) bundle[name] = found;
    };
    const child = async (
      name: string,
      table: any,
      column: any,
      ids: string[],
    ) => {
      counts[name] = 0;
      if (!erase) bundle[name] = [];
      if (ids.length)
        await collect(
          name,
          table,
          and(
            inArray(column, ids),
            table.tenantId ? eq(table.tenantId, tenantId) : undefined,
          ),
        );
    };
    const selectIds = async (table: any): Promise<string[]> =>
      (await tx.select({ id: table.id }).from(table).where(scope(table))).map(
        (r: any) => r.id,
      );
    const scratchPadSessionIds = await selectIds(s.scratchPadSessions);
    let scratchPadObjectKeys: string[] = [];
    counts.scratch_pad_object_deletion_queued = 0;
    const homeworkIds = await selectIds(s.homeworkAssignments);
    await child("homework_assignment_versions", s.homeworkAssignmentVersions, s.homeworkAssignmentVersions.assignmentId, homeworkIds);
    if (erase) {
      // Uploads persist scanned photos inline. An unknown external storage
      // mode must retain its locator until its own owner confirms deletion.
      const external = await tx.select({ id:s.homeworkArtifacts.id }).from(s.homeworkArtifacts)
        .where(and(scope(s.homeworkArtifacts),sql`${s.homeworkArtifacts.storage} <> 'inline'`)).limit(1);
      if (external.length) throw new Error("homework_artifact_storage_confirmation_required");
    }
    const sessionIds = await selectIds(s.lessonSessions);
    // Capture candidate explainer asset IDs bound to this learner's sessions
    // BEFORE deleting the session explainer / request / receipt / event rows,
    // so session_unique assets (and their private rendition bytes) are purged
    // on erasure while shared profile_cell assets stay untouched.
    let candidateExplainerAssetIds: string[] = [];
    if (erase) {
      const assetIdSet = new Set<string>();
      const addAssetIds = (rowsWithAssets: Array<{ assetId: string | null }>) => {
        for (const r of rowsWithAssets) {
          if (typeof r.assetId === "string" && /^[0-9a-f-]{36}$/i.test(r.assetId)) {
            assetIdSet.add(r.assetId);
          }
        }
      };
      if (sessionIds.length) {
        addAssetIds(
          await tx
            .select({ assetId: s.lessonSessionExplainers.assetId })
            .from(s.lessonSessionExplainers)
            .where(and(inArray(s.lessonSessionExplainers.lessonSessionId, sessionIds), eq(s.lessonSessionExplainers.tenantId, tenantId))),
        );
      }
      addAssetIds(
        await tx
          .select({ assetId: s.lessonSessionExplanationRequests.assetId })
          .from(s.lessonSessionExplanationRequests)
          .where(scope(s.lessonSessionExplanationRequests)),
      );
      addAssetIds(
        await tx
          .select({ assetId: s.lessonExplainerServeReceipts.assetId })
          .from(s.lessonExplainerServeReceipts)
          .where(scope(s.lessonExplainerServeReceipts)),
      );
      addAssetIds(
        await tx
          .select({ assetId: s.lessonExplainerEvents.assetId })
          .from(s.lessonExplainerEvents)
          .where(scope(s.lessonExplainerEvents)),
      );
      candidateExplainerAssetIds = [...assetIdSet];
    }
    await child(
      "lesson_content",
      s.lessonContent,
      s.lessonContent.sessionId,
      sessionIds,
    );
    await child(
      "lesson_session_explainers",
      s.lessonSessionExplainers,
      s.lessonSessionExplainers.lessonSessionId,
      sessionIds,
    );
    const entryIds = await selectIds(s.entryCheckSessions);
    await child(
      "entry_check_attempts",
      s.entryCheckAttempts,
      s.entryCheckAttempts.sessionId,
      entryIds,
    );
    await collect(
      "entry_check_evidence",
      s.entryCheckEvidence,
      scope(s.entryCheckEvidence),
    );
    await collect(
      "entry_check_sessions",
      s.entryCheckSessions,
      scope(s.entryCheckSessions),
    );
    const seriesIds = await selectIds(s.cbmSeries);
    await child("cbm_probes", s.cbmProbes, s.cbmProbes.seriesId, seriesIds);
    await collect("cbm_series", s.cbmSeries, scope(s.cbmSeries));
    // E2 media: queue every stored object (including quarantine/ keys for
    // pending_validation / pending_scan / quarantined uploads) for physical
    // deletion in THIS transaction (opaque keys, no learner identity) before
    // the rows go, so a committed erasure can never orphan bytes; the deletion
    // sweeper only completes a task on a confirmed delete or already-absent object.
    if (erase) {
      const media = await tx
        .select({ storageKey: s.learnerProjectMedia.storageKey, status: s.learnerProjectMedia.status })
        .from(s.learnerProjectMedia)
        .where(scope(s.learnerProjectMedia));
      const deletionValues: Array<{ tenantId: string; storageKey: string; reason: string }> = [];
      for (const m of media as Array<{ storageKey: string; status: string }>) {
        deletionValues.push({ tenantId, storageKey: m.storageKey, reason: "erasure" });
        if (
          (subject.dsarId || m.status === "pending_validation" || m.status === "pending_scan" || m.status === "quarantined") &&
          !m.storageKey.startsWith("quarantine/")
        ) {
          try {
            deletionValues.push({ tenantId, storageKey: quarantineMediaStorageKey(m.storageKey), reason: "erasure" });
          } catch {
            // Non-standard synthetic key: primary key deletion already queued.
          }
        }
      }
      if (deletionValues.length)
        await tx
          .insert(s.learnerMediaDeletionTasks)
          .values(deletionValues)
          .onConflictDoNothing();
      counts.learner_media_deletion_queued = deletionValues.length;
      // R15 / R6: every stored kindergarten photo object is queued for
      // deletion in THIS transaction (keys only) before its row goes.
      const kPhotoKeys = (
        (await tx
          .select({ storageKey: s.tutorKPhotos.storageKey })
          .from(s.tutorKPhotos)
          .where(and(scope(s.tutorKPhotos), sql`${s.tutorKPhotos.storageKey} IS NOT NULL`))) as Array<{ storageKey: string | null }>
      )
        .map((r) => r.storageKey)
        .filter((k): k is string => typeof k === "string" && k.length > 0);
      if (kPhotoKeys.length)
        await tx
          .insert(s.tutorKPhotoObjectDeletions)
          .values(kPhotoKeys.map((storageKey) => ({ tenantId, storageKey, reason: "erasure" })))
          .onConflictDoNothing();
      counts.k_photo_object_deletion_queued = kPhotoKeys.length;
      // 0454: every stored homework ink object, the same way (keys only).
      const inkKeys = ((await tx.select({ storageKey: s.homeworkWorkInks.storageKey }).from(s.homeworkWorkInks).where(scope(s.homeworkWorkInks))) as Array<{ storageKey: string }>).map((r) => r.storageKey).filter((k) => typeof k === "string" && k.length > 0);
      if (inkKeys.length)
        await tx
          .insert(s.tutorKPhotoObjectDeletions)
          .values(inkKeys.map((storageKey) => ({ tenantId, storageKey, reason: "erasure" })))
          .onConflictDoNothing();
      counts.homework_ink_object_deletion_queued = inkKeys.length;
      const scratchPadArtifacts = scratchPadSessionIds.length
        ? await tx
            .select({
              storageKey: s.scratchPadArtifacts.storageKey,
              previewStorageKey: s.scratchPadArtifacts.previewStorageKey,
            })
            .from(s.scratchPadArtifacts)
            .where(
              and(
                inArray(s.scratchPadArtifacts.sessionId, scratchPadSessionIds),
                eq(s.scratchPadArtifacts.tenantId, tenantId),
              ),
            )
        : [];
      const scratchPadExports = scratchPadSessionIds.length
        ? await tx
            .select({ storageKey: s.scratchPadExports.storageKey })
            .from(s.scratchPadExports)
            .where(
              and(
                inArray(s.scratchPadExports.sessionId, scratchPadSessionIds),
                eq(s.scratchPadExports.tenantId, tenantId),
              ),
            )
        : [];
      const scratchPadPages = scratchPadSessionIds.length
        ? await tx
            .select({
              strokesJson: s.scratchPadPages.strokesJson,
              objectsJson: s.scratchPadPages.objectsJson,
            })
            .from(s.scratchPadPages)
            .where(
              and(
                inArray(s.scratchPadPages.sessionId, scratchPadSessionIds),
                eq(s.scratchPadPages.tenantId, tenantId),
              ),
            )
        : [];
      const scratchPadLedger = scratchPadSessionIds.length
        ? await tx
            .select({ payloadJson: s.scratchPadStrokes.payloadJson })
            .from(s.scratchPadStrokes)
            .where(
              and(
                inArray(s.scratchPadStrokes.sessionId, scratchPadSessionIds),
                eq(s.scratchPadStrokes.tenantId, tenantId),
              ),
            )
        : [];
      const candidateScratchPadKeys = [
        ...scratchPadArtifacts.flatMap((row: any) => [
          row.storageKey,
          row.previewStorageKey,
        ]),
        ...scratchPadExports.map((row: any) => row.storageKey),
        ...scratchPadPages.flatMap((row: any) => [
          scratchPointKey(row.strokesJson),
          scratchPointKey(row.objectsJson),
        ]),
        ...scratchPadLedger.map((row: any) => scratchPointKey(row.payloadJson)),
      ];
      for (const key of candidateScratchPadKeys) {
        if (key === null || key === undefined || key === "") continue;
        if (
          typeof key !== "string" ||
          !isValidArtifactKey(key) ||
          !aliases.some((alias) => keyBelongsTo(key, tenantId, alias))
        )
          throw new Error("scratch_object_scope_unverified");
        scratchPadObjectKeys.push(key);
      }
      const uniqueScratchPadKeys = [...new Set(scratchPadObjectKeys)];
      scratchPadObjectKeys = uniqueScratchPadKeys;
      // As in family-owner-erasure.ts, tutor-svc's photo sweep drains this
      // queue through scratchPadKArtifactStore().
      if (scratchPadObjectKeys.length)
        await tx
          .insert(s.tutorKPhotoObjectDeletions)
          .values(
            scratchPadObjectKeys.map((storageKey) => ({
              tenantId,
              storageKey,
              reason: "erasure",
            })),
          )
          .onConflictDoNothing();
      counts.scratch_pad_object_deletion_queued = scratchPadObjectKeys.length;
      if (subject.dsarId) {
        // Link only platform-created family DSARs. Tracking is committed in
        // the same transaction as the source rows and object-delete tasks.
        const track = async (queue: "media" | "scratch", keys: string[]) => {
          if (!keys.length) return;
          const table = queue === "media" ? s.learnerMediaDeletionTasks : s.tutorKPhotoObjectDeletions;
          await tx.execute(sql`INSERT INTO family_deletion_objects(dsar_id,queue,task_id)
            SELECT f.dsar_id,${queue},q.id FROM ${table} q JOIN family_deletion_subjects f ON f.dsar_id=${subject.dsarId}::uuid
            WHERE f.subject_id=${subject.subjectId}::uuid AND q.tenant_id=${tenantId}::uuid
              AND q.storage_key IN (${sql.join(keys.map(k=>sql`${k}`),sql`, `)}) ON CONFLICT DO NOTHING`);
        };
        await track("media", deletionValues.map(v => v.storageKey));
        await track("scratch", [...kPhotoKeys, ...inkKeys, ...scratchPadObjectKeys]);
      }
    }
    // E4: offline copies on disconnected devices cannot be erased remotely.
    // Report how many live grants existed; the device purges on its next
    // contact because the grant id no longer resolves (treated as revoked).
    const liveGrants = await tx
      .select({ id: s.offlinePackageGrants.id })
      .from(s.offlinePackageGrants)
      .where(and(scope(s.offlinePackageGrants), inArray(s.offlinePackageGrants.status, ["issued", "ready"])));
    counts.offline_device_copies_unconfirmed = liveGrants.length;
    const domainResponseIds = await selectIds(s.domainItemResponses);
    await child(
      "domain_response_reviews",
      s.domainResponseReviews,
      s.domainResponseReviews.responseId,
      domainResponseIds,
    );
    const speechProbeIds = await selectIds(s.speechEducationalProbes);
    await child(
      "speech_probe_reviews",
      s.speechProbeReviews,
      s.speechProbeReviews.probeId,
      speechProbeIds,
    );
    const runIds = await selectIds(s.lessonRuns);
    await child(
      "generated_lesson_plans",
      s.generatedLessonPlans,
      s.generatedLessonPlans.lessonRunId,
      runIds,
    );
    const scratchPadNames = new Set([
      "scratch_pad_recognition_results",
      "scratch_pad_activity_links",
      "scratch_pad_feedback",
      "scratch_pad_exports",
      "scratch_pad_artifacts",
      "scratch_pad_strokes",
      "scratch_pad_pages",
      "scratch_pad_review_events",
      "scratch_pad_sessions",
    ]);
    await child(
      "scratch_pad_recognition_results",
      s.scratchPadRecognitionResults,
      s.scratchPadRecognitionResults.sessionId,
      scratchPadSessionIds,
    );
    await child(
      "scratch_pad_activity_links",
      s.scratchPadActivityLinks,
      s.scratchPadActivityLinks.sessionId,
      scratchPadSessionIds,
    );
    await child(
      "scratch_pad_feedback",
      s.scratchPadFeedback,
      s.scratchPadFeedback.sessionId,
      scratchPadSessionIds,
    );
    await child(
      "scratch_pad_exports",
      s.scratchPadExports,
      s.scratchPadExports.sessionId,
      scratchPadSessionIds,
    );
    await child(
      "scratch_pad_artifacts",
      s.scratchPadArtifacts,
      s.scratchPadArtifacts.sessionId,
      scratchPadSessionIds,
    );
    await child(
      "scratch_pad_strokes",
      s.scratchPadStrokes,
      s.scratchPadStrokes.sessionId,
      scratchPadSessionIds,
    );
    await child(
      "scratch_pad_pages",
      s.scratchPadPages,
      s.scratchPadPages.sessionId,
      scratchPadSessionIds,
    );
    await collect(
      "scratch_pad_review_events",
      s.scratchPadReviewEvents,
      scope(s.scratchPadReviewEvents),
    );
    await collect(
      "scratch_pad_sessions",
      s.scratchPadSessions,
      scope(s.scratchPadSessions),
    );
    for (const [name, table] of [...LEARNING_DATA, ...LEARNING_PARENTS]) {
      if (scratchPadNames.has(name)) continue;
      await collect(name, table, scope(table));
    }
    if (!erase) {
      const sessions = new Map<string, any>(
        ((bundle.scratch_pad_sessions ?? []) as Array<Record<string, any>>).map((session) => [
          session.id,
          session,
        ]),
      );
      bundle.scratch_pad_pages = await Promise.all(
        ((bundle.scratch_pad_pages ?? []) as Array<Record<string, any>>).map(
          async (page) => {
            const session = sessions.get(page.sessionId);
            if (!session) throw new Error("scratch_object_scope_unverified");
            const snapshot = await loadPageSnapshot({
              ...page,
              id: page.id,
              sessionId: page.sessionId,
              tenantId: session.tenantId,
              learnerId: session.learnerId,
              strokesJson: page.strokesJson,
              objectsJson: page.objectsJson,
            });
            return {
              ...page,
              strokesJson: snapshot.strokes,
              objectsJson: snapshot.objects,
            };
          },
        ),
      );
    }

    // Session-unique explainer disposal: delete ONLY `session_unique` assets
    // scoped to this learner's erased sessions (NEVER shared `profile_cell`
    // assets) along with their render jobs, renditions, and backing objects.
    if (erase) {
      let sessionUniqueAssetsErased = 0;
      let sessionUniqueRenditionsPurged = 0;
      if (candidateExplainerAssetIds.length) {
        const suCandidates = (await tx
          .select({ id: s.lessonExplainerAssets.id })
          .from(s.lessonExplainerAssets)
          .where(
            and(
              inArray(s.lessonExplainerAssets.id, candidateExplainerAssetIds),
              eq(s.lessonExplainerAssets.generationStrategy, "session_unique"),
            ),
          )) as Array<{ id: string }>;
        const suIds = suCandidates.map((r) => r.id);
        if (suIds.length) {
          const stillUsedBySession = new Set<string>(
            (
              await tx
                .select({ assetId: s.lessonSessionExplainers.assetId })
                .from(s.lessonSessionExplainers)
                .where(inArray(s.lessonSessionExplainers.assetId, suIds))
            ).map((r: { assetId: string }) => r.assetId),
          );
          const stillUsedByRequest = new Set<string>(
            (
              await tx
                .select({ assetId: s.lessonSessionExplanationRequests.assetId })
                .from(s.lessonSessionExplanationRequests)
                .where(inArray(s.lessonSessionExplanationRequests.assetId, suIds))
            )
              .map((r: { assetId: string | null }) => r.assetId)
              .filter((v: string | null): v is string => Boolean(v)),
          );
          const erasableAssetIds = suIds.filter((id) => !stillUsedBySession.has(id) && !stillUsedByRequest.has(id));
          if (erasableAssetIds.length) {
            const renditions = (await tx
              .select({ storageKey: s.lessonExplainerRenditions.storageKey })
              .from(s.lessonExplainerRenditions)
              .where(inArray(s.lessonExplainerRenditions.assetId, erasableAssetIds))) as Array<{ storageKey: string }>;
            const storageKeys = [...new Set(renditions.map((r) => r.storageKey))];
            await tx.delete(s.lessonExplainerRenditions).where(inArray(s.lessonExplainerRenditions.assetId, erasableAssetIds));
            await tx.delete(s.lessonExplainerRenderJobs).where(inArray(s.lessonExplainerRenderJobs.assetId, erasableAssetIds));
            const deletedAssets = await tx
              .delete(s.lessonExplainerAssets)
              .where(
                and(
                  inArray(s.lessonExplainerAssets.id, erasableAssetIds),
                  eq(s.lessonExplainerAssets.generationStrategy, "session_unique"),
                ),
              )
              .returning({ id: s.lessonExplainerAssets.id });
            sessionUniqueAssetsErased = deletedAssets.length;
            if (storageKeys.length) {
              const explainerStorage = defaultExplainerMediaStorage();
              for (const key of storageKeys) {
                await explainerStorage.delete(key);
                sessionUniqueRenditionsPurged++;
              }
            }
          }
        }
      }
      counts.session_unique_explainer_assets_erased = sessionUniqueAssetsErased;
      counts.session_unique_explainer_renditions_purged = sessionUniqueRenditionsPurged;
    }
    return { counts, bundle };
  });
}
