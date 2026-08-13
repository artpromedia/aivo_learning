/**
 * Federal-baseline compliance pack evaluator (pure domain core).
 *
 * Evaluates `FEDERAL_BASELINE_PACK` (compliance/packs/federal-baseline.ts)
 * against ONE version's typed content plus its meeting/consent context and
 * returns `IepComplianceResult`-shaped findings (contracts domain-process.ts).
 * A finding is never a legal-compliance verdict — it feeds the version
 * activation gate (versions.ts) and human remediation tasks.
 *
 * Scope (wave 1): required SECTIONS (does the version's typed content carry
 * the section) and required ROLES (was the recorded meeting attended/excused
 * by every required role) and CONSENT rules ahead of activation. PWN content
 * requirements and progress-report cadence are pack data available here for
 * a future wave; they are not evaluated as activation-blocking findings yet
 * because PWN issuance and report scheduling are separate processes from
 * version content (see versions.ts activation-gate comment).
 */
import type { ComplianceFindingSeverity, ComplianceRuleLayer } from "@aivo/iep-contracts";
import { FEDERAL_BASELINE_PACK } from "./packs/federal-baseline.js";

export interface ComplianceFinding {
  ruleId: string;
  ruleLayer: ComplianceRuleLayer;
  severity: ComplianceFindingSeverity;
  passed: boolean;
  finding?: string;
}

/** Predicate keys `requiredSections[].appliesWhen` resolves against. */
export interface Applicability {
  alternateAssessment: boolean;
  transitionAge: boolean;
  ageOfMajorityWindow: boolean;
  /** True only for the plan's FIRST activation ("initial provision of services"). */
  initialActivation: boolean;
}

export interface EvaluateVersionInput {
  applicability: Applicability;
  presentLevels: { area: string; narrative: string; generalCurriculumImpact?: string | null }[];
  goals: { id: string; objectivesRequired: boolean; measurementPlanId?: string | null }[];
  /** Objective count per goal id — objectives are policy-required only when the goal flags it. */
  objectiveCountByGoalId: Record<string, number>;
  servicePrescriptions: { category: string }[];
  supplementaryAidsCount: number;
  modificationsCount: number;
  placement?: { nonparticipationExplanation?: string | null } | null;
  assessmentParticipation: {
    participation: string;
    accommodations: unknown[];
    alternateAssessmentRationale?: string | null;
  }[];
  transitionPlan?: {
    postsecondaryGoals: unknown[];
    transitionServices: unknown[];
    transitionAssessments: unknown[];
  } | null;
  ageOfMajorityNoticeIssued: boolean;
  specialFactors?: {
    behaviorConsidered: boolean;
    lepConsidered: boolean;
    brailleConsidered: boolean;
    communicationConsidered: boolean;
    assistiveTechnologyConsidered: boolean;
  } | null;
  /** Required TEAM_ROLES member -> whether a required-role seat was attended or validly excused. */
  meetingRoleSatisfied: Record<string, boolean>;
  meetingType?: string;
  /** Consent kind -> latest state, when a consent record exists. */
  consentStateByKind: Record<string, string | undefined>;
}

function applies(appliesWhen: string | undefined, a: Applicability): boolean {
  if (!appliesWhen) return true;
  if (appliesWhen === "alternate_assessment") return a.alternateAssessment;
  if (appliesWhen === "transition_age") return a.transitionAge;
  if (appliesWhen === "age_of_majority_window") return a.ageOfMajorityWindow;
  return true;
}

