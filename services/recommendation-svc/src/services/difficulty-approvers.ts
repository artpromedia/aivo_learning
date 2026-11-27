/**
 * WS1.2 & WS1.6 — Decision D2 (placement consent) and Decision D3 (difficulty
 * change approval rules, variations, structured vs free-text context, and
 * first-decision-applies conflict handling).
 *
 * Single canonical resolver: every call site resolves difficulty approvers
 * through `resolveDifficultyApprovers(learnerId, tenantId, deps)`, never inline.
 */
import { eq } from "drizzle-orm";
import { tenants, type LearnerRelationship } from "@aivo/db";
import type { TenantRole } from "@aivo/enterprise-core";
import { GRADE_BANDS, gradeBandIndex, normalizeGradeBand, type GradeBand } from "@aivo/scoring";
import type { ProfileRecommendation } from "./types.js";

export type EnrollmentTenantType =
  | "B2C_FAMILY"
  | "B2B_SCHOOL"
  | "B2B_DISTRICT"
  | "B2B_NONPROFIT"
  | "B2B_FOUNDATION";

export type EnrollmentSponsorshipType = "free" | "consumer" | "enterprise" | null | undefined;

export type DifficultyApproverRole = "parent" | "teacher" | "caregiver";

export type DifficultyApprovalRuleId =
  | "district_teacher_or_parent"
  | "family_or_sponsored_parent_or_caregiver"
  | "d2_placement_parent_only";

export interface TenantEnrollmentInfo {
  tenantId: string;
  tenantType: EnrollmentTenantType;
  sponsorshipType?: EnrollmentSponsorshipType;
}

export interface DifficultyApproverResolution {
  learnerId: string;
  tenantId: string;
  tenantType: EnrollmentTenantType;
  sponsorshipType: EnrollmentSponsorshipType;
  rule: DifficultyApprovalRuleId;
  /** Roles that can approve / approve_with_variation / decline. */
  approverRoles: readonly DifficultyApproverRole[];
  /** Roles that see step-up/step-down recommendations in dashboards & notifications. */
  visibleRoles: readonly DifficultyApproverRole[];
}

export const DIFFICULTY_VISIBLE_ROLES: readonly DifficultyApproverRole[] = [
  "parent",
  "teacher",
  "caregiver",
];

const STRUCTURED_APPROVER_CONTEXT_OPTIONS = [
  "more_visual_support",
  "shorter_sessions",
  "slower_pacing",
  "extra_worked_examples",
  "read_aloud_emphasis",
  "fewer_items_per_page",
  "check_in_breaks",
] as const;

export type StructuredApproverContextOption =
  (typeof STRUCTURED_APPROVER_CONTEXT_OPTIONS)[number];

const STRUCTURED_OPTION_SET = new Set<string>(STRUCTURED_APPROVER_CONTEXT_OPTIONS);

const APPROVER_FREE_TEXT_MAX_CHARS = 500;

export type DifficultyVariationKind =
  | "smaller_step"
  | "later_start"
  | "narrower_scope"
  | "same_level_with_supports";

export interface DifficultyVariation {
  kind: DifficultyVariationKind;
  /** Optional target band if caller proposes an explicit band (validated against bounds). */
  targetBand?: string;
  /** For smaller_step: partial-band presentation/scaffold adjustment instead of full band change. */
  presentationStep?: "quarter_band" | "half_band" | "scaffold_fade";
  /** For later_start: ISO timestamp/date after which the change takes effect. */
  afterDate?: string;
  /** For later_start: positive count of lessons to complete before applying. */
  afterLessons?: number;
  /** For narrower_scope: restrict change to a specific subject or skill strand. */
  subjectKey?: string;
  skillStrand?: string;
  /** For same_level_with_supports (or any variation): structured generation supports. */
  addedSupports?: StructuredApproverContextOption[];
}

export type DifficultyVariationValidation =
  | {
      ok: true;
      normalized: DifficultyVariation;
      effectiveBand: GradeBand;
      direction: "raise" | "lower" | "unchanged";
    }
  | {
      ok: false;
      code:
        | "variation_exceeds_recommended_step"
        | "variation_opposite_direction"
        | "variation_exceeds_stretch_limit"
        | "variation_invalid_parameters";
      reason: string;
    };

