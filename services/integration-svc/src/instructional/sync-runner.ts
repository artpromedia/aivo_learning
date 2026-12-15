/**
 * Classroom Sync — orchestration runner for the instructional job domains.
 *
 * One entry point (`runInstructionalJob`) executes each BullMQ job type:
 *
 *   instructional.discovery      COURSE_DISCOVERY  (courses + suggestions)
 *   instructional.full           INSTRUCTIONAL_FULL_SYNC (all mapped courses)
 *   instructional.delta          INSTRUCTIONAL_DELTA_SYNC (one course, from a
 *                                notification or targeted retry)
 *   instructional.submissions    SUBMISSION_SYNC
 *   instructional.notifications  NOTIFICATION_RENEWAL (renew before expiry)
 *   instructional.reconcile      RECONCILIATION (full pull + tombstone repair)
 *   instructional.delete         IMPORTED_DATA_DELETE (tombstone everything,
 *                                delete provider registrations)
 *
 * Full and reconcile runs also import each mapped course's LMS term + break
 * calendar into its classroom (IX03, calendar-sync.ts) — gated per tenant on
 * classroomSync + classroomSyncCalendars, never on delta runs.
 *
 * Guarantees: per-(connection, domain, course) advisory locks so concurrent
 * duplicates skip instead of colliding; per-course error isolation (one
 * failing course never corrupts another's data — it lands in the log's
 * errors[] and the run completes partial); idempotent upserts throughout;
 * heartbeats onto the sync-log row so long jobs stay observably alive.
 */
import { and, eq, inArray, isNull, lte, sql } from "drizzle-orm";
import {
  externalCourses,
  externalCourseMappings,
  integrationNotificationRegistrations,
  integrationSyncCursors,
  integrationSyncLogs,
} from "@aivo/db";
import { decryptConnectionCredentials, encryptConnectionCredentials } from "../lib/credentials.js";
import { refreshOAuthCredsIfNeeded } from "../routes/connectors.js";
import { integrationConnections } from "@aivo/db";
import { resolveTenantSyncFlags } from "../lib/tenant-feature-gate.js";
import { listEffectiveConnectors, resolvePublishedProviderPolicy } from "../lib/provider-policy.js";
import type { SyncQueue } from "../queue/retry.js";
import { getInstructionalConnector, instructionalProviders } from "./registry.js";
import { grantedScopes, resolveCapabilities, resolveSyncMode } from "./capabilities.js";
import { InstructionalError, type ConnectorContext } from "./contract.js";
import {
  persistCourseDelta,
  persistDiscoveredCourses,
  persistSubmissions,
  resolveLearnerAssignments,
  tombstoneConnectionData,
  type ConnectionRow,
} from "./ingest.js";
import { suggestCourseMappings } from "./matching.js";
import { upsertAlignmentSuggestions } from "./alignment.js";
import { rebuildQueuesForCourse } from "./focus.js";
import { convergeConfirmedCoursesAfterSync } from "./convergence.js";
import {
  calendarResultItems,
  mappedClassroomIds,
  syncCourseCalendar,
  type LmsCalendarOutcome,
} from "./calendar-sync.js";

/** Run-result count key per calendar outcome (IX03). */
const CALENDAR_COUNT_KEYS: Record<LmsCalendarOutcome, string> = {
  published: "calendarsPublished",
  unchanged: "calendarsUnchanged",
  yielded: "calendarsYielded",
  skipped: "calendarsSkipped",
  unsupported: "calendarsUnsupported",
  failed: "calendarsFailed",
};

export type InstructionalJobType =
  | "instructional.discovery"
  | "instructional.full"
  | "instructional.delta"
  | "instructional.submissions"
  | "instructional.notifications"
  | "instructional.reconcile"
  | "instructional.delete";

export const INSTRUCTIONAL_JOB_TYPES: readonly InstructionalJobType[] = [
  "instructional.discovery",
  "instructional.full",
  "instructional.delta",
  "instructional.submissions",
  "instructional.notifications",
  "instructional.reconcile",
  "instructional.delete",
];

export function isInstructionalJobType(type: string): type is InstructionalJobType {
  return (INSTRUCTIONAL_JOB_TYPES as readonly string[]).includes(type);
}

export interface InstructionalJobInput {
  type: InstructionalJobType;
  /** External course row id for targeted delta/submission jobs. */
  externalCourseRowId?: string;
}

export interface InstructionalRunResult {
  status: "completed" | "partial" | "failed" | "skipped";
  counts: Record<string, number>;
  errors: Array<{ message: string; courseId?: string; code?: string }>;
}

/**
 * Try a session-level advisory lock (key: stable 64-bit hash via Postgres
 * hashtextextended). Returns its release, or null when another session holds it.
 *
 * A session-level lock belongs to the CONNECTION that took it. postgres-js
 * rotates consecutive queries across its idle pooled connections, so a lock
 * taken by one `db.execute` and released by a later one usually ran the
 * unlock on a different connection: the unlock failed ("you don't own a
 * lock") and the lock stayed stranded on the first connection until the pool
 * recycled it. Every later run of that connection/domain was then skipped
 * (and its sync log recorded as completed), and the credential lock was never
 * won again, so an expired grant was never refreshed. The comms-svc email
 * worker hit the same trap. The lock and its unlock therefore run on ONE
 * reserved connection, while the guarded work keeps using the pool. A job holds
 * at most one reserved connection at a time (the credential lock is released
 * before the domain lock is taken), so INTEGRATION_SYNC_CONCURRENCY must stay
 * below PG_POOL_MAX.
 */
