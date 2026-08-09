import "server-only";

/**
 * School serve-posture sources (adult-console follow-up, design "School
 * admin" lens + design_handoff README §7).
 *
 * Two school-scoped reads that the admin-svc school overview does NOT carry,
 * taken from the stores that actually hold the facts:
 *
 *   tutorReadiness  — the honest-serve provenance stamped on every completed
 *                     lesson (`contentSource` / `generationMode` /
 *                     `fallbackReason`, ADR 0014 Decision 6). Both topologies
 *                     write the SAME triple into the one-payload session
 *                     summary (learning-svc `lesson_session_summaries`;
 *                     web-local `web_lesson_shell_summaries`), so the grid
 *                     reads the summary rows and aggregates per tutor.
 *   personalizationConsent
 *                   — `brain_states.approval_status`, the gate that decides
 *                     whether a learner gets a personalized lesson at all
 *                     (approved|amended may teach; pending_parent_review is
 *                     waiting on a parent; declined stays on deterministic
 *                     authored lessons).
 *
 * Honesty rules these readers keep:
 *   - a tutor with NO sessions in the window is reported with sessions=0 and
 *     no provenance — the builder renders "no recent sessions", never a
 *     healthy state;
 *   - a session whose provenance was never stamped counts as UNSTAMPED, it is
 *     never assumed to be authored;
 *   - a read failure yields state "unavailable" with data null — nothing is
 *     defaulted to zero;
 *   - counts are aggregate-only: no learner ids, names, or session contents
 *     leave this module.
 */
import { and, eq, gte } from "drizzle-orm";
import type { AdminSourceResult, AdminSourceScope } from "@aivo/admin-contracts";
import { readContentProvenance } from "@/lib/lesson/source-label";

/** Rolling window the readiness grid aggregates over. */
export const TUTOR_READINESS_WINDOW_DAYS = 30;

/**
 * Small-cell threshold for served subgroup counts. Same env knob and same
 * default as the district adaptive rollup's SMALL_CELL_THRESHOLD
 * (services/admin-svc/src/lib/district-adaptive-rollup.ts) — that module is a
 * service-side package the Next app cannot import, so the KNOB is shared even
 * though the code cannot be.
 */
export function smallCellThreshold(): number {
  const raw = Number(process.env.AIVO_SMALL_CELL_THRESHOLD ?? 10);
  return Number.isFinite(raw) && raw > 0 ? raw : 10;
}

/** One tutor's serve aggregate over the window. Counts only. */
export interface TutorServeAggregate {
  tutorSlug: string;
  /** Summary rows seen for this tutor in the window (stamped + unstamped). */
  sessions: number;
  /** Sessions whose summary carried no provenance triple at all. */
  unstamped: number;
  /** Counts keyed by the REAL persisted contentSource enum value. */
  bySource: Array<{ contentSource: string; count: number }>;
  /** Distinct generationMode values stamped in the window (the served serve-mode). */
  generationModes: string[];
  /** Most recent typed fallback reason in the window; null when none. */
  fallbackReason: string | null;
  /** Newest summary timestamp for this tutor; null when the tutor had none. */
  lastServedAt: string | null;
}

export interface TutorReadinessRead {
  window: { days: number; since: string };
  tutors: TutorServeAggregate[];
  /** Newest summary timestamp across all tutors (the data's own age). */
  latestAt: string | null;
}

/** Personalization-consent population, from brain-state approval status. */
export interface PersonalizationConsentRead {
  /** Learners with a brain state in this school (the population). */
  learnersTotal: number;
  /** approved | amended — personalization is live. */
  active: number;
  /** pending_parent_review — waiting on a parent decision. */
  pending: number;
  /** declined — deterministic authored lessons only. */
  declined: number;
  /** Any other persisted status value (never folded into a bucket above). */
  other: number;
}

export interface SchoolServeSourceBag {
  tutorReadiness?: AdminSourceResult<TutorReadinessRead>;
  personalizationConsent?: AdminSourceResult<PersonalizationConsentRead>;
}

const READINESS_SOURCE = "web · lesson session summaries · serve provenance";
const CONSENT_SOURCE = "web · brain_states · approval status";

function failed<T>(source: string, readAt: string, reasonCode: string, scope: AdminSourceScope): AdminSourceResult<T> {
  return { state: "unavailable", data: null, source, readAt, reasonCode, retryable: true, scope };
}

/**
 * Read both school serve sources. Never throws: a failing read degrades its
 * own card. `schoolId` is the verified school tenant (a school IS a tenant in
 * this deployment model — see admin-dashboard/scope.ts).
 */
