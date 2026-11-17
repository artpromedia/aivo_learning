import { z } from "zod";

export const TodayIdSchema = z.string().min(1).max(200).regex(/^[A-Za-z0-9][A-Za-z0-9._:-]*$/);
const tutorId = z.string().min(1).max(64).regex(/^[a-z][a-z0-9-]*$/);
const timestamp = z.string().max(64).datetime({ offset: true });
const target = <T extends z.ZodRawShape>(shape: T) => z.object(shape).strict();

export const TodayMissionSourceSchema = z.object({
  kind: z.enum(["continue", "homeworkFirst", "start", "chooseTutor"]),
  tutorSlug: tutorId.nullable(),
  resumeSessionId: TodayIdSchema.nullable(),
  lessonId: TodayIdSchema.nullable().optional(),
  title: z.string().max(500).nullable(),
  estimatedMinutesRemaining: z.number().finite().min(0).max(1440).nullable(),
  dueAt: timestamp.nullable(),
});

export const TodayTargetSchema = z.discriminatedUnion("kind", [
  target({ kind: z.literal("resume"), tutorId, sessionId: TodayIdSchema }),
  target({ kind: z.literal("lesson"), tutorId, lessonId: TodayIdSchema.optional() }),
  target({ kind: z.literal("assignment"), tutorId, assignmentId: TodayIdSchema, assignmentVersion: z.number().int().positive() }),
  target({ kind: z.literal("homework"), assignmentId: TodayIdSchema.optional() }),
  target({ kind: z.literal("holiday"), tutorId, holidayItemId: TodayIdSchema }),
  target({ kind: z.literal("targeted"), tutorId, graphSkillId: TodayIdSchema }),
  target({ kind: z.literal("classwork"), itemId: TodayIdSchema }),
  target({ kind: z.literal("review"), checkId: TodayIdSchema }),
  target({ kind: z.literal("choice"), optionSetId: TodayIdSchema }),
  target({ kind: z.literal("discovery") }),
  target({ kind: z.literal("browse") }),
  target({ kind: z.literal("calm") }),
]);
export type TodayTarget = Readonly<z.infer<typeof TodayTargetSchema>>;

export const TodayTaskSchema = target({
  id: TodayIdSchema,
  title: z.string().trim().min(1).max(500),
  target: TodayTargetSchema,
  state: z.enum(["ready", "in-progress", "completed", "unavailable"]),
  durationMinutes: z.number().finite().positive().max(1440).optional(),
  dueAt: timestamp.optional(),
});
export type TodayTask = Readonly<Omit<z.infer<typeof TodayTaskSchema>, "target"> & { target: TodayTarget }>;

export const TodayTasksVMSchema = target({
  schemaVersion: z.literal(1),
  source: z.enum(["plan", "mission"]),
  planId: TodayIdSchema.nullable(),
  civilDay: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((day) => {
    const parsed = new Date(`${day}T00:00:00Z`);
    return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === day;
  }).nullable(),
  civilDayEndsAt: timestamp.nullable(),
  timeZone: z.string().min(1).max(100).refine((zone) => {
    try { new Intl.DateTimeFormat("en", { timeZone: zone }); return true; } catch { return false; }
  }).nullable(),
  asOf: timestamp,
  primary: TodayTaskSchema.nullable(),
  additional: z.array(TodayTaskSchema).max(200),
  availability: z.enum(["live", "partial", "cached", "unavailable"]),
});
export type TodayTasksVM = Readonly<Omit<z.infer<typeof TodayTasksVMSchema>, "primary" | "additional"> & {
  primary: TodayTask | null;
  additional: readonly TodayTask[];
}>;

export const TodayEventSchema = z.discriminatedUnion("type", [
  target({ type: z.literal("SOURCE_READY"), requestId: TodayIdSchema, vm: TodayTasksVMSchema }),
  target({ type: z.literal("SOURCE_FAILED"), requestId: TodayIdSchema, reason: z.enum(["unavailable", "timeout", "permission"]) }),
  target({ type: z.literal("TASK_ACTIVATED"), taskId: TodayIdSchema, commandId: TodayIdSchema }),
  target({ type: z.literal("DESTINATION_RESOLVED"), commandId: TodayIdSchema }),
  target({ type: z.literal("ACTIVATION_REJECTED"), commandId: TodayIdSchema, reason: z.enum(["stale", "offline", "unavailable"]) }),
  target({ type: z.literal("ACCOUNT_CHANGED") }),
  target({ type: z.literal("RETRY_REQUESTED") }),
]);
export type TodayEvent =
  | Readonly<{ type: "SOURCE_READY"; requestId: string; vm: TodayTasksVM }>
  | Readonly<{ type: "SOURCE_FAILED"; requestId: string; reason: "unavailable" | "timeout" | "permission" }>
  | Readonly<{ type: "TASK_ACTIVATED"; taskId: string; commandId: string }>
  | Readonly<{ type: "DESTINATION_RESOLVED"; commandId: string }>
  | Readonly<{ type: "ACTIVATION_REJECTED"; commandId: string; reason: "stale" | "offline" | "unavailable" }>
  | Readonly<{ type: "ACCOUNT_CHANGED" }>
  | Readonly<{ type: "RETRY_REQUESTED" }>;