async function trySessionLock(db: any, key: string): Promise<(() => Promise<void>) | null> {
  const client = db?.$client;
  if (client && typeof client.reserve === "function") {
    const reserved = await client.reserve();
    let locked = false;
    try {
      const [row] = await reserved`SELECT pg_try_advisory_lock(hashtextextended(${key}, 42)) AS locked`;
      locked = row?.locked === true;
    } finally {
      if (!locked) reserved.release();
    }
    if (!locked) return null;
    return async () => {
      try {
        await reserved`SELECT pg_advisory_unlock(hashtextextended(${key}, 42))`;
      } catch {
        // A broken connection ends its session, and the lock with it.
      } finally {
        reserved.release();
      }
    };
  }
  // Drizzle-shaped test doubles without a postgres-js client (unit suites):
  // they model the lock outcome through execute().
  const [row] = await db.execute(
    sql`SELECT pg_try_advisory_lock(hashtextextended(${key}, 42)) AS locked`,
  );
  const locked = (row as any)?.locked === true || (Array.isArray(row) && (row as any)[0]?.locked === true);
  if (!locked) return null;
  return async () => {
    await db.execute(sql`SELECT pg_advisory_unlock(hashtextextended(${key}, 42))`).catch(() => undefined);
  };
}

async function withDomainLock<T>(
  db: any,
  key: string,
  fn: () => Promise<T>,
): Promise<T | { skipped: true }> {
  const release = await trySessionLock(db, key);
  if (!release) return { skipped: true };
  try {
    return await fn();
  } finally {
    await release();
  }
}

/**
 * R03: instructional jobs previously decrypted credentials directly, so a
 * scheduled classwork sync depended on a ROSTER job having refreshed the
 * token first. Refresh here through the SAME shared helper roster sync uses,
 * serialized per connection with an advisory lock so two concurrent runners
 * cannot race a rotated (single-use) refresh token: the loser skips the
 * refresh (non-destructive) and uses the stored token — if that token is
 * already dead its requests fail REAUTH_REQUIRED and the next run picks up
 * the winner's persisted rotation.
 */
// Exported for the IX04 LMS write paths (passback writers, teacher
// assignment creation): they need the same lock-serialized, refreshed grant.
export async function buildCtx(db: any, connection: any, fetchImpl?: typeof fetch): Promise<ConnectorContext> {
  // B03: the pre-fix code decrypted credentials BEFORE the advisory lock,
  // so the lock's loser kept a pre-lock snapshot and never saw the winner's
  // persisted rotation (a rotated single-use refresh token then failed the
  // whole run). Credentials are now read AFTER the lock outcome is known:
  //  - the winner re-reads the CURRENT row inside the lock, refreshes, and
  //    persists the rotation;
  //  - the loser (or a lock error) re-reads the stored row too — which
  //    already carries the winner's rotation once it committed — and never
  //    refreshes concurrently (non-destructive skip).
  const policy = await resolvePublishedProviderPolicy(db, connection.connectorId, connection.tenantId);
  const adapterFamily = policy?.adapterFamily ?? connection.connectorId;
  let credentials: Record<string, unknown> | null = null;
  try {
    const release = await trySessionLock(db, `classroom-sync:credentials:${connection.id}`);
    if (release) {
      try {
        const [current] = await db
          .select({ credentials: integrationConnections.credentials })
          .from(integrationConnections)
          .where(eq(integrationConnections.id, connection.id))
          .limit(1);
        credentials = decryptConnectionCredentials(
          current?.credentials ?? connection.credentials,
        ) as Record<string, unknown>;
        const refresh = await refreshOAuthCredsIfNeeded(adapterFamily, credentials, {
          fetchImpl,
          connectionConfig: connection.config,
        });
        if (refresh.refreshed) {
          credentials = refresh.creds as Record<string, unknown>;
          // Persist the rotation so the NEXT job starts from the new grant.
          await db
            .update(integrationConnections)
            .set({ credentials: encryptConnectionCredentials(credentials), updatedAt: new Date() })
            .where(eq(integrationConnections.id, connection.id));
        }
      } finally {
        await release();
      }
    } else {
      // Lock lost: read the winner's (possibly rotated) stored grant.
      const [current] = await db
        .select({ credentials: integrationConnections.credentials })
        .from(integrationConnections)
        .where(eq(integrationConnections.id, connection.id))
        .limit(1);
      credentials = decryptConnectionCredentials(
        current?.credentials ?? connection.credentials,
      ) as Record<string, unknown>;
    }
  } catch {
    // Refresh is best-effort: the stored credential still drives this run,
    // and an expired token surfaces as the adapter's own REAUTH_REQUIRED.
  }
  if (!credentials) {
    credentials = decryptConnectionCredentials(connection.credentials) as Record<string, unknown>;
  }
  return {
    tenantId: connection.tenantId,
    connectionId: connection.id,
    credentials,
    config: (connection.config ?? {}) as Record<string, unknown>,
    fetchImpl,
  };
}

