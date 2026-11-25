import { z } from "zod";
import { RecognitionGrantSchema, deriveUuidV5 } from "./learner-recognition-v1.js";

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

/**
 * today-resume/v1: what saved learner work a Today target resumes.
 *
 * An optional, additive part of the lesson targets (`resume`, `lesson`,
 * `assignment`, `holiday`, `targeted`). Every value is read from the server's
 * own records of the learner's in-progress session at the time Today is
 * composed: the session and its current step, the saved work on that step
 * (learner-work/v1: its revision and when it was saved), the question the
 * server served on that step, and whether instructional help was used on it.
 *
 * `artifactSummary` and `artifactParts` describe the SHAPE of the saved work
 * (part kinds and counts). They never carry learner text, ink, audio, photo
 * content, an artifact reference or anything derived from an answer key, and
 * both are empty (`null` / `[]`) on a whole-learner or private-reflection
 * step and on a step with no saved work.
 *
 * A server that does not hold these records leaves the field off. A client
 * built before the field existed never receives it: the Today endpoint adds
 * it only for a request that asks for it (see the route).
 */
export const TODAY_RESUME_CONTRACT_VERSION = "today-resume/v1" as const;

export const TODAY_RESUME_ARTIFACT_KINDS = [
  "typed_step",
  "edit",
  "placement",
  "selection",
  "ink",
  "voice",
  "photo",
  "workspace",
] as const;
export type TodayResumeArtifactKind = (typeof TODAY_RESUME_ARTIFACT_KINDS)[number];

export const TodayResumeArtifactPartSchema = target({
  kind: z.enum(TODAY_RESUME_ARTIFACT_KINDS),
  /** How many of this kind the saved work holds. */
  count: z.number().int().positive().max(1024),
  /** The step's own total, only where the served step states one (an ordering step's item count). */
  of: z.number().int().positive().max(1024).optional(),
});
export type TodayResumeArtifactPart = Readonly<z.infer<typeof TodayResumeArtifactPartSchema>>;

export const TodayResumeSchema = target({
  contractVersion: z.literal(TODAY_RESUME_CONTRACT_VERSION),
  /** The learner's in-progress lesson session. */
  sessionId: TodayIdSchema,
  /** The step the session is on (the server's cursor). */
  stepId: z.string().min(1).max(200),
  /** The saved revision of the learner's work on that step; 0 = no work saved on it. */
  workRevision: z.number().int().nonnegative().max(1_000_000),
  /** A short accessible description of the saved work's shape; null when there is none to describe. */
  artifactSummary: z.string().trim().min(1).max(240).nullable(),
  /** The same description as kinds and counts, for a client that words it itself. */
  artifactParts: z.array(TodayResumeArtifactPartSchema).max(TODAY_RESUME_ARTIFACT_KINDS.length),
  /** The question the server served on that step, when the step asks one. */
  outstandingQuestion: z.string().trim().min(1).max(2000).optional(),
  /** Whether instructional help (a hint, a model, a cue) was used on that step. */
  helpUsed: z.boolean(),
  /** When the work was saved; with no saved work, when the session position was. */
  savedAt: timestamp,
  /** True for a save the server holds. A server never sends false. */
  confirmed: z.boolean(),
  /**
   * True when what was saved is not what the session serves now: the work was
   * saved against another item version or plan or a step that now reads
   * differently, or the session's content has been withdrawn for correction.
   * The work is shown, never applied silently.
   */
  contentChanged: z.boolean(),
});
export type TodayResume = Readonly<z.infer<typeof TodayResumeSchema>>;

/**
 * Optional parts of a lesson target. `rewards` is the durable recognition
 * grant of the target's completed session, exactly as the confirmed
 * completion projection (`LearnerRecognitionProjection.grant`) holds it. It
 * is absent while that grant is pending, ineligible or unread.
 */
/**
 * today-lesson-studio/v1: the additive marker that opens a Today lesson task
 * in the served Lesson Studio instead of the stage. It carries only the
 * Today task occurrence the studio assignment is authorized under — the id
 * the studio routes take — and nothing of the lesson itself. A server adds
 * it only where a studio assignment exists for that occurrence, and only
 * for a request that asks for it (see the Today route): a client built
 * before the field existed is never sent it.
 */
export const TODAY_LESSON_STUDIO_CONTRACT_VERSION = "today-lesson-studio/v1" as const;

