/**
 * Role reports (round 2 / D2): the PDF a teacher, therapist or parent shares
 * from the mobile RoleReports / ParentReports screens.
 *
 * These are NOT admin catalog reports (registry/index.ts, scoped
 * platform/district/school). A role report is the caller's OWN view: every
 * figure in it is read from the family-svc read the screen itself shows,
 * fetched with the caller's own session, so
 *   - the KPI block is the exact `GET /api/family/teacher/report-kpis` (or
 *     therapist `GET /api/family/therapist/kpis`) answer — the PDF can never
 *     show a number the screen does not;
 *   - scope is decided by family-svc's canonical learner policy on those
 *     reads (and checked up front here for learner-scoped kinds).
 * Nothing is computed, ranked or worded here beyond laying the read out.
 */
import type { PdfLine } from "../runners/pdf-document.js";

export const ROLE_REPORT_KINDS = ["teacher_class", "therapist_caseload", "learner_reports"] as const;
export type RoleReportKind = (typeof ROLE_REPORT_KINDS)[number];

export interface Kpi {
  label: string;
  value: string;
  detail: string | null;
  partial: boolean;
}

export interface ReportRow {
  id: string;
  learnerId: string | null;
  title: string;
  type: string;
  generatedAt: string;
  sourceAsOf?: string | null;
  summary?: string | null;
  baselineSummary?: string | null;
  currentSummary?: string | null;
  supportSummary?: string | null;
  domainLines?: string[];
}

export interface RoleReportSource<K extends string = string> {
  key: K;
  service: "family-svc";
  /** Path of the family-svc read, given the job's learner (if any). */
  path: (learnerId: string | null) => string;
  validate: (payload: unknown) => unknown;
}

export interface RoleReportDefinition {
  kind: RoleReportKind;
  /** report_runs.report_id — role reports share the run table under the `role.` prefix. */
  reportId: string;
  title: string;
  /** Upper-case session roles that may export this kind. */
  roles: readonly string[];
  learnerScoped: boolean;
  sources: RoleReportSource[];
  /** Lay the validated reads out as PDF lines (no computation). */
  layout: (input: RoleReportLayoutInput) => PdfLine[];
}

export interface RoleReportLayoutInput {
  def: RoleReportDefinition;
  role: string;
  learnerId: string | null;
  generatedAt: string;
  reads: Record<string, { data: unknown; fetchedAt: string; path: string }>;
}

function asObject(u: unknown, ctx: string): Record<string, unknown> {
  if (!u || typeof u !== "object" || Array.isArray(u)) throw new Error(`${ctx}: expected object`);
  return u as Record<string, unknown>;
}

/** The family-svc `Kpi[]` wire (bare array): label/value strings, optional detail/partial. */
export function validateKpis(payload: unknown): Kpi[] {
  if (!Array.isArray(payload)) throw new Error("kpis: expected array");
  return payload.map((raw, i) => {
    const o = asObject(raw, `kpis[${i}]`);
    if (typeof o.label !== "string" || !o.label) throw new Error(`kpis[${i}].label: expected string`);
    if (typeof o.value !== "string") throw new Error(`kpis[${i}].value: expected string`);
    if (o.detail !== undefined && o.detail !== null && typeof o.detail !== "string") throw new Error(`kpis[${i}].detail: expected string`);
    if (o.partial !== undefined && typeof o.partial !== "boolean") throw new Error(`kpis[${i}].partial: expected boolean`);
    return { label: o.label, value: o.value, detail: (o.detail as string | undefined) ?? null, partial: o.partial === true };
  });
}

/** The family-svc `Report[]` wire. */
export function validateReports(payload: unknown): ReportRow[] {
  if (!Array.isArray(payload)) throw new Error("reports: expected array");
  return payload.map((raw, i) => {
    const o = asObject(raw, `reports[${i}]`);
    for (const k of ["id", "title", "type", "generatedAt"]) {
      if (typeof o[k] !== "string") throw new Error(`reports[${i}].${k}: expected string`);
    }
    return {
      id: o.id as string,
      learnerId: typeof o.learnerId === "string" ? o.learnerId : null,
      title: o.title as string,
      type: o.type as string,
      generatedAt: o.generatedAt as string,
      sourceAsOf: typeof o.sourceAsOf === "string" ? o.sourceAsOf : null,
      summary: typeof o.summary === "string" ? o.summary : null,
      baselineSummary: typeof o.baselineSummary === "string" ? o.baselineSummary : null,
      currentSummary: typeof o.currentSummary === "string" ? o.currentSummary : null,
      supportSummary: typeof o.supportSummary === "string" ? o.supportSummary : null,
      domainLines: Array.isArray(o.domainLines)
        ? o.domainLines.filter((d): d is string => typeof d === "string" && d.length > 0)
        : undefined,
    };
  });
}