async function heartbeat(db: any, syncLogId: string | undefined, details: Record<string, unknown>): Promise<void> {
  if (!syncLogId) return;
  try {
    const [current] = await db
      .select({ details: integrationSyncLogs.details })
      .from(integrationSyncLogs)
      .where(eq(integrationSyncLogs.id, syncLogId))
      .limit(1);
    await db
      .update(integrationSyncLogs)
      .set({ details: { ...((current?.details as object) ?? {}), ...details, heartbeatAt: new Date().toISOString() } })
      .where(eq(integrationSyncLogs.id, syncLogId));
  } catch {
    // Heartbeat is observability, never correctness.
  }
}

async function touchCursor(
  db: any,
  connection: ConnectionRow,
  resourceType: string,
  courseKey: string,
  patch: Record<string, unknown>,
): Promise<void> {
  const now = new Date();
  await db
    .insert(integrationSyncCursors)
    .values({
      tenantId: connection.tenantId,
      connectionId: connection.id,
      courseKey,
      resourceType,
      cursor: {},
      status: "IDLE",
      ...patch,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [
        integrationSyncCursors.connectionId,
        integrationSyncCursors.resourceType,
        integrationSyncCursors.courseKey,
      ],
      set: { ...patch, updatedAt: now },
    });
}

/** Courses eligible for instructional sync on this connection. */
async function mappedCourses(db: any, connection: ConnectionRow, allowAutoMatched: boolean) {
  const statuses = allowAutoMatched ? ["CONFIRMED", "AUTO_MATCHED"] : ["CONFIRMED"];
  return db
    .select({ course: externalCourses })
    .from(externalCourses)
    .innerJoin(externalCourseMappings, eq(externalCourseMappings.externalCourseId, externalCourses.id))
    .where(
      and(
        eq(externalCourses.connectionId, connection.id),
        isNull(externalCourses.deletedAt),
        inArray(externalCourseMappings.mappingStatus, statuses),
      ),
    );
}

