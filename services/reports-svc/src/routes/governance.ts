/**
 * reports-svc governance subscriber (B07 / G-008).
 *
 * Owns `report_runs`: report runs, schedules and the stored report
 * artifacts attributable to the subject as requester or creator.
 *
 * Erase deletes the subject's runs AND their artifact bytes in object
 * storage (a failed artifact delete fails the erase, so the orchestrator
 * never records a confirmation over retained bytes), removes result-cache
 * rows pointing at those runs, deletes the subject's schedules, and strips
 * the subject's email address from other people's schedule recipient lists
 * (anonymized in place — the schedule itself is someone else's record).
 */
import type { FastifyInstance } from "fastify";
import {
  exportProjection,
  registerGovernanceSubscriber,
  type GovernanceSubjectRequest,
  type EraseResult,
  type ExportResult,
} from "@aivo/enterprise-core";
import { reportResultCache, reportRuns, reportSchedules, users } from "@aivo/db";
import { eq, inArray, sql } from "drizzle-orm";
import { deleteReportArtifact } from "../lib/report-artifact-store.js";

const EXPORT_FIELDS = {
  reportRuns: [
    "id",
    "tenantId",
    "reportId",
    "format",
    "status",
    "rowCount",
    "cached",
    "createdAt",
    "completedAt",
  ],
  reportSchedules: ["id", "tenantId", "reportId", "cron", "format", "createdAt", "lastRunAt"],
} as const;

/** Lowercased emails for the subject's users row (for recipient scrubbing). */
async function subjectEmails(db: any, subjectId: string): Promise<string[]> {
  const rows = await db
    .select({ email: users.email })
    .from(users)
    .where(eq(users.id, subjectId));
  return [
    ...new Set<string>(
      rows
        .map((r: { email: string | null }) => r.email?.trim().toLowerCase() ?? "")
        .filter(Boolean),
    ),
  ];
}

export function registerGovernanceRoutes(app: FastifyInstance, db: any): void {
  registerGovernanceSubscriber(app, {
    service: "reports-svc",

    async erase(req: GovernanceSubjectRequest): Promise<EraseResult> {
      if (!db) throw new Error("reports_lifecycle_store_unavailable");
      const uid = req.subjectId;
      const counts: Record<string, number> = {};
      const anonymizedCounts: Record<string, number> = {};

      const runs = await db
        .select({ id: reportRuns.id, cacheKey: reportRuns.cacheKey, artifactRef: reportRuns.artifactRef })
        .from(reportRuns)
        .where(eq(reportRuns.requestedBy, uid));
      // Artifact bytes FIRST: a storage failure throws, the erase is refused
      // (ok:false receipt) and retried — rows must never outlive-or-orphan
      // their bytes.
      let artifactsDeleted = 0;
      for (const run of runs) {
        if (run.artifactRef) {
          await deleteReportArtifact(run.artifactRef);
          artifactsDeleted += 1;
        }
      }
      counts.report_artifacts = artifactsDeleted;
      const runIds = runs.map((r: { id: string }) => r.id);
      if (runIds.length) {
        const cacheRows = await db
          .delete(reportResultCache)
          .where(inArray(reportResultCache.runId, runIds))
          .returning({ cacheKey: reportResultCache.cacheKey });
        counts.report_result_cache = cacheRows.length;
        const deletedRuns = await db
          .delete(reportRuns)
          .where(inArray(reportRuns.id, runIds))
          .returning({ id: reportRuns.id });
        counts.report_runs = deletedRuns.length;
      } else {
        counts.report_result_cache = 0;
        counts.report_runs = 0;
      }

      const schedules = await db
        .delete(reportSchedules)
        .where(eq(reportSchedules.createdBy, uid))
        .returning({ id: reportSchedules.id });
      counts.report_schedules = schedules.length;

      // Other people's schedules may still deliver to the subject's address.
      const emails = await subjectEmails(db, uid);
      let recipientScrubbed = 0;
      for (const email of emails) {
        const touched = await db
          .update(reportSchedules)
          .set({
            recipients: sql`(
              SELECT coalesce(jsonb_agg(r), '[]'::jsonb)
              FROM jsonb_array_elements(${reportSchedules.recipients}) AS r
              WHERE lower(r #>> '{}') <> ${email}
            )`,
          })
          .where(sql`${reportSchedules.recipients} @> ${JSON.stringify([email])}::jsonb`)
          .returning({ id: reportSchedules.id });
        recipientScrubbed += touched.length;
      }
      if (recipientScrubbed) anonymizedCounts.report_schedule_recipients = recipientScrubbed;

      return { counts, anonymizedCounts };
    },

    async export(req: GovernanceSubjectRequest): Promise<ExportResult> {
      if (!db) throw new Error("reports_lifecycle_store_unavailable");
      const uid = req.subjectId;
      const [runs, schedules] = await Promise.all([
        db
          .select(exportProjection(reportRuns, EXPORT_FIELDS.reportRuns))
          .from(reportRuns)
          .where(eq(reportRuns.requestedBy, uid)),
        db
          .select(exportProjection(reportSchedules, EXPORT_FIELDS.reportSchedules))
          .from(reportSchedules)
          .where(eq(reportSchedules.createdBy, uid)),
      ]);
      return {
        counts: { report_runs: runs.length, report_schedules: schedules.length },
        bundle: { report_runs: runs, report_schedules: schedules },
      };
    },
  });
}
