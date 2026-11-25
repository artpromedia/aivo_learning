/** Browser view of B14–B16. All cells, including drill-downs, are released by reports-svc. */
export type InsightScreen = "DA6" | "SA4" | "DA8";
export type InsightScope = { kind: "district" | "school"; id: string };
export interface InsightFilters {
  school: string;
  grade: string;
  subject: string;
  window: string;
}

export const defaultFilters: InsightFilters = { school: "", grade: "", subject: "", window: "" };
export type FilterOption = { id: string; label: string };
export const metricDefinitions = {
  seats: ["Learner seats", "Assigned learner licenses / purchased finite learner seats at the reported snapshot. School utilization requires a school allocation."],
  schools: ["Participating schools", "Eligible contracted schools with a verified learner work event / eligible contracted schools."],
  learners: ["Active learners", "Distinct eligible learners with a verified learner-origin work event / eligible enrolled learners during the usage period."],
  teachers: ["Teachers publishing work", "Distinct eligible teachers who published an assignment / eligible teaching seats in the usage period."],
  matched: ["Matched / eligible", "Learners with a valid baseline and follow-up on the same scale and evidence channel / eligible learners for this subject."],
  change: ["Mean change", "Mean within-learner follow-up minus baseline, in scale points. Each matched learner contributes once per subject."],
  spread: ["Spread (SD)", "Sample standard deviation of the within-learner changes in scale points."],
  mastery: ["Meets mastery", "Learners meeting the subject criterion at follow-up / matched learners on the approved scale."],
  minutes: ["Recorded interactive time", "Sum of deduplicated foreground intervals associated with recorded learner work in the usage period, in minutes."],
  lessons: ["Completed lessons", "Distinct server-confirmed lesson completion receipts in the usage period. Repeat submissions count once."],
  homework: ["Homework with verified work", "Eligible ended sessions with a learner step and independently verified work before disclosure / ended sessions with an interpretable evidence ledger. Sessions with an answer reveal are excluded."],
  homeworkCoverage: ["Homework evidence coverage", "Ended homework sessions with interpretable evidence / eligible ended homework sessions."],
} as const;
export type MetricId = keyof typeof metricDefinitions;
export type Dimension = "summary" | "week" | "school" | "grade" | "subject";
export type Cell = { status: "measured"; value: number; denominator?: number; unit?: string } |
  { status: "suppressed" | "unavailable" | "incomparable" };
export type InsightRow = Cell & {
  metricId: MetricId;
  dimension: Dimension;
  groupId: string;
  groupLabel: string;
};
export interface InsightSnapshot {
  snapshotId: string;
  definitionVersion: string;
  dataAsOf: string;
  scope: InsightScope & { label: string };
  filters: InsightFilters;
  options: Record<keyof InsightFilters, FilterOption[]>;
  period: { usage: string; comparison: string; timezone: string };
  boardExportAllowed: boolean;
  status: "ready" | "empty" | "partial" | "suppressed";
  rows: InsightRow[];
}
export type ExportFormat = "pdf" | "csv";
export interface BoardJob {
  id: string;
  snapshotId: string;
  format: ExportFormat;
  status: "queued" | "generating" | "ready" | "failed" | "expired" | "withdrawn";
}
export interface InsightsAdapter {
  read(scope: InsightScope, filters: InsightFilters, frozenId: string | null, signal: AbortSignal, audience?: "staff" | "board"): Promise<InsightSnapshot>;
  startExport(scope: InsightScope, snapshot: InsightSnapshot, format: ExportFormat, key: string, signal: AbortSignal): Promise<BoardJob>;
  pollExport(scope: InsightScope, job: BoardJob, signal: AbortSignal): Promise<BoardJob>;
  download(scope: InsightScope, job: BoardJob, signal: AbortSignal): Promise<void>;
}
export class InsightsFault extends Error {
  constructor(public readonly kind: "unavailable" | "permission" | "expired" | "invalid" | "failure") {
    super(kind);
  }
}
/** Typed integration stub until the protected B14–B16 board contract is deployed.
 * Older tenant-grain reports and functioning-level cohorts cannot substitute for this data.
 */