export async function runInstructionalJob(
  db: any,
  connection: any,
  job: InstructionalJobInput,
  opts: { syncLogId?: string; fetchImpl?: typeof fetch } = {},
): Promise<InstructionalRunResult> {
  const errors: InstructionalRunResult["errors"] = [];
  const counts: Record<string, number> = {};
  const bump = (key: string, by = 1) => (counts[key] = (counts[key] ?? 0) + by);

  // D-29: the tenant's EFFECTIVE flags (kill > district override > env) —
  // before IX03 this read the env flag only, so a per-tenant override opened
  // the routes while every job still skipped here.
  const flags = await resolveTenantSyncFlags(db, connection.tenantId);
  if (!flags.classroomSync && job.type !== "instructional.delete") {
    if (job.type === "instructional.notifications") {
      await expireConnectionNotificationRegistrations(db, connection, { fetchImpl: opts.fetchImpl });
    }
    return { status: "skipped", counts, errors: [{ message: "classroomSync feature disabled" }] };
  }

  const policy = await resolvePublishedProviderPolicy(db, connection.connectorId, connection.tenantId);
  if (policy && !policy.allowed && job.type !== "instructional.delete") {
    return {
      status: "skipped",
      counts,
      errors: [{ message: policy.reason, code: policy.reason }],
    };
  }
  if (policy && policy.capabilities.length === 0 && job.type !== "instructional.delete") {
    return {
      status: "skipped",
      counts,
      errors: [{ message: "No published capabilities for this provider", code: "capability_inactive" }],
    };
  }
  const adapterFamily = policy?.adapterFamily ?? connection.connectorId;

  const connector = getInstructionalConnector(adapterFamily);
  if (!connector) {
    return {
      status: "skipped",
      counts,
      errors: [{ message: `${connection.connectorId} has no instructional adapter (roster-only provider)` }],
    };
  }

  const connRow: ConnectionRow = {
    id: connection.id,
    tenantId: connection.tenantId,
    connectorId: connection.connectorId,
    config: connection.config ?? {},
    // B05: alignment rows persist the authorization generation from this
    // timestamp — dropping it stored null for every normal sync.
    connectedAt: connection.connectedAt ?? null,
  };
  const ctx = await buildCtx(db, connection, opts.fetchImpl);
  const mode = resolveSyncMode(ctx.config);
  const reviewPolicy = ((connection.config as any)?.reviewPolicy ?? {}) as { autoMatchedIsAuthoritative?: boolean };
  const allowAutoMatched = reviewPolicy.autoMatchedIsAuthoritative === true;

  const capabilities = resolveCapabilities({
    connector,
    ctx,
    connectionStatus: String(connection.status ?? "active"),
    probe: null,
    flags,
  });
  const policyCapabilities = policy ? new Set(policy.capabilities) : null;
  const usable = (cap: string) =>
    (!policyCapabilities || policyCapabilities.has(cap)) &&
    capabilities.some((c) => c.capability === cap && c.status === "ACTIVE");
  // IX03 calendar step: full/reconcile only. An adapter WITHOUT a calendar
  // read (Google Classroom) still records unsupported/provider_exposes_no_term_dates
  // while both flags are on, so readiness can say why nothing was imported.
  const calendarStep =
    (job.type === "instructional.full" || job.type === "instructional.reconcile") &&
    flags.classroomSync &&
    flags.classroomSyncCalendars &&
    (!connector.fetchCourseCalendar || usable("CALENDAR_READ"));
  const calendarDone = new Set<string>();

  const lockKey = `classroom-sync:${connection.id}:${job.type}:${job.externalCourseRowId ?? ""}`;
  const outcome = await withDomainLock(db, lockKey, async (): Promise<InstructionalRunResult> => {
    switch (job.type) {
      case "instructional.discovery": {
        if (!usable("COURSE_DISCOVERY")) {
          return { status: "skipped", counts, errors: [{ message: "COURSE_DISCOVERY not active for this connection", code: "capability_inactive" }] };
        }
        await touchCursor(db, connRow, "COURSES", "", { status: "SYNCING" });
        const all: Array<import("./contract.js").InstructionalCourse> = [];
        let cursor: string | undefined;
        do {
          const page = await connector.listCourses(ctx, cursor);
          all.push(...page.courses);
          cursor = page.nextCursor;
          await heartbeat(db, opts.syncLogId, { domain: "discovery", coursesSeen: all.length });
        } while (cursor);
        const persisted = await persistDiscoveredCourses(db, connRow, all, { complete: true });
        bump("coursesCreated", persisted.created);
        bump("coursesUpdated", persisted.updated);
        bump("coursesTombstoned", persisted.tombstoned);
        const suggestions = await suggestCourseMappings(db, connRow);
        bump("mappingSuggestions", suggestions.scored);
        bump("mappingAutoMatched", suggestions.autoMatched);
        bump("mappingConflicts", suggestions.conflicts);
        await touchCursor(db, connRow, "COURSES", "", {
          status: "IDLE",
          lastFullReconciliationAt: new Date(),
          lastIncrementalSyncAt: new Date(),
          lastError: null,
        });
        return { status: "completed", counts, errors };
      }

      case "instructional.full":
      case "instructional.reconcile":
      case "instructional.delta": {
        if (!usable("CLASSWORK_READ")) {
          return { status: "skipped", counts, errors: [{ message: "CLASSWORK_READ not active for this connection", code: "capability_inactive" }] };
        }
        // Delta jobs are incremental: the stored per-course cursor rides into
        // the adapter (updateTime early-stop for Classroom) and the returned
        // delta is complete=false, so tombstoning stays a full/reconcile-only
        // behaviour. Full/reconcile always pull without a cursor.
        const incremental = job.type === "instructional.delta";
        if (incremental && !job.externalCourseRowId) {
          return { status: "failed", counts, errors: [{ message: "instructional.delta requires externalCourseRowId" }] };
        }
        const rows = job.externalCourseRowId
          ? await db
              .select({ course: externalCourses })
              .from(externalCourses)
              .where(eq(externalCourses.id, job.externalCourseRowId))
          : await mappedCourses(db, connRow, allowAutoMatched);
        for (const { course } of rows) {
          try {
            let storedCursor: import("./contract.js").InstructionalCursor | undefined;
            if (incremental) {
              const [cursorRow] = await db
                .select({ cursor: integrationSyncCursors.cursor })
                .from(integrationSyncCursors)
                .where(
                  and(
                    eq(integrationSyncCursors.connectionId, connection.id),
                    eq(integrationSyncCursors.resourceType, "COURSEWORK"),
                    eq(integrationSyncCursors.courseKey, course.externalId),
                  ),
                )
                .limit(1);
              storedCursor = (cursorRow?.cursor as import("./contract.js").InstructionalCursor) ?? undefined;
            }
            await touchCursor(db, connRow, "COURSEWORK", course.externalId, { status: "SYNCING" });
            const delta = await connector.pullCourseDelta(ctx, course.externalId, storedCursor);
            const persisted = await persistCourseDelta(db, connRow, course.id, {
              topics: delta.topics,
              classwork: delta.classwork,
              complete: delta.complete,
            });
            bump("topicsUpserted", persisted.topics.created + persisted.topics.updated);
            bump("itemsCreated", persisted.items.created);
            bump("itemsUpdated", persisted.items.updated);
            bump("itemsTombstoned", persisted.items.tombstoned);
            // Alignment suggestions for anything without a review yet + changed items.
            const allItems = await db
              .select({ id: sql<string>`id` })
              .from(sql`external_classwork_items`)
              .where(sql`external_course_id = ${course.id} AND deleted_at IS NULL`);
            const aligned = await upsertAlignmentSuggestions(
              db,
              connRow,
              allItems.map((r: any) => String(r.id)),
            );
            bump("alignmentsSuggested", aligned.suggested);
            bump("alignmentsAligned", aligned.aligned);
            bump("alignmentsUnresolved", aligned.unresolved);
            const learners = await resolveLearnerAssignments(db, connRow, course.id, { allowAutoMatched });
            bump("learnerAssignments", learners.created + learners.updated);
            bump("learnerAssignmentsRemoved", learners.tombstoned);
            if (mode === "classwork_submissions" && usable("SUBMISSION_READ") && connector.listLearnerSubmissions) {
              let subCursor: string | undefined;
              do {
                const page = await connector.listLearnerSubmissions(ctx, {
                  externalCourseId: course.externalId,
                  cursor: subCursor,
                });
                const subs = await persistSubmissions(db, connRow, course.id, page.submissions);
                bump("submissionsUpserted", subs.created + subs.updated);
                bump("submissionsSkipped", subs.skipped);
                subCursor = page.nextCursor;
              } while (subCursor);
            }
            const queues = await rebuildQueuesForCourse(db, connRow.tenantId, course.id);
            bump("learnerQueuesRebuilt", queues.learners);
            await touchCursor(db, connRow, "COURSEWORK", course.externalId, {
              status: "IDLE",
              cursor: delta.nextCursor,
              lastIncrementalSyncAt: new Date(),
              ...(delta.complete ? { lastFullReconciliationAt: new Date() } : {}),
              lastError: null,
            });
            await heartbeat(db, opts.syncLogId, { domain: job.type, lastCourse: course.externalId, counts });
            // A course mapped to several classrooms appears once per mapping
            // row; its calendar is read once and imported per classroom.
            if (calendarStep && !calendarDone.has(String(course.id))) {
              calendarDone.add(String(course.id));
              try {
                const classroomIds = await mappedClassroomIds(db, String(course.id), allowAutoMatched);
                // The nightly reconcile re-asks brain-svc even for an unchanged
                // calendar: a wider calendar or a learner's district may have
                // changed since the last decision (precedence is brain's).
                const calendar = await syncCourseCalendar(db, connRow, ctx, connector, course, classroomIds, {
                  revalidate: job.type === "instructional.reconcile",
                });
                for (const item of calendarResultItems(calendar)) {
                  bump(CALENDAR_COUNT_KEYS[item.outcome]);
                  if (item.outcome === "failed") {
                    errors.push({
                      message: `calendar ${course.externalId}: ${item.reason}`,
                      courseId: course.externalId,
                      code: item.reason ?? undefined,
                    });
                  }
                }
              } catch (calendarErr: any) {
                // A dead grant stops the run like any other course failure;
                // anything else fails the calendar only — the coursework this
                // course just persisted stands.
                if (calendarErr instanceof InstructionalError && calendarErr.code === "REAUTH_REQUIRED") throw calendarErr;
                bump(CALENDAR_COUNT_KEYS.failed);
                errors.push({
                  message: `calendar ${course.externalId}: ${String(calendarErr?.message ?? calendarErr).slice(0, 300)}`,
                  courseId: course.externalId,
                  code: "calendar_step_error",
                });
              }
            }
          } catch (err: any) {
            // Per-course isolation — record and continue with the next course.
            const code = err instanceof InstructionalError ? err.code : undefined;
            errors.push({ message: `course ${course.externalId}: ${err?.message ?? err}`, courseId: course.externalId, code });
            await touchCursor(db, connRow, "COURSEWORK", course.externalId, {
              status: "ERROR",
              lastError: String(err?.message ?? err).slice(0, 500),
            });
            if (code === "REAUTH_REQUIRED") break; // No point hammering more courses on a dead grant.
          }
        }
        // D20 Phase B Proposal 2: feed CONFIRMED courses into D16 NEEDS_REVIEW syllabus drafts
        // (teacher confirmation required before steering lessons; never auto-published).
        try {
          const conv = await convergeConfirmedCoursesAfterSync(db, {
            tenantId: connRow.tenantId,
            connectionId: connRow.id,
            syncRunId: opts.syncLogId ?? null,
            actorUserId: (connRow as any).connectedBy ?? null,
          });
          if (conv.converged > 0) bump("syllabusDraftsConverged", conv.converged);
          if (conv.unchanged > 0) bump("syllabusDraftsUnchanged", conv.unchanged);
        } catch {
          // Non-fatal: persisted coursework stands even if convergence encounters an error.
        }
        const anySuccess = Object.values(counts).some((n) => n > 0);
        return {
          status: errors.length === 0 ? "completed" : anySuccess ? "partial" : "failed",
          counts,
          errors,
        };
      }

      case "instructional.submissions": {
        if (!(mode === "classwork_submissions" && usable("SUBMISSION_READ") && connector.listLearnerSubmissions)) {
          return { status: "skipped", counts, errors: [{ message: "SUBMISSION_READ not active for this connection", code: "capability_inactive" }] };
        }
        const rows = job.externalCourseRowId
          ? await db.select({ course: externalCourses }).from(externalCourses).where(eq(externalCourses.id, job.externalCourseRowId))
          : await mappedCourses(db, connRow, allowAutoMatched);
        for (const { course } of rows) {
          try {
            let subCursor: string | undefined;
            do {
              const page = await connector.listLearnerSubmissions!(ctx, {
                externalCourseId: course.externalId,
                cursor: subCursor,
              });
              const subs = await persistSubmissions(db, connRow, course.id, page.submissions);
              bump("submissionsUpserted", subs.created + subs.updated);
              bump("submissionsSkipped", subs.skipped);
              subCursor = page.nextCursor;
            } while (subCursor);
            await touchCursor(db, connRow, "SUBMISSIONS", course.externalId, {
              status: "IDLE",
              lastIncrementalSyncAt: new Date(),
              lastError: null,
            });
          } catch (err: any) {
            const code = err instanceof InstructionalError ? err.code : undefined;
            errors.push({ message: `submissions ${course.externalId}: ${err?.message ?? err}`, courseId: course.externalId, code });
            if (code === "REAUTH_REQUIRED") break;
          }
        }
        return { status: errors.length === 0 ? "completed" : "partial", counts, errors };
      }

      case "instructional.notifications": {
        if (!flags.classroomSync || !flags.classroomSyncNotifications || !usable("CHANGE_NOTIFICATIONS") || !connector.registerChangeFeed) {
          if (!flags.classroomSync || !flags.classroomSyncNotifications) {
            await expireConnectionNotificationRegistrations(db, connection, { fetchImpl: opts.fetchImpl });
          }
          return { status: "skipped", counts, errors: [{ message: "CHANGE_NOTIFICATIONS not active for this connection", code: "capability_inactive" }] };
        }
        const horizon = new Date(Date.now() + 24 * 3600_000);
        // Ensure every mapped course has a registration; renew any expiring.
        const targets = await mappedCourses(db, connRow, allowAutoMatched);
        for (const { course } of targets) {
          const [existing] = await db
            .select()
            .from(integrationNotificationRegistrations)
            .where(
              and(
                eq(integrationNotificationRegistrations.connectionId, connection.id),
                eq(integrationNotificationRegistrations.feedType, "COURSE_WORK_CHANGES"),
                eq(integrationNotificationRegistrations.courseKey, course.externalId),
              ),
            )
            .limit(1);
          try {
            if (!existing || existing.status !== "ACTIVE" || !existing.expiresAt || existing.expiresAt <= horizon) {
              const registration =
                existing?.providerRegistrationId && existing.status === "ACTIVE" && connector.renewChangeFeed
                  ? await connector.renewChangeFeed(ctx, {
                      providerRegistrationId: existing.providerRegistrationId,
                      feedType: "COURSE_WORK_CHANGES",
                      externalCourseId: course.externalId,
                    })
                  : await connector.registerChangeFeed(ctx, course.externalId);
              await db
                .insert(integrationNotificationRegistrations)
                .values({
                  tenantId: connection.tenantId,
                  connectionId: connection.id,
                  courseKey: course.externalId,
                  providerRegistrationId: registration.providerRegistrationId,
                  feedType: "COURSE_WORK_CHANGES",
                  expiresAt: registration.expiresAt ? new Date(registration.expiresAt) : null,
                  status: "ACTIVE",
                  grantUserExternalId: registration.grantUserExternalId ?? null,
                  renewalAttempts: 0,
                  lastError: null,
                  deletedAt: null,
                  updatedAt: new Date(),
                })
                .onConflictDoUpdate({
                  target: [
                    integrationNotificationRegistrations.connectionId,
                    integrationNotificationRegistrations.feedType,
                    integrationNotificationRegistrations.courseKey,
                  ],
                  set: {
                    providerRegistrationId: registration.providerRegistrationId,
                    expiresAt: registration.expiresAt ? new Date(registration.expiresAt) : null,
                    status: "ACTIVE",
                    renewalAttempts: 0,
                    lastError: null,
                    deletedAt: null,
                    updatedAt: new Date(),
                  },
                });
              bump("registrationsRenewed");
            }
          } catch (err: any) {
            const code = err instanceof InstructionalError ? err.code : undefined;
            errors.push({ message: `registration ${course.externalId}: ${err?.message ?? err}`, courseId: course.externalId, code });
            if (existing) {
              await db
                .update(integrationNotificationRegistrations)
                .set({
                  status: "ERROR",
                  renewalAttempts: (existing.renewalAttempts ?? 0) + 1,
                  lastError: String(err?.message ?? err).slice(0, 500),
                  updatedAt: new Date(),
                })
                .where(eq(integrationNotificationRegistrations.id, existing.id));
            }
            if (code === "REAUTH_REQUIRED") break;
          }
        }
        return { status: errors.length === 0 ? "completed" : "partial", counts, errors };
      }

      case "instructional.delete": {
        // Delete provider registrations first (best-effort), then tombstone.
        const registrations = await db
          .select()
          .from(integrationNotificationRegistrations)
          .where(
            and(
              eq(integrationNotificationRegistrations.connectionId, connection.id),
              isNull(integrationNotificationRegistrations.deletedAt),
            ),
          );
        for (const reg of registrations) {
          if (connector.deleteChangeFeed && reg.providerRegistrationId) {
            await connector
              .deleteChangeFeed(ctx, {
                providerRegistrationId: reg.providerRegistrationId,
                feedType: reg.feedType as "COURSE_WORK_CHANGES",
                externalCourseId: reg.courseKey,
              })
              .catch((err: any) => errors.push({ message: `registration delete ${reg.courseKey}: ${err?.message ?? err}` }));
          }
          await db
            .update(integrationNotificationRegistrations)
            .set({ status: "DELETED", deletedAt: new Date(), updatedAt: new Date() })
            .where(eq(integrationNotificationRegistrations.id, reg.id));
          bump("registrationsDeleted");
        }
        const tombstoned = await tombstoneConnectionData(db, connection.id);
        bump("coursesTombstoned", tombstoned.courses);
        return { status: errors.length === 0 ? "completed" : "partial", counts, errors };
      }
    }
  });

  if ((outcome as { skipped?: boolean }).skipped) {
    return {
      status: "skipped",
      counts,
      errors: [{ message: `another ${job.type} run holds the lock for this connection/course` }],
    };
  }
  return outcome as InstructionalRunResult;
}

