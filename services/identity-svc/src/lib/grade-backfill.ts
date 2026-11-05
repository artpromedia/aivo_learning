/**
 * Grade-placement backfill report (docs/onboarding/dob-grade-design.md §4).
 * Read-only by default; `applyGradeSourceMarkers` is the one write, behind
 * the CLI's --apply-markers flag.
 *
 * Per tenant it counts:
 *   1. learners with no date of birth (they read needsDateOfBirth);
 *   2. learners whose grade_source is NULL (unknown: written before 0382);
 *   3. learners the web BFF's audit log shows were created from a legacy band
 *      code (`details.gradeSource = 'legacy_band'`) or with no grade at all
 *      (`'missing'`, stored as the old "Grade 3" default) — action
 *      `learner_created` in apps/web/src/app/api/parent/learners/route.ts.
 *      That log lives in the web app's OWN database (WEB_DATABASE_URL).
 *      These are the learners --apply-markers can mark legacy_band /
 *      legacy_default, and only while their grade is still the one the
 *      event recorded and grade_source is still NULL;
 *   4. learners whose OLD timestamp date of birth was not midnight UTC (the
 *      0382 conversion keeps the UTC calendar day, so these need a
 *      guardian's review). Only answerable before 0382: once the column is
 *      a date the section says so (the migration header has the same check
 *      as a query).
 *
 * Works against both shapes (before and after 0382): every query is raw SQL
 * guarded by an information_schema check. Prints counts and learner ids,
 * never a date of birth or a name.
 */
import { sql } from "drizzle-orm";
import { appendAudit, auditEvents } from "@aivo/db";

function rowsOf(result: any): any[] {
  return Array.isArray(result) ? result : (result?.rows ?? []);
}

export interface TenantBackfillCounts {
  tenantId: string;
  learners: number;
  noDateOfBirth: number;
  gradeSourceNull: number;
  /** Web audit evidence (learner still in this tenant). */
  auditLegacyBand: number;
  auditMissing: number;
  /** Of those, still markable (grade_source NULL and the grade unchanged since the event). */
  markableLegacyBand: number;
  markableLegacyDefault: number;
  /** null when not answerable (the column is already a date). */
  nonMidnightTimestamp: number | null;
}

export interface MarkerCandidate {
  learnerId: string;
  tenantId: string;
  gradeSource: "legacy_band" | "legacy_default";
  /** Why it is or is not markable. */
  state: "markable" | "already_set" | "grade_changed" | "column_missing";
}

export interface BackfillReport {
  shape: { dateOfBirthType: string | null; hasGradeSource: boolean };
  webAudit: "read" | "not_configured";
  tenants: TenantBackfillCounts[];
  candidates: MarkerCandidate[];
  /** Web audit events whose learner is not in identity-svc (local-store learners). */
  evidenceWithoutLearner: number;
  nonMidnightLearnerIds: string[];
}

/** Normalizes a grade spelling for the unchanged-since-creation check ("Grade 3" == "3"). */
function gradeKey(value: unknown): string {
  const v = String(value ?? "").trim().toLowerCase();
  const m = /^(?:grade\s*)?(\d{1,2})$/.exec(v);
  if (m) return String(Number(m[1]));
  return v;
}

