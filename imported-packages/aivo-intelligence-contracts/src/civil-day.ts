/** Shared civil-day math extracted from engagement's Intl policy. Instants remain UTC. */
export function validTimeZone(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: value }).format();
    return true;
  } catch {
    return false;
  }
}
export function dayKeyInTimezone(date: Date, timeZone: string): string {
  if (!validTimeZone(timeZone) || !Number.isFinite(date.getTime()))
    throw new Error("invalid_civil_day_context");
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  return ["year", "month", "day"]
    .map((key) => parts.find((p) => p.type === key)!.value)
    .join("-");
}
/** Search real instants instead of assuming a 24-hour day (DST and midnight transitions). */
export function civilDayWindow(
  now: Date,
  timeZone: string,
): { day: string; start: Date; end: Date } {
  const day = dayKeyInTimezone(now, timeZone);
  const boundary = (
    low: number,
    high: number,
    before: (key: string) => boolean,
  ) => {
    while (high - low > 1) {
      const mid = Math.floor((low + high) / 2);
      if (before(dayKeyInTimezone(new Date(mid), timeZone))) low = mid;
      else high = mid;
    }
    return new Date(high);
  };
  const t = now.getTime();
  return {
    day,
    start: boundary(t - 36 * 3_600_000, t, (key) => key < day),
    end: boundary(t, t + 36 * 3_600_000, (key) => key <= day),
  };
}

export interface DayWorkItem {
  id: string;
  minutes: number | null;
  required: boolean;
  priority: number;
}
export interface DayWorkloadInput {
  availableMinutes: number | null;
  completedMinutes: number;
  completedDurationUnknown?: boolean;
  restDay?: boolean;
  offlineDay?: boolean;
  items: readonly DayWorkItem[];
}
export function allocateDayWorkload(input: DayWorkloadInput) {
  if (
    !(
      input.availableMinutes === null ||
      (Number.isFinite(input.availableMinutes) && input.availableMinutes >= 0)
    ) ||
    !Number.isFinite(input.completedMinutes) ||
    input.completedMinutes < 0
  )
    throw new Error("invalid_day_budget");
  const available =
    input.restDay || input.offlineDay ? 0 : input.availableMinutes;
  const remaining =
    available === null ? null : Math.max(0, available - input.completedMinutes);
  const byId = new Map<string, DayWorkItem>();
  for (const item of input.items) {
    if (!item.id || !Number.isFinite(item.priority))
      throw new Error("invalid_work_identity");
    const normalized = {
      ...item,
      minutes:
        typeof item.minutes === "number" &&
        Number.isFinite(item.minutes) &&
        item.minutes > 0
          ? item.minutes
          : null,
    };
    const prior = byId.get(item.id);
    // Duplicate identities cannot hide an obligation or choose a cheaper estimate.
    byId.set(
      item.id,
      prior
        ? {
            ...prior,
            required: prior.required || item.required,
            priority: Math.min(prior.priority, item.priority),
            minutes:
              prior.minutes === null || normalized.minutes === null
                ? null
                : Math.max(prior.minutes, normalized.minutes),
          }
        : normalized,
    );
  }
  const unique = [...byId.values()].sort(
    (a, b) =>
      Number(b.required) - Number(a.required) ||
      a.priority - b.priority ||
      a.id.localeCompare(b.id),
  );
  const recommended: string[] = [];
  const deferred: Array<{
    id: string;
    reason:
      | "capacity_unknown"
      | "duration_unknown"
      | "time_budget"
      | "rest_day"
      | "offline_day"
      | "accounting_partial";
  }> = [];
  let used = 0;
  for (const item of unique) {
    const reason = input.restDay
      ? "rest_day"
      : input.offlineDay
        ? "offline_day"
        : input.completedDurationUnknown
          ? "accounting_partial"
          : remaining === null
            ? "capacity_unknown"
            : item.minutes === null ||
                !Number.isFinite(item.minutes) ||
                item.minutes <= 0
              ? "duration_unknown"
              : used + item.minutes > remaining
                ? "time_budget"
                : null;
    if (reason) deferred.push({ id: item.id, reason });
    else {
      recommended.push(item.id);
      used += item.minutes!;
    }
  }
  const required = unique.filter((i) => i.required);
  const requiredKnownMinutes = required.reduce(
    (sum, i) => sum + (i.minutes ?? 0),
    0,
  );
  return {
    version: "day-workload/v1" as const,
    availableMinutes: available,
    completedMinutes: input.completedMinutes,
    remainingMinutes: remaining,
    recommendedIds: recommended,
    recommendedMinutes: used,
    requiredIds: required.map((i) => i.id),
    deferred,
    conflict: required.some((i) => deferred.some((d) => d.id === i.id))
      ? {
          kind: "adult_reprioritization_required" as const,
          requiredKnownMinutes,
          unknownRequiredDurations: required.filter((i) => i.minutes === null)
            .length,
        }
      : null,
  };
}