/**
 * Best-effort revocation + durable expiration of active notification
 * registrations on a connection (used on disconnect, tenant flag disable, or
 * kill switch engagement BEFORE credentials are wiped).
 */
export async function expireConnectionNotificationRegistrations(
  db: any,
  connection: any,
  opts: { fetchImpl?: typeof fetch; markDeleted?: boolean } = {},
): Promise<{ expired: number }> {
  if (!db || typeof db.select !== "function" || !connection?.id) {
    return { expired: 0 };
  }
  let registrations: any[] = [];
  try {
    registrations = await db
      .select()
      .from(integrationNotificationRegistrations)
      .where(
        and(
          eq(integrationNotificationRegistrations.connectionId, connection.id),
          eq(integrationNotificationRegistrations.status, "ACTIVE"),
          isNull(integrationNotificationRegistrations.deletedAt),
        ),
      );
  } catch {
    return { expired: 0 };
  }
  if (registrations.length === 0) return { expired: 0 };

  let connector: ReturnType<typeof getInstructionalConnector> = null;
  let ctx: ConnectorContext | null = null;
  let canDeleteUpstream = false;
  try {
    const policy = await resolvePublishedProviderPolicy(
      db,
      connection.connectorId,
      connection.tenantId,
    ).catch(() => null);
    const adapterFamily = policy?.adapterFamily ?? connection.connectorId;
    connector = getInstructionalConnector(adapterFamily);
    if (connector?.deleteChangeFeed && connection.credentials) {
      ctx = await buildCtx(db, connection, opts.fetchImpl).catch(() => ({
        tenantId: connection.tenantId,
        connectionId: connection.id,
        credentials: decryptConnectionCredentials(connection.credentials) as Record<string, unknown>,
        config: (connection.config ?? {}) as Record<string, unknown>,
        fetchImpl: opts.fetchImpl,
      }));
      const granted = grantedScopes(ctx.credentials);
      const needed = connector.requiredScopes("CHANGE_NOTIFICATIONS");
      canDeleteUpstream = needed.every((s) => granted.has(s));
    }
  } catch {
    connector = null;
    ctx = null;
    canDeleteUpstream = false;
  }

  const now = new Date();
  for (const reg of registrations) {
    let providerDeleted = false;
    if (canDeleteUpstream && connector?.deleteChangeFeed && ctx && reg.providerRegistrationId) {
      providerDeleted = await connector
        .deleteChangeFeed(ctx, {
          providerRegistrationId: reg.providerRegistrationId,
          feedType: (reg.feedType as "COURSE_WORK_CHANGES") ?? "COURSE_WORK_CHANGES",
          externalCourseId: String(reg.courseKey),
        })
        .then(() => true)
        .catch(() => false);
    }
    await db
      .update(integrationNotificationRegistrations)
      .set({
        status: "EXPIRED",
        ...(providerDeleted || opts.markDeleted ? { deletedAt: now } : {}),
        updatedAt: now,
      })
      .where(eq(integrationNotificationRegistrations.id, reg.id));
  }
  return { expired: registrations.length };
}

