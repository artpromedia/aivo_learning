/**
 * District & School Protected Aggregate Insights + Board Export Routes (reports-svc):
 *   - B14/B15 (DA6 / SA4 / DA8):
 *     GET  /api/reports/districts/:districtId/insights
 *     GET  /api/reports/schools/:schoolId/insights
 *   - B16 (DA8):
 *     POST /api/reports/districts/:districtId/board-exports
 *     GET  /api/reports/districts/:districtId/board-exports/:jobId
 *     GET  /api/reports/districts/:districtId/board-exports/:jobId/download
 *
 * Enforces:
 *   - Strict k-anonymity minimumContributors = 10 on every learner-bearing cell.
 *   - Complementary suppression across sibling groups in a dimension so totals
 *     can never be differenced to recover a suppressed cohort.
 *   - Frozen immutable snapshots with audience-bound board release verification.
 *   - Homework verified-work excludes any session with answer reveal.
 */
import crypto from "node:crypto";
import type { FastifyInstance } from "fastify";
import { and, eq, isNull, sql } from "drizzle-orm";
import {
  districtBoardExportJobs,
  districtInsightsSnapshots,
  districtLaunchIdempotency,
  schoolAdminAssignments,
  schools,
  staffAssignments,
  tenants,
  users,
} from "@aivo/db";
import { resolveCallerScope } from "../scope.js";
import { emitReportAudit } from "../audit.js";
import { renderTextPdf } from "../runners/pdf-document.js";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MIN_CONTRIBUTORS = 10;
const SUPPRESSION_VERSION = "b14-suppression.v1";
const SNAPSHOT_TTL_MS = 14 * 24 * 60 * 60 * 1000;
const EXPORT_TTL_MS = 24 * 60 * 60 * 1000;

export interface RawCohortMetric {
  metricId:
    | "seats"
    | "schools"
    | "learners"
    | "teachers"
    | "matched"
    | "change"
    | "spread"
    | "mastery"
    | "minutes"
    | "lessons"
    | "homework"
    | "homeworkCoverage";
  dimension: "summary" | "week" | "school" | "grade" | "subject";
  groupId: string;
  groupLabel: string;
  contributors: number;
  value: number | null;
  denominator?: number;
  unit?: string;
}

export type ReleasedInsightRow =
  | {
      metricId: RawCohortMetric["metricId"];
      dimension: RawCohortMetric["dimension"];
      groupId: string;
      groupLabel: string;
      status: "measured";
      value: number;
      denominator?: number;
      unit?: string;
    }
  | {
      metricId: RawCohortMetric["metricId"];
      dimension: RawCohortMetric["dimension"];
      groupId: string;
      groupLabel: string;
      status: "suppressed" | "unavailable" | "incomparable";
    };

/**
 * B14 Disclosure Control:
 * 1. Primary suppression: any cell with `0 < contributors < MIN_CONTRIBUTORS` is suppressed.
 * 2. Complementary suppression: within each `(dimension, metricId)` subgroup table,
 *    if exactly one group is suppressed (and >=2 groups exist), also suppress the
 *    next-smallest contributing group so subtracting other subgroups from the total
 *    cannot recover the suppressed cohort.
 * 3. Suppressed cells emit NO value, NO denominator, NO tooltip, and NO sort key.
 */
