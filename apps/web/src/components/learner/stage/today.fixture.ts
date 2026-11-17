import { TodayTasksVMSchema } from "@aivo/tutor-surface-protocol";

export const TODAY_FIXTURE_IDS = ["today-nova-exact", "today-spark-assignment-v4", "today-empty", "today-unavailable"] as const;
export const todayFixture = TodayTasksVMSchema.parse({
  schemaVersion: 1, source: "plan", planId: "plan-today-fixture", civilDay: "2026-11-16",
  civilDayEndsAt: "2026-11-17T00:00:00Z", timeZone: "UTC", asOf: "2026-11-16T12:00:00Z", availability: "live",
  primary: { id: "resume-nova", title: "Continue with Nova", state: "in-progress", target: { kind: "resume", tutorId: "nova", sessionId: "session-nova-exact" } },
  additional: [{ id: "assignment-1", title: "Our class lesson", state: "ready", target: { kind: "assignment", tutorId: "spark", assignmentId: "assignment-1", assignmentVersion: 4 } }],
});