export interface ApproverContextInput {
  freeText?: string | null;
  structuredOptions?: readonly string[] | null;
}

export interface SanitizedApproverContext {
  /** Screened, length-limited text for audit log & other approvers ONLY. Never sent to models. */
  freeText: string | null;
  /** Allow-listed structured options safe to reach lesson generation. */
  structuredOptions: StructuredApproverContextOption[];
  truncated: boolean;
  screenedControlChars: boolean;
}

export interface ModelSafeGenerationContext {
  /** Strictly structured options only; free-text context is NEVER present on this type. */
  structuredOptions: readonly StructuredApproverContextOption[];
}

export interface RecordedApproverFollowUp {
  actorId: string;
  actorRole: TenantRole;
  responseType: "decline";
  context: SanitizedApproverContext;
  recordedAt: string;
  approvalStood: true;
}

export const PLACEMENT_V2_CHANGE_KIND = "baseline_placement_v2_consent" as const;
/** J4 / D2: a placement probe's band waits for the same consent as the baseline's. */
export const PLACEMENT_PROBE_CHANGE_KIND = "placement_probe_consent" as const;

/** True for a placement probe consent recommendation. */
function isPlacementProbeConsentRecommendation(
  rec: Pick<ProfileRecommendation, "type" | "proposedValue">,
): boolean {
  if (rec.type !== "delivery_level_change") return false;
  const pv = rec.proposedValue;
  return Boolean(pv && typeof pv === "object" && (pv as Record<string, unknown>).changeKind === PLACEMENT_PROBE_CHANGE_KIND);
}

/** Any D2 placement consent recommendation (baseline v2 or placement probe). */
export function isPlacementConsentRecommendation(
  rec: Pick<ProfileRecommendation, "type" | "proposedValue" | "policyVersion">,
): boolean {
  return isPlacementV2ConsentRecommendation(rec) || isPlacementProbeConsentRecommendation(rec);
}


/** True when a recommendation is a D2 baseline placement-v2 consent recommendation. */
function isPlacementV2ConsentRecommendation(
  rec: Pick<ProfileRecommendation, "type" | "proposedValue" | "policyVersion">,
): boolean {
  if (rec.type !== "delivery_level_change") return false;
  if (rec.policyVersion === "delivery-policy/2") return true;
  if (rec.proposedValue && typeof rec.proposedValue === "object") {
    const pv = rec.proposedValue as Record<string, unknown>;
    if (pv.changeKind === PLACEMENT_V2_CHANGE_KIND) return true;
    if (pv.policyVersion === "delivery-policy/2") return true;
  }
  return false;
}

/**
 * Pure D2 / D3 rule mapping from tenant enrollment metadata to allowed approvers.
 *
 * - D2 placement consent (`isPlacementConsent === true`): parent-only in EVERY
 *   enrollment type (family, sponsored, school, and district). If a district
 *   learner has no parent on record, placement stays where it is until a parent
 *   is linked and consents (owner decision 2026-11-27, D-23).
 * - D3 difficulty changes (`isPlacementConsent !== true`):
 *   - District (`B2B_DISTRICT`, `B2B_SCHOOL`): assigned teacher or parent.
 *   - Family (`B2C_FAMILY`) or Sponsored (`B2B_NONPROFIT`, `B2B_FOUNDATION`,
 *     or `sponsorshipType === "enterprise"`): parent or any designated caregiver.
 */
