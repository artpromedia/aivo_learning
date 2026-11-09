/**
 * School serve-posture aggregation — PURE (rows in, aggregates out).
 *
 * Kept free of `server-only` and of any store import so the honesty rules it
 * encodes are unit-testable: the reader (school-serve.ts) supplies real rows,
 * these functions never invent one.
 *
 * The provenance triple (`contentSource` / `generationMode` / `fallbackReason`,
 * ADR 0014 Decision 6) is written into the one-payload session summary by BOTH
 * topologies — learning-svc `lesson_session_summaries` and the web-local
 * `web_lesson_shell_summaries` — so the same fold works for either store.
 */
import { readContentProvenance } from "@/lib/lesson/source-label";

/** Rolling window the readiness grid aggregates over. */
export const TUTOR_READINESS_WINDOW_DAYS = 30;

/**
 * Small-cell threshold for served subgroup counts. Same env knob and same
 * default as the district adaptive rollup's SMALL_CELL_THRESHOLD
 * (services/admin-svc/src/lib/district-adaptive-rollup.ts) — that service
 * module is not importable from the Next app, so the KNOB is shared even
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
  /** Learners with a learning-profile record in this school (the population). */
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

export interface SummaryRowLike {
  tutorSlug: string;
  summary: unknown;
  createdAt: Date | string;
}

function isoOf(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

/** Newest row timestamp, or null for an empty read. */
export function latestSummaryAt(rows: SummaryRowLike[]): string | null {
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
 * `contentSource` enum contributes to `unstamped`, never to a source bucket —
 * "we did not record it" is not the same fact as "it was authored".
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

/** Tally learning-profile approval statuses into the three consent buckets. */
export function tallyApprovalStatus(
  rows: Array<{ approvalStatus: string | null }>,
): PersonalizationConsentRead {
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
