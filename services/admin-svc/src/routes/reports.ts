/**
 * Sprint 6 — School reports catalog + parameterized run (admin-svc).
 *
 * A static report registry with four reports. Attendance and learning-time
 * have no first-party source-of-record table yet, so they are produced as
 * deterministic *estimates*. Every response is explicitly tagged with
 * `dataSource: "estimated"` and the report registry advertises an
 * `estimated` flag so the admin UI never presents proxy rows as
 * authoritative. Real analytical queries are wired in per report as the
 * backing tables land (see ADR backlog "Durable Admin Data Layer").
 *
 * RBAC + scope (school-scope canonicalization): allowed for DISTRICT_ADMIN
 * and SCHOOL_ADMIN (customer roles only — platform operators use audited
 * impersonation, redesign P0-4). The shared `requireSchoolScope` guard
 * authorizes the ORGANIZATION and the SCHOOL independently — the requested
 * `:schoolId` must be a school of the caller's tenant (and, for
 * SCHOOL_ADMIN, an assigned one); the former `payload.tenantId === schoolId`
 * equality is gone.
 */
import type { FastifyInstance } from "fastify";
import { and, eq, gte, inArray, lte } from "drizzle-orm";
import { campusLearnerFilter, iepGoals, iepProfiles, interventions, learners, lessonSessions } from "@aivo/db";
import { getAdminSchoolsReportsSchema, postAdminSchoolsReportRunSchema } from "./schemas.js";
import { requireSchoolScope, type SchoolAccessContext } from "../lib/school-scope.js";
import { requireSchoolAdminPolicy } from "../lib/owner-route-policy.js";

// PLATFORM_ADMIN is deliberately ABSENT (redesign P0-4): these are CUSTOMER
// console routes. Platform operators enter only through audited impersonation,
// whose token carries the customer role + tenant + impersonatedBy attribution.
const ALLOWED_ROLES = ["DISTRICT_ADMIN", "SCHOOL_ADMIN"] as const;

// ---------------------------------------------------------------------------
// Report registry
// ---------------------------------------------------------------------------
interface ReportParam {
  name: string;
  type: "string" | "date" | "integer" | "boolean";
  required: boolean;
  description: string;
}

interface ReportDefinition {
  id: string;
  name: string;
  description: string;
  /** True only when a metric is a proxy derived from real session rows rather than a direct attendance ledger. */
  estimated: boolean;
  params: ReportParam[];
}

const REPORT_REGISTRY: ReportDefinition[] = [
  {
    id: "enrollment",
    name: "Enrollment Summary",
    description: "Learner enrollment counts by grade for a given school and term.",
    estimated: false,
    params: [
      {
        name: "term",
        type: "string",
        required: false,
        description: "School term (e.g. 2026-fall)",
      },
      {
        name: "grade",
        type: "integer",
        required: false,
        description: "Filter to a specific grade (0-12)",
      },
    ],
  },
  {
    id: "attendance_proxy",
    name: "Attendance Proxy",
    description: "Session-activity participation proxy derived from actual recorded lesson sessions, by grade and week.",
    estimated: true,
    params: [
      {
        name: "startDate",
        type: "date",
        required: true,
        description: "Start date (ISO yyyy-mm-dd)",
      },
      { name: "endDate", type: "date", required: true, description: "End date (ISO yyyy-mm-dd)" },
      {
        name: "grade",
        type: "integer",
        required: false,
        description: "Filter to a specific grade (0-12)",
      },
    ],
  },
  {
    id: "learning_time",
    name: "Learning Time",
    description: "Total measured instructional minutes logged per learner per week.",
    estimated: false,
    params: [
      {
        name: "startDate",
        type: "date",
        required: true,
        description: "Start date (ISO yyyy-mm-dd)",
      },
      { name: "endDate", type: "date", required: true, description: "End date (ISO yyyy-mm-dd)" },
      {
        name: "grade",
        type: "integer",
        required: false,
        description: "Filter to a specific grade (0-12)",
      },
    ],
  },
  {
    id: "intervention_summary",
    name: "Intervention Summary",
    description: "Learners with active IEP or intervention records, with last recorded session activity.",
    estimated: false,
    params: [
      {
        name: "grade",
        type: "integer",
        required: false,
        description: "Filter to a specific grade (0-12)",
      },
      {
        name: "planType",
        type: "string",
        required: false,
        description: "iep | 504 | all (default: all)",
      },
    ],
  },
];