function resolveDifficultyApproversForTenant(args: {
  learnerId: string;
  tenantInfo: TenantEnrollmentInfo;
  isPlacementConsent?: boolean;
}): DifficultyApproverResolution {
  const { learnerId, tenantInfo } = args;
  const sponsorship = tenantInfo.sponsorshipType ?? null;

  if (args.isPlacementConsent) {
    return {
      learnerId,
      tenantId: tenantInfo.tenantId,
      tenantType: tenantInfo.tenantType,
      sponsorshipType: sponsorship,
      rule: "d2_placement_parent_only",
      approverRoles: ["parent"],
      visibleRoles: DIFFICULTY_VISIBLE_ROLES,
    };
  }

  // Sponsored subscription on a family tenant (`sponsorshipType === "enterprise"`)
  // or nonprofit/foundation/family tenant -> parent or designated caregiver.
  const isDistrictAccount =
    (tenantInfo.tenantType === "B2B_DISTRICT" || tenantInfo.tenantType === "B2B_SCHOOL") &&
    sponsorship !== "enterprise";

  if (isDistrictAccount) {
    return {
      learnerId,
      tenantId: tenantInfo.tenantId,
      tenantType: tenantInfo.tenantType,
      sponsorshipType: sponsorship,
      rule: "district_teacher_or_parent",
      approverRoles: ["teacher", "parent"],
      visibleRoles: DIFFICULTY_VISIBLE_ROLES,
    };
  }

  return {
    learnerId,
    tenantId: tenantInfo.tenantId,
    tenantType: tenantInfo.tenantType,
    sponsorshipType: sponsorship,
    rule: "family_or_sponsored_parent_or_caregiver",
    approverRoles: ["parent", "caregiver"],
    visibleRoles: DIFFICULTY_VISIBLE_ROLES,
  };
}

/**
 * WS1.6 (D3): read the tenant's enrollment metadata (type + sponsorship) from
 * `tenants`. Null when the tenant is missing or unreadable — callers fail
 * closed to parent-only.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function loadTenantEnrollmentFromDb(db: any, tenantId: string): Promise<TenantEnrollmentInfo | null> {
  try {
    const [row] = await db
      .select({
        id: tenants.id,
        type: tenants.type,
        settings: tenants.settings,
      })
      .from(tenants)
      .where(eq(tenants.id, tenantId))
      .limit(1);
    if (row) {
      const settings =
        row.settings && typeof row.settings === "object"
          ? (row.settings as Record<string, unknown>)
          : {};
      const sponsorshipRaw =
        typeof settings.sponsorshipType === "string"
          ? settings.sponsorshipType
          : typeof settings.sponsorship_type === "string"
            ? settings.sponsorship_type
            : null;
      const sponsorshipType: EnrollmentSponsorshipType =
        sponsorshipRaw === "enterprise" ||
        sponsorshipRaw === "consumer" ||
        sponsorshipRaw === "free"
          ? sponsorshipRaw
          : null;
      return {
        tenantId: String(row.id),
        tenantType: (row.type as EnrollmentTenantType) ?? "B2C_FAMILY",
        sponsorshipType,
      };
    }
  } catch {
    return null;
  }
  return null;
}

export interface ResolveDifficultyApproversDeps {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  db?: any;
  loadTenantEnrollment?: (tenantId: string) => Promise<TenantEnrollmentInfo | null>;
  isPlacementConsent?: boolean;
}

/**
 * Single canonical D3/D2 resolver (WS1.6).
 *
 * Always resolves from `tenantId` — the tenant whose lessons are being
 * adjusted — so a learner enrolled in both a district and a family context
 * uses the rule for the tenant being adjusted.
 */
export async function resolveDifficultyApprovers(
  learnerId: string,
  tenantId: string,
  deps: ResolveDifficultyApproversDeps = {},
): Promise<DifficultyApproverResolution> {
  let tenantInfo: TenantEnrollmentInfo | null = null;

  if (deps.loadTenantEnrollment) {
    tenantInfo = await deps.loadTenantEnrollment(tenantId);
  } else if (deps.db) {
    tenantInfo = await loadTenantEnrollmentFromDb(deps.db, tenantId);
  }

  // Fail closed toward parent-only when tenant metadata cannot be verified
  // (never silently grant extra approver roles).
  if (!tenantInfo) {
    return {
      learnerId,
      tenantId,
      tenantType: "B2C_FAMILY",
      sponsorshipType: null,
      rule: "d2_placement_parent_only",
      approverRoles: ["parent"],
      visibleRoles: DIFFICULTY_VISIBLE_ROLES,
    };
  }

  return resolveDifficultyApproversForTenant({
    learnerId,
    tenantInfo,
    isPlacementConsent: deps.isPlacementConsent ?? false,
  });
}

const ROLE_TO_REQUIRED_RELATIONSHIP: Record<DifficultyApproverRole, LearnerRelationship> = {
  parent: "guardian",
  teacher: "teacher",
  caregiver: "caregiver",
};

