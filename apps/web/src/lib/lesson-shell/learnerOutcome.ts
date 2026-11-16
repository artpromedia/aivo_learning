import { ageBandFromGrade } from "@aivo/learner-ui/presentation";
import type { AnswerResponse, LessonGoal, PrepareLessonResponse, ResumeUnavailableReason, TaskPurpose } from "@aivo/lesson-shell/client";
import type { TutorReadinessV2 } from "../api/tutor-readiness";
import type { OBSERVATION_LADDER } from "../api/k-observations";
import { deriveLessonReadiness } from "./readiness";
import type { ResumeProgress, SyncState } from "./readiness";

export const LEARNER_OUTCOME_VERSION = "learner-outcome/1" as const;

export type LearnerOutcomeKind = "ready" | "bridge" | "phase" | "limited_evidence" | "unavailable" | "prek_not_observed" | "interrupted";
export type LearnerRegister = "prek" | "k2" | "g38" | "g912";
export type LearnerAction = "start_lesson" | "start_bridge" | "continue" | "return_to_goal" | "practice" | "request_adult_help" | "check_later" | "try_another_play" | "end_activity" | "resume" | "start_fresh" | "keep_place_and_retry" | "baseline";
export type LearnerEvidence = "independent" | "supported" | "guided" | "access_barrier" | "not_observed" | "pending" | "none";
export type LearnerResume =
  | { status: "paused"; session: ResumeProgress }
  | { status: "unavailable"; reason: ResumeUnavailableReason };

export interface LearnerOutcomeInput {
  readiness?: TutorReadinessV2 | null;
  prepareStatus?: PrepareLessonResponse["status"] | null;
  lessonGoal?: LessonGoal | null;
  previousRole?: "bridge";
  step?: { purpose?: TaskPurpose | null; objectiveRole?: "target" | "bridge" | null } | null;
  answer?: Pick<AnswerResponse, "independence" | "validity" | "countsTowardMastery" | "accessBarrier" | "practice" | "reasonCode" | "receipt"> | null;
  prekLevel?: (typeof OBSERVATION_LADDER)[number] | null;
  supports?: PrepareLessonResponse["supports"];
  resume?: LearnerResume | null;
  sync?: SyncState | null;
  register?: LearnerRegister | null;
}

export interface LearnerOutcome {
  version: typeof LEARNER_OUTCOME_VERSION;
  kind: LearnerOutcomeKind;
  phase: TaskPurpose | null;
  register: LearnerRegister | null;
  learner: {
    messageKey: string;
    values: Record<string, string | number>;
    primary: { action: LearnerAction; labelKey: string };
    secondary: { action: LearnerAction; labelKey: string } | null;
  };
  adult: {
    reasonKey: string;
    evidence: LearnerEvidence;
    countsTowardMastery: boolean | null;
    objective: TutorReadinessV2["objective"];
    bridge: { kind: LessonGoal["bridgeKind"]; warmUp: string | null; plannedSessions: LessonGoal["plannedSessions"] } | null;
    responsibleRole: "educator" | "family" | "operator" | null;
    reasons: string[];
  };
  serviceField: string;
}

export function registerForGrade(grade: string | number | null | undefined): LearnerRegister | null {
  const normalized = typeof grade === "string" ? grade.toUpperCase() : grade;
  if (normalized === "ADULT") return null;
  if (normalized === "PRE_K") return "prek";
  switch (ageBandFromGrade(grade)) {
    case "prek2": return "k2";
    case "g35":
    case "g68": return "g38";
    case "g912": return "g912";
    default: return null;
  }
}

function answerEvidence(input: LearnerOutcomeInput): { evidence: LearnerEvidence; counted: boolean | null } {
  const answer = input.answer;
  if (answer) {
    if (answer.validity === "access_barrier" || answer.accessBarrier) return { evidence: "access_barrier", counted: false };
    if (answer.validity === "unscored") return { evidence: "none", counted: false };
    if (answer.independence === "guided" || answer.independence === "supported") return { evidence: answer.independence, counted: false };
    if (answer.practice === "guided") return { evidence: "guided", counted: false };
    if (answer.countsTowardMastery === true && answer.independence === "independent" && answer.validity === "valid") {
      return { evidence: "independent", counted: true };
    }
    return { evidence: "none", counted: answer.countsTowardMastery === false ? false : null };
  }
  switch (input.prekLevel) {
    case "not_observed": return { evidence: "not_observed", counted: null };
    case "prompted":
    case "partner_assisted": return { evidence: "supported", counted: null };
    case "independent": return { evidence: "independent", counted: null };
    default: return { evidence: "pending", counted: null };
  }
}

