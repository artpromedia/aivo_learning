import type { FastifyInstance } from "fastify";
import {
  exportProjection,
  registerGovernanceSubscriber,
  type GovernanceSubjectRequest,
  type EraseResult,
  type ExportResult,
} from "@aivo/enterprise-core";
import {
  aacSyncState,
  aacVocabulary,
  externalLearnerAssignments,
  externalSubmissions,
  familySettings,
  integrationRosterMappings,
  learnerInstructionalQueue,
  learners,
} from "@aivo/db";
import { and, eq, inArray, or } from "drizzle-orm";
import type { Database } from "@aivo/db";

/**
 * GL-F03: `familySettings.coughdropApiKeyEncrypted` is an INTEGRATION
 * CREDENTIAL for a third-party AAC vendor — the pre-fix select-all export
 * put it in the subject's downloadable bundle. Allowlists are explicit and
 * projected at the query, so it never leaves the database and a new column
 * is excluded until someone adds it here deliberately. The subject keeps
 * the vendor preference and account linkage that tell them WHAT is
 * connected, without the key that connects it.
 *
 * B07 (G-066): the handler used to touch only family settings and AAC
 * tables while the manifest declared SIS/classroom-sync ownership. It now
 * also covers the classroom-sync learner state (`external_learner_assignments`,
 * mirrored `external_submissions`, the per-learner instructional queue) and
 * the SIS/LMS external-id links (`integration_roster_mappings` rows whose
 * `aivo_id` is the subject), so receipt counts reconcile against the
 * declared data classes.
 */
const EXPORT_FIELDS = {
  familySettings: ["id", "userId", "coughdropUserId", "aacVendorPreference", "updatedAt"],
  aacSyncState: [
    "id",
    "learnerId",
    "vendor",
    "externalBoardId",
    "lastSyncAt",
    "syncStatus",
    "errorMessage",
    "createdAt",
    "updatedAt",
  ],
  aacVocabulary: [
    "id",
    "learnerId",
    "locale",
    "label",
    "symbolKey",
    "kind",
    "gridRow",
    "gridCol",
    "backgroundColor",
    "createdAt",
    "updatedAt",
  ],
  externalLearnerAssignments: [
    "id",
    "tenantId",
    "learnerId",
    "sourceState",
    "assignedAt",
    "dueAt",
    "createdAt",
    "updatedAt",
  ],
  externalSubmissions: [
    "id",
    "tenantId",
    "learnerId",
    "sourceState",
    "late",
    "missing",
    "submittedAt",
    "returnedAt",
    "createdAt",
    "updatedAt",
  ],
  learnerInstructionalQueue: [
    "id",
    "tenantId",
    "learnerId",
    "sourceType",
    "priority",
    "priorityReason",
    "state",
    "dueAt",
    "createdAt",
    "updatedAt",
  ],
  // `externalData` (raw provider payload) stays out of the bundle.
  integrationRosterMappings: [
    "id",
    "externalId",
    "externalType",
    "aivoType",
    "lastSyncedAt",
    "createdAt",
    "updatedAt",
  ],
} as const;

/** Learner-keyed classroom-sync tables, [receipt key, table, allowlist]. */
const LEARNER_SYNC_TABLES = [
  ["aac_sync_state", aacSyncState, EXPORT_FIELDS.aacSyncState],
  ["aac_vocabulary", aacVocabulary, EXPORT_FIELDS.aacVocabulary],
  [
    "external_learner_assignments",
    externalLearnerAssignments,
    EXPORT_FIELDS.externalLearnerAssignments,
  ],
  ["external_submissions", externalSubmissions, EXPORT_FIELDS.externalSubmissions],
  [
    "learner_instructional_queue",
    learnerInstructionalQueue,
    EXPORT_FIELDS.learnerInstructionalQueue,
  ],
] as const;

/**
 * subjectId may be a userId (family settings, roster links to staff) or a
 * learner alias (`learners.id` / `learners.userId`). Collect both: learner
 * ids for the learner-keyed sync tables, and every alias for the roster
 * mappings whose `aivo_id` may have been written with either id.
 */
async function resolveAliases(
  db: Database,
  req: GovernanceSubjectRequest,
): Promise<{ learnerIds: string[]; allIds: string[] }> {
  const uid = req.subjectId;
  const rows = /^[0-9a-f-]{36}$/i.test(uid)
    ? await db
        .select({ id: learners.id, userId: learners.userId })
        .from(learners)
        .where(
          and(
            or(eq(learners.id, uid), eq(learners.userId, uid)),
            req.tenantId ? eq(learners.tenantId, req.tenantId) : undefined,
          ),
        )
    : [];
  const learnerIds = new Set<string>();
  const allIds = new Set<string>([uid]);
  for (const row of rows as { id: string; userId: string | null }[]) {
    learnerIds.add(row.id);
    allIds.add(row.id);
    if (row.userId) allIds.add(row.userId);
  }
  // The raw subject id still scopes the learner tables: a learners row that
  // was already erased by another owner must not strand sync rows.
  learnerIds.add(uid);
  return { learnerIds: [...learnerIds], allIds: [...allIds] };
}

export function registerGovernanceRoutes(app: FastifyInstance, db: Database | undefined): void {
  registerGovernanceSubscriber(app, {
    service: "integration-svc",

    async erase(req: GovernanceSubjectRequest): Promise<EraseResult> {
      if (!db) return { counts: {} };
      const { learnerIds, allIds } = await resolveAliases(db, req);

      const famSettings = await db
        .delete(familySettings)
        .where(inArray(familySettings.userId, allIds))
        .returning({ id: familySettings.id });
      const counts: Record<string, number> = { family_settings: famSettings.length };

      for (const [name, table] of LEARNER_SYNC_TABLES) {
        const deleted = await db
          .delete(table)
          .where(inArray((table as any).learnerId, learnerIds))
          .returning({ id: (table as any).id });
        counts[name] = deleted.length;
      }

      const rosterLinks = await db
        .delete(integrationRosterMappings)
        .where(inArray(integrationRosterMappings.aivoId, allIds))
        .returning({ id: integrationRosterMappings.id });
      counts.integration_roster_mappings = rosterLinks.length;

      return { counts };
    },

    async export(req: GovernanceSubjectRequest): Promise<ExportResult> {
      if (!db) return { counts: {}, bundle: {} };
      const { learnerIds, allIds } = await resolveAliases(db, req);

      const famSettings = await db
        .select(exportProjection(familySettings, EXPORT_FIELDS.familySettings))
        .from(familySettings)
        .where(inArray(familySettings.userId, allIds));
      const counts: Record<string, number> = { family_settings: famSettings.length };
      const bundle: Record<string, unknown[]> = { family_settings: famSettings };

      for (const [name, table, fields] of LEARNER_SYNC_TABLES) {
        const rows = await db
          .select(exportProjection(table as any, fields as readonly string[]))
          .from(table as any)
          .where(inArray((table as any).learnerId, learnerIds));
        counts[name] = rows.length;
        bundle[name] = rows;
      }

      const rosterLinks = await db
        .select(exportProjection(integrationRosterMappings, EXPORT_FIELDS.integrationRosterMappings))
        .from(integrationRosterMappings)
        .where(inArray(integrationRosterMappings.aivoId, allIds));
      counts.integration_roster_mappings = rosterLinks.length;
      bundle.integration_roster_mappings = rosterLinks;

      return { counts, bundle };
    },
  });
}