export type DifficultyApprovalAuthResult =
  | {
      allowed: true;
      rule: DifficultyApprovalRuleId;
      resolution: DifficultyApproverResolution;
    }
  | {
      allowed: false;
      code:
        | "approval_role_not_allowed"
        | "relationship_required"
        | "enrollment_rule_disallows_role"
        | "placement_consent_parent_only";
      reason: string;
      resolution: DifficultyApproverResolution;
    };

/**
 * Authorize an actor to decide a difficulty or D2 placement recommendation
 * under the resolved D2/D3 rule AND active learner assignment/designation.
 */
export function authorizeDifficultyApproval(args: {
  actorRole: TenantRole;
  activeRelationships: readonly LearnerRelationship[];
  resolution: DifficultyApproverResolution;
}): DifficultyApprovalAuthResult {
  const { actorRole, activeRelationships, resolution } = args;

  if (
    actorRole !== "parent" &&
    actorRole !== "teacher" &&
    actorRole !== "caregiver"
  ) {
    return {
      allowed: false,
      code: "approval_role_not_allowed",
      reason: `Role ${actorRole} can view per existing access but cannot approve difficulty changes.`,
      resolution,
    };
  }

  if (!resolution.approverRoles.includes(actorRole)) {
    if (resolution.rule === "d2_placement_parent_only") {
      return {
        allowed: false,
        code: "placement_consent_parent_only",
        reason: "Baseline placement changes (D2) require parent consent in every enrollment type.",
        resolution,
      };
    }
    return {
      allowed: false,
      code: "enrollment_rule_disallows_role",
      reason: `Enrollment rule ${resolution.rule} (${resolution.tenantType}) allows only [${resolution.approverRoles.join(", ")}] to approve difficulty changes; ${actorRole} is not permitted.`,
      resolution,
    };
  }

  const requiredRel = ROLE_TO_REQUIRED_RELATIONSHIP[actorRole];
  if (!activeRelationships.includes(requiredRel)) {
    return {
      allowed: false,
      code: "relationship_required",
      reason: `Role ${actorRole} requires an active ${requiredRel} assignment/designation for learner ${resolution.learnerId}.`,
      resolution,
    };
  }

  return {
    allowed: true,
    rule: resolution.rule,
    resolution,
  };
}

/**
 * Validate a D3 `approve_with_variation` payload against strict bounds:
 * - never larger than the recommended step;
 * - never in the opposite direction;
 * - never beyond the stretch limit (at most 1 band above enrolled grade).
 */