export async function buildBackfillReport(
  db: any,
  options: { webDb?: any; tenantId?: string } = {},
): Promise<BackfillReport> {
  const cols = rowsOf(
    await db.execute(sql`
      SELECT column_name, data_type FROM information_schema.columns
       WHERE table_schema = current_schema() AND table_name = 'learners'
         AND column_name IN ('date_of_birth', 'grade_source')`),
  );
  const dobType = cols.find((c: any) => c.column_name === "date_of_birth")?.data_type ?? null;
  const hasGradeSource = cols.some((c: any) => c.column_name === "grade_source");
  const isTimestamp = typeof dobType === "string" && dobType.startsWith("timestamp");
  const tenantFilter = options.tenantId ? sql`AND l.tenant_id = ${options.tenantId}::uuid` : sql``;

  const learnerRows = rowsOf(
    await db.execute(sql`
      SELECT l.id::text AS id, l.tenant_id::text AS tenant_id, l.grade_level,
             (l.date_of_birth IS NULL) AS no_dob,
             ${hasGradeSource ? sql.raw("l.grade_source") : sql.raw("NULL::text")} AS grade_source,
             ${isTimestamp ? sql.raw("(l.date_of_birth IS NOT NULL AND l.date_of_birth::time <> time '00:00')") : sql.raw("false")} AS non_midnight
        FROM learners l
       WHERE true ${tenantFilter}`),
  );

  const byTenant = new Map<string, TenantBackfillCounts>();
  const tenantOf = (tenantId: string) => {
    let t = byTenant.get(tenantId);
    if (!t) {
      t = {
        tenantId,
        learners: 0,
        noDateOfBirth: 0,
        gradeSourceNull: 0,
        auditLegacyBand: 0,
        auditMissing: 0,
        markableLegacyBand: 0,
        markableLegacyDefault: 0,
        nonMidnightTimestamp: isTimestamp ? 0 : null,
      };
      byTenant.set(tenantId, t);
    }
    return t;
  };
  const learnerById = new Map<string, any>();
  const nonMidnightLearnerIds: string[] = [];
  for (const r of learnerRows) {
    learnerById.set(r.id, r);
    const t = tenantOf(r.tenant_id);
    t.learners += 1;
    if (r.no_dob) t.noDateOfBirth += 1;
    if (r.grade_source === null || r.grade_source === undefined) t.gradeSourceNull += 1;
    if (r.non_midnight) {
      t.nonMidnightTimestamp = (t.nonMidnightTimestamp ?? 0) + 1;
      nonMidnightLearnerIds.push(r.id);
    }
  }

  const candidates: MarkerCandidate[] = [];
  let evidenceWithoutLearner = 0;
  if (options.webDb) {
    // Latest learner_created event per learner (a retried save can write two).
    const events = rowsOf(
      await options.webDb.execute(sql`
        SELECT DISTINCT ON (subject_id) subject_id, details->>'gradeSource' AS grade_source,
               details->>'gradeLevel' AS grade_level
          FROM audit_events
         WHERE action = 'learner_created'
           AND details->>'gradeSource' IN ('legacy_band', 'missing')
         ORDER BY subject_id, occurred_at DESC, seq DESC`),
    );
    for (const e of events) {
      const learner = learnerById.get(String(e.subject_id));
      if (!learner) {
        evidenceWithoutLearner += 1;
        continue;
      }
      const t = tenantOf(learner.tenant_id);
      const gradeSource = e.grade_source === "legacy_band" ? "legacy_band" : "legacy_default";
      if (gradeSource === "legacy_band") t.auditLegacyBand += 1;
      else t.auditMissing += 1;
      let state: MarkerCandidate["state"];
      if (!hasGradeSource) state = "column_missing";
      else if (learner.grade_source !== null && learner.grade_source !== undefined) state = "already_set";
      else if (gradeKey(learner.grade_level) !== gradeKey(e.grade_level)) state = "grade_changed";
      else state = "markable";
      if (state === "markable") {
        if (gradeSource === "legacy_band") t.markableLegacyBand += 1;
        else t.markableLegacyDefault += 1;
      }
      candidates.push({ learnerId: learner.id, tenantId: learner.tenant_id, gradeSource, state });
    }
  }

  return {
    shape: { dateOfBirthType: dobType, hasGradeSource },
    webAudit: options.webDb ? "read" : "not_configured",
    tenants: [...byTenant.values()].sort((a, b) => a.tenantId.localeCompare(b.tenantId)),
    candidates,
    evidenceWithoutLearner,
    nonMidnightLearnerIds,
  };
}

/**
 * Marks the markable candidates: grade_source legacy_band / legacy_default
 * and grade_needs_confirmation true, only where grade_source is still NULL
 * (never overwrites a known source). One audit event per learner.
 */
