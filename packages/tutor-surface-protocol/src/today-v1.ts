import { z } from "zod";
import { deriveUuidV5 } from "./learner-recognition-v1.js";

export const TodayIdSchema = z.string().min(1).max(200).regex(/^[A-Za-z0-9][A-Za-z0-9._:-]*$/);
const tutorId = z.string().min(1).max(64).regex(/^[a-z][a-z0-9-]*$/);
const subjectKey = z.string().min(1).max(64).regex(/^[a-z][a-z0-9_-]*$/);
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

const civilDayField = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((day) => {
  const parsed = new Date(`${day}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === day;
}).nullable();

const timeZoneField = z.string().min(1).max(100).refine((zone) => {
  try { new Intl.DateTimeFormat("en", { timeZone: zone }); return true; } catch { return false; }
}).nullable();

export const TodayTasksVMSchema = target({
  schemaVersion: z.literal(1),
  source: z.enum(["plan", "mission"]),
  planId: TodayIdSchema.nullable(),
  civilDay: civilDayField,
  civilDayEndsAt: timestamp.nullable(),
  timeZone: timeZoneField,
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

/**
 * Today v2 — Backward-compatible versioned successor supporting G1–G9:
 * - G1: Discovery readiness & launch gating (`learner_ready`, `paused_resumable`, `awaiting_adult`, `awaiting_server`, `complete`, `deferred_entry_level`)
 * - G2: Immutable `occurrenceId`, `dayStatus` (`day_complete` vs `rest_day` vs `unavailable`), `totals` (`required` / `selected` / `optional`), session/completion bindings
 * - G6: Resolved `access` modes, read-aloud construct rules, relaxable pacing & learner-safe presentation preferences
 * - G8: `offline` package/grant standing & platform-scoped supported actions
 * - G9: Optional post-completion `enrichmentOffer` with saved position separate from mastery and daily requirements
 */
export const TODAY_ID_NAMESPACE = "8a21e70d-9d4e-5c11-8f34-1c6b0e91a204";

function assertDurablePart(label: string, value: string): string {
  const trimmed = value.trim();
  if (!trimmed || trimmed.includes("|")) {
    throw new Error(`Invalid ${label} for durable Today identity derivation`);
  }
  return trimmed;
}

export function deriveTaskOccurrenceId(input: {
  tenantId: string;
  learnerId: string;
  planId: string;
  slotKey: string;
  targetKey: string;
  versionKey?: string;
}): string {
  const parts = [
    "today-occurrence:v2",
    assertDurablePart("tenantId", input.tenantId),
    assertDurablePart("learnerId", input.learnerId),
    assertDurablePart("planId", input.planId),
    assertDurablePart("slotKey", input.slotKey),
    assertDurablePart("targetKey", input.targetKey),
    assertDurablePart("versionKey", input.versionKey ?? "v1"),
  ];
  return deriveUuidV5(parts.join("|"), TODAY_ID_NAMESPACE);
}

export function deriveTaskActivationCommandId(input: {
  tenantId: string;
  learnerId: string;
  occurrenceId: string;
  attemptOrdinal?: number;
}): string {
  const ordinal = input.attemptOrdinal ?? 1;
  if (!Number.isInteger(ordinal) || ordinal < 1) {
    throw new Error("attemptOrdinal must be a positive integer");
  }
  const parts = [
    "today-activation:v2",
    assertDurablePart("tenantId", input.tenantId),
    assertDurablePart("learnerId", input.learnerId),
    assertDurablePart("occurrenceId", input.occurrenceId),
    String(ordinal),
  ];
  return deriveUuidV5(parts.join("|"), TODAY_ID_NAMESPACE);
}

export function deriveRetentionReplayOpId(input: {
  tenantId: string;
  learnerId: string;
  checkId: string;
  attempt: number;
  choiceId: string;
}): string {
  if (!Number.isInteger(input.attempt) || input.attempt < 1) {
    throw new Error("attempt must be a positive integer");
  }
  const parts = [
    "retention-respond:v2",
    assertDurablePart("tenantId", input.tenantId),
    assertDurablePart("learnerId", input.learnerId),
    assertDurablePart("checkId", input.checkId),
    String(input.attempt),
    assertDurablePart("choiceId", input.choiceId),
  ];
  return deriveUuidV5(parts.join("|"), TODAY_ID_NAMESPACE);
}

export const TodayResponseModeSchema = z.enum(["tap", "type", "pen", "voice", "aac", "switch", "partner", "look"]);
export type TodayResponseMode = z.infer<typeof TodayResponseModeSchema>;

export const TodayDiscoveryStatusSchema = z.enum([
  "not_required",
  "learner_ready",
  "paused_resumable",
  "awaiting_adult",
  "awaiting_server",
  "complete",
  "deferred_entry_level",
]);
export type TodayDiscoveryStatus = z.infer<typeof TodayDiscoveryStatusSchema>;

export const TodayDiscoveryProjectionSchema = target({
  status: TodayDiscoveryStatusSchema,
  sessionId: TodayIdSchema.nullable(),
  resumable: z.boolean(),
  launchAllowed: z.boolean(),
  recoveryAction: z.enum(["none", "ask_adult", "retry_finalization", "refresh_plan"]),
  evaluatedAt: timestamp,
});
export type TodayDiscoveryProjection = Readonly<z.infer<typeof TodayDiscoveryProjectionSchema>>;

export const TodayTaskAccessSchema = target({
  supportedModes: z.array(TodayResponseModeSchema).min(1).max(8),
  preferredMode: TodayResponseModeSchema,
  readAloud: z.enum(["enabled", "available", "construct_restricted", "off"]),
  audioOff: z.boolean(),
  relaxablePacing: z.boolean(),
  reducedMotion: z.boolean(),
  constructEffect: z.enum(["preserves_construct", "practice_or_assisted"]),
  source: z.enum(["learner_preference", "adult_floor", "governing_profile", "default"]),
  preferenceVersion: z.number().int().nonnegative(),
});
export type TodayTaskAccess = Readonly<z.infer<typeof TodayTaskAccessSchema>>;

export const TodayOfflineActionSchema = z.enum([
  "download_package",
  "verify_assets",
  "open_offline_session",
  "queue_transient_reconnect",
  "contact_server",
  "reconcile_ops",
  "reconcile_preserved_work",
  "renew_download",
  "remove_download",
]);
export type TodayOfflineAction = z.infer<typeof TodayOfflineActionSchema>;

export const TodayTaskOfflineSchema = target({
  state: z.enum([
    "ineligible",
    "eligible",
    "grant_issued",
    "ready_offline",
    "pending_validation",
    "saved_not_scored",
    "validated",
  ]),
  packageId: TodayIdSchema.optional(),
  contentVersion: TodayIdSchema.optional(),
  grantId: TodayIdSchema.optional(),
  platformSupport: z.enum(["supported", "limited", "unsupported"]),
  supportedActions: z.array(TodayOfflineActionSchema).max(12),
});
export type TodayTaskOffline = Readonly<z.infer<typeof TodayTaskOfflineSchema>>;

export const TodayTargetV2Schema = z.discriminatedUnion("kind", [
  target({ kind: z.literal("resume"), tutorId, sessionId: TodayIdSchema }),
  target({ kind: z.literal("lesson"), tutorId, lessonId: TodayIdSchema.optional(), objectiveId: TodayIdSchema.optional() }),
  target({ kind: z.literal("assignment"), tutorId, assignmentId: TodayIdSchema, assignmentVersion: z.number().int().positive() }),
  target({ kind: z.literal("homework"), assignmentId: TodayIdSchema.optional() }),
  target({ kind: z.literal("holiday"), tutorId, holidayItemId: TodayIdSchema }),
  target({ kind: z.literal("targeted"), tutorId, graphSkillId: TodayIdSchema }),
  target({ kind: z.literal("classwork"), itemId: TodayIdSchema }),
  target({ kind: z.literal("review"), checkId: TodayIdSchema }),
  target({ kind: z.literal("choice"), optionSetId: TodayIdSchema }),
  target({
    kind: z.literal("discovery"),
    sessionId: TodayIdSchema.optional(),
    action: z.enum(["start", "resume", "hold"]).optional(),
  }),
  target({
    kind: z.literal("enrichment"),
    offerId: TodayIdSchema,
    activityKind: z.enum(["skill_practice", "reading_chapter", "project"]),
    subjectKey,
    contentId: TodayIdSchema,
    tutorId: tutorId.optional(),
  }),
  target({ kind: z.literal("browse") }),
  target({ kind: z.literal("calm") }),
]);
export type TodayTargetV2 = Readonly<z.infer<typeof TodayTargetV2Schema>>;

export const TodayTaskCategorySchema = z.enum(["required", "selected", "optional", "reset", "enrichment"]);
export type TodayTaskCategory = z.infer<typeof TodayTaskCategorySchema>;

export const TodayTaskV2Schema = target({
  id: TodayIdSchema,
  occurrenceId: TodayIdSchema,
  title: z.string().trim().min(1).max(500),
  target: TodayTargetV2Schema,
  category: TodayTaskCategorySchema,
  state: z.enum(["ready", "in-progress", "completed", "unavailable", "pending-validation"]),
  evidenceMode: z.enum(["scored", "practice_only", "observation", "participation", "unscored"]).optional(),
  objectiveId: TodayIdSchema.optional(),
  graphSkillId: TodayIdSchema.optional(),
  contentVersion: TodayIdSchema.optional(),
  sessionId: TodayIdSchema.optional(),
  completionId: z.string().uuid().optional(),
  durationMinutes: z.number().finite().positive().max(1440).optional(),
  dueAt: timestamp.optional(),
  access: TodayTaskAccessSchema.optional(),
  offline: TodayTaskOfflineSchema.optional(),
});
export type TodayTaskV2 = Readonly<Omit<z.infer<typeof TodayTaskV2Schema>, "target"> & { target: TodayTargetV2 }>;

export const TodayCategoryTotalSchema = target({
  total: z.number().int().nonnegative(),
  completed: z.number().int().nonnegative(),
  remainingMinutes: z.number().finite().nonnegative().max(1440),
});
export type TodayCategoryTotal = Readonly<z.infer<typeof TodayCategoryTotalSchema>>;

export const TodayEnrichmentOfferSchema = target({
  offerId: TodayIdSchema,
  kind: z.enum(["skill_practice", "reading_chapter", "project"]),
  title: z.string().trim().min(1).max(300),
  subjectKey,
  tutorId: tutorId.optional(),
  contentId: TodayIdSchema,
  contentVersion: TodayIdSchema,
  narrationAvailable: z.boolean(),
  savedPosition: target({
    unit: z.enum(["chapter", "page", "step", "milestone"]),
    index: z.number().int().nonnegative(),
    updatedAt: timestamp,
  }).nullable(),
  finishAnytime: z.literal(true),
  affectsMastery: z.literal(false),
  affectsDailyRequirement: z.literal(false),
});
export type TodayEnrichmentOffer = Readonly<z.infer<typeof TodayEnrichmentOfferSchema>>;

export const TodayLearnerSafePreferencesSchema = target({
  version: z.number().int().nonnegative(),
  reducedMotion: z.boolean(),
  highContrast: z.boolean(),
  largeText: z.boolean(),
  dyslexiaFriendlyFont: z.boolean(),
  readAloud: z.boolean(),
  audioFirst: z.boolean(),
  captionsAlwaysOn: z.boolean(),
  quietCelebration: z.boolean(),
  extraWaitTime: z.boolean(),
  breakReminders: z.boolean(),
  aacEnabled: z.boolean(),
  preferredResponseMode: TodayResponseModeSchema,
});
export type TodayLearnerSafePreferences = Readonly<z.infer<typeof TodayLearnerSafePreferencesSchema>>;

export const TodayDayStatusSchema = z.enum([
  "active",
  "day_complete",
  "rest_day",
  "awaiting_discovery",
  "unavailable",
]);
export type TodayDayStatus = z.infer<typeof TodayDayStatusSchema>;

export const TodayTasksV2Schema = target({
  schemaVersion: z.literal(2),
  source: z.enum(["plan", "mission"]),
  planId: TodayIdSchema.nullable(),
  civilDay: civilDayField,
  civilDayEndsAt: timestamp.nullable(),
  timeZone: timeZoneField,
  asOf: timestamp,
  availability: z.enum(["live", "partial", "cached", "unavailable"]),
  dayStatus: TodayDayStatusSchema,
  dayCompleteConfirmed: z.boolean(),
  restDayReason: z.enum(["family_rest_day", "travel_or_offline_day", "zero_budget"]).nullable(),
  discovery: TodayDiscoveryProjectionSchema,
  totals: target({
    required: TodayCategoryTotalSchema,
    selected: TodayCategoryTotalSchema,
    optional: TodayCategoryTotalSchema,
  }),
  primary: TodayTaskV2Schema.nullable(),
  additional: z.array(TodayTaskV2Schema).max(200),
  enrichmentOffer: TodayEnrichmentOfferSchema.nullable(),
  learnerPreferences: TodayLearnerSafePreferencesSchema.optional(),
});
export type TodayTasksV2VM = Readonly<Omit<z.infer<typeof TodayTasksV2Schema>, "primary" | "additional"> & {
  primary: TodayTaskV2 | null;
  additional: readonly TodayTaskV2[];
}>;

export const TodayTasksNegotiatedSchema = z.discriminatedUnion("schemaVersion", [
  TodayTasksVMSchema,
  TodayTasksV2Schema,
]);
export type TodayTasksNegotiatedVM = TodayTasksVM | TodayTasksV2VM;

export function projectTodayTargetV2ToV1(targetV2: TodayTargetV2): TodayTarget {
  switch (targetV2.kind) {
    case "discovery":
      return { kind: "discovery" };
    case "lesson":
      return targetV2.lessonId
        ? { kind: "lesson", tutorId: targetV2.tutorId, lessonId: targetV2.lessonId }
        : { kind: "lesson", tutorId: targetV2.tutorId };
    case "enrichment":
      return targetV2.tutorId ? { kind: "lesson", tutorId: targetV2.tutorId } : { kind: "browse" };
    default:
      return targetV2;
  }
}

export function projectTodayTaskV2ToV1(task: TodayTaskV2): TodayTask {
  return TodayTaskSchema.parse({
    id: task.id,
    title: task.title,
    target: projectTodayTargetV2ToV1(task.target),
    state: task.state === "pending-validation" ? "in-progress" : task.state,
    ...(task.durationMinutes !== undefined ? { durationMinutes: task.durationMinutes } : {}),
    ...(task.dueAt !== undefined ? { dueAt: task.dueAt } : {}),
  });
}

export function projectTodayTasksV2ToV1(vm: TodayTasksV2VM): TodayTasksVM {
  const parsed = TodayTasksV2Schema.parse(vm);
  return TodayTasksVMSchema.parse({
    schemaVersion: 1,
    source: parsed.source,
    planId: parsed.planId,
    civilDay: parsed.civilDay,
    civilDayEndsAt: parsed.civilDayEndsAt,
    timeZone: parsed.timeZone,
    asOf: parsed.asOf,
    primary: parsed.primary ? projectTodayTaskV2ToV1(parsed.primary) : null,
    additional: parsed.additional.map(projectTodayTaskV2ToV1),
    availability: parsed.availability,
  });
}

export function parseTodayTasksNegotiated(value: unknown): TodayTasksNegotiatedVM | null {
  const res = TodayTasksNegotiatedSchema.safeParse(value);
  return res.success ? res.data : null;
}

