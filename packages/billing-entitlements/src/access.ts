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
  PLAN_CATALOG,
  PLAN_CATALOG_VERSION,
  normalizeStoredPlan,
  type PlanId,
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
  remainingSeconds,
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
  subscriptionStatus: SubscriptionStatus | "missing";
  /** Active Pro additional-subject selections for THIS learner. */
  selectedSubjects: readonly SubjectId[];
  /** Committed/reserved active seconds this week (Free metering only). */
  usage?: UsageSnapshot;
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

  // Consumer & sponsorship expiry floor (`downgraded_to_free`):
  //   - A Pro/Premium learner whose subscription lapsed is resolved as Free.
  //   - An enterprise/sponsored learner whose contract has EXPIRED (past term
  //     and grace) also floors to Free — Sage + Nova on the weekly 60-minute
  //     pool — so learner data stays with the family and learning is never
  //     locked out (J1.5). Explicitly SUSPENDED contracts remain denied.
  if (sponsorshipType === "enterprise" && input.enterpriseContract?.status === "expired") {
    downgradedFromPlanId = planId;
    planId = "free";
    sponsorshipType = "free";
  } else if (planId === "pro" || planId === "premium") {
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

  const selectableLimit = PLAN_CATALOG[planId].selectableSubjectLimit;
  const selectedCount = input.selectedSubjects.length;
  const atSelectableLimit = selectedCount >= selectableLimit;

  const base = {
    planId,
    planVersion: PLAN_CATALOG[planId].version ?? PLAN_CATALOG_VERSION,
    sponsorshipType,
    tutorKey: input.tutorKey,
    subjectId: input.subjectId,
    downgradedFromPlanId,
    usedSeconds: usage.committedSeconds,
    reservedSeconds: usage.reservedSeconds,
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

  // Premium: unlimited access to every subject and tutor.
  if (planId === "premium") {
    return allow("premium_all_access");
  }

  // Pro: core unlimited; selectable requires a selection; Speech/SEL blocked.
  if (planId === "pro") {
    if (isCoreSubject(input.subjectId)) {
      return allow("pro_core");
    }
    if (isPremiumOnlySubject(input.subjectId)) {
      return deny("premium_only", "pro_core");
    }
    // selectable subject
    if (input.selectedSubjects.includes(input.subjectId)) {
      return allow("pro_selected_subject");
    }
    return deny("subject_not_selected", "pro_core", recommendForSubjectNotSelected(
      planId,
      sponsorshipType,
      selectedCount,
      atSelectableLimit,
    ));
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