export function validateDifficultyVariation(
  variation: DifficultyVariation,
  bounds: {
    fromBand: string;
    proposedToBand: string;
    enrolledBand: string;
    recommendedSubjectKey?: string | null;
  },
): DifficultyVariationValidation {
  const from = normalizeGradeBand(bounds.fromBand);
  const proposedTo = normalizeGradeBand(bounds.proposedToBand);
  const enrolled = normalizeGradeBand(bounds.enrolledBand);

  if (!from || !proposedTo || !enrolled) {
    return {
      ok: false,
      code: "variation_invalid_parameters",
      reason: "Cannot validate variation without valid from, proposedTo, and enrolled grade bands.",
    };
  }

  const fromIdx = gradeBandIndex(from);
  const proposedIdx = gradeBandIndex(proposedTo);
  const enrolledIdx = gradeBandIndex(enrolled);
  const stretchMaxIdx = Math.min(GRADE_BANDS.length - 1, enrolledIdx + 1);

  const recommendedDelta = proposedIdx - fromIdx;
  const recommendedDirection: "raise" | "lower" | "unchanged" =
    recommendedDelta > 0 ? "raise" : recommendedDelta < 0 ? "lower" : "unchanged";

  // Validate explicit targetBand if provided.
  let effectiveBand: GradeBand = proposedTo;
  if (variation.targetBand !== undefined) {
    const parsedTarget = normalizeGradeBand(variation.targetBand);
    if (!parsedTarget) {
      return {
        ok: false,
        code: "variation_invalid_parameters",
        reason: `Unrecognized variation targetBand "${variation.targetBand}".`,
      };
    }
    const targetIdx = gradeBandIndex(parsedTarget);
    const varDelta = targetIdx - fromIdx;

    if (targetIdx > stretchMaxIdx) {
      return {
        ok: false,
        code: "variation_exceeds_stretch_limit",
        reason: `Variation target grade ${parsedTarget} exceeds stretch limit (max 1 band above enrolled grade ${enrolled}).`,
      };
    }
    if (
      (recommendedDelta > 0 && varDelta < 0) ||
      (recommendedDelta < 0 && varDelta > 0)
    ) {
      return {
        ok: false,
        code: "variation_opposite_direction",
        reason: `Variation moves in the opposite direction of the recommended ${recommendedDirection} (${from} -> ${proposedTo}).`,
      };
    }
    if (Math.abs(varDelta) > Math.abs(recommendedDelta)) {
      return {
        ok: false,
        code: "variation_exceeds_recommended_step",
        reason: `Variation step (${from} -> ${parsedTarget}) is larger than the recommended step (${from} -> ${proposedTo}).`,
      };
    }
    effectiveBand = parsedTarget;
  }

  // Also ensure the baseline recommended target itself doesn't exceed stretch limit.
  if (gradeBandIndex(effectiveBand) > stretchMaxIdx) {
    return {
      ok: false,
      code: "variation_exceeds_stretch_limit",
      reason: `Effective band ${effectiveBand} exceeds stretch limit (max 1 band above enrolled grade ${enrolled}).`,
    };
  }

  // Validate kind-specific constraints.
  switch (variation.kind) {
    case "smaller_step": {
      const step = variation.presentationStep ?? "half_band";
      if (step !== "quarter_band" && step !== "half_band" && step !== "scaffold_fade") {
        return {
          ok: false,
          code: "variation_invalid_parameters",
          reason: `Invalid presentationStep "${String(step)}" for smaller_step variation.`,
        };
      }
      // A smaller step applies as presentation/scaffold adjustment without jumping full band.
      effectiveBand = from;
      return {
        ok: true,
        normalized: {
          kind: "smaller_step",
          presentationStep: step,
          ...(variation.addedSupports ? { addedSupports: filterStructuredOptions(variation.addedSupports) } : {}),
        },
        effectiveBand,
        direction: recommendedDirection,
      };
    }
    case "later_start": {
      const hasDate = typeof variation.afterDate === "string" && !Number.isNaN(Date.parse(variation.afterDate));
      const hasLessons =
        typeof variation.afterLessons === "number" &&
        Number.isInteger(variation.afterLessons) &&
        variation.afterLessons >= 1 &&
        variation.afterLessons <= 30;
      if (!hasDate && !hasLessons) {
        return {
          ok: false,
          code: "variation_invalid_parameters",
          reason: "later_start variation requires a valid afterDate (ISO) or afterLessons (1..30).",
        };
      }
      return {
        ok: true,
        normalized: {
          kind: "later_start",
          ...(hasDate ? { afterDate: variation.afterDate } : {}),
          ...(hasLessons ? { afterLessons: variation.afterLessons } : {}),
          ...(variation.subjectKey ? { subjectKey: variation.subjectKey } : {}),
          ...(variation.skillStrand ? { skillStrand: variation.skillStrand } : {}),
        },
        effectiveBand,
        direction: recommendedDirection,
      };
    }
    case "narrower_scope": {
      const subjectKey = variation.subjectKey?.trim() || undefined;
      const skillStrand = variation.skillStrand?.trim() || undefined;
      if (!subjectKey && !skillStrand) {
        return {
          ok: false,
          code: "variation_invalid_parameters",
          reason: "narrower_scope variation requires subjectKey or skillStrand.",
        };
      }
      if (
        bounds.recommendedSubjectKey &&
        subjectKey &&
        subjectKey !== bounds.recommendedSubjectKey
      ) {
        return {
          ok: false,
          code: "variation_invalid_parameters",
          reason: `narrower_scope subject "${subjectKey}" does not match recommended subject "${bounds.recommendedSubjectKey}".`,
        };
      }
      const hasLaterLessons =
        typeof variation.afterLessons === "number" &&
        Number.isInteger(variation.afterLessons) &&
        variation.afterLessons >= 1 &&
        variation.afterLessons <= 30;
      return {
        ok: true,
        normalized: {
          kind: "narrower_scope",
          ...(subjectKey ? { subjectKey } : {}),
          ...(skillStrand ? { skillStrand } : {}),
          ...(hasLaterLessons ? { afterLessons: variation.afterLessons } : {}),
        },
        effectiveBand,
        direction: recommendedDirection,
      };
    }
    case "same_level_with_supports": {
      const supports = filterStructuredOptions(variation.addedSupports ?? []);
      if (supports.length === 0) {
        return {
          ok: false,
          code: "variation_invalid_parameters",
          reason: "same_level_with_supports variation requires at least one allowed structured support option.",
        };
      }
      effectiveBand = from;
      return {
        ok: true,
        normalized: {
          kind: "same_level_with_supports",
          addedSupports: supports,
        },
        effectiveBand,
        direction: "unchanged",
      };
    }
    default:
      return {
        ok: false,
        code: "variation_invalid_parameters",
        reason: `Unsupported variation kind "${String((variation as { kind?: unknown }).kind)}".`,
      };
  }
}

