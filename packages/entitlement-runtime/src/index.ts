/**
 * @aivo/entitlement-runtime — the shared, DB-backed entitlement + usage
 * runtime. Pure policy lives in @aivo/billing-entitlements; this package
 * is the one place that loads a learner's effective plan and moves the
 * weekly usage ledger, so learning-svc, tutor-svc, and billing-svc can
 * never disagree about what a learner may do or how much time remains.
 */

export {
  isLearnerPlanResolutionError,
  LearnerPlanResolutionError,
  loadLearnerPlan,
  toSubscriptionStatus,
  type EffectivePlan,
  type LearnerPlanResolutionErrorCode,
} from "./learner-plan.js";

export {
  POOL_KEY,
  RESERVATION_TTL_MS,
  DEFAULT_RESERVE_SECONDS,
  MAX_HEARTBEAT_SECONDS,
  SESSION_ABANDON_MS,
  readWeeklyUsage,
  reserve,
  recordHeartbeat,
  completeUsage,
  sweepExpiredUsage,
  findActiveUsageSessionForLesson,
  heartbeatUsageForLessonSession,
  completeUsageForLessonSession,
  type WeeklyUsageSnapshot,
  type ReserveArgs,
  type HeartbeatArgs,
  type HeartbeatResult,
  type CompleteArgs,
  type SweepResult,
} from "./usage-ledger.js";

export {
  planAccessInputs,
  resolveSessionAccess,
  authorizeSession,
  resolveTutorSessionAccess,
  authorizeTutorSession,
  type SessionAccessArgs,
  type AuthorizeArgs,
  type AuthorizeResult,
  type TutorSessionAccessArgs,
  type TutorSessionAccessResult,
} from "./session-access.js";

export {
  HOMEWORK_HELPER_MAX_BEAT_SECONDS,
  HOMEWORK_HELPER_SESSION_ABANDON_MS,
  readHomeworkHelperBalance,
  startHomeworkHelperUsage,
  beatHomeworkHelperUsage,
  pauseHomeworkHelperUsage,
  completeHomeworkHelperUsage,
  sweepHomeworkHelperUsage,
  type HomeworkHelperBalance,
  type HomeworkHelperSurface,
  type HomeworkHelperReadArgs,
  type HomeworkHelperStartArgs,
  type HomeworkHelperStartResult,
  type HomeworkHelperBeatArgs,
  type HomeworkHelperBeatResult,
  type HomeworkHelperBeatFailure,
} from "./homework-helper-ledger.js";

export {
  createHomeworkHelperGate,
  permissiveHomeworkHelperGate,
  homeworkHelperDenial,
  homeworkHelperMeterUnavailable,
  homeworkHelperUsageView,
  type HomeworkHelperGate,
  type HomeworkHelperGateArgs,
  type HomeworkHelperGateOptions,
  type HomeworkHelperGateResult,
  type HomeworkHelperRefusal,
  type HomeworkHelperSessionArgs,
  type HomeworkHelperUsageView,
} from "./homework-helper-gate.js";