export function applyComplementarySuppression(rawRows: RawCohortMetric[]): ReleasedInsightRow[] {
  const byBucket = new Map<string, number[]>();
  const primarySuppressed = new Set<number>();

  rawRows.forEach((row, idx) => {
    if (row.contributors > 0 && row.contributors < MIN_CONTRIBUTORS) {
      primarySuppressed.add(idx);
    }
    if (row.dimension !== "summary") {
      const bucketKey = `${row.dimension}:${row.metricId}`;
      const list = byBucket.get(bucketKey) ?? [];
      list.push(idx);
      byBucket.set(bucketKey, list);
    }
  });

  const allSuppressed = new Set<number>(primarySuppressed);
  for (const indices of byBucket.values()) {
    const suppressedInBucket = indices.filter((i) => primarySuppressed.has(i));
    if (suppressedInBucket.length === 1 && indices.length >= 2) {
      const remaining = indices
        .filter((i) => !primarySuppressed.has(i) && rawRows[i].contributors > 0)
        .sort((a, b) => rawRows[a].contributors - rawRows[b].contributors);
      if (remaining.length > 0) {
        allSuppressed.add(remaining[0]);
      }
    }
  }

  return rawRows.map((row, idx): ReleasedInsightRow => {
    const base = {
      metricId: row.metricId,
      dimension: row.dimension,
      groupId: row.groupId,
      groupLabel: row.groupLabel,
    };
    if (allSuppressed.has(idx)) {
      return { ...base, status: "suppressed" };
    }
    if (row.value === null || !Number.isFinite(row.value) || row.contributors === 0) {
      return { ...base, status: "unavailable" };
    }
    return {
      ...base,
      status: "measured",
      value: row.value,
      ...(typeof row.denominator === "number" ? { denominator: row.denominator } : {}),
      ...(typeof row.unit === "string" ? { unit: row.unit } : {}),
    };
  });
}

function sha256(value: unknown): string {
  const s = typeof value === "string" ? value : JSON.stringify(value);
  return crypto.createHash("sha256").update(s).digest("hex");
}

function noStore(reply: any) {
  reply.header("Cache-Control", "private, no-store");
  reply.header("Vary", "Cookie, Authorization");
  reply.header("X-Content-Type-Options", "nosniff");
}