export const TodayLessonStudioSchema = target({
  taskOccurrenceId: TodayIdSchema,
});
export type TodayLessonStudio = Readonly<z.infer<typeof TodayLessonStudioSchema>>;

const lessonTargetExtras = {
  resume: TodayResumeSchema.optional(),
  rewards: RecognitionGrantSchema.optional(),
  lessonStudio: TodayLessonStudioSchema.optional(),
};

/** Target kinds that open a lesson session and may carry `resume` / `rewards`. */
export const TODAY_LESSON_TARGET_KINDS = ["resume", "lesson", "assignment", "holiday", "targeted"] as const;
export type TodayLessonTargetKind = (typeof TODAY_LESSON_TARGET_KINDS)[number];

type TodayLessonExtras = { resume?: z.infer<typeof TodayResumeSchema>; rewards?: z.infer<typeof RecognitionGrantSchema>; lessonStudio?: z.infer<typeof TodayLessonStudioSchema> };
type TodayTaskBindingView = {
  state: string;
  sessionId?: string;
  completionId?: string;
  target: { kind: string; sessionId?: string } & TodayLessonExtras;
};

/**
 * What a task may claim through its target, checked on every parse:
 *   - `resume` describes work still to do: never on a completed or
 *     unavailable task, and always about the task's own session;
 *   - `rewards` belongs to a completion: only on a completed task, and (where
 *     the task carries its `completionId`) only the grant of that completion.
 */
function refineTaskTargetBinding(task: TodayTaskBindingView, ctx: z.RefinementCtx): void {
  const { resume, rewards } = task.target;
  if (resume) {
    if (task.state === "completed" || task.state === "unavailable") {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["target", "resume"], message: "resume is only for a task that can still be worked on" });
    }
    const session = task.target.kind === "resume" ? task.target.sessionId : task.sessionId;
    if (session !== undefined && session !== resume.sessionId) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["target", "resume", "sessionId"], message: "resume must belong to the task's session" });
    }
  }
  if (rewards) {
    if (task.state !== "completed") {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["target", "rewards"], message: "rewards are only for a completed task" });
    }
    if (task.completionId !== undefined && task.completionId !== rewards.completionId) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["target", "rewards", "completionId"], message: "rewards must belong to the task's completion" });
    }
  }
}

export const TodayTargetSchema = z.discriminatedUnion("kind", [
  target({ kind: z.literal("resume"), tutorId, sessionId: TodayIdSchema, ...lessonTargetExtras }),
  target({ kind: z.literal("lesson"), tutorId, lessonId: TodayIdSchema.optional(), ...lessonTargetExtras }),
  target({ kind: z.literal("assignment"), tutorId, assignmentId: TodayIdSchema, assignmentVersion: z.number().int().positive(), ...lessonTargetExtras }),
  target({ kind: z.literal("homework"), assignmentId: TodayIdSchema.optional() }),
  target({ kind: z.literal("holiday"), tutorId, holidayItemId: TodayIdSchema, ...lessonTargetExtras }),
  target({ kind: z.literal("targeted"), tutorId, graphSkillId: TodayIdSchema, ...lessonTargetExtras }),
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
}).superRefine(refineTaskTargetBinding);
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
  target({ kind: z.literal("resume"), tutorId, sessionId: TodayIdSchema, ...lessonTargetExtras }),
  target({ kind: z.literal("lesson"), tutorId, lessonId: TodayIdSchema.optional(), objectiveId: TodayIdSchema.optional(), ...lessonTargetExtras }),
  target({ kind: z.literal("assignment"), tutorId, assignmentId: TodayIdSchema, assignmentVersion: z.number().int().positive(), ...lessonTargetExtras }),
  target({ kind: z.literal("homework"), assignmentId: TodayIdSchema.optional() }),
  target({ kind: z.literal("holiday"), tutorId, holidayItemId: TodayIdSchema, ...lessonTargetExtras }),
  target({ kind: z.literal("targeted"), tutorId, graphSkillId: TodayIdSchema, ...lessonTargetExtras }),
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
}).superRefine(refineTaskTargetBinding);
export type TodayTaskV2 =Readonly<Omit<z.infer<typeof TodayTaskV2Schema>, "target"> & { target: TodayTargetV2 }>;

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
      return {
        kind: "lesson",
        tutorId: targetV2.tutorId,
        ...(targetV2.lessonId ? { lessonId: targetV2.lessonId } : {}),
        ...(targetV2.resume ? { resume: targetV2.resume } : {}),
        ...(targetV2.rewards ? { rewards: targetV2.rewards } : {}),
      };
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