/**
 * Registrations expiring within 24h across ALL connections — the
 * NOTIFICATION_RENEWAL cron uses this to fan out per-connection jobs.
 */
export async function connectionsNeedingRenewal(db: any): Promise<string[]> {
  const horizon = new Date(Date.now() + 24 * 3600_000);
  const rows = await db
    .selectDistinct({ connectionId: integrationNotificationRegistrations.connectionId })
    .from(integrationNotificationRegistrations)
    .where(
      and(
        eq(integrationNotificationRegistrations.status, "ACTIVE"),
        isNull(integrationNotificationRegistrations.deletedAt),
        lte(integrationNotificationRegistrations.expiresAt, horizon),
      ),
    );
  return rows.map((r: any) => String(r.connectionId));
}

/**
 * Per-tenant notification renewal producer:
 *   - Expires any ACTIVE registrations whose tenant has classroomSync or
 *     classroomSyncNotifications disabled/killed (or whose connection is no
 *     longer active);
 *   - Enqueues `instructional.notifications` for connections needing renewal
 *     within 24h whose tenant has BOTH flags enabled.
 */
export async function enqueueClassroomSyncNotificationRenewal(
  db: any,
  queue: SyncQueue,
  opts: { fetchImpl?: typeof fetch } = {},
): Promise<{ sent: number; expiredFlagOff: number }> {
  const horizon = new Date(Date.now() + 24 * 3600_000);
  const activeRows = await db
    .selectDistinct({
      connectionId: integrationNotificationRegistrations.connectionId,
    })
    .from(integrationNotificationRegistrations)
    .where(
      and(
        eq(integrationNotificationRegistrations.status, "ACTIVE"),
        isNull(integrationNotificationRegistrations.deletedAt),
      ),
    );

  const dueIds = new Set(await connectionsNeedingRenewal(db));
  let sent = 0;
  let expiredFlagOff = 0;

  for (const row of activeRows) {
    const connectionId = String(row.connectionId);
    const [connection] = await db
      .select()
      .from(integrationConnections)
      .where(eq(integrationConnections.id, connectionId))
      .limit(1);
    if (!connection || connection.status === "disconnected") {
      if (connection) {
        const res = await expireConnectionNotificationRegistrations(db, connection, {
          fetchImpl: opts.fetchImpl,
          markDeleted: true,
        });
        expiredFlagOff += res.expired;
      }
      continue;
    }

    const flags = await resolveTenantSyncFlags(db, connection.tenantId);
    const policy = await resolvePublishedProviderPolicy(
      db,
      connection.connectorId,
      connection.tenantId,
    ).catch(() => null);
    if (!flags.classroomSync || !flags.classroomSyncNotifications || (policy && !policy.allowed)) {
      const res = await expireConnectionNotificationRegistrations(db, connection, {
        fetchImpl: opts.fetchImpl,
      });
      expiredFlagOff += res.expired;
      continue;
    }

    if (!dueIds.has(connectionId)) {
      // Also check if any registration has no expiresAt set yet.
      const [unbounded] = await db
        .select({ id: integrationNotificationRegistrations.id })
        .from(integrationNotificationRegistrations)
        .where(
          and(
            eq(integrationNotificationRegistrations.connectionId, connectionId),
            eq(integrationNotificationRegistrations.status, "ACTIVE"),
            isNull(integrationNotificationRegistrations.deletedAt),
            lte(integrationNotificationRegistrations.expiresAt, horizon),
          ),
        )
        .limit(1);
      if (!unbounded) continue;
    }

    await queue.enqueue({
      type: "instructional.notifications",
      tenantId: connection.tenantId,
      connectorId: connection.connectorId,
      connectionId: connection.id,
      grantGeneration: connection.connectedAt ? new Date(connection.connectedAt).toISOString() : null,
      attempt: 1,
    });
    sent++;
  }

  return { sent, expiredFlagOff };
}

