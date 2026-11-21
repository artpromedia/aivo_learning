/**
 * The single shared entitlement policy: `resolveLearnerTutorAccess`.
 *
 * Every tutor/subject/lesson entry point — tutor cards, subject cards,
 * lesson-start, tutor chat, homework, recommendation, learning-session
 * creation, real-time channels, web and mobile — routes its decision
 * through this one function so web, mobile, tutor-svc, and learning-svc
 * can never disagree.
 *
 * It is PURE: callers resolve the learner's plan, status, Pro selections,
 * usage snapshot, and (if any) enterprise contract from the database, then
 * pass them in. Decisions operate on the full context — learner + plan +
 * subject + tutor + activity + usage + sponsorship — never on `tutorKey`
 * alone.
 */

import {
  PLAN_CATALOG_VERSION,
  getPlanDefinition,
  normalizeStoredPlan,
  type PlanHomeworkAllowance,
  type PlanId,
  type PlanIepReportCadence,
  type SponsorshipType,
} from "./plans.js";
import {
  isCoreSubject,
  isPremiumOnlySubject,
  tutorBacksSubject,
  type SubjectId,
} from "./subjects.js";
import type { TutorKey } from "./tutors.js";
import {
  isSubscriptionActive,
  type PastDueGracePolicy,
  type SubscriptionStatus,
} from "./status.js";
import {
  FREE_WEEKLY_SECONDS,
  homeworkMonthlyAllowanceSeconds,
  remainingSeconds,
  subscriptionMonthWindow,
  usageWeekResetsAt,
  weeklyAllowanceSeconds,
  type UsageSnapshot,
  type WeekStartDay,
} from "./usage.js";
import {
  recommendUpgrade,
  type DenialReason,
  type UpgradeAction,
} from "./recommend.js";

export type EntitlementSource =
  | "free_core"
  | "pro_core"
  | "pro_selected_subject"
  | "premium_all_access"
  | "enterprise_contract";

export interface LearnerTutorAccess {
  allowed: boolean;
  planId: PlanId;
  planVersion: string;
  sponsorshipType: SponsorshipType;
  tutorKey: TutorKey;
  subjectId: SubjectId;
  entitlementSource: EntitlementSource;
  /**
   * Set when a lapsed consumer paid plan was resolved as the Free floor
   * (`downgraded_to_free`): the plan the learner fell back FROM. `null`
   * whenever the stored plan applied as-is.
   */
  downgradedFromPlanId: PlanId | null;
  usageLimited: boolean;
  weeklyLimitSeconds: number | null;
  usedSeconds: number;
  reservedSeconds: number;
  remainingSeconds: number | null;
  resetsAt: string | null;
  /** Discriminated Homework Helper allowance for this learner's effective plan version. */
  homeworkAllowance: PlanHomeworkAllowance;
  /** Whether Homework Helper enforces a finite monthly active-time quota on this plan version. */
  homeworkUsageLimited: boolean;
  homeworkMonthlyLimitSeconds: number | null;
  homeworkUsedSeconds: number;
  homeworkReservedSeconds: number;
  homeworkRemainingSeconds: number | null;
  homeworkResetsAt: string | null;
  /** Automated parent-facing IEP report + recommendations cadence for this plan version. */
  iepReportCadence: PlanIepReportCadence;
  denialReason: DenialReason;
  recommendedPlanId: PlanId | null;
  /** Secondary plan to surface alongside the recommendation (e.g. "or Premium"). */
  alsoOfferPlanId: PlanId | null;
  upgradeAction: UpgradeAction;
}

export interface EnterpriseContractAccess {
  contractId: string;
  status: "active" | "grace" | "suspended" | "expired";
  /** `null` = all-access; otherwise the contract's allowed subjects. */
  allowedSubjects: SubjectId[] | null;
  /** `null` = all-access; otherwise the contract's allowed tutors. */
  allowedTutors: TutorKey[] | null;
}

export interface ResolveLearnerTutorAccessInput {
  learnerId?: string;
  tutorKey: TutorKey;
  subjectId: SubjectId;
  activityType?: string;
  requestedAt: Date;
  /** Stored `subscriptions.plan` value, or `null`/`""` for a Free learner. */
  storedPlan: string | null;
  /** Stored `plan_version` for historical contract resolution; defaults to active catalog. */
  planVersion?: string | null;
  subscriptionStatus: SubscriptionStatus | "missing";
  /** Active Pro additional-subject selections for THIS learner. */
  selectedSubjects: readonly SubjectId[];
  /** Committed/reserved active seconds this week (Free regular-instruction metering). */
  usage?: UsageSnapshot;
  /** Committed/reserved active Homework Helper seconds this subscription month (Pro 2026-11-20.1). */
  homeworkUsage?: UsageSnapshot;
  /** Provider subscription-month anchor timestamp for Homework Helper period resets. */
  subscriptionAnchor?: Date | null;
  timeZone?: string;
  weekStartsOn?: WeekStartDay;
  /** Present only for Enterprise-sponsored learners. */
  enterpriseContract?: EnterpriseContractAccess | null;
  pastDueGracePolicy?: PastDueGracePolicy;
}