/**
 * today-resume-source/v1: what the service that holds lesson sessions tells
 * the Today composer about ONE learner: each resumable in-progress session
 * with its `resume` and the Today identities it was started under, and the
 * confirmed recognition grant of each recently completed session. The
 * composer joins it onto the learner's own tasks with `withTodayResume`.
 * The identities are join keys for the composer; only `resume` and `grant`
 * reach a client.
 */
export const TODAY_RESUME_SOURCE_VERSION = "today-resume-source/v1" as const;

export const TodayResumeSourceSessionSchema = target({
  sessionId: TodayIdSchema,
  tutorId,
  /** The Today task occurrence the session was started under, when it was started from Today. */
  taskOccurrenceId: TodayIdSchema.nullable(),
  /** The assignment and version the session was started under, when it has one. */
  assignmentId: TodayIdSchema.nullable(),
  assignmentVersion: z.number().int().positive().nullable(),
  resume: TodayResumeSchema,
}).refine((session) => session.resume.sessionId === session.sessionId, {
  message: "resume must belong to the session", path: ["resume", "sessionId"],
});

export const TodayResumeSourceRewardSchema = target({
  sessionId: TodayIdSchema,
  completionId: z.string().uuid(),
  grant: RecognitionGrantSchema,
}).refine((reward) => reward.grant.completionId === reward.completionId, {
  message: "Grant must belong to the completion", path: ["grant", "completionId"],
});

export const TodayResumeSourceSchema = target({
  version: z.literal(TODAY_RESUME_SOURCE_VERSION),
  learnerId: TodayIdSchema,
  asOf: timestamp,
  sessions: z.array(TodayResumeSourceSessionSchema).max(20),
  rewards: z.array(TodayResumeSourceRewardSchema).max(50),
});
export type TodayResumeSource = Readonly<z.infer<typeof TodayResumeSourceSchema>>;

const lessonTargetKinds: ReadonlySet<string> = new Set(TODAY_LESSON_TARGET_KINDS);

/**
 * Join a learner's resume source onto that learner's Today tasks. Pure, and
 * closed on every doubt: a source for another learner, an unreadable source
 * or a result the schema refuses returns the tasks exactly as they were.
 *
 * `resume` goes on a task of an ACTIVE day that can still be worked on
 * (ready / in-progress) and that names the session: a `resume` target's own
 * session, else the task's `sessionId`, else the task occurrence the session
 * was started under, else (an assignment target) the same assignment at the
 * same version. A rest day, a completed day, a day waiting on Discovery and
 * an unavailable day are left as they are. A session is described on one
 * task only, and a task that two sessions claim gets neither.
 *
 * `rewards` goes on a completed task only, and only the grant whose
 * completion id is the task's own `completionId`.
 */
export function withTodayResume(
  vm: TodayTasksV2VM,
  source: unknown,
  scope: { learnerId: string },
): TodayTasksV2VM {
  const parsed = TodayResumeSourceSchema.safeParse(source);
  if (!parsed.success || parsed.data.learnerId !== scope.learnerId) return vm;
  const { sessions, rewards } = parsed.data;
  const dayActive = vm.dayStatus === "active";
  const used = new Set<string>();
  const sessionFor = (task: TodayTaskV2) => {
    const matches = sessions.filter((session) => {
      if (used.has(session.sessionId)) return false;
      if ("tutorId" in task.target && task.target.tutorId !== session.tutorId) return false;
      if (task.target.kind === "resume") return session.sessionId === task.target.sessionId;
      if (task.sessionId !== undefined) return session.sessionId === task.sessionId;
      if (session.taskOccurrenceId !== null && session.taskOccurrenceId === task.occurrenceId) return true;
      return (
        task.target.kind === "assignment" &&
        session.assignmentId === task.target.assignmentId &&
        session.assignmentVersion === task.target.assignmentVersion
      );
    });
    return matches.length === 1 ? matches[0]! : null;
  };
  const extend = (task: TodayTaskV2): TodayTaskV2 => {
    if (!lessonTargetKinds.has(task.target.kind)) return task;
    if (dayActive && (task.state === "ready" || task.state === "in-progress")) {
      const session = sessionFor(task);
      if (!session) return task;
      used.add(session.sessionId);
      return { ...task, target: { ...task.target, resume: session.resume } } as TodayTaskV2;
    }
    if (task.state === "completed" && task.completionId !== undefined) {
      const reward = rewards.find(
        (candidate) =>
          candidate.completionId === task.completionId &&
          (task.sessionId === undefined || candidate.sessionId === task.sessionId),
      );
      if (!reward) return task;
      return { ...task, target: { ...task.target, rewards: reward.grant } } as TodayTaskV2;
    }
    return task;
  };
  const primary = vm.primary ? extend(vm.primary) : null;
  const additional = vm.additional.map(extend);
  const next = TodayTasksV2Schema.safeParse({ ...vm, primary, additional });
  return next.success ? next.data : vm;
}

