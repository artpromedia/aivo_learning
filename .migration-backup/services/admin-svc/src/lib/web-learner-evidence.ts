/**
 * READ-ONLY projection of apps/web's learner-analytics store (redesign B1).
 * ---------------------------------------------------------------------------
 * apps/web owns `web_learner_events` and `learning_cohort_keys` (its own
 * drizzle journal: apps/web/src/server/db/migrations/0053, 0057). These are
 * LOCAL, PARTIAL mirrors holding only the columns the evidence projection
 * reads. admin-svc never writes these tables and never migrates them; if
 * apps/web renames a column this file follows in the same change.
 *
 * Connection: the same web-database handle the Focus Ops projections use
 * (WEB_DATABASE_URL, falling back to DATABASE_URL only when the variable is
 * absent). No handle → the route answers 503 temporarily_unavailable.
 *
 * The SELECT deliberately omits learner_id: the join to the cohort-key table
 * happens in SQL, so no learner subject ever enters this process.
 */
import { and, eq, gte, type SQL } from "drizzle-orm";
import { pgTable, text, timestamp } from "drizzle-orm/pg-core";
import type { RawLearnerEventRow } from "./learning-evidence.js";
import { webFocusDb, type WebFocusDb } from "./web-focus-projections.js";

export const webLearnerEvents = pgTable("web_learner_events", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull(),
  learnerId: text("learner_id").notNull(),
  name: text("name").notNull(),
  occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
  props: text("props").notNull(),
  sessionKey: text("session_key"),
  ageBand: text("age_band"),
  profile: text("profile"),
  inputMethod: text("input_method"),
  reportLocale: text("report_locale"),
  deviceClass: text("device_class"),
  context: text("context"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
});

export const learningCohortKeys = pgTable("learning_cohort_keys", {
  id: text("id").primaryKey(),
  learnerId: text("learner_id").notNull(),
  cohortKey: text("cohort_key").notNull(),
});

/** Upper bound on rows one request may aggregate in memory. Past it the
 *  route refuses (422) instead of aggregating a silently truncated window. */
export function evidenceRowBound(): number {
  const raw = Number(process.env.PLATFORM_EVIDENCE_MAX_ROWS);
  return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 500_000;
}

export type EvidenceReadResult =
  | { ok: true; rows: RawLearnerEventRow[] }
  | { ok: false; reason: "unconfigured" | "unreadable" | "window_too_large" };

let _override: WebFocusDb | null | undefined;

/** Test seam: inject the web db handle (null = unconfigured). */
export function _setWebEvidenceDbForTests(db: WebFocusDb | null | undefined): void {
  _override = db;
}

function handle(): WebFocusDb | null {
  return _override !== undefined ? _override : webFocusDb();
}

/**
 * Read the window's raw rows. Never throws: an unconfigured or unreadable
 * store is reported as such so the route can fail closed.
 */
export async function readLearnerEvidenceRows(params: {
  tenantId: string | null;
  since: Date;
  maxRows?: number;
}): Promise<EvidenceReadResult> {
  const db = handle();
  if (!db) return { ok: false, reason: "unconfigured" };
  const bound = params.maxRows ?? evidenceRowBound();
  const where: SQL[] = [gte(webLearnerEvents.occurredAt, params.since)];
  if (params.tenantId) where.push(eq(webLearnerEvents.tenantId, params.tenantId));
  try {
    const rows = (await (db as any)
      .select({
        name: webLearnerEvents.name,
        occurredAt: webLearnerEvents.occurredAt,
        createdAt: webLearnerEvents.createdAt,
        props: webLearnerEvents.props,
        sessionKey: webLearnerEvents.sessionKey,
        ageBand: webLearnerEvents.ageBand,
        profile: webLearnerEvents.profile,
        inputMethod: webLearnerEvents.inputMethod,
        reportLocale: webLearnerEvents.reportLocale,
        deviceClass: webLearnerEvents.deviceClass,
        context: webLearnerEvents.context,
        cohortKey: learningCohortKeys.cohortKey,
      })
      .from(webLearnerEvents)
      .leftJoin(learningCohortKeys, eq(webLearnerEvents.learnerId, learningCohortKeys.learnerId))
      .where(and(...where))
      .limit(bound + 1)) as RawLearnerEventRow[];
    if (rows.length > bound) return { ok: false, reason: "window_too_large" };
    return { ok: true, rows };
  } catch {
    return { ok: false, reason: "unreadable" };
  }
}