function emptyUsage(snapshot?: UsageSnapshot): UsageSnapshot {
  return {
    committedSeconds: Math.max(0, snapshot?.committedSeconds ?? 0),
    reservedSeconds: Math.max(0, snapshot?.reservedSeconds ?? 0),
  };
}

export function resolveLearnerTutorAccess(
  input: ResolveLearnerTutorAccessInput,
): LearnerTutorAccess {
  const usage = emptyUsage(input.usage);
  const hwUsage = emptyUsage(input.homeworkUsage);

  // Resolve the effective plan + sponsorship.
  let planId: PlanId;
  let sponsorshipType: SponsorshipType;
  let downgradedFromPlanId: PlanId | null = null;
  const hasContract = !!input.enterpriseContract;
  const stored = (input.storedPlan ?? "").trim();
  if (hasContract) {
    planId = "enterprise";
    sponsorshipType = "enterprise";
  } else if (stored === "") {
    planId = "free";
    sponsorshipType = "free";
  } else {
    const n = normalizeStoredPlan(stored);
    planId = n.planId;
    sponsorshipType = n.sponsorshipType;
  }

  // Consumer floor (`downgraded_to_free`): a Pro/Premium learner whose
  // subscription lapsed (trial expired without a card, cancellation took
  // effect, terminal payment failure) is resolved as Free — Sage + Nova on
  // the weekly 60-minute pool — never as "no access". Learner data and the
  // core-tutor promise survive every consumer lifecycle exit.
  if (planId === "pro" || planId === "premium") {
    const status = input.subscriptionStatus;
    const active =
      status !== "missing" &&
      isSubscriptionActive(status as SubscriptionStatus, input.pastDueGracePolicy);
    if (!active) {
      downgradedFromPlanId = planId;
      planId = "free";
      sponsorshipType = "free";
    }
  }

  const effectiveVersion = downgradedFromPlanId ? PLAN_CATALOG_VERSION : input.planVersion;
  const planDef = getPlanDefinition(planId, effectiveVersion);
  const selectableLimit = planDef.selectableSubjectLimit;
  const selectedCount = input.selectedSubjects.length;
  const atSelectableLimit = selectedCount >= selectableLimit;

  const hwLimit = homeworkMonthlyAllowanceSeconds(planDef);
  const hwLimited = hwLimit != null && hwLimit > 0;
  const hwRemaining = hwLimited ? remainingSeconds(hwLimit, hwUsage) : hwLimit === 0 ? 0 : null;
  const hwResetsAt = hwLimited
    ? subscriptionMonthWindow(input.requestedAt, input.subscriptionAnchor).resetsAt
    : null;

  const base = {
    planId,
    planVersion: planDef.version ?? PLAN_CATALOG_VERSION,
    sponsorshipType,
    tutorKey: input.tutorKey,
    subjectId: input.subjectId,
    downgradedFromPlanId,
    usedSeconds: usage.committedSeconds,
    reservedSeconds: usage.reservedSeconds,
    homeworkAllowance: planDef.homeworkAllowance,
    homeworkUsageLimited: hwLimited,
    homeworkMonthlyLimitSeconds: hwLimited ? hwLimit : null,
    homeworkUsedSeconds: hwUsage.committedSeconds,
    homeworkReservedSeconds: hwUsage.reservedSeconds,
    homeworkRemainingSeconds: hwRemaining,
    homeworkResetsAt: hwResetsAt,
    iepReportCadence: planDef.iepReportCadence,
  } as const;

  const deny = (
    denialReason: DenialReason,
    entitlementSource: EntitlementSource,
    extra?: Partial<LearnerTutorAccess>,
  ): LearnerTutorAccess => {
    const rec = recommendUpgrade({ planId, sponsorshipType, denialReason, selectedCount });
    return {
      ...base,
      allowed: false,
      entitlementSource,
      usageLimited: false,
      weeklyLimitSeconds: null,
      remainingSeconds: null,
      resetsAt: null,
      denialReason,
      recommendedPlanId: rec.recommendedPlanId,
      alsoOfferPlanId: rec.alsoOfferPlanId,
      upgradeAction: rec.upgradeAction,
      ...extra,
    };
  };

  const allow = (
    entitlementSource: EntitlementSource,
    extra?: Partial<LearnerTutorAccess>,
  ): LearnerTutorAccess => ({
    ...base,
    allowed: true,
    entitlementSource,
    usageLimited: false,
    weeklyLimitSeconds: null,
    remainingSeconds: null,
    resetsAt: null,
    denialReason: "none",
    recommendedPlanId: null,
    alsoOfferPlanId: null,
    upgradeAction: "none",
    ...extra,
  });

  // Guard 0: the (tutor, subject) pair must exist in the catalog. A
  // mismatch can never be authorized and is not an upsell.
  if (!tutorBacksSubject(input.tutorKey, input.subjectId)) {
    return deny("subject_not_selected", entitlementSourceForPlan(planId), {
      recommendedPlanId: null,
      alsoOfferPlanId: null,
      upgradeAction: "none",
    });
  }

  // Enterprise: governed entirely by the contract.
  if (sponsorshipType === "enterprise") {
    const c = input.enterpriseContract;
    const contractActive = !c || c.status === "active" || c.status === "grace";
    if (!contractActive) {
      return deny("enterprise_contract_restriction", "enterprise_contract");
    }
    if (c?.allowedSubjects && !c.allowedSubjects.includes(input.subjectId)) {
      return deny("enterprise_contract_restriction", "enterprise_contract");
    }
    if (c?.allowedTutors && !c.allowedTutors.includes(input.tutorKey)) {
      return deny("enterprise_contract_restriction", "enterprise_contract");
    }
    return allow("enterprise_contract");
  }

  // Premium: unlimited access to every subject, tutor, and Homework Helper.
  if (planId === "premium") {
    return allow("premium_all_access");
  }

  // Pro: core unlimited; selectable requires a selection; Speech/SEL blocked.
  // For Homework Helper (`activityType === "homework"`), enforce the monthly
  // active-time allowance on plan versions that carry a finite cap (120m on
  // 2026-11-20.1), while keeping regular instruction unaffected.
  if (planId === "pro") {
    let source: EntitlementSource | null = null;
    if (isCoreSubject(input.subjectId)) {
      source = "pro_core";
    } else if (isPremiumOnlySubject(input.subjectId)) {
      return deny("premium_only", "pro_core");
    } else if (input.selectedSubjects.includes(input.subjectId)) {
      source = "pro_selected_subject";
    } else {
      return deny(
        "subject_not_selected",
        "pro_core",
        recommendForSubjectNotSelected(planId, sponsorshipType, selectedCount, atSelectableLimit),
      );
    }

    if (input.activityType === "homework" && hwLimited && hwRemaining != null && hwRemaining <= 0) {
      return deny("homework_monthly_minutes_exhausted", source, {
        homeworkRemainingSeconds: 0,
      });
    }
    return allow(source);
  }

  // Free: ELA + Mathematics only, metered against the weekly pooled quota.
  if (isPremiumOnlySubject(input.subjectId)) {
    return deny("premium_only", "free_core");
  }
  if (!isCoreSubject(input.subjectId)) {
    return deny("subject_not_selected", "free_core");
  }

  // Free core subject — apply the weekly quota.
  const limit = weeklyAllowanceSeconds("free") ?? FREE_WEEKLY_SECONDS;
  const remaining = remainingSeconds(limit, usage);
  const resetsAt = usageWeekResetsAt(input.requestedAt, input.timeZone, input.weekStartsOn);
  if (remaining != null && remaining <= 0) {
    const rec = recommendUpgrade({
      planId,
      sponsorshipType,
      denialReason: "quota_exhausted",
      selectedCount,
    });
    return {
      ...base,
      allowed: false,
      entitlementSource: "free_core",
      usageLimited: true,
      weeklyLimitSeconds: limit,
      remainingSeconds: 0,
      resetsAt,
      denialReason: "quota_exhausted",
      recommendedPlanId: rec.recommendedPlanId,
      alsoOfferPlanId: rec.alsoOfferPlanId,
      upgradeAction: rec.upgradeAction,
    };
  }
  return {
    ...base,
    allowed: true,
    entitlementSource: "free_core",
    usageLimited: true,
    weeklyLimitSeconds: limit,
    remainingSeconds: remaining,
    resetsAt,
    denialReason: "none",
    recommendedPlanId: null,
    alsoOfferPlanId: null,
    upgradeAction: "none",
  };
}

function entitlementSourceForPlan(planId: PlanId): EntitlementSource {
  switch (planId) {
    case "free":
      return "free_core";
    case "pro":
      return "pro_core";
    case "premium":
      return "premium_all_access";
    case "enterprise":
      return "enterprise_contract";
  }
}

/**
 * Pro selectable-subject denial: a free slot remaining is a "just select it"
 * action (no upgrade); at the limit it becomes replace-or-Premium.
 */
function recommendForSubjectNotSelected(
  planId: PlanId,
  sponsorshipType: SponsorshipType,
  selectedCount: number,
  _atSelectableLimit: boolean,
): Partial<LearnerTutorAccess> {
  const rec = recommendUpgrade({
    planId,
    sponsorshipType,
    denialReason: "subject_not_selected",
    selectedCount,
  });
  return {
    recommendedPlanId: rec.recommendedPlanId,
    alsoOfferPlanId: rec.alsoOfferPlanId,
    upgradeAction: rec.upgradeAction,
  };
}
