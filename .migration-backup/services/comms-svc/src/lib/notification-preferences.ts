import { validTimeZone } from "@aivo/aivo-intelligence-contracts";
/** Preserve existing category extensions while rejecting malformed saved choices. */
export function validNotificationPreferences(input: unknown): boolean {
  if (!input || typeof input !== "object" || Array.isArray(input)) return false;
  const prefs = input as Record<string, any>;
  for (const key of ["push", "email", "sms"]) {
    const value = prefs[key];
    if (value === undefined) continue;
    if (!value || typeof value !== "object" || Array.isArray(value))
      return false;
    for (const field of [
      "enabled",
      "sessionReminders",
      "progressUpdates",
      "marketing",
    ])
      if (value[field] !== undefined && typeof value[field] !== "boolean")
        return false;
    for (const field of ["maxPerDay", "minIntervalMinutes"])
      if (
        value[field] !== undefined &&
        (!Number.isInteger(value[field]) ||
          value[field] < 1 ||
          value[field] > 1440)
      )
        return false;
  }
  const quiet = prefs.quietHours;
  if (quiet !== undefined) {
    if (
      !quiet ||
      typeof quiet !== "object" ||
      typeof quiet.enabled !== "boolean"
    )
      return false;
    if (
      quiet.enabled &&
      ![quiet.start, quiet.end].every(
        (v) => typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v),
      )
    )
      return false;
    if (quiet.timezone !== undefined && !validTimeZone(quiet.timezone))
      return false;
  }
  for (const [key, category] of Object.entries(prefs)) {
    if (
      ["push", "email", "sms", "quietHours"].includes(key) ||
      !category ||
      typeof category !== "object"
    )
      continue;
    for (const channel of ["push", "email", "sms"])
      if (
        (category as any)[channel] !== undefined &&
        typeof (category as any)[channel] !== "boolean"
      )
        return false;
  }
  return true;
}
