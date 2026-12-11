import type { KpiView } from "./types";

/**
 * Pass through the two service counts without subtracting from a total or
 * counting rows in a bounded preview. Call only on already readable inputs.
 */
export function reviewWindows(
  overdue: number | null | undefined,
  due30: number | null | undefined,
  reviewMethod: NonNullable<KpiView["reviewWindows"]>["reviewMethod"],
): Pick<KpiView, "reviewWindows"> {
  if (
    overdue == null || !Number.isSafeInteger(overdue) || overdue < 0 ||
    due30 == null || !Number.isSafeInteger(due30) || due30 < 0
  ) return {};
  return { reviewWindows: { overdue, due30, reviewMethod } };
}
