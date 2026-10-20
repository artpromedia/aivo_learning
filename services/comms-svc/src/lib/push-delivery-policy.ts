import { validNotificationPreferences } from "./notification-preferences.js";
/** N4 policy proposal v1. No producer-supplied urgency can bypass it. */
import {
  validTimeZone,
  civilDayWindow,
} from "@aivo/aivo-intelligence-contracts";
export interface PushPreferences {
  push?: {
    enabled?: boolean;
    sessionReminders?: boolean;
    progressUpdates?: boolean;
    maxPerDay?: number;
    minIntervalMinutes?: number;
  };
  quietHours?: {
    enabled?: boolean;
    start?: string;
    end?: string;
    timezone?: string;
  };
  [category: string]: unknown;
}
export function pushDeliveryDecision(input: {
  prefs: PushPreferences;
  category: string;
  now: Date;
  timezone: string | null;
  expiresAt: Date;
  lastAttemptAt?: Date | null;
  todayAttempts: number;
  relevant: boolean;
}) {
  const { prefs, category, now } = input;
  const suppress = (reason: string) => ({
    status: "suppressed" as const,
    reason,
    nextAttemptAt: null,
  });
  if (!validNotificationPreferences(prefs)) return suppress("preferences_invalid");
  if (input.expiresAt <= now) return suppress("expired");
  if (!input.relevant) return suppress("no_longer_relevant");
  if (prefs.push?.enabled === false) return suppress("push_disabled");
  if (prefs[category] === false) return suppress("category_disabled");
  const perCategory = prefs[category] as { push?: boolean } | undefined;
  if (perCategory?.push === false) return suppress("category_disabled");
  if (
    /remind|session|practice|review|assignment|curriculum|learning/.test(
      category,
    ) &&
    prefs.push?.sessionReminders === false
  )
    return suppress("session_reminders_disabled");
  if (
    /progress|report|assessment|brain/.test(category) &&
    prefs.push?.progressUpdates === false
  )
    return suppress("progress_updates_disabled");
  if (
    !/remind|session|practice|review|assignment|curriculum|learning|progress|report|assessment|brain/.test(
      category,
    ) &&
    (prefs.push?.sessionReminders === false ||
      prefs.push?.progressUpdates === false)
  )
    return suppress("unclassified_category_disabled");
  const tz = validTimeZone(prefs.quietHours?.timezone)
    ? prefs.quietHours.timezone
    : validTimeZone(input.timezone)
      ? input.timezone
      : null;
  if (!tz) return suppress("timezone_unavailable");
  const defer = (reason: string, until: Date) =>
    until < input.expiresAt
      ? { status: "deferred" as const, reason, nextAttemptAt: until }
      : suppress("expires_before_permitted_time");
  // Proposed bounded defaults are explicit and may be made stricter in saved preferences.
  const maxPerDay = Math.max(
    1,
    Math.min(
      12,
      Number.isInteger(prefs.push?.maxPerDay) ? prefs.push!.maxPerDay! : 12,
    ),
  );
  if (input.todayAttempts >= maxPerDay)
    return defer("daily_frequency_cap", civilDayWindow(now, tz).end);
  const interval =
    Math.max(
      15,
      Math.min(
        1440,
        Number.isInteger(prefs.push?.minIntervalMinutes)
          ? prefs.push!.minIntervalMinutes!
          : 15,
      ),
    ) * 60_000;
  if (
    input.lastAttemptAt &&
    now.getTime() - input.lastAttemptAt.getTime() < interval
  )
    return defer(
      "recipient_cooldown",
      new Date(input.lastAttemptAt.getTime() + interval),
    );
  if (prefs.quietHours?.enabled) {
    const parse = (s: string | undefined) =>
      /^([01]\d|2[0-3]):[0-5]\d$/.test(s ?? "")
        ? Number(s!.slice(0, 2)) * 60 + Number(s!.slice(3))
        : null;
    const start = parse(prefs.quietHours.start);
    const end = parse(prefs.quietHours.end);
    if (start === null || end === null) return suppress("quiet_window_invalid");
    const inQuiet = (date: Date) => {
      const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: tz,
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      }).formatToParts(date);
      const minutes =
        Number(parts.find((p) => p.type === "hour")!.value) * 60 +
        Number(parts.find((p) => p.type === "minute")!.value);
      return (
        start === end ||
        (start < end
          ? minutes >= start && minutes < end
          : minutes >= start || minutes < end)
      );
    };
    if (inQuiet(now)) {
      // Search UTC instants using local civil time; handles repeated/missing DST hours.
      for (let n = 1; n <= 48 * 60; n++) {
        const next = new Date(
          Math.floor(now.getTime() / 60_000) * 60_000 + n * 60_000,
        );
        if (!inQuiet(next)) return defer("quiet_hours", next);
      }
      return suppress("quiet_window_all_day");
    }
  }
  return {
    status: "eligible" as const,
    reason: "permitted",
    nextAttemptAt: null,
  };
}
