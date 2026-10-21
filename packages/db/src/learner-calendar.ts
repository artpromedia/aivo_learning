import { eq } from "drizzle-orm";
import { learners, users, holidayLearningPreferences } from "./schema/index.js";
import { validTimeZone } from "@aivo/aivo-intelligence-contracts";

/** Calendar choices are read from saved family/user records, never a client header. */
export async function resolveLearnerCalendar(db: any, learnerId: string) {
  const [learner] = await db
    .select({ userId: learners.userId })
    .from(learners)
    .where(eq(learners.id, learnerId));
  const [preferences] = await db
    .select()
    .from(holidayLearningPreferences)
    .where(eq(holidayLearningPreferences.learnerId, learnerId));
  const [user] = learner?.userId
    ? await db
        .select({ timezone: users.timezone })
        .from(users)
        .where(eq(users.id, learner.userId))
    : [];
  const timezone = validTimeZone(preferences?.timezone)
    ? preferences.timezone
    : validTimeZone(user?.timezone)
      ? user.timezone
      : "UTC";
  return {
    timezone,
    timezoneSource: validTimeZone(preferences?.timezone)
      ? "family_calendar"
      : validTimeZone(user?.timezone)
        ? "user_preference"
        : "unavailable",
    availableMinutes:
      Number.isInteger(preferences?.maxMinutesPerDay) &&
      preferences.maxMinutesPerDay >= 0 &&
      preferences.maxMinutesPerDay <= 1440
        ? (preferences.maxMinutesPerDay as number)
        : null,
    restDays: Array.isArray(preferences?.restDays)
      ? (preferences.restDays as string[])
      : [],
    offlineDays: Array.isArray(preferences?.travelOrOfflineDays)
      ? (preferences.travelOrOfflineDays as string[])
      : [],
  };
}