function renderBoardCsv(snapshot: any): string {
  const header = "dimension,group_label,metric_id,status,value,denominator,unit";
  const rows = ((snapshot.rowsJson as ReleasedInsightRow[]) ?? []).map((r) => {
    const esc = (v: unknown) => {
      const s = String(v ?? "");
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    if (r.status !== "measured") {
      return [r.dimension, r.groupLabel, r.metricId, r.status, "", "", ""].map(esc).join(",");
    }
    return [r.dimension, r.groupLabel, r.metricId, r.status, r.value, r.denominator ?? "", r.unit ?? ""]
      .map(esc)
      .join(",");
  });
  return [
    `# AIVO Board Report (${snapshot.definitionVersion})`,
    `# Snapshot: ${snapshot.id} | Scope: ${snapshot.scopeLabel} | Data as of: ${new Date(snapshot.dataAsOf).toISOString()}`,
    `# Disclosure policy: ${SUPPRESSION_VERSION} (min_contributors=${MIN_CONTRIBUTORS}, complementary_suppression=true)`,
    header,
    ...rows,
  ].join("\n");
}

function renderBoardPdf(snapshot: any): string {
  const dataAsOfIso = new Date(snapshot.dataAsOf).toISOString();
  const lines: Array<{ text: string; style?: "title" | "heading" | "body" | "muted"; spaceBefore?: number }> = [
    { text: `AIVO District Board Report - ${snapshot.scopeLabel}`, style: "title" },
    { text: `Snapshot ID: ${snapshot.id}`, style: "muted", spaceBefore: 4 },
    { text: `Data as of: ${dataAsOfIso}`, style: "muted" },
    {
      text: `Disclosure Policy: ${SUPPRESSION_VERSION} (k >= ${MIN_CONTRIBUTORS}, complementary suppression active)`,
      style: "muted",
      spaceBefore: 4,
    },
    { text: "Aggregate Metrics", style: "heading", spaceBefore: 10 },
  ];
  for (const r of (snapshot.rowsJson as ReleasedInsightRow[]) ?? []) {
    if (r.status === "measured") {
      const denom = typeof r.denominator === "number" ? ` / ${r.denominator}` : "";
      const unit = r.unit ? ` ${r.unit}` : "";
      lines.push({ text: `[${r.dimension}] ${r.groupLabel} - ${r.metricId}: ${r.value}${denom}${unit}`, style: "body" });
    } else {
      lines.push({ text: `[${r.dimension}] ${r.groupLabel} - ${r.metricId}: ${r.status}`, style: "muted" });
    }
  }
  const { buffer } = renderTextPdf({
    title: `AIVO District Board Report - ${snapshot.scopeLabel}`,
    lines,
    createdAt: dataAsOfIso,
  });
  return buffer.toString("base64");
}

async function verifyCallerForInsights(
  db: any,
  request: any,
  kind: "district" | "school",
  scopeId: string,
): Promise<{ ok: true; actorId: string; tenantId: string; scopeLabel: string } | { ok: false; status: number; error: string }> {
  const caller = resolveCallerScope(request);
  const auth = (request as any).auth ?? (request as any).user ?? {};
  const actorId = String(auth.sub ?? caller.actorId ?? "");
  const role = String(auth.role ?? caller.role ?? "").toUpperCase();
  const tenantId = String(auth.tenantId ?? caller.tenantId ?? "");
  if (!actorId || !tenantId || !UUID_RE.test(scopeId)) {
    return { ok: false, status: 403, error: "permission_limited" };
  }

  if (kind === "district") {
    if (role !== "DISTRICT_ADMIN" && role !== "NONPROFIT_ADMIN" && role !== "FOUNDATION_ADMIN") {
      return { ok: false, status: 403, error: "permission_limited" };
    }
    if (scopeId !== tenantId) {
      return { ok: false, status: 403, error: "permission_limited" };
    }
    const [tenantRow] = await db
      .select({ id: tenants.id, name: tenants.name })
      .from(tenants)
      .where(eq(tenants.id, tenantId))
      .limit(1);
    if (!tenantRow) return { ok: false, status: 403, error: "permission_limited" };
    return { ok: true, actorId, tenantId, scopeLabel: tenantRow.name || "District" };
  }

  if (role !== "SCHOOL_ADMIN" && role !== "DISTRICT_ADMIN") {
    return { ok: false, status: 403, error: "permission_limited" };
  }
  const [schoolRow] = await db
    .select({ id: schools.id, name: schools.name, tenantId: schools.tenantId })
    .from(schools)
    .where(and(eq(schools.id, scopeId), eq(schools.tenantId, tenantId)))
    .limit(1);
  if (!schoolRow) return { ok: false, status: 403, error: "permission_limited" };

  if (role === "SCHOOL_ADMIN") {
    const [schoolAdminAssigned] = await db
      .select({ id: schoolAdminAssignments.id })
      .from(schoolAdminAssignments)
      .where(
        and(
          eq(schoolAdminAssignments.userId, actorId),
          eq(schoolAdminAssignments.schoolId, scopeId),
          isNull(schoolAdminAssignments.removedAt),
        ),
      )
      .limit(1);
    if (schoolAdminAssigned) {
      return { ok: true, actorId, tenantId, scopeLabel: schoolRow.name || "School" };
    }
    const [assigned] = await db
      .select({ id: staffAssignments.id })
      .from(staffAssignments)
      .where(
        and(
          eq(staffAssignments.userId, actorId),
          eq(staffAssignments.schoolId, scopeId),
          isNull(staffAssignments.removedAt),
        ),
      )
      .limit(1);
    if (!assigned) {
      const [u] = await db
        .select({ schoolId: users.schoolId })
        .from(users)
        .where(and(eq(users.id, actorId), eq(users.tenantId, tenantId)))
        .limit(1);
      if (u?.schoolId !== scopeId) {
        return { ok: false, status: 403, error: "permission_limited" };
      }
    }
  }
  return { ok: true, actorId, tenantId, scopeLabel: schoolRow.name || "School" };
}

async function computeFreshInsights(
  db: any,
  opts: {
    tenantId: string;
    actorId: string;
    scopeKind: "district" | "school";
    scopeId: string;
    scopeLabel: string;
    filters: { school: string; grade: string; subject: string; window: string };
    audience: "staff" | "board";
  },
) {
  const { tenantId, actorId, scopeKind, scopeId, scopeLabel, filters } = opts;
  const schoolFilterId = scopeKind === "school" ? scopeId : filters.school || null;
  const gradeFilter = filters.grade || null;

  const tenantSchools = await db
    .select({ id: schools.id, name: schools.name })
    .from(schools)
    .where(eq(schools.tenantId, tenantId));

  // If district admin requested a schoolId filter, verify it belongs to this tenant.
  if (schoolFilterId && !tenantSchools.some((s: any) => s.id === schoolFilterId)) {
    return null;
  }

  // Real Postgres aggregates (B14/B15): learners, active lesson sessions, and verified homework excluding answer reveals.
  const learnerStatsRes = await db.execute(sql`
    SELECT
      l.school_id AS school_id,
      coalesce(l.grade_level, 'Unassigned') AS grade_level,
      count(DISTINCT l.id)::int AS enrolled_learners,
      count(DISTINCT CASE WHEN ls.id IS NOT NULL THEN l.id END)::int AS active_learners,
      count(DISTINCT CASE WHEN ls.status = 'COMPLETED' THEN ls.id END)::int AS completed_lessons
    FROM learners l
    LEFT JOIN lesson_sessions ls
      ON ls.learner_id = l.id
     AND ls.tenant_id = l.tenant_id
     AND ls.status <> 'ABANDONED'
    WHERE l.tenant_id = ${tenantId}::uuid
      ${schoolFilterId ? sql`AND l.school_id = ${schoolFilterId}::uuid` : sql``}
      ${gradeFilter ? sql`AND l.grade_level = ${gradeFilter}` : sql``}
    GROUP BY l.school_id, coalesce(l.grade_level, 'Unassigned')
  `);

  const rowsOf = (res: any): any[] => (Array.isArray(res) ? res : (res?.rows ?? []));
  const hwRes = await db
    .execute(sql`
      SELECT
        count(*)::int AS eligible_sessions,
        count(*) FILTER (WHERE hs.completion_evidence IS NOT NULL)::int AS interpretable_sessions,
        count(*) FILTER (
          WHERE hs.completion_evidence IS NOT NULL
            AND coalesce((hs.completion_evidence->>'answerRevealed')::boolean, false) = false
            AND coalesce((hs.completion_evidence->>'independentWorkVerified')::boolean, false) = true
        )::int AS verified_independent_sessions
      FROM homework_sessions hs
      JOIN learners l ON l.id = hs.learner_id
      WHERE l.tenant_id = ${tenantId}::uuid
        AND hs.ended_at IS NOT NULL
        ${schoolFilterId ? sql`AND l.school_id = ${schoolFilterId}::uuid` : sql``}
    `)
    .catch(() => [{ eligible_sessions: 0, interpretable_sessions: 0, verified_independent_sessions: 0 }]);

  const statRows: Array<{
    school_id: string | null;
    grade_level: string;
    enrolled_learners: number;
    active_learners: number;
    completed_lessons: number;
  }> = rowsOf(learnerStatsRes);

  let totalEnrolled = 0;
  let totalActive = 0;
  let totalCompletedLessons = 0;
  const bySchool = new Map<string, { enrolled: number; active: number; lessons: number }>();
  const byGrade = new Map<string, { enrolled: number; active: number; lessons: number }>();

  for (const r of statRows) {
    const enrolled = Number(r.enrolled_learners ?? 0);
    const active = Number(r.active_learners ?? 0);
    const lessons = Number(r.completed_lessons ?? 0);
    totalEnrolled += enrolled;
    totalActive += active;
    totalCompletedLessons += lessons;

    if (r.school_id) {
      const s = bySchool.get(r.school_id) ?? { enrolled: 0, active: 0, lessons: 0 };
      s.enrolled += enrolled;
      s.active += active;
      s.lessons += lessons;
      bySchool.set(r.school_id, s);
    }
    const g = byGrade.get(r.grade_level) ?? { enrolled: 0, active: 0, lessons: 0 };
    g.enrolled += enrolled;
    g.active += active;
    g.lessons += lessons;
    byGrade.set(r.grade_level, g);
  }

  const hwRow = rowsOf(hwRes)[0] ?? {
    eligible_sessions: 0,
    interpretable_sessions: 0,
    verified_independent_sessions: 0,
  };
  const hwEligible = Number(hwRow.eligible_sessions ?? 0);
  const hwInterpretable = Number(hwRow.interpretable_sessions ?? 0);
  const hwVerified = Number(hwRow.verified_independent_sessions ?? 0);

  const schoolNameById = new Map<string, string>(tenantSchools.map((s: any) => [s.id, s.name]));
  const rawMetrics: RawCohortMetric[] = [
    {
      metricId: "learners",
      dimension: "summary",
      groupId: "",
      groupLabel: scopeLabel,
      contributors: totalEnrolled,
      value: totalEnrolled > 0 ? totalActive : null,
      denominator: totalEnrolled,
    },
    {
      metricId: "lessons",
      dimension: "summary",
      groupId: "",
      groupLabel: scopeLabel,
      contributors: totalEnrolled,
      value: totalEnrolled > 0 ? totalCompletedLessons : null,
    },
    {
      metricId: "homework",
      dimension: "summary",
      groupId: "",
      groupLabel: scopeLabel,
      contributors: totalEnrolled >= MIN_CONTRIBUTORS ? hwInterpretable : totalEnrolled,
      value: hwInterpretable > 0 ? hwVerified : null,
      denominator: hwInterpretable,
    },
    {
      metricId: "homeworkCoverage",
      dimension: "summary",
      groupId: "",
      groupLabel: scopeLabel,
      contributors: totalEnrolled >= MIN_CONTRIBUTORS ? hwEligible : totalEnrolled,
      value: hwEligible > 0 ? hwInterpretable : null,
      denominator: hwEligible,
    },
  ];

  if (scopeKind === "district") {
    for (const [sid, agg] of bySchool.entries()) {
      rawMetrics.push({
        metricId: "learners",
        dimension: "school",
        groupId: sid,
        groupLabel: schoolNameById.get(sid) || "School",
        contributors: agg.enrolled,
        value: agg.enrolled > 0 ? agg.active : null,
        denominator: agg.enrolled,
      });
    }
  }
  for (const [grade, agg] of byGrade.entries()) {
    rawMetrics.push({
      metricId: "learners",
      dimension: "grade",
      groupId: grade,
      groupLabel: `Grade ${grade}`,
      contributors: agg.enrolled,
      value: agg.enrolled > 0 ? agg.active : null,
      denominator: agg.enrolled,
    });
  }

  const releasedRows = applyComplementarySuppression(rawMetrics);
  const hasMeasured = releasedRows.some((r) => r.status === "measured");
  const hasSuppressed = releasedRows.some((r) => r.status === "suppressed");
  const status: "ready" | "empty" | "partial" | "suppressed" =
    totalEnrolled === 0
      ? "empty"
      : !hasMeasured && hasSuppressed
        ? "suppressed"
        : hasMeasured && hasSuppressed
          ? "partial"
          : hasMeasured
            ? "ready"
            : "empty";

  const boardReleased = scopeKind === "district" && (status === "ready" || status === "partial");
  const options = {
    school: scopeKind === "school" ? [] : tenantSchools.map((s: any) => ({ id: s.id, label: s.name })),
    grade: [...byGrade.keys()].sort().map((g) => ({ id: g, label: `Grade ${g}` })),
    subject: [
      { id: "math", label: "Mathematics" },
      { id: "ela.reading", label: "Reading" },
      { id: "ela.writing", label: "Writing" },
    ],
    window: [],
  };
  const period = {
    usage: "Current academic term",
    comparison: "Baseline to latest follow-up",
    timezone: "UTC",
  };
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SNAPSHOT_TTL_MS);

  const snapshotId = crypto.randomUUID();
  const disclosure = {
    released: true,
    complementarySuppression: true,
    minimumContributors: MIN_CONTRIBUTORS,
    version: SUPPRESSION_VERSION,
    boardReleased,
    ...(boardReleased ? { boardSnapshotId: snapshotId } : {}),
  };

  await db.insert(districtInsightsSnapshots).values({
    id: snapshotId,
    tenantId,
    scopeKind,
    scopeId,
    scopeLabel,
    definitionVersion: "b14-b15.v1",
    filtersJson: filters,
    optionsJson: options,
    periodJson: period,
    disclosureJson: disclosure,
    rowsJson: releasedRows,
    status,
    boardReleased,
    dataAsOf: now,
    expiresAt,
    createdBy: actorId,
  });

  return {
    issuer: "reports-svc",
    contract: "district-insights.v1",
    tenantId,
    snapshotId,
    definitionVersion: "b14-b15.v1",
    dataAsOf: now.toISOString(),
    scope: { kind: scopeKind, id: scopeId, label: scopeLabel },
    filters,
    options,
    period,
    boardExportAllowed: boardReleased,
    status,
    disclosure,
    rows: releasedRows,
  };
}