/** The KPI line format. One line per KPI, exactly `label: value`. */
export const kpiLine = (k: Pick<Kpi, "label" | "value">) => `${k.label}: ${k.value}`;

function header(input: RoleReportLayoutInput): PdfLine[] {
  const lines: PdfLine[] = [
    { text: input.def.title, style: "title" },
    { text: `Generated ${input.generatedAt} for the ${input.role.toLowerCase()} who requested it.`, style: "muted" },
  ];
  if (input.learnerId) lines.push({ text: `Learner: ${input.learnerId}`, style: "muted" });
  for (const source of input.def.sources) {
    const read = input.reads[source.key];
    lines.push({ text: `Source: ${source.service} GET ${read.path}, read at ${read.fetchedAt}.`, style: "muted" });
  }
  return lines;
}

function kpiBlock(kpis: Kpi[]): PdfLine[] {
  const lines: PdfLine[] = [{ text: "Key figures", style: "heading", spaceBefore: 10 }];
  if (kpis.length === 0) lines.push({ text: "No figures were returned.", style: "muted" });
  for (const k of kpis) {
    lines.push({ text: kpiLine(k), style: "body" });
    if (k.detail) lines.push({ text: k.detail, style: "muted" });
    if (k.partial) lines.push({ text: "Partial: the roster is larger than the scan bound.", style: "muted" });
  }
  return lines;
}

function reportBlock(reports: ReportRow[]): PdfLine[] {
  const lines: PdfLine[] = [{ text: "Reports", style: "heading", spaceBefore: 10 }];
  if (reports.length === 0) lines.push({ text: "No reports were returned.", style: "muted" });
  for (const r of reports) {
    lines.push({ text: `${r.title} - ${r.type} - ${r.generatedAt}`, style: "body" });
    if (r.sourceAsOf) lines.push({ text: `Data as of: ${r.sourceAsOf}`, style: "muted" });
    if (r.summary) lines.push({ text: r.summary, style: "body" });
    if (r.baselineSummary) lines.push({ text: `Baseline: ${r.baselineSummary}`, style: "body" });
    if (r.currentSummary) lines.push({ text: `Current: ${r.currentSummary}`, style: "body" });
    if (r.supportSummary) lines.push({ text: `Supports & conditions: ${r.supportSummary}`, style: "muted" });
    if (r.domainLines && r.domainLines.length > 0) {
      for (const dl of r.domainLines) lines.push({ text: `  • ${dl}`, style: "body" });
    }
  }
  return lines;
}

const kpisOf = (input: RoleReportLayoutInput) => input.reads.kpis.data as Kpi[];
const reportsOf = (input: RoleReportLayoutInput) => input.reads.reports.data as ReportRow[];

export const ROLE_REPORTS: Record<RoleReportKind, RoleReportDefinition> = {
  teacher_class: {
    kind: "teacher_class",
    reportId: "role.teacher-class",
    title: "Class report",
    roles: ["TEACHER"],
    learnerScoped: false,
    sources: [
      { key: "kpis", service: "family-svc", path: () => "/api/family/teacher/report-kpis", validate: validateKpis },
      { key: "reports", service: "family-svc", path: () => "/api/family/teacher/reports", validate: validateReports },
    ],
    layout: (input) => [...header(input), ...kpiBlock(kpisOf(input)), ...reportBlock(reportsOf(input))],
  },
  therapist_caseload: {
    kind: "therapist_caseload",
    reportId: "role.therapist-caseload",
    title: "Caseload report",
    roles: ["THERAPIST"],
    learnerScoped: false,
    sources: [
      { key: "kpis", service: "family-svc", path: () => "/api/family/therapist/kpis", validate: validateKpis },
      { key: "reports", service: "family-svc", path: () => "/api/family/therapist/reports", validate: validateReports },
    ],
    layout: (input) => [...header(input), ...kpiBlock(kpisOf(input)), ...reportBlock(reportsOf(input))],
  },
  learner_reports: {
    kind: "learner_reports",
    reportId: "role.learner-reports",
    title: "Learner reports",
    roles: ["PARENT", "CAREGIVER", "TEACHER", "THERAPIST"],
    learnerScoped: true,
    sources: [
      {
        key: "reports",
        service: "family-svc",
        path: (learnerId) => `/api/family/learners/${encodeURIComponent(String(learnerId))}/reports`,
        validate: validateReports,
      },
    ],
    layout: (input) => [...header(input), ...reportBlock(reportsOf(input))],
  },
};

export function getRoleReport(kind: unknown): RoleReportDefinition | null {
  return typeof kind === "string" && (ROLE_REPORT_KINDS as readonly string[]).includes(kind)
    ? ROLE_REPORTS[kind as RoleReportKind]
    : null;
}

export function roleReportByReportId(reportId: string): RoleReportDefinition | null {
  return Object.values(ROLE_REPORTS).find((d) => d.reportId === reportId) ?? null;
}