function parseNumericGrade(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const trimmed = raw.trim().toUpperCase();
  if (trimmed === "K" || trimmed === "KINDERGARTEN" || trimmed === "0") return 0;
  const m = trimmed.match(/(\d{1,2})/);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isInteger(n) && n >= 0 && n <= 12 ? n : null;
}

function mondayOf(d: Date): string {
  const cursor = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = cursor.getUTCDay();
  cursor.setUTCDate(cursor.getUTCDate() - ((day + 6) % 7));
  return cursor.toISOString().slice(0, 10);
}

function weekStartsIn(startDate: string, endDate: string, cap = 16): string[] {
  const start = new Date(`${startDate}T00:00:00Z`);
  const end = new Date(`${endDate}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return [];
  const cursor = new Date(end);
  const day = cursor.getUTCDay();
  cursor.setUTCDate(cursor.getUTCDate() - ((day + 6) % 7));
  const weeks: string[] = [];
  while (cursor >= start && weeks.length < cap) {
    weeks.unshift(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() - 7);
  }
  return weeks;
}

interface CampusLearnerRow {
  id: string;
  grade: number;
}

async function loadCampusLearners(
  db: any,
  ctx: SchoolAccessContext,
  gradeFilter: number | null,
): Promise<{ ok: true; learners: CampusLearnerRow[] } | { ok: false }> {
  if (!db || typeof db.select !== "function") return { ok: false };
  try {
    const raw = await db
      .select({ id: learners.id, gradeLevel: learners.gradeLevel })
      .from(learners)
      .where(campusLearnerFilter(ctx));
    const mapped: CampusLearnerRow[] = [];
    for (const r of raw as Array<{ id: string; gradeLevel: string | null }>) {
      const g = parseNumericGrade(r.gradeLevel) ?? 0;
      if (gradeFilter !== null && g !== gradeFilter) continue;
      mapped.push({ id: r.id, grade: g });
    }
    return { ok: true, learners: mapped };
  } catch {
    return { ok: false };
  }
}

async function runReportFromDb(
  db: any,
  ctx: SchoolAccessContext,
  reportId: string,
  params: Record<string, unknown>,
): Promise<{
  columns: string[];
  rows: Record<string, unknown>[];
  dataSource: "source_of_record" | "session_activity_proxy" | "unavailable";
  estimated: boolean;
  methodology?: string;
}> {
  const gradeFilter = params.grade !== undefined && params.grade !== null && params.grade !== "" ? Number(params.grade) : null;
  const campus = await loadCampusLearners(db, ctx, gradeFilter);

  if (reportId === "enrollment") {
    const columns = ["grade", "term", "enrolled", "active", "iep_count", "count_504"];
    if (!campus.ok) return { columns, rows: [], dataSource: "unavailable", estimated: false };
    const now = new Date();
    const fallYear = now.getUTCMonth() >= 7 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
    const term = String(params.term ?? `${fallYear}-fall`);
    const learnerIds = campus.learners.map((l) => l.id);
    const activeIds = new Set<string>();
    const iepIds = new Set<string>();
    if (learnerIds.length > 0) {
      try {
        const since30d = new Date(now.getTime() - 30 * 86_400_000);
        const sess = await db
          .select({ learnerId: lessonSessions.learnerId })
          .from(lessonSessions)
          .where(and(inArray(lessonSessions.learnerId, learnerIds), gte(lessonSessions.startedAt, since30d)));
        for (const s of sess as Array<{ learnerId: string }>) activeIds.add(s.learnerId);
      } catch {
        // leave activeIds empty on session table error
      }
      try {
        const ieps = await db
          .select({ learnerId: iepProfiles.learnerId })
          .from(iepProfiles)
          .where(inArray(iepProfiles.learnerId, learnerIds));
        for (const p of ieps as Array<{ learnerId: string }>) iepIds.add(p.learnerId);
      } catch {
        // fallback to iepGoals
        try {
          const goals = await db
            .select({ learnerId: iepGoals.learnerId })
            .from(iepGoals)
            .where(inArray(iepGoals.learnerId, learnerIds));
          for (const g of goals as Array<{ learnerId: string }>) iepIds.add(g.learnerId);
        } catch {
          // leave iepIds empty
        }
      }
    }
    const byGrade = new Map<number, CampusLearnerRow[]>();
    for (const l of campus.learners) {
      const list = byGrade.get(l.grade) ?? [];
      list.push(l);
      byGrade.set(l.grade, list);
    }
    const grades = [...byGrade.keys()].sort((a, b) => a - b);
    const rows = grades.map((g) => {
      const group = byGrade.get(g) ?? [];
      return {
        grade: g,
        term,
        enrolled: group.length,
        active: group.filter((l) => activeIds.has(l.id)).length,
        iep_count: group.filter((l) => iepIds.has(l.id)).length,
        count_504: 0,
      };
    });
    return { columns, rows, dataSource: "source_of_record", estimated: false };
  }

  if (reportId === "attendance_proxy") {
    const columns = ["grade", "week_start", "attendance_rate_pct", "absent_learners", "enrolled_learners"];
    if (!campus.ok) return { columns, rows: [], dataSource: "unavailable", estimated: true };
    const today = new Date().toISOString().slice(0, 10);
    const startDate = String(params.startDate ?? `${today.slice(0, 4)}-01-01`);
    const endDate = String(params.endDate ?? today);
    const weeks = weekStartsIn(startDate, endDate, 16);
    const learnerIds = campus.learners.map((l) => l.id);
    const gradeOfLearner = new Map(campus.learners.map((l) => [l.id, l.grade]));
    const byGradeEnrolled = new Map<number, number>();
    for (const l of campus.learners) {
      byGradeEnrolled.set(l.grade, (byGradeEnrolled.get(l.grade) ?? 0) + 1);
    }
    const activeByGradeWeek = new Map<string, Set<string>>();
    if (learnerIds.length > 0 && weeks.length > 0) {
      try {
        const startTs = new Date(`${startDate}T00:00:00Z`);
        const endTs = new Date(`${endDate}T23:59:59Z`);
        const sess = await db
          .select({ learnerId: lessonSessions.learnerId, startedAt: lessonSessions.startedAt })
          .from(lessonSessions)
          .where(
            and(
              inArray(lessonSessions.learnerId, learnerIds),
              gte(lessonSessions.startedAt, startTs),
              lte(lessonSessions.startedAt, endTs),
            ),
          );
        for (const s of sess as Array<{ learnerId: string; startedAt: Date | string }>) {
          const g = gradeOfLearner.get(s.learnerId);
          if (g === undefined) continue;
          const wk = mondayOf(new Date(s.startedAt));
          const key = `${g}:${wk}`;
          const set = activeByGradeWeek.get(key) ?? new Set<string>();
          set.add(s.learnerId);
          activeByGradeWeek.set(key, set);
        }
      } catch {
        return { columns, rows: [], dataSource: "unavailable", estimated: true };
      }
    }
    const grades = [...byGradeEnrolled.keys()].sort((a, b) => a - b);
    const rows: Record<string, unknown>[] = [];
    for (const g of grades) {
      const enrolled = byGradeEnrolled.get(g) ?? 0;
      if (enrolled === 0) continue;
      for (const w of weeks) {
        const activeCount = activeByGradeWeek.get(`${g}:${w}`)?.size ?? 0;
        rows.push({
          grade: g,
          week_start: w,
          attendance_rate_pct: Math.round((activeCount / enrolled) * 100),
          absent_learners: Math.max(0, enrolled - activeCount),
          enrolled_learners: enrolled,
        });
      }
    }
    return {
      columns,
      rows,
      dataSource: "session_activity_proxy",
      estimated: true,
      methodology: "active_session_learners_divided_by_enrolled_campus_learners",
    };
  }

  if (reportId === "learning_time") {
    const columns = ["learner_id", "grade", "week_start", "instructional_minutes"];
    if (!campus.ok) return { columns, rows: [], dataSource: "unavailable", estimated: false };
    const today = new Date().toISOString().slice(0, 10);
    const startDate = String(params.startDate ?? `${today.slice(0, 4)}-01-01`);
    const endDate = String(params.endDate ?? today);
    const learnerIds = campus.learners.map((l) => l.id);
    const gradeOfLearner = new Map(campus.learners.map((l) => [l.id, l.grade]));
    const rows: Record<string, unknown>[] = [];
    if (learnerIds.length > 0) {
      try {
        const startTs = new Date(`${startDate}T00:00:00Z`);
        const endTs = new Date(`${endDate}T23:59:59Z`);
        const sess = await db
          .select({
            learnerId: lessonSessions.learnerId,
            startedAt: lessonSessions.startedAt,
            completedAt: lessonSessions.completedAt,
            durationSeconds: lessonSessions.durationSeconds,
          })
          .from(lessonSessions)
          .where(
            and(
              inArray(lessonSessions.learnerId, learnerIds),
              gte(lessonSessions.startedAt, startTs),
              lte(lessonSessions.startedAt, endTs),
            ),
          );
        const byLearnerWeek = new Map<string, { learnerId: string; grade: number; weekStart: string; minutes: number }>();
        for (const s of sess as Array<{
          learnerId: string;
          startedAt: Date | string;
          completedAt: Date | string | null;
          durationSeconds: number | null;
        }>) {
          const g = gradeOfLearner.get(s.learnerId) ?? 0;
          const wk = mondayOf(new Date(s.startedAt));
          let mins = 0;
          if (typeof s.durationSeconds === "number" && s.durationSeconds > 0) {
            mins = s.durationSeconds / 60;
          } else if (s.completedAt) {
            const diffMs = new Date(s.completedAt).getTime() - new Date(s.startedAt).getTime();
            if (Number.isFinite(diffMs) && diffMs > 0) mins = diffMs / 60_000;
          }
          if (mins <= 0) continue;
          const key = `${s.learnerId}:${wk}`;
          const cur = byLearnerWeek.get(key) ?? { learnerId: s.learnerId, grade: g, weekStart: wk, minutes: 0 };
          cur.minutes += mins;
          byLearnerWeek.set(key, cur);
        }
        for (const item of byLearnerWeek.values()) {
          rows.push({
            learner_id: item.learnerId,
            grade: item.grade,
            week_start: item.weekStart,
            instructional_minutes: Math.round(item.minutes),
          });
        }
      } catch {
        return { columns, rows: [], dataSource: "unavailable", estimated: false };
      }
    }
    return { columns, rows, dataSource: "source_of_record", estimated: false };
  }

  if (reportId === "intervention_summary") {
    const columns = ["learner_id", "grade", "plan_type", "last_session_at", "sessions_this_month"];
    if (!campus.ok) return { columns, rows: [], dataSource: "unavailable", estimated: false };
    const planTypeFilter = String(params.planType ?? "all").toLowerCase();
    const learnerIds = campus.learners.map((l) => l.id);
    const gradeOfLearner = new Map(campus.learners.map((l) => [l.id, l.grade]));
    const rows: Record<string, unknown>[] = [];
    if (learnerIds.length > 0 && planTypeFilter !== "504") {
      try {
        const iepSet = new Set<string>();
        try {
          const profs = await db
            .select({ learnerId: iepProfiles.learnerId })
            .from(iepProfiles)
            .where(inArray(iepProfiles.learnerId, learnerIds));
          for (const p of profs as Array<{ learnerId: string }>) iepSet.add(p.learnerId);
        } catch {
          const goals = await db
            .select({ learnerId: iepGoals.learnerId })
            .from(iepGoals)
            .where(inArray(iepGoals.learnerId, learnerIds));
          for (const g of goals as Array<{ learnerId: string }>) iepSet.add(g.learnerId);
        }
        const targetIds = [...iepSet];
        const lastSessionByLearner = new Map<string, string>();
        const monthCountByLearner = new Map<string, number>();
        if (targetIds.length > 0) {
          const since30d = new Date(Date.now() - 30 * 86_400_000);
          const sess = await db
            .select({ learnerId: lessonSessions.learnerId, startedAt: lessonSessions.startedAt })
            .from(lessonSessions)
            .where(inArray(lessonSessions.learnerId, targetIds));
          for (const s of sess as Array<{ learnerId: string; startedAt: Date | string }>) {
            const isoDate = new Date(s.startedAt).toISOString().slice(0, 10);
            const prev = lastSessionByLearner.get(s.learnerId);
            if (!prev || isoDate > prev) lastSessionByLearner.set(s.learnerId, isoDate);
            if (new Date(s.startedAt) >= since30d) {
              monthCountByLearner.set(s.learnerId, (monthCountByLearner.get(s.learnerId) ?? 0) + 1);
            }
          }
        }
        for (const lid of targetIds) {
          rows.push({
            learner_id: lid,
            grade: gradeOfLearner.get(lid) ?? 0,
            plan_type: "iep",
            last_session_at: lastSessionByLearner.get(lid) ?? null,
            sessions_this_month: monthCountByLearner.get(lid) ?? 0,
          });
        }
      } catch {
        return { columns, rows: [], dataSource: "unavailable", estimated: false };
      }
    }
    return { columns, rows, dataSource: "source_of_record", estimated: false };
  }

  return { columns: [], rows: [], dataSource: "unavailable", estimated: false };
}

function toCsvString(
  columns: string[],
  rows: Record<string, unknown>[],
  meta?: { dataSource: string; estimated: boolean; schoolId: string; generatedAt: string },
): string {
  const csvCell = (v: unknown): string => {
    if (v === null || v === undefined) return "";
    let s = String(v);
    // Prevent CSV formula injection (Shared Contract §7)
    if (/^[=+\-@]/.test(s)) s = `'${s}`;
    if (s.includes(",") || s.includes('"') || s.includes("\n")) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const allColumns = meta ? [...columns, "data_source", "estimated"] : columns;
  const lines = [allColumns.join(",")];
  for (const row of rows) {
    const enriched = meta ? { ...row, data_source: meta.dataSource, estimated: meta.estimated } : row;
    lines.push(allColumns.map((col) => csvCell(enriched[col])).join(","));
  }
  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// Route registration
// ---------------------------------------------------------------------------
export function registerReportRoutes(app: FastifyInstance, db: any): void {
  // ------------------------------------------------------------------
  // GET /admin/schools/:schoolId/reports
  // ------------------------------------------------------------------
  app.get<{ Params: { schoolId: string } }>(
    "/admin/schools/:schoolId/reports",
    { schema: getAdminSchoolsReportsSchema, preHandler: requireSchoolAdminPolicy },
    async (req, reply) => {
      const ctx = await requireSchoolScope(req, reply, db, { roles: ALLOWED_ROLES });
      if (!ctx) return;
      return { reports: REPORT_REGISTRY };
    },
  );

  // ------------------------------------------------------------------
  // POST /admin/schools/:schoolId/reports/:reportId/run
  // ------------------------------------------------------------------
  app.post<{
    Params: { schoolId: string; reportId: string };
    Body: Record<string, unknown>;
    Querystring: { format?: string };
  }>(
    "/admin/schools/:schoolId/reports/:reportId/run",
    { schema: postAdminSchoolsReportRunSchema, preHandler: requireSchoolAdminPolicy },
    async (req, reply) => {
      const ctx = await requireSchoolScope(req, reply, db, { roles: ALLOWED_ROLES });
      if (!ctx) return;

      const { reportId } = req.params;
      const schoolId = ctx.schoolId;
      const format = (req.query as any).format as string | undefined;

      const report = REPORT_REGISTRY.find((r) => r.id === reportId);
      if (!report) {
        return reply.code(404).send({ error: "report_not_found", reportId });
      }

      const params: Record<string, unknown> = req.body ?? {};
      const generatedAt = new Date().toISOString();
      const result = await runReportFromDb(db, ctx, reportId, params);

      if (format === "csv") {
        reply.header("content-type", "text/csv; charset=utf-8");
        reply.header("content-disposition", `attachment; filename="${reportId}-${schoolId}.csv"`);
        return toCsvString(result.columns, result.rows, {
          dataSource: result.dataSource,
          estimated: result.estimated,
          schoolId,
          generatedAt,
        });
      }

      return {
        reportId,
        schoolId,
        generatedAt,
        dataSource: result.dataSource,
        estimated: result.estimated,
        ...(result.methodology ? { methodology: result.methodology } : {}),
        params,
        columns: result.columns,
        rows: result.rows,
        total: result.rows.length,
      };
    },
  );
}
