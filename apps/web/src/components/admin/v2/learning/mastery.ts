/** Counts are always supplied by the daily rollup. Never sum dates or school rows. */
export type Outcome =
  "permission_limited" | "not_configured" | "unavailable" | "empty";
export type Cell = number | "suppressed" | "unavailable";
export type MasteryRow = {
  label: string | null;
  independent: Cell;
  supported: Cell;
};
export type MasteryResult =
  | { state: Outcome }
  | {
      state: "ready";
      generatedAt: string;
      partial: boolean;
      delayed: boolean;
      rows: MasteryRow[];
    };

type RecordValue = Record<string, unknown>;
const isObject = (x: unknown): x is RecordValue =>
  !!x && typeof x === "object" && !Array.isArray(x);
const count = (n: unknown): n is number =>
  typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
const unavailable = { state: "unavailable" } as const;
const denied = { state: "permission_limited" } as const;

function labels(directory: unknown): Map<string, string> {
  const names = new Map<string, string>();
  if (isObject(directory) && Array.isArray(directory.schools)) {
    for (const s of directory.schools) {
      if (
        isObject(s) &&
        typeof s.id === "string" &&
        typeof s.name === "string" &&
        s.name.trim()
      ) {
        names.set(s.id, s.name.trim());
      }
    }
  }
  return names;
}

function cell(
  row: RecordValue,
  key: "independentMastery" | "supportedMastery",
  threshold: number,
): Cell {
  if (
    !Array.isArray(row.suppressedCells) ||
    !row.suppressedCells.every((x) => typeof x === "string")
  )
    return "unavailable";
  if (row.suppressedCells.includes(key)) return "suppressed";
  if (!count(row.learnersTotal)) return "unavailable";
  if (row.learnersTotal < threshold) return "suppressed";
  const n = row[key];
  return count(n) && n <= row.learnersTotal ? n : "unavailable";
}

/**
 * The owner endpoint orders newest first and may cap the window at days × 64.
 * Use only its latest all-subject snapshot. A failed directory must never
 * turn a school identifier into a display name. Only the returned district
 * row can stand on its own when those labels cannot be read.
 */
export function projectMastery(
  scope: { tenantId: string; schoolId: string | null },
  body: unknown,
  directory?: unknown,
): MasteryResult {
  if (!isObject(body) || !Array.isArray(body.rows)) return unavailable;
  if (body.tenantId !== scope.tenantId) return denied;
  if (!count(body.smallCellThreshold) || body.smallCellThreshold < 1)
    return unavailable;
  if (!body.rows.length)
    return body.generatedAt === null && body.freshness === "unavailable"
      ? { state: "empty" }
      : unavailable;
  if (
    typeof body.generatedAt !== "string" ||
    !Number.isFinite(Date.parse(body.generatedAt)) ||
    (body.freshness !== "fresh" && body.freshness !== "delayed")
  )
    return unavailable;

  const names = labels(directory);
  const rows: MasteryRow[] = [];
  const seen = new Set<string | null>();
  let day: string | undefined;
  let delayed = body.freshness === "delayed";
  let partial = false;
  for (const r of body.rows) {
    if (!isObject(r)) return unavailable;
    if (
      r.tenantId !== scope.tenantId ||
      (scope.schoolId !== null && r.schoolId !== scope.schoolId)
    )
      return denied;
    if (typeof r.day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(r.day))
      return unavailable;
    day ??= r.day;
    if (r.day > day) return unavailable;
    if (r.day !== day || r.subjectKey !== "all") continue;
    if (r.schoolId !== null && (typeof r.schoolId !== "string" || !r.schoolId))
      return unavailable;
    if (seen.has(r.schoolId)) return unavailable;
    seen.add(r.schoolId);
    const label =
      scope.schoolId || r.schoolId === null ? null : names.get(r.schoolId);
    if (
      label === undefined ||
      r.generatedAt !== body.generatedAt ||
      (r.freshness !== "fresh" && r.freshness !== "delayed") ||
      (Array.isArray(r.incompleteSources) && r.incompleteSources.length > 0)
    ) {
      partial = true;
      continue;
    }
    if (r.freshness === "delayed") delayed = true;
    const independent = cell(r, "independentMastery", body.smallCellThreshold);
    const supported = cell(r, "supportedMastery", body.smallCellThreshold);
    if (independent === "unavailable" || supported === "unavailable")
      partial = true;
    rows.push({ label, independent, supported });
  }
  if (!rows.length) return unavailable;
  if (
    scope.schoolId === null &&
    (!seen.has(null) || [...names.keys()].some((id) => !seen.has(id)))
  )
    partial = true;
  return {
    state: "ready",
    generatedAt: body.generatedAt,
    partial,
    delayed,
    rows,
  };
}