const READINESS_REASONS = new Set([
  "baseline_required", "consent_required", "not_entitled", "support_not_ready",
  "no_inventory", "objective_unaligned", "model_unqualified", "placement_deferred",
]);

export function resolveLearnerOutcome(input: LearnerOutcomeInput): LearnerOutcome {
  const evidence = answerEvidence(input);
  const goal = input.lessonGoal;
  const reasons = [...(input.readiness?.reasons ?? []), ...(input.supports?.readiness.reasonCodes ?? [])];
  if (input.answer?.reasonCode) reasons.push(input.answer.reasonCode);
  const result: LearnerOutcome = {
    version: LEARNER_OUTCOME_VERSION,
    kind: "ready",
    phase: input.step?.purpose ?? null,
    register: input.register ?? null,
    learner: { messageKey: "", values: {}, primary: { action: "start_lesson", labelKey: "" }, secondary: null },
    adult: {
      reasonKey: "", evidence: evidence.evidence, countsTowardMastery: evidence.counted,
      objective: input.readiness?.objective ?? null,
      bridge: goal?.role === "bridge" || input.step?.objectiveRole === "bridge"
        ? { kind: goal?.bridgeKind ?? null, warmUp: goal?.warmUp ?? null, plannedSessions: goal?.plannedSessions ?? null } : null,
      responsibleRole: null, reasons,
    },
    serviceField: "",
  };
  function finish(kind: LearnerOutcomeKind, action: LearnerAction, reason: string, field: string, role: LearnerOutcome["adult"]["responsibleRole"] = null, secondary: LearnerAction | null = null): LearnerOutcome {
    if (["bridge", "phase", "limited_evidence"].includes(kind) && evidence.evidence === "access_barrier") action = "keep_place_and_retry";
    result.kind = kind;
    result.learner.messageKey = `learnerOutcome.${kind}.${reason}`;
    result.learner.primary = { action, labelKey: `learnerOutcome.actions.${action}` };
    result.learner.secondary = secondary ? { action: secondary, labelKey: `learnerOutcome.actions.${secondary}` } : null;
    result.adult.reasonKey = `learnerOutcome.adult.${reason}`;
    result.adult.responsibleRole = role;
    result.serviceField = field;
    return result;
  }

  // Interrupted > unavailable > not observed > bridge > phase > limited evidence > ready.
  if (input.sync === "offline" || input.sync === "syncing") {
    return finish("interrupted", "keep_place_and_retry", input.sync, `sync=${input.sync}`);
  }
  if (input.resume?.status === "unavailable") {
    const reason = input.resume.reason;
    result.adult.reasons.push(reason);
    return finish("interrupted", reason === "completed" ? "continue" : "start_fresh", reason, `resume.reason=${reason}`);
  }
  if (input.resume?.status === "paused") {
    return finish("interrupted", "resume", "paused", "resume.status=paused", null, "start_fresh");
  }

  const readiness = input.readiness;
  const unknownReason = readiness?.reasons.find((reason) => !READINESS_REASONS.has(reason));
  if (unknownReason !== undefined) return finish("unavailable", "check_later", "unknown_reason", `readinessV2.reasons=${unknownReason}`);
  if (input.supports?.readiness.status === "blocked_recoverable") {
    return finish("unavailable", "request_adult_help", "required_accommodation_unavailable", "supports.readiness.status=blocked_recoverable", "educator");
  }
  const gateReason = readiness?.reasons.find((reason) => ["support_not_ready", "consent_required", "not_entitled", "baseline_required"].includes(reason));
  if (gateReason) {
    if (gateReason === "baseline_required") return finish("unavailable", "baseline", gateReason, `readinessV2.reasons=${gateReason}`);
    return finish("unavailable", "request_adult_help", gateReason === "support_not_ready" ? "required_accommodation_unavailable" : gateReason,
      `readinessV2.reasons=${gateReason}`, gateReason === "support_not_ready" ? "educator" : "family");
  }
  if (input.prepareStatus) {
    const derived = deriveLessonReadiness({ status: input.prepareStatus }, null);
    const field = `prepareStatus=${input.prepareStatus}`;
    if (derived.kind === "not_assessed") return finish("unavailable", "baseline", "baseline_required", field);
    if (derived.kind === "model_outage") return finish("unavailable", "keep_place_and_retry", "tutor_unavailable", field, "operator");
    if (derived.kind === "curriculum_missing") return finish("unavailable", "request_adult_help", "empty_curriculum", field, "educator");
    if (derived.kind === "gated") {
      const status = derived.status;
      const family = status === "subscription_needed" || status === "weekly_limit_reached" || status === "learner_inactive";
      const support = status === "support_unavailable";
      return finish("unavailable", status === "resume" ? "check_later" : "request_adult_help",
        support ? "required_accommodation_unavailable" : status, field, family ? "family" : support || status === "content_variant_unavailable" ? "educator" : "operator");
    }
  }
  if (readiness?.state === "preparing") return finish("unavailable", "check_later", "preparing", "readinessV2.state=preparing");
  if ((readiness?.state === "unavailable" || readiness?.state === "locked") &&
    !(readiness.reasons.length > 0 && readiness.reasons.every((reason) => reason === "placement_deferred"))) {
    const reason = readiness.reasons[0];
    return finish("unavailable", reason ? "request_adult_help" : "check_later", reason ?? readiness.state,
      `readinessV2.state=${readiness.state}`, reason ? "educator" : null);
  }
  if (input.prekLevel === "not_observed") {
    result.adult.evidence = "not_observed";
    result.adult.countsTowardMastery = null;
    return finish("prek_not_observed", "try_another_play", "not_observed", "prekLevel=not_observed", null, "end_activity");
  }

  // The service goal is learner-safe; omit it if a producer sends a grade label.
  if (goal?.goal && !/\bgrades?\b|\b(?:pre[-_ ]?k|kindergarten|k[-–]2|[1-9][0-2]?[-–](?:grade|year))\b|\b(?:[1-9][0-2]?(?:st|nd|rd|th)?)[ -]+grade\b/i.test(goal.goal)) {
    result.learner.values = { goal: goal.goal };
  }
  if (goal?.role === "bridge" || input.step?.objectiveRole === "bridge") {
    return finish("bridge", input.step ? "continue" : "start_bridge", "bridge", goal?.role === "bridge" ? "lessonGoal.role=bridge" : "step.objectiveRole=bridge");
  }
  const reentry = goal?.role === "target" && input.previousRole === "bridge";
  if (input.step?.purpose) {
    return finish("phase", evidence.evidence === "access_barrier" ? "keep_place_and_retry" : reentry ? "return_to_goal" : "continue",
      evidence.evidence === "access_barrier" ? "access_barrier" : input.step.purpose, `step.purpose=${input.step.purpose}`);
  }
  if (input.prepareStatus === "placement_deferred" || readiness?.reasons.includes("placement_deferred")) {
    return finish("limited_evidence", "start_lesson", "placement_deferred", input.prepareStatus === "placement_deferred" ? "prepareStatus=placement_deferred" : "readinessV2.reasons=placement_deferred");
  }
  if (readiness?.state === "practice_only") return finish("limited_evidence", "practice", "estimate_pending", "readinessV2.state=practice_only");
  if (input.answer && (evidence.counted === false || evidence.evidence === "access_barrier")) {
    return finish("limited_evidence", evidence.evidence === "access_barrier" ? "keep_place_and_retry" : "practice",
      evidence.evidence === "access_barrier" ? "access_barrier" : "not_counted",
      input.answer.accessBarrier ? "answer.accessBarrier=present" : input.answer.validity === "access_barrier" ? "answer.validity=access_barrier"
        : input.answer.countsTowardMastery === false ? "answer.countsTowardMastery=false"
          : input.answer.validity === "unscored" ? "answer.validity=unscored"
            : input.answer.practice === "guided" ? "answer.practice=guided" : `answer.independence=${input.answer.independence}`);
  }
  if (reentry) return finish("ready", "return_to_goal", "return_to_goal", "lessonGoal.role=target;previousRole=bridge");
  if (input.prepareStatus === "ready" || (readiness?.state === "ready" && readiness.objective)) {
    return finish("ready", "start_lesson", "ready", input.prepareStatus === "ready" ? "prepareStatus=ready" : "readinessV2.state=ready");
  }
  return finish("unavailable", "check_later", "pending", "readinessV2=absent_or_no_objective");
}
