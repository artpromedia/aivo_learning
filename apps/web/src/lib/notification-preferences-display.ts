function localClockInstant(value: string, timeZone: string): Date {
  const [hour, minute] = value.split(":").map(Number);
  const targetDay = Date.UTC(2026, 0, 15, hour, minute);
  let instant = targetDay;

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
    const part = (type: string) => Number(parts.find((item) => item.type === type)?.value);
    const shown = Date.UTC(
      part("year"),
      part("month") - 1,
      part("day"),
      part("hour"),
      part("minute"),
    );
    const adjustment = targetDay - shown;
    instant += adjustment;
    if (adjustment === 0) break;
  }

  return new Date(instant);
}

export function localTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

export function formatQuietHoursPreview(
  start: string,
  end: string,
  timeZone: string,
  locale: string,
): { start: string; end: string; crossesMidnight: boolean; allDay: boolean } | null {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(start) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(end)) {
    return null;
  }

  try {
    const format = (value: string) =>
      new Intl.DateTimeFormat(locale, {
        timeZone,
        hour: "numeric",
        minute: "2-digit",
      }).format(localClockInstant(value, timeZone));
    const [startHour, startMinute] = start.split(":").map(Number);
    const [endHour, endMinute] = end.split(":").map(Number);
    const startValue = startHour * 60 + startMinute;
    const endValue = endHour * 60 + endMinute;
    return {
      start: format(start),
      end: format(end),
      crossesMidnight: startValue > endValue,
      allDay: startValue === endValue,
    };
  } catch {
    return null;
  }
}