/**
 * The nightly `integration.classroom-sync-reconciliation` cron's producer: one
 * `instructional.reconcile` job per active classwork-mode connection whose
 * TENANT has classroomSync on (kill > district override > env). D-29: the
 * cron itself always runs, so a pilot district enabled per tenant gets its
 * nightly repair (and calendar refresh) while the fleet flag stays "false".
 */
export async function enqueueClassroomSyncReconciliation(
  db: any,
  queue: SyncQueue,
): Promise<{ sent: number; skippedFlagOff: number; skippedPolicy?: number }> {
  const effective = await listEffectiveConnectors(db, undefined, {
    includePaused: false,
    includeAllTenants: true,
  });
  const providerIds = new Set<string>(instructionalProviders());
  for (const item of effective) {
    if (getInstructionalConnector(item.adapterFamily ?? item.id) !== null) {
      providerIds.add(item.id);
    }
  }
  const rows = await db
    .select()
    .from(integrationConnections)
    .where(
      and(
        inArray(integrationConnections.connectorId, [...providerIds]),
        inArray(integrationConnections.status, ["active", "authorized"]),
      ),
    );
  let sent = 0;
  let skippedFlagOff = 0;
  let skippedPolicy = 0;
  for (const connection of rows) {
    const mode = (connection.config as { syncMode?: string } | null)?.syncMode;
    if (mode !== "classwork" && mode !== "classwork_submissions") continue;
    if (!(await resolveTenantSyncFlags(db, connection.tenantId)).classroomSync) {
      skippedFlagOff++;
      continue;
    }
    const policy = await resolvePublishedProviderPolicy(db, connection.connectorId, connection.tenantId);
    if (policy && !policy.allowed) {
      skippedPolicy++;
      continue;
    }
    // B04: bind reconciliation to the exact connection + grant generation it
    // was scheduled against.
    await queue.enqueue({
      type: "instructional.reconcile",
      tenantId: connection.tenantId,
      connectorId: connection.connectorId,
      connectionId: connection.id,
      grantGeneration: connection.connectedAt ? new Date(connection.connectedAt).toISOString() : null,
      attempt: 1,
    });
    sent++;
  }
  return { sent, skippedFlagOff, skippedPolicy };
}
