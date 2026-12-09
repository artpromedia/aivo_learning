import type { RoleTaskCoverage } from "@aivo/role-tasks";

/** A missing source, page or count leaves the total unknown. Returned rows are still usable. */
export function exactInboxCount(
  tasks: ReadonlyArray<{ taskKind?: string }>,
  coverage: readonly RoleTaskCoverage[] | undefined,
  filter: string,
): number | undefined {
  const rows = filter ? coverage?.filter((row) => row.kind === filter) : coverage;
  if (!rows?.length) return undefined;
  const totals = new Map<string, number>();
  let total = 0;
  for (const { kind, verdict, complete, totalCount } of rows) {
    if (verdict !== "available" || complete !== true || totalCount == null ||
        !Number.isSafeInteger(totalCount) || totalCount < 0 || totals.has(kind)) return undefined;
    totals.set(kind, totalCount);
    total += totalCount;
  }
  // Homes may append tasks from other sources, or retain cards across refreshes.
  // The feed cannot establish a total if its counts do not cover those cards.
  for (const task of tasks) {
    if (!task.taskKind) return undefined;
    const remaining = totals.get(task.taskKind);
    if (remaining === undefined || remaining < 1) return undefined;
    totals.set(task.taskKind, remaining - 1);
  }
  return Number.isSafeInteger(total) ? total : undefined;
}