export async function applyGradeSourceMarkers(db: any, report: BackfillReport): Promise<{ marked: number }> {
  if (!report.shape.hasGradeSource) throw new Error("grade_source column missing: apply migration 0382 first");
  let marked = 0;
  for (const c of report.candidates) {
    if (c.state !== "markable") continue;
    const changed = await db.transaction(async (tx: any) => {
      const rows = rowsOf(
        await tx.execute(sql`
          UPDATE learners SET grade_source = ${c.gradeSource}, grade_needs_confirmation = true, updated_at = now()
           WHERE id = ${c.learnerId}::uuid AND grade_source IS NULL
           RETURNING id`),
      );
      if (rows.length === 0) return false;
      await appendAudit(tx, "audit_events", auditEvents, {
        tenantId: c.tenantId,
        userId: null,
        eventType: "LEARNER_GRADE_SOURCE_BACKFILLED",
        resourceType: "learner",
        resourceId: c.learnerId,
        details: { gradeSource: c.gradeSource, evidence: "web_audit.learner_created", script: "grade-backfill-report" },
        ipAddress: null,
        userAgent: null,
      });
      return true;
    });
    if (changed) marked += 1;
  }
  return { marked };
}

export function formatBackfillReport(report: BackfillReport, options: { ids?: boolean } = {}): string[] {
  const lines: string[] = [];
  lines.push(
    `[grade-backfill] learners.date_of_birth is ${report.shape.dateOfBirthType ?? "missing"}; grade_source column ${report.shape.hasGradeSource ? "present" : "NOT present (before 0382: every grade source is unknown)"}`,
  );
  lines.push(
    report.webAudit === "read"
      ? "[grade-backfill] web audit log: read (action learner_created, details.gradeSource legacy_band | missing)"
      : "[grade-backfill] web audit log: NOT read — set WEB_DATABASE_URL (or --web-database-url) to find legacy_band / legacy_default learners",
  );
  lines.push(
    "tenant | learners | no date of birth | grade_source NULL | audit legacy_band | audit missing | markable legacy_band | markable legacy_default | non-midnight timestamp",
  );
  const total = {
    learners: 0, noDateOfBirth: 0, gradeSourceNull: 0, auditLegacyBand: 0, auditMissing: 0,
    markableLegacyBand: 0, markableLegacyDefault: 0, nonMidnight: 0,
  };
  for (const t of report.tenants) {
    lines.push(
      [t.tenantId, t.learners, t.noDateOfBirth, t.gradeSourceNull, t.auditLegacyBand, t.auditMissing,
        t.markableLegacyBand, t.markableLegacyDefault, t.nonMidnightTimestamp === null ? "n/a" : t.nonMidnightTimestamp].join(" | "),
    );
    total.learners += t.learners;
    total.noDateOfBirth += t.noDateOfBirth;
    total.gradeSourceNull += t.gradeSourceNull;
    total.auditLegacyBand += t.auditLegacyBand;
    total.auditMissing += t.auditMissing;
    total.markableLegacyBand += t.markableLegacyBand;
    total.markableLegacyDefault += t.markableLegacyDefault;
    total.nonMidnight += t.nonMidnightTimestamp ?? 0;
  }
  const dateShape = report.shape.dateOfBirthType?.startsWith("timestamp");
  lines.push(
    ["TOTAL", total.learners, total.noDateOfBirth, total.gradeSourceNull, total.auditLegacyBand, total.auditMissing,
      total.markableLegacyBand, total.markableLegacyDefault, dateShape ? total.nonMidnight : "n/a"].join(" | "),
  );
  if (!dateShape) {
    lines.push(
      "[grade-backfill] non-midnight timestamps: not applicable — date_of_birth is already a date (run the pre-migration check in drizzle/0382_learner_dob_grade_placement.sql before 0382)",
    );
  }
  if (report.evidenceWithoutLearner > 0) {
    lines.push(`[grade-backfill] ${report.evidenceWithoutLearner} web audit event(s) name a learner identity-svc does not have (local-store learners)`);
  }
  const skipped = report.candidates.filter((c) => c.state !== "markable");
  if (skipped.length > 0) {
    const by = (s: string) => skipped.filter((c) => c.state === s).length;
    lines.push(
      `[grade-backfill] not markable: already_set=${by("already_set")} grade_changed=${by("grade_changed")} column_missing=${by("column_missing")}`,
    );
  }
  if (options.ids) {
    for (const c of report.candidates) lines.push(`  candidate ${c.state} ${c.gradeSource} learner ${c.learnerId} tenant ${c.tenantId}`);
    for (const id of report.nonMidnightLearnerIds) lines.push(`  non-midnight learner ${id}`);
  }
  return lines;
}