function sectionPresent(section: string, input: EvaluateVersionInput): { present: boolean; finding?: string } {
  switch (section) {
    case "present_levels": {
      const ok =
        input.presentLevels.length > 0 &&
        input.presentLevels.every((p) => p.narrative.trim().length > 0);
      return ok ? { present: true } : { present: false, finding: "No present-levels narrative on file for this version." };
    }
    case "annual_goals":
      return input.goals.length > 0
        ? { present: true }
        : { present: false, finding: "No annual goals on this version." };
    case "objectives": {
      const missing = input.goals.filter(
        (g) => g.objectivesRequired && (input.objectiveCountByGoalId[g.id] ?? 0) === 0,
      );
      return missing.length === 0
        ? { present: true }
        : { present: false, finding: `${missing.length} goal(s) require benchmarks/objectives but have none.` };
    }
    case "goal_measurement": {
      const missing = input.goals.filter((g) => !g.measurementPlanId);
      return missing.length === 0
        ? { present: true }
        : { present: false, finding: `${missing.length} goal(s) have no team-approved measurement plan.` };
    }
    case "progress_report_schedule":
      // Cadence is a pack-level policy (FEDERAL_BASELINE_PACK.progressReports),
      // not per-version content — always satisfied at the version-content gate.
      return { present: true };
    case "special_education_services": {
      const ok = input.servicePrescriptions.some((s) => s.category === "special_education");
      return ok ? { present: true } : { present: false, finding: "No special-education service line on this version." };
    }
    case "related_services": {
      const ok = input.servicePrescriptions.some((s) => s.category === "related_service");
      return ok ? { present: true } : { present: false, finding: "No related-service line recorded (may be legitimately none)." };
    }
    case "supplementary_aids":
      return input.supplementaryAidsCount > 0
        ? { present: true }
        : { present: false, finding: "No supplementary aids/services recorded (may be legitimately none)." };
    case "program_modifications":
      return input.modificationsCount > 0
        ? { present: true }
        : { present: false, finding: "No program modifications recorded (may be legitimately none)." };
    case "lre_nonparticipation": {
      const ok = !!input.placement?.nonparticipationExplanation?.trim();
      return ok ? { present: true } : { present: false, finding: "LRE nonparticipation explanation is missing." };
    }
    case "assessment_accommodations": {
      const ok = input.assessmentParticipation.length > 0;
      return ok ? { present: true } : { present: false, finding: "No assessment-participation decision on this version." };
    }
    case "alternate_assessment_rationale": {
      const bad = input.assessmentParticipation.some(
        (p) => p.participation === "alternate_assessment" && !p.alternateAssessmentRationale?.trim(),
      );
      return bad
        ? { present: false, finding: "Alternate assessment selected without a rationale." }
        : { present: true };
    }
    case "service_projection": {
      const ok = input.servicePrescriptions.length > 0;
      return ok ? { present: true } : { present: false, finding: "No service line with projected dates/frequency on this version." };
    }
    case "transition_assessment":
      return (input.transitionPlan?.transitionAssessments.length ?? 0) > 0
        ? { present: true }
        : { present: false, finding: "Transition-age learner with no transition assessments on file." };
    case "postsecondary_goals":
      return (input.transitionPlan?.postsecondaryGoals.length ?? 0) > 0
        ? { present: true }
        : { present: false, finding: "Transition-age learner with no postsecondary goals recorded." };
    case "transition_services":
      return (input.transitionPlan?.transitionServices.length ?? 0) > 0
        ? { present: true }
        : { present: false, finding: "Transition-age learner with no transition services recorded." };
    case "age_of_majority_notice":
      return input.ageOfMajorityNoticeIssued
        ? { present: true }
        : { present: false, finding: "Age-of-majority notice has not been issued." };
    case "special_factor_behavior":
      return input.specialFactors?.behaviorConsidered
        ? { present: true }
        : { present: false, finding: "Behavior special factor was not documented as considered." };
    case "special_factor_lep":
      return input.specialFactors?.lepConsidered
        ? { present: true }
        : { present: false, finding: "LEP/language-needs special factor was not documented as considered." };
    case "special_factor_braille":
      return input.specialFactors?.brailleConsidered
        ? { present: true }
        : { present: false, finding: "Braille special factor was not documented as considered." };
    case "special_factor_communication":
      return input.specialFactors?.communicationConsidered
        ? { present: true }
        : { present: false, finding: "Communication special factor was not documented as considered." };
    case "special_factor_at":
      return input.specialFactors?.assistiveTechnologyConsidered
        ? { present: true }
        : { present: false, finding: "Assistive-technology special factor was not documented as considered." };
    default:
      // A pack section this evaluator has no resolver for is a defect in the
      // pack/evaluator pairing, not a silent pass.
      return { present: false, finding: `No evaluator resolver for section "${section}".` };
  }
}

