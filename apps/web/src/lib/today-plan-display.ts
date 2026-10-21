function localNoon(day: string, timeZone: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!match) return null;

  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const date = Number(dayText);
  const desired = Date.UTC(year, month - 1, date, 12);
  let instant = desired;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(instant));
    const value = (type: string) => Number(parts.find((part) => part.type === type)?.value);
    const displayed = Date.UTC(value("year"), value("month") - 1, value("day"), value("hour"), value("minute"));
    const adjustment = desired - displayed;
    instant += adjustment;
    if (adjustment === 0) break;
  }

  return new Date(instant);
}

export function formatPlanDay(day: string | undefined, timeZone: string | undefined, locale: string): string | null {
  if (!day || !timeZone) return null;
  try {
    const instant = localNoon(day, timeZone);
    return instant
      ? new Intl.DateTimeFormat(locale, {
          timeZone,
          weekday: "long",
          month: "long",
          day: "numeric",
        }).format(instant)
      : null;
  } catch {
    return null;
  }
}

export function formatDueDateTime(
  dueAt: string | null,
  timeZone: string | undefined,
  locale: string,
): string | null {
  if (!dueAt || !timeZone) return null;
  const date = new Date(dueAt);
  if (!Number.isFinite(date.getTime())) return null;
  try {
    return new Intl.DateTimeFormat(locale, {
      timeZone,
      dateStyle: "medium",
      timeStyle: "short",
    }).format(date);
  } catch {
    return null;
  }
}