export async function readSchoolServeSources(
  schoolId: string,
  now: Date = new Date(),
): Promise<SchoolServeSourceBag> {
  const readAt = now.toISOString();
  const scope: AdminSourceScope = { tenantId: schoolId, schoolId, kind: "school" };
  const bag: SchoolServeSourceBag = {};
  if (!schoolId) return bag;

  // The DB client is imported lazily so a module-load failure in the store
  // degrades the two cards instead of the whole console.
  let db: Awaited<ReturnType<typeof import("@/server/db/client").getDb>>;
  let schema: typeof import("@/server/db/schema");
  try {
    const [client, s] = await Promise.all([import("@/server/db/client"), import("@/server/db/schema")]);
    schema = s;
    db = await client.getDb();
  } catch {
    bag.tutorReadiness = failed(READINESS_SOURCE, readAt, "store_unavailable", scope);
    bag.personalizationConsent = failed(CONSENT_SOURCE, readAt, "store_unavailable", scope);
    return bag;
  }

  const since = new Date(now.getTime() - TUTOR_READINESS_WINDOW_DAYS * 86_400_000);
  try {
    const rows = await db
      .select({
        tutorSlug: schema.webLessonShellSummaries.tutorSlug,
        summary: schema.webLessonShellSummaries.summary,
        createdAt: schema.webLessonShellSummaries.createdAt,
      })
      .from(schema.webLessonShellSummaries)
      .where(
        and(
          eq(schema.webLessonShellSummaries.tenantId, schoolId),
          gte(schema.webLessonShellSummaries.createdAt, since),
        ),
      );
    bag.tutorReadiness = {
      state: rows.length === 0 ? "empty" : "ok",
      data: aggregateTutorServes(rows, { days: TUTOR_READINESS_WINDOW_DAYS, since: since.toISOString() }),
      source: READINESS_SOURCE,
      readAt,
      ...(latestOf(rows) ? { sourceAsOf: latestOf(rows)! } : {}),
      methodology: "serveProvenance",
      scope,
    };
  } catch {
    bag.tutorReadiness = failed(READINESS_SOURCE, readAt, "query_failed", scope);
  }

  try {
    const rows = await db
      .select({ approvalStatus: schema.brainStates.approvalStatus })
      .from(schema.brainStates)
      .where(eq(schema.brainStates.tenantId, schoolId));
    bag.personalizationConsent = {
      state: rows.length === 0 ? "empty" : "ok",
      data: tallyApprovalStatus(rows),
      source: CONSENT_SOURCE,
      readAt,
      methodology: "personalizationConsent",
      scope,
    };
  } catch {
    bag.personalizationConsent = failed(CONSENT_SOURCE, readAt, "query_failed", scope);
  }

  return bag;
}

// ---------------------------------------------------------------------------
// Pure aggregation (exported for tests — no DB, no clock of its own)
// ---------------------------------------------------------------------------

export interface SummaryRowLike {
  tutorSlug: string;
  summary: unknown;
  createdAt: Date | string;
}

function isoOf(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function latestOf(rows: SummaryRowLike[]): string | null {
  let latest: string | null = null;
  for (const row of rows) {
    const at = isoOf(row.createdAt);
    if (latest === null || at > latest) latest = at;
  }
  return latest;
}

/**
 * Fold summary rows into per-tutor serve aggregates. Provenance is read with
 * the shared tolerant reader (lib/lesson/source-label): a row without a
 * `contentSource` enum contributes to `unstamped`, never to a source bucket.
 */
export function aggregateTutorServes(
  rows: SummaryRowLike[],
  window: { days: number; since: string },
): TutorReadinessRead {
  const byTutor = new Map<
    string,
    {
      sessions: number;
      unstamped: number;
      bySource: Map<string, number>;
      modes: Set<string>;
      fallbackReason: string | null;
      fallbackAt: string | null;
      lastServedAt: string | null;
    }
  >();
  let latestAt: string | null = null;

  for (const row of rows) {
    const slug = row.tutorSlug;
    if (!slug) continue;
    let agg = byTutor.get(slug);
    if (!agg) {
      agg = {
        sessions: 0,
        unstamped: 0,
        bySource: new Map(),
        modes: new Set(),
        fallbackReason: null,
        fallbackAt: null,
        lastServedAt: null,
      };
      byTutor.set(slug, agg);
    }
    const at = isoOf(row.createdAt);
    agg.sessions += 1;
    if (agg.lastServedAt === null || at > agg.lastServedAt) agg.lastServedAt = at;
    if (latestAt === null || at > latestAt) latestAt = at;

    const prov = readContentProvenance(row.summary);
    if (!prov?.contentSource) {
      agg.unstamped += 1;
      continue;
    }
    agg.bySource.set(prov.contentSource, (agg.bySource.get(prov.contentSource) ?? 0) + 1);
    if (prov.generationMode) agg.modes.add(prov.generationMode);
    if (prov.fallbackReason && (agg.fallbackAt === null || at > agg.fallbackAt)) {
      agg.fallbackReason = prov.fallbackReason;
      agg.fallbackAt = at;
    }
  }

  const tutors: TutorServeAggregate[] = [...byTutor.entries()].map(([tutorSlug, agg]) => ({
    tutorSlug,
    sessions: agg.sessions,
    unstamped: agg.unstamped,
    bySource: [...agg.bySource.entries()]
      .map(([contentSource, count]) => ({ contentSource, count }))
      .sort((a, b) => b.count - a.count || a.contentSource.localeCompare(b.contentSource)),
    generationModes: [...agg.modes].sort(),
    fallbackReason: agg.fallbackReason,
    lastServedAt: agg.lastServedAt,
  }));

  return { window, tutors, latestAt };
}

/** Approval-status values that mean personalization may teach today. */
const ACTIVE_STATUSES = new Set(["approved", "amended"]);
const PENDING_STATUSES = new Set(["pending_parent_review"]);
const DECLINED_STATUSES = new Set(["declined"]);

/** Tally brain-state approval statuses into the three consent buckets. */
export function tallyApprovalStatus(rows: Array<{ approvalStatus: string | null }>): PersonalizationConsentRead {
  const out: PersonalizationConsentRead = {
    learnersTotal: rows.length,
    active: 0,
    pending: 0,
    declined: 0,
    other: 0,
  };
  for (const row of rows) {
    const status = (row.approvalStatus ?? "").trim();
    if (ACTIVE_STATUSES.has(status)) out.active += 1;
    else if (PENDING_STATUSES.has(status)) out.pending += 1;
    else if (DECLINED_STATUSES.has(status)) out.declined += 1;
    else out.other += 1;
  }
  return out;
}