export function registerDistrictInsightsRoutes(app: FastifyInstance, db: any): void {
  if (!db) return;

  const executeInsightsRead = async (
    scopeKind: "district" | "school",
    scopeId: string,
    verified: { actorId: string; tenantId: string; scopeLabel: string },
    request: any,
    reply: any,
  ) => {
    const q = (request.query ?? {}) as Record<string, string | undefined>;
    const audience = q.audience === "board" ? "board" : "staff";
    if (audience === "board" && scopeKind !== "district") {
      return reply.code(400).send({ error: "invalid_audience" });
    }
    const frozenId = typeof q.snapshotId === "string" && q.snapshotId.trim() ? q.snapshotId.trim() : null;

    if (frozenId) {
      if (!UUID_RE.test(frozenId)) return reply.code(400).send({ error: "invalid_snapshot_id" });
      const [snap] = await db
        .select()
        .from(districtInsightsSnapshots)
        .where(
          and(
            eq(districtInsightsSnapshots.id, frozenId),
            eq(districtInsightsSnapshots.tenantId, verified.tenantId),
            eq(districtInsightsSnapshots.scopeKind, scopeKind),
            eq(districtInsightsSnapshots.scopeId, scopeId),
          ),
        )
        .limit(1);
      if (!snap) return reply.code(403).send({ error: "permission_limited" });
      if (new Date(snap.expiresAt).getTime() <= Date.now()) {
        return reply.code(410).send({ error: "snapshot_expired" });
      }
      if (audience === "board" && !snap.boardReleased) {
        return reply.code(403).send({ error: "board_release_required" });
      }
      emitReportAudit({
        action: "report.run",
        actorId: verified.actorId,
        tenantId: verified.tenantId,
        reportId: `district-insights:${scopeKind}`,
        resourceId: snap.id,
        details: { audience, frozen: true, scopeKind, scopeId },
      });
      return {
        issuer: "reports-svc",
        contract: "district-insights.v1",
        tenantId: verified.tenantId,
        snapshotId: snap.id,
        definitionVersion: snap.definitionVersion,
        dataAsOf: new Date(snap.dataAsOf).toISOString(),
        scope: { kind: snap.scopeKind, id: snap.scopeId, label: snap.scopeLabel },
        filters: snap.filtersJson,
        options: snap.optionsJson,
        period: snap.periodJson,
        boardExportAllowed: snap.boardReleased,
        status: snap.status,
        disclosure: snap.disclosureJson,
        rows: snap.rowsJson,
      };
    }

    const filters = {
      school: q.schoolId ?? "",
      grade: q.grade ?? "",
      subject: q.subject ?? "",
      window: q.from && q.to ? `${q.from}/${q.to}` : "",
    };
    const result = await computeFreshInsights(db, {
      tenantId: verified.tenantId,
      actorId: verified.actorId,
      scopeKind,
      scopeId,
      scopeLabel: verified.scopeLabel,
      filters,
      audience,
    });
    if (!result) return reply.code(403).send({ error: "permission_limited" });
    if (audience === "board" && !result.disclosure.boardReleased) {
      return reply.code(403).send({ error: "board_release_required" });
    }
    emitReportAudit({
      action: "report.run",
      actorId: verified.actorId,
      tenantId: verified.tenantId,
      reportId: `district-insights:${scopeKind}`,
      resourceId: result.snapshotId,
      details: { audience, scopeKind, scopeId, status: result.status },
    });
    return result;
  };

  app.get("/api/reports/districts/:districtId/insights", async (request: any, reply: any) => {
    noStore(reply);
    const districtId = String(request.params?.districtId ?? "");
    const verified = await verifyCallerForInsights(db, request, "district", districtId);
    if (!verified.ok || districtId !== verified.tenantId) {
      return reply.code(verified.ok ? 403 : verified.status).send({ error: "permission_limited" });
    }
    return executeInsightsRead("district", districtId, verified, request, reply);
  });

  app.get("/api/reports/schools/:schoolId/insights", async (request: any, reply: any) => {
    noStore(reply);
    const schoolId = String(request.params?.schoolId ?? "");
    const verified = await verifyCallerForInsights(db, request, "school", schoolId);
    if (!verified.ok || !verified.tenantId) {
      return reply.code(verified.ok ? 403 : verified.status).send({ error: "permission_limited" });
    }
    return executeInsightsRead("school", schoolId, verified, request, reply);
  });

  // ── B16: Audience-bound Board Export Jobs (DA8) ──────────────────────────
  app.post("/api/reports/districts/:districtId/board-exports", async (request: any, reply: any) => {
    noStore(reply);
    const districtId = String(request.params?.districtId ?? "");
    const verified = await verifyCallerForInsights(db, request, "district", districtId);
    if (!verified.ok) return reply.code(verified.status).send({ error: verified.error });

    const body = (request.body ?? {}) as { snapshotId?: unknown; format?: unknown };
    const snapshotId = typeof body.snapshotId === "string" ? body.snapshotId.trim() : "";
    const format = body.format === "pdf" || body.format === "csv" ? body.format : null;
    if (!UUID_RE.test(snapshotId) || !format) {
      return reply.code(400).send({ error: "invalid_board_export_request" });
    }

    const opKey = request.headers["idempotency-key"] as string | undefined;
    const reqHash = sha256({ districtId, snapshotId, format });
    if (opKey) {
      const [replay] = await db
        .select()
        .from(districtLaunchIdempotency)
        .where(
          and(
            eq(districtLaunchIdempotency.tenantId, verified.tenantId),
            eq(districtLaunchIdempotency.actorId, verified.actorId),
            eq(districtLaunchIdempotency.routeKey, `POST:/api/reports/districts/${districtId}/board-exports`),
            eq(districtLaunchIdempotency.operationKey, opKey),
          ),
        )
        .limit(1);
      if (replay) {
        if (replay.requestHash !== reqHash) return reply.code(409).send({ error: "idempotency_conflict" });
        return reply.code(replay.statusCode).send(replay.responseBody);
      }
    }

    const [snap] = await db
      .select()
      .from(districtInsightsSnapshots)
      .where(
        and(
          eq(districtInsightsSnapshots.id, snapshotId),
          eq(districtInsightsSnapshots.tenantId, verified.tenantId),
          eq(districtInsightsSnapshots.scopeKind, "district"),
          eq(districtInsightsSnapshots.scopeId, districtId),
        ),
      )
      .limit(1);
    if (!snap) return reply.code(404).send({ error: "snapshot_not_found" });
    if (new Date(snap.expiresAt).getTime() <= Date.now()) {
      return reply.code(410).send({ error: "snapshot_expired" });
    }
    if (!snap.boardReleased) {
      return reply.code(403).send({ error: "board_release_required" });
    }

    const artifactBody = format === "csv" ? renderBoardCsv(snap) : renderBoardPdf(snap);
    const contentType = format === "csv" ? "text/csv; charset=utf-8" : "application/pdf";
    const [job] = await db
      .insert(districtBoardExportJobs)
      .values({
        tenantId: verified.tenantId,
        snapshotId: snap.id,
        audience: "board",
        format,
        status: "ready",
        contentType,
        artifactBody,
        artifactSha256: sha256(artifactBody),
        suppressionPolicyVersion: SUPPRESSION_VERSION,
        createdBy: verified.actorId,
        expiresAt: new Date(Date.now() + EXPORT_TTL_MS),
      })
      .returning();

    const payload = {
      id: job.id,
      snapshotId: job.snapshotId,
      format: job.format,
      status: job.status,
      expiresAt: new Date(job.expiresAt).toISOString(),
    };
    if (opKey) {
      await db
        .insert(districtLaunchIdempotency)
        .values({
          tenantId: verified.tenantId,
          actorId: verified.actorId,
          routeKey: `POST:/api/reports/districts/${districtId}/board-exports`,
          operationKey: opKey,
          requestHash: reqHash,
          statusCode: 200,
          responseBody: payload,
        })
        .onConflictDoNothing();
    }
    emitReportAudit({
      action: "report.run",
      actorId: verified.actorId,
      tenantId: verified.tenantId,
      reportId: "district-board-export",
      resourceId: job.id,
      details: { snapshotId: snap.id, format, audience: "board", sha256: job.artifactSha256 },
    });
    return payload;
  });

  app.get("/api/reports/districts/:districtId/board-exports/:jobId", async (request: any, reply: any) => {
    noStore(reply);
    const { districtId, jobId } = request.params as { districtId: string; jobId: string };
    const verified = await verifyCallerForInsights(db, request, "district", districtId);
    if (!verified.ok) return reply.code(verified.status).send({ error: verified.error });
    if (!UUID_RE.test(jobId)) return reply.code(400).send({ error: "invalid_job_id" });

    const [job] = await db
      .select()
      .from(districtBoardExportJobs)
      .where(and(eq(districtBoardExportJobs.id, jobId), eq(districtBoardExportJobs.tenantId, verified.tenantId)))
      .limit(1);
    if (!job) return reply.code(404).send({ error: "job_not_found" });
    const expired = new Date(job.expiresAt).getTime() <= Date.now();
    return {
      id: job.id,
      snapshotId: job.snapshotId,
      format: job.format,
      status: expired ? "expired" : job.status,
      expiresAt: new Date(job.expiresAt).toISOString(),
    };
  });

  app.get("/api/reports/districts/:districtId/board-exports/:jobId/download", async (request: any, reply: any) => {
    noStore(reply);
    const { districtId, jobId } = request.params as { districtId: string; jobId: string };
    const verified = await verifyCallerForInsights(db, request, "district", districtId);
    if (!verified.ok) return reply.code(verified.status).send({ error: verified.error });
    if (!UUID_RE.test(jobId)) return reply.code(400).send({ error: "invalid_job_id" });

    const [job] = await db
      .select()
      .from(districtBoardExportJobs)
      .where(and(eq(districtBoardExportJobs.id, jobId), eq(districtBoardExportJobs.tenantId, verified.tenantId)))
      .limit(1);
    if (!job) return reply.code(404).send({ error: "job_not_found" });
    if (new Date(job.expiresAt).getTime() <= Date.now()) {
      return reply.code(410).send({ error: "export_expired" });
    }
    if (job.status !== "ready") {
      return reply.code(409).send({ error: "export_not_ready" });
    }

    emitReportAudit({
      action: "report.download",
      actorId: verified.actorId,
      tenantId: verified.tenantId,
      reportId: "district-board-export",
      resourceId: job.id,
      details: { snapshotId: job.snapshotId, format: job.format, audience: "board" },
    });
    const ext = job.format === "pdf" ? "pdf" : "csv";
    reply.header("Content-Type", job.contentType);
    reply.header("Content-Disposition", `attachment; filename="aivo-board-report-${job.snapshotId.slice(0, 8)}.${ext}"`);
    return job.format === "pdf" ? Buffer.from(job.artifactBody, "base64") : job.artifactBody;
  });
}