function filterStructuredOptions(
  raw: readonly string[] | null | undefined,
): StructuredApproverContextOption[] {
  if (!Array.isArray(raw)) return [];
  const out: StructuredApproverContextOption[] = [];
  for (const item of raw) {
    if (typeof item === "string" && STRUCTURED_OPTION_SET.has(item)) {
      if (!out.includes(item as StructuredApproverContextOption)) {
        out.push(item as StructuredApproverContextOption);
      }
    }
  }
  return out;
}

/**
 * Screen and length-limit approver context (WS1.6).
 * Free-text is kept ONLY for audit log and other approvers, never models.
 */
export function sanitizeApproverContext(
  input?: ApproverContextInput | null,
): SanitizedApproverContext {
  const structuredOptions = filterStructuredOptions(input?.structuredOptions);
  const rawFree = typeof input?.freeText === "string" ? input.freeText : "";
  // Strip control characters and prompt fence sequences.
  const withoutControls = rawFree.replace(/[\u0000-\u001f\u007f-\u009f]/g, " ");
  const screenedControlChars = withoutControls !== rawFree;
  const collapsed = withoutControls.replace(/\s+/g, " ").trim();
  const truncated = collapsed.length > APPROVER_FREE_TEXT_MAX_CHARS;
  const freeText = collapsed.length > 0 ? collapsed.slice(0, APPROVER_FREE_TEXT_MAX_CHARS) : null;

  return {
    freeText,
    structuredOptions,
    truncated,
    screenedControlChars,
  };
}

/**
 * Extract ONLY the model-safe structured options from an approver context.
 * Guarantees free-text notes NEVER reach any lesson-generation or review model.
 */
export function extractModelSafeGenerationContext(
  context: SanitizedApproverContext | null | undefined,
): ModelSafeGenerationContext {
  return {
    structuredOptions: context ? [...context.structuredOptions] : [],
  };
}

export type DifficultyConflictOutcome =
  | { outcome: "proceed" }
  | {
      outcome: "record_post_approval_decline";
      approvalStands: true;
      reason: "first_approval_stands";
    }
  | {
      outcome: "refuse_closed_declined";
      error: "recommendation_closed_declined";
      reason: string;
    };

/**
 * Evaluate D3 conflict semantics (first decision applies; no role veto):
 * - Already approved (APPROVED / AMENDED / APPLIED) + later decline ->
 *   record decline & context in audit log and show to other approvers,
 *   without undoing the approval.
 * - Already declined (DECLINED) + later approve / approve_with_variation ->
 *   refuse because the recommendation closed on first decline.
 */
export function evaluateDifficultyConflict(args: {
  currentStatus: ProfileRecommendation["status"];
  incomingAction: "accept" | "amend" | "decline";
}): DifficultyConflictOutcome {
  const { currentStatus, incomingAction } = args;
  const isAlreadyApproved =
    currentStatus === "APPROVED" ||
    currentStatus === "AMENDED" ||
    currentStatus === "APPLIED";

  if (isAlreadyApproved && incomingAction === "decline") {
    return {
      outcome: "record_post_approval_decline",
      approvalStands: true,
      reason: "first_approval_stands",
    };
  }

  if (currentStatus === "DECLINED" && (incomingAction === "accept" || incomingAction === "amend")) {
    return {
      outcome: "refuse_closed_declined",
      error: "recommendation_closed_declined",
      reason:
        "This recommendation was already closed by an earlier decline; a new recommendation will be raised if fresh evidence arrives.",
    };
  }

  return { outcome: "proceed" };
}