/** Evaluate required SECTIONS against a version's typed content. */
export function evaluateRequiredSections(input: EvaluateVersionInput): ComplianceFinding[] {
  return FEDERAL_BASELINE_PACK.requiredSections
    .filter((rule) => applies(rule.appliesWhen, input.applicability))
    .map((rule) => {
      const { present, finding } = sectionPresent(rule.section, input);
      return {
        ruleId: rule.ruleId,
        ruleLayer: rule.layer,
        severity: rule.severity,
        passed: present,
        finding: present ? undefined : finding,
      };
    });
}

/** Evaluate required meeting ROLES for the plan's initial/annual meeting. */
export function evaluateRequiredRoles(input: EvaluateVersionInput): ComplianceFinding[] {
  return FEDERAL_BASELINE_PACK.requiredRoles
    .filter((rule) => rule.meetingType === "*" || rule.meetingType === input.meetingType)
    .map((rule) => {
      const satisfied = input.meetingRoleSatisfied[rule.role] ?? false;
      return {
        ruleId: rule.ruleId,
        ruleLayer: rule.layer,
        severity: rule.severity,
        passed: satisfied,
        finding: satisfied
          ? undefined
          : `Required role "${rule.role}" was not attended and has no valid excusal for the recorded meeting.`,
      };
    });
}

/**
 * Evaluate CONSENT rules relevant to activation. `initial_services` consent
 * ("informed parental consent before initial provision of services", 34
 * C.F.R. §300.300(b)) is required before the plan's FIRST activation only —
 * an annual-review reactivation of an already-active plan is not "initial
 * provision" again.
 */
export function evaluateConsentRules(input: EvaluateVersionInput): ComplianceFinding[] {
  return FEDERAL_BASELINE_PACK.consentRules
    .filter(
      (rule) =>
        rule.requiredBefore === "iep_activated" &&
        (rule.consentKind !== "initial_services" || input.applicability.initialActivation),
    )
    .map((rule) => {
      const state = input.consentStateByKind[rule.consentKind];
      const passed = state === "granted";
      return {
        ruleId: rule.ruleId,
        ruleLayer: rule.layer,
        severity: rule.severity,
        passed,
        finding: passed ? undefined : `Consent "${rule.consentKind}" is not in a granted state (${state ?? "none on file"}).`,
      };
    });
}

/** Full federal-baseline evaluation used by the version-activation gate. */
export function evaluateFederalBaseline(input: EvaluateVersionInput): ComplianceFinding[] {
  return [
    ...evaluateRequiredSections(input),
    ...evaluateRequiredRoles(input),
    ...evaluateConsentRules(input),
  ];
}

/**
 * Meeting-role readiness (wave 2): the same `FEDERAL_BASELINE_PACK.requiredRoles`
 * rules as `evaluateRequiredRoles`, evaluated directly against ONE meeting's
 * participants + excusals rather than the full version-activation input
 * shape — the route surface (`GET /api/iep/meetings/:id/readiness`) has no
 * version to assemble, only the meeting record itself.
 */
export function evaluateMeetingReadiness(
  meetingType: string,
  satisfaction: Record<string, boolean>,
): ComplianceFinding[] {
  return FEDERAL_BASELINE_PACK.requiredRoles
    .filter((rule) => rule.meetingType === "*" || rule.meetingType === meetingType)
    .map((rule) => {
      const satisfied = satisfaction[rule.role] ?? false;
      return {
        ruleId: rule.ruleId,
        ruleLayer: rule.layer,
        severity: rule.severity,
        passed: satisfied,
        finding: satisfied
          ? undefined
          : `Required role "${rule.role}" was not attended and has no valid (parent-agreed) excusal for this meeting.`,
      };
    });
}
