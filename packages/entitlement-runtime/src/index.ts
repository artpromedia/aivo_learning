/**
 * @aivo/entitlement-runtime — the shared, DB-backed entitlement + usage
 * runtime. Pure policy lives in @aivo/billing-entitlements; this package
 * is the one place that loads a learner's effective plan and moves the
 * weekly usage ledger, so learning-svc, tutor-svc, and billing-svc can
 * never disagree about what a learner may do or how much time remains.
 */

export {
  loadLearnerPlan,
  toSubscriptionStatus,
  type EffectivePlan,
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
  HOMEWORK_LEASE_TTL_MS,
  DEFAULT_HOMEWORK_LEASE_SECONDS,
  MAX_HOMEWORK_HEARTBEAT_SECONDS,
  computeNonOverlappingEngagedSeconds,
  InMemoryHomeworkMeterStore,
  HomeworkActiveTimeMeter,
  type HomeworkEngagementKind,
  type HomeworkPlanPolicy,
  type CommittedHomeworkInterval,
  type ActiveHomeworkLease,
  type HomeworkBalanceSnapshot,
  type HomeworkStartLeaseInput,
  type HomeworkStartLeaseResult,
  type HomeworkCommitIntervalInput,
  type HomeworkCommitIntervalResult,
  type HomeworkMeterStore,
} from "./homework-meter.js";