export const pendingInsights: InsightsAdapter = {
  async read() { throw new InsightsFault("unavailable"); },
  async startExport() { throw new InsightsFault("unavailable"); },
  async pollExport() { throw new InsightsFault("unavailable"); },
  async download() { throw new InsightsFault("unavailable"); },
};

const dimensions: readonly Dimension[] = ["summary", "week", "school", "grade", "subject"];
const isText = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;
const record = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const invalid = (): never => { throw new InsightsFault("invalid"); };
function parseOptions(v: unknown): FilterOption[] {
  if (!Array.isArray(v)) return invalid();
  const seen = new Set<string>();
  return v.map(item => {
    if (!record(item) || !isText(item.id) || !isText(item.label) || seen.has(item.id)) return invalid();
    seen.add(item.id);
    return { id: item.id, label: item.label };
  });
}
export function parseSnapshot(input: unknown, scope: InsightScope, requested: InsightFilters, frozenId: string | null): InsightSnapshot {
  if (!record(input) || input.contract !== "district-insights.v1" || !record(input.scope) || input.scope.kind !== scope.kind ||
      input.scope.id !== scope.id || !isText(input.scope.label) || !isText(input.snapshotId) ||
      (frozenId !== null && frozenId !== input.snapshotId) || !isText(input.dataAsOf) ||
      !Number.isFinite(Date.parse(input.dataAsOf)) || !isText(input.definitionVersion) ||
      !record(input.options) || !record(input.filters) || !record(input.period) || !Array.isArray(input.rows)) return invalid();
  const { status, options, period, filters } = input;
  if (status !== "ready" && status !== "empty" && status !== "partial" && status !== "suppressed") return invalid();
  if (!isText(period.usage) || !isText(period.comparison) || !isText(period.timezone)) return invalid();
  // A frozen board report carries the server's original filter set. A new query must echo its filters.
  const parsedFilters = { ...defaultFilters };
  for (const key of Object.keys(defaultFilters) as (keyof InsightFilters)[]) {
    if (typeof filters[key] !== "string" || (!frozenId && filters[key] !== requested[key])) return invalid();
    parsedFilters[key] = filters[key] as string;
  }
  if (scope.kind === "school" && parsedFilters.school && parsedFilters.school !== scope.id) return invalid();
  const parsedOptions = { school: scope.kind === "school" ? [] : parseOptions(options.school),
    grade: parseOptions(options.grade), subject: parseOptions(options.subject), window: parseOptions(options.window) };
  const seen = new Set<string>();
  const rows: InsightRow[] = (status === "suppressed" || status === "empty" ? [] : input.rows).map((row: unknown) => {
    if (!record(row) || !isText(row.metricId) || !Object.prototype.hasOwnProperty.call(metricDefinitions, row.metricId) ||
        !dimensions.includes(row.dimension as Dimension) || typeof row.groupId !== "string" ||
        typeof row.groupLabel !== "string") return invalid();
    if (scope.kind === "school" && row.dimension === "school" && row.groupId !== scope.id) return invalid();
    const id = JSON.stringify([row.dimension, row.groupId, row.metricId]);
    if (seen.has(id)) return invalid();
    seen.add(id);
    const base = { metricId: row.metricId as MetricId, dimension: row.dimension as Dimension, groupId: row.groupId, groupLabel: row.groupLabel };
    if (row.status === "suppressed" || row.status === "unavailable" || row.status === "incomparable") {
      return { ...base, status: row.status }; // No withheld count, tooltip, sort key or denominator may enter the view.
    }
    if (row.status !== "measured" || typeof row.value !== "number" || !Number.isFinite(row.value) ||
        (row.denominator != null && (typeof row.denominator !== "number" || !Number.isFinite(row.denominator) || row.denominator < 0))) return invalid();
    return { ...base, status: "measured", value: row.value, denominator: typeof row.denominator === "number" ? row.denominator : undefined,
      unit: typeof row.unit === "string" ? row.unit : undefined };
  });
  return { snapshotId: input.snapshotId, scope: { ...scope, label: input.scope.label }, status,
    definitionVersion: input.definitionVersion, dataAsOf: input.dataAsOf, filters: parsedFilters, options: parsedOptions,
    boardExportAllowed: scope.kind === "district" && input.boardExportAllowed === true && (status === "ready" || status === "partial"),
    period: { usage: period.usage, comparison: period.comparison, timezone: period.timezone }, rows };
}
export function readJob(input: unknown, snapshotId: string, format: ExportFormat, expectedId?: string): BoardJob {
  if (!record(input) || !isText(input.id) || (expectedId && input.id !== expectedId) || input.snapshotId !== snapshotId ||
      input.format !== format || !["queued","generating","ready","failed","expired","withdrawn"].includes(String(input.status))) return invalid();
  return { id: input.id, status: input.status as BoardJob["status"], snapshotId, format };
}
function faultFromStatus(status: number): InsightsFault {
  if (status === 401 || status === 403) return new InsightsFault("permission");
  if (status === 410) return new InsightsFault("expired");
  if (status === 400) return new InsightsFault("invalid");
  return new InsightsFault("unavailable");
}
/** Same-origin web routes resolve the verified tenant/campus for B14–B16 reads and board exports. */
export const browserInsights: InsightsAdapter = {
  async read(scope, filters, frozenId, signal, audience = "staff") {
    const query = new URLSearchParams({ view: scope.kind, audience });
    if (scope.kind === "school") query.set("campus", scope.id);
    if (frozenId) query.set("snapshotId", frozenId);
    else for (const key of Object.keys(defaultFilters) as (keyof InsightFilters)[]) {
      if (filters[key]) query.set(key, filters[key]);
    }
    const response = await fetch("/api/district-launch/insights?" + query.toString(), {
      signal, cache: "no-store", credentials: "same-origin", redirect: "error", headers: { Accept: "application/json" },
    });
    if (!response.ok) throw faultFromStatus(response.status);
    return parseSnapshot(await response.json(), scope, filters, frozenId);
  },
  async startExport(scope, snapshot, format, key, signal) {
    if (scope.kind !== "district" || !snapshot.boardExportAllowed) throw new InsightsFault("permission");
    const response = await fetch("/api/district-launch/board-exports", {
      method: "POST",
      signal,
      cache: "no-store",
      credentials: "same-origin",
      redirect: "error",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "Idempotency-Key": key,
      },
      body: JSON.stringify({ snapshotId: snapshot.snapshotId, format }),
    });
    if (!response.ok) throw faultFromStatus(response.status);
    return readJob(await response.json(), snapshot.snapshotId, format);
  },
  async pollExport(scope, job, signal) {
    if (scope.kind !== "district") throw new InsightsFault("permission");
    const query = new URLSearchParams({ jobId: job.id });
    const response = await fetch("/api/district-launch/board-exports?" + query.toString(), {
      signal,
      cache: "no-store",
      credentials: "same-origin",
      redirect: "error",
      headers: { Accept: "application/json" },
    });
    if (!response.ok) throw faultFromStatus(response.status);
    return readJob(await response.json(), job.snapshotId, job.format, job.id);
  },
  async download(scope, job, signal) {
    if (scope.kind !== "district") throw new InsightsFault("permission");
    const query = new URLSearchParams({ jobId: job.id, download: "1" });
    const response = await fetch("/api/district-launch/board-exports?" + query.toString(), {
      signal,
      cache: "no-store",
      credentials: "same-origin",
      redirect: "error",
    });
    if (!response.ok) throw faultFromStatus(response.status);
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    try {
      const link = document.createElement("a");
      link.href = url;
      link.download = `aivo-board-report-${job.snapshotId.slice(0, 8)}.${job.format}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
    } finally {
      URL.revokeObjectURL(url);
    }
  },
};