/**
 * today-lesson-studio-source/v1: what the service that authorizes studio
 * assignments (learning-svc, `lesson_studio_assignments`) tells the Today
 * composer about ONE learner: the Today task occurrences whose assigned
 * lesson the served Lesson Studio opens. Join keys only; the client is sent
 * the `lessonStudio` marker alone.
 */
export const TODAY_LESSON_STUDIO_SOURCE_VERSION = "today-lesson-studio-source/v1" as const;

export const TodayLessonStudioSourceSchema = target({
  version: z.literal(TODAY_LESSON_STUDIO_SOURCE_VERSION),
  learnerId: TodayIdSchema,
  asOf: timestamp,
  /** Today task occurrences with an authorized studio assignment. */
  taskOccurrenceIds: z.array(TodayIdSchema).max(50),
});
export type TodayLessonStudioSource = Readonly<z.infer<typeof TodayLessonStudioSourceSchema>>;

/**
 * Join a learner's studio-assignment source onto that learner's Today
 * tasks. Pure, and closed on every doubt, exactly like `withTodayResume`: a
 * source for another learner, an unreadable source or a result the schema
 * refuses returns the tasks exactly as they were. The marker goes on a
 * lesson-kind task of an ACTIVE day that can still be worked on and whose
 * own occurrence the source names.
 */
export function withTodayLessonStudio(
  vm: TodayTasksV2VM,
  source: unknown,
  scope: { learnerId: string },
): TodayTasksV2VM {
  const parsed = TodayLessonStudioSourceSchema.safeParse(source);
  if (!parsed.success || parsed.data.learnerId !== scope.learnerId) return vm;
  if (vm.dayStatus !== "active") return vm;
  const occurrences = new Set(parsed.data.taskOccurrenceIds);
  const extend = (task: TodayTaskV2): TodayTaskV2 => {
    if (!lessonTargetKinds.has(task.target.kind)) return task;
    if (task.state !== "ready" && task.state !== "in-progress") return task;
    if (!occurrences.has(task.occurrenceId)) return task;
    return { ...task, target: { ...task.target, lessonStudio: { taskOccurrenceId: task.occurrenceId } } } as TodayTaskV2;
  };
  const next = TodayTasksV2Schema.safeParse({
    ...vm,
    primary: vm.primary ? extend(vm.primary) : null,
    additional: vm.additional.map(extend),
  });
  return next.success ? next.data : vm;
}

/** The same tasks with no `lessonStudio`: the shape every client built before today-lesson-studio/v1 parses. */
export function withoutTodayLessonStudio(vm: TodayTasksV2VM): TodayTasksV2VM {
  const strip = (task: TodayTaskV2): TodayTaskV2 => {
    if (!("lessonStudio" in task.target)) return task;
    const { lessonStudio: _lessonStudio, ...rest } = task.target as TodayTaskV2["target"] & { lessonStudio?: unknown };
    return { ...task, target: rest as TodayTaskV2["target"] };
  };
  return { ...vm, primary: vm.primary ? strip(vm.primary) : null, additional: vm.additional.map(strip) };
}

/** The same tasks with no `resume` and no `rewards`: the shape every client built before today-resume/v1 parses. */
export function withoutTodayResume(vm: TodayTasksV2VM): TodayTasksV2VM {
  const strip = (task: TodayTaskV2): TodayTaskV2 => {
    if (!("resume" in task.target) && !("rewards" in task.target)) return task;
    const { resume: _resume, rewards: _rewards, ...rest } = task.target as TodayTaskV2["target"] & { resume?: unknown; rewards?: unknown };
    return { ...task, target: rest as TodayTaskV2["target"] };
  };
  return { ...vm, primary: vm.primary ? strip(vm.primary) : null, additional: vm.additional.map(strip) };
}

