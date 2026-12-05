import { randomUUID } from "node:crypto";
import { calibratedConfidence, rankRecommendations } from "./candidate-scoring.js";
import { hasSufficientEvidence } from "./recommendation-policy.js";
import type { LearnerSignal } from "./recommendation-evidence-builder.js";
import { buildEvidenceFromSignals } from "./recommendation-evidence-builder.js";
import {
  CANDIDATE_POLICY_VERSION,
  classifyEvidenceSufficiency,
} from "./progression-candidates.js";
import {
  CARE_TEAM_REGULATION_SUPPORTS,
  HOMEWORK_REGULATION_SUPPORTS,
} from "./regulation-supports.js";
import {
  CLASS_OBJECTIVE_STATUS_METRIC,
  CURRICULUM_SOURCE_FALLBACK_METRIC,
} from "@aivo/aivo-intelligence-contracts";
import {
  dedupKeyFor,
  defaultRequiredRecipients,
  INFORMATIONAL_RECOMMENDATION_TYPES,
  type ProfileRecommendation,
  type ProfileRecommendationType,
  type RequiredRecipient,
} from "./types.js";

export interface GenerateCandidatesInput {
  learnerId: string;
  signals: LearnerSignal[];
  currentProfile: {
    accommodations?: string[];
    functioningLevel?: string;
    deliveryLevel?: string;
    /**
     * Per-subject delivery bands (Wave C, G1) from
     * `curriculum_alignment.delivery_levels`, keyed by the canonical
     * subject key. When present, the upward rule reads the SUBJECT's own
     * band instead of the global one.
     */
    deliveryLevels?: Record<string, string>;
    /** Enrolled grade band — required for upward progression candidates. */
    gradeBand?: string;
    /** ISO time of the last completed baseline — drives rebaseline checks. */
    baselineCompletedAt?: string;
    preferredInteractionModes?: string[];
    sensoryProfile?: Record<string, unknown>;
  };
}

interface Candidate {
  type: ProfileRecommendationType;
  title: string;
  parentSummary: string;
  currentValue: unknown;
  proposedValue: unknown;
  matches: (signals: LearnerSignal[]) => LearnerSignal[];
  /** Dynamic proposal derived from the matched signals (overrides proposedValue). */
  buildProposedValue?: (matched: LearnerSignal[]) => unknown | null;
  /** Dedup scope derived from the matched signals (e.g. subject key). */
  dedupScope?: (matched: LearnerSignal[], learnerId: string) => string | null;
  /** Split multi-subject/objective batches into independent informational cards. */
  groupBy?: (signal: LearnerSignal) => string | null;
  buildParentSummary?: (matched: LearnerSignal[]) => string;
  buildTeacherSummary?: (matched: LearnerSignal[]) => string | null;
  buildRequiredRecipients?: (matched: LearnerSignal[]) => RequiredRecipient[];
  affectsIEP?: boolean;
  affectsInstructionalAccess?: boolean;
  reversible?: boolean;
}

const CANDIDATES: Candidate[] = [
  {
    type: "preferred_surface_change",
    title: "Add scratchpad as a preferred surface",
    parentSummary:
      "Your learner solves more problems correctly when a scratchpad is available. We recommend marking scratchpad as a preferred surface.",
    currentValue: "no_preferred_surface",
    proposedValue: "scratchpad",
    matches: (signals) =>
      signals.filter(
        (s) =>
          s.metric === "scratchpad_success_rate" &&
          typeof s.value === "number" &&
          s.value >= 0.7,
      ),
    reversible: true,
  },
  {
    type: "self_regulation_support_add",
    title: "Add self-regulation prompts during homework",
    parentSummary:
      "Frustration signals during homework suggest self-regulation supports could help. We recommend a short break before hard tasks and doing the first step together.",
    // Concrete supports in the synthesizer's regulation vocabulary (D-F) —
    // never a placeholder "on": the approved list lands verbatim on the
    // governing revision's synthesisProfile.regulationSupports.
    currentValue: null,
    proposedValue: [...HOMEWORK_REGULATION_SUPPORTS],
    matches: (signals) =>
      signals.filter(
        (s) =>
          (s.metric === "homework_frustration_count" &&
            typeof s.value === "number" &&
            s.value >= 2) ||
          (s.metric === "homework_high_eraser" && typeof s.value === "number" && s.value >= 2),
      ),
    reversible: true,
  },
  // E2: the historic "Lower delivery level" rule keyed on
  // `long_text_abandon_rate` ≥ 0.4 — a metric NO producer emits, so it could
  // never fire. Removed with its threshold (nothing else read either). The
  // downward proposal now lives in progression-candidates
  // (buildDownwardDeliveryCandidates, DOWNWARD_DELIVERY_POLICY) on recorded
  // lesson evidence; apply-persistence still resolves a legacy `"lower"`
  // proposedValue so any row persisted by the old rule stays appliable.
  {
    type: "mastery_adjustment",
    title: "Adjust mastery level",
    parentSummary:
      "Recent evidence suggests the recorded mastery level no longer matches your learner's " +
      "demonstrated work. We recommend a small, bounded adjustment so lessons stay well matched.",
    currentValue: "current",
    proposedValue: null,
    // Baseline high-|value| signals OR monitor/regression signals carrying a
    // structured subject + drop payload qualify. The Main Brain monitor's
    // sustained_regression finding arrives as source "regression_check" with
    // metadata { subjectKey, drop, previousMastery, currentMastery } — the
    // same shape as brain-svc's retained durable mapping (its on-demand
    // /regression-check route is retired, E3a). The historic rule required
    // source "baseline" and could never fire.
    matches: (signals) =>
      signals.filter(
        (s) =>
          s.metric === "mastery_signal" &&
          typeof s.value === "number" &&
          ((s.source === "baseline" && Math.abs(s.value) >= 0.7) ||
            ((s.source === "regression_check" || s.source === "monitor") &&
              Math.abs(s.value) >= 0.15 &&
              typeof (s.metadata as { subjectKey?: unknown } | undefined)?.subjectKey ===
                "string")),
      ),
    // The effect layer requires { subjectKey, delta }: direction follows the
    // signal sign, magnitude is clamped by the apply saga to ±0.1.
    buildProposedValue: (matched) => {
      const structured = matched.find(
        (s) =>
          typeof (s.metadata as { subjectKey?: unknown } | undefined)?.subjectKey === "string",
      );
      if (!structured) return null;
      const meta = structured.metadata as { subjectKey: string; drop?: number };
      const magnitude = Math.min(
        0.1,
        Math.abs(typeof meta.drop === "number" ? meta.drop : Number(structured.value) || 0.05),
      );
      const direction =
        structured.source === "regression_check" || Number(structured.value) < 0 ? -1 : 1;
      return { subjectKey: meta.subjectKey, delta: direction * magnitude };
    },
    dedupScope: (matched) => {
      const structured = matched.find(
        (s) =>
          typeof (s.metadata as { subjectKey?: unknown } | undefined)?.subjectKey === "string",
      );
      return structured
        ? (structured.metadata as { subjectKey: string }).subjectKey
        : null;
    },
    affectsInstructionalAccess: true,
    reversible: true,
  },
  // ── Main Brain monitor findings (ADR 0011 Phase 5) ────────────────────
  // Each rule consumes the deterministic monitor's finding signals. An
  // access barrier proposes an ACCESS adjustment — mastery is never
  // downgraded as though ability regressed.
  {
    type: "accommodation_add",
    title: "Adjust how answers can be given",
    parentSummary:
      "Recent misses track with how answers had to be given, not with what your learner " +
      "knows. AIVO has not lowered any ability estimate; it recommends more flexible " +
      "response options (voice, choices, or larger targets) so knowledge can show through.",
    currentValue: "current_access_plan",
    proposedValue: "response_mode_flexibility",
    matches: (signals) => signals.filter((s) => s.metric === "monitor_access_barrier"),
    dedupScope: (matched) =>
      ((matched[0]?.metadata as { subjectKey?: string } | undefined)?.subjectKey ?? null),
    reversible: true,
  },
  {
    type: "tutor_strategy_change",
    title: "Refresh the approach — progress has flattened",
    parentSummary:
      "Progress in this subject has been flat across recent sessions. AIVO recommends a " +
      "strategy refresh (new framing, more worked examples, interest-led practice) — a " +
      "plateau usually means the approach needs a change, not that learning stopped.",
    currentValue: "current",
    proposedValue: { strategy: "plateau_refresh" },
    matches: (signals) => signals.filter((s) => s.metric === "monitor_plateau"),
    dedupScope: (matched) =>
      ((matched[0]?.metadata as { subjectKey?: string } | undefined)?.subjectKey ?? null),
    reversible: true,
  },
  {
    type: "teacher_review_request",
    title: "Review a building-block gap together",
    parentSummary:
      "A prerequisite skill needs attention before the grade-level target will click. AIVO " +
      "is bridging it in lessons and recommends the teacher review it in class too.",
    currentValue: null,
    proposedValue: { review: "prerequisite_gap" },
    matches: (signals) => signals.filter((s) => s.metric === "monitor_prerequisite_gap"),
    dedupScope: (matched) =>
      ((matched[0]?.metadata as { subjectKey?: string } | undefined)?.subjectKey ?? null),
    reversible: true,
  },
  {
    type: "class_objective_update",
    title: "Class objective update",
    parentSummary: "",
    currentValue: null,
    proposedValue: null,
    matches: (signals) =>
      signals.filter((signal) => {
        const metadata = signal.metadata as
          | { coverageState?: string; objectiveText?: string }
          | undefined;
        return (
          signal.source === "lesson" &&
          signal.metric === CLASS_OBJECTIVE_STATUS_METRIC &&
          metadata?.coverageState !== "not_started" &&
          typeof metadata?.objectiveText === "string"
        );
      }),
    groupBy: (signal) => {
      const metadata = signal.metadata as
        | { subjectKey?: string; objectiveId?: string; weekOf?: string }
        | undefined;
      return metadata?.subjectKey && metadata.objectiveId && metadata.weekOf
        ? `${metadata.subjectKey}:${metadata.objectiveId}:${metadata.weekOf}`
        : null;
    },
    buildParentSummary: (matched) => {
      const metadata = matched[0]?.metadata as { objectiveText?: string } | undefined;
      const text = metadata?.objectiveText?.trim() || "a class objective";
      return `Your learner’s class worked on “${text}” this week.`;
    },
    buildTeacherSummary: (matched) => {
      const metadata = matched[0]?.metadata as { objectiveText?: string } | undefined;
      const text = metadata?.objectiveText?.trim() || "a class objective";
      return `Class objective update: “${text}” was part of this week’s class work.`;
    },
    buildProposedValue: (matched) => {
      const metadata = matched[0]?.metadata as Record<string, unknown> | undefined;
      return metadata?.subjectKey &&
        metadata.objectiveId &&
        metadata.objectiveText &&
        metadata.weekOf
        ? { ...metadata }
        : null;
    },
    dedupScope: (matched, learnerId) => {
      const metadata = matched[0]?.metadata as
        | { subjectKey?: string; objectiveId?: string; weekOf?: string }
        | undefined;
      return metadata?.subjectKey && metadata.objectiveId && metadata.weekOf
        ? `${learnerId}:${metadata.subjectKey}:${metadata.objectiveId}:${metadata.weekOf}`
        : null;
    },
    buildRequiredRecipients: () => [{ role: "parent" }, { role: "teacher" }],
    reversible: true,
  },
  {
    type: "curriculum_setup_needed",
    title: "Curriculum setup needed",
    parentSummary: "",
    currentValue: null,
    proposedValue: null,
    matches: (signals) =>
      signals.filter((signal) => signal.source === "curriculum" && signal.metric === CURRICULUM_SOURCE_FALLBACK_METRIC),
    groupBy: (signal) => {
      const metadata = signal.metadata as
        | { subjectKey?: string; fallbackKind?: string; weekOf?: string }
        | undefined;
      const weekOf = metadata?.weekOf ?? signal.occurredAt?.slice(0, 10);
      return metadata?.subjectKey && metadata.fallbackKind && weekOf
        ? `${metadata.subjectKey}:${metadata.fallbackKind}:${weekOf}`
        : null;
    },
    buildParentSummary: (matched) => {
      const metadata = matched[0]?.metadata as
        | { subjectKey?: string; fallbackKind?: string; unmappedObjectiveCount?: number; schoolEnrolled?: boolean }
        | undefined;
      const subject = metadata?.subjectKey || "this subject";
      if (metadata?.schoolEnrolled && metadata.fallbackKind === "unmapped_objectives") {
        const count = Math.max(0, Number(metadata.unmappedObjectiveCount) || 0);
        return `There ${count === 1 ? "is" : "are"} ${count} ${subject} ${count === 1 ? "objective" : "objectives"} without a confirmed mapping. Ask the teacher to map them.`;
      }
      if (metadata?.schoolEnrolled) {
        return `A confirmed curriculum source for ${subject} is still needed. Ask the teacher to map the objectives.`;
      }
      return `Set up a home curriculum for ${subject} to connect lessons with learning objectives.`;
    },
    buildTeacherSummary: (matched) => {
      const metadata = matched[0]?.metadata as {
        subjectKey?: string;
        fallbackKind?: string;
        schoolEnrolled?: boolean;
      } | undefined;
      return metadata?.schoolEnrolled && metadata.fallbackKind === "unmapped_objectives"
        ? `Please confirm the objective mappings for ${metadata.subjectKey || "this subject"}.`
        : null;
    },
    buildProposedValue: (matched) => {
      const metadata = matched[0]?.metadata as Record<string, unknown> | undefined;
      return metadata?.subjectKey &&
        metadata.fallbackKind &&
        typeof metadata.schoolEnrolled === "boolean"
        ? {
            ...metadata,
            action: metadata.schoolEnrolled ? "ask_teacher_to_map_objectives" : "set_up_home_curriculum",
          }
        : null;
    },
    dedupScope: (matched, learnerId) => {
      const metadata = matched[0]?.metadata as
        | { subjectKey?: string; fallbackKind?: string; weekOf?: string }
        | undefined;
      const weekOf = metadata?.weekOf ?? matched[0]?.occurredAt?.slice(0, 10);
      return metadata?.subjectKey && metadata.fallbackKind && weekOf
        ? `${learnerId}:${metadata.subjectKey}:${metadata.fallbackKind}:${weekOf}`
        : null;
    },
    buildRequiredRecipients: (matched) => {
      const metadata = matched[0]?.metadata as { schoolEnrolled?: boolean } | undefined;
      return metadata?.schoolEnrolled ? [{ role: "parent" }, { role: "teacher" }] : [{ role: "parent" }];
    },
    reversible: true,
  },

  // ── Observation-derived candidates (Sprint 5, G1/G2) ──────────────────
  // Fire on signals produced by observation-signal-transformer from
  // teacher/caregiver/therapist observations. Each still requires parent
  // approval and cites the contributing source(s) in its evidence.
  {
    type: "sensory_setting_change",
    title: "Adjust sensory settings",
    parentSummary:
      "Members of the care team have reported sensory overload. We recommend calmer sensory settings (reduced motion, quieter audio) during sessions.",
    currentValue: "default",
    proposedValue: "calm",
    matches: (signals) => signals.filter((s) => s.metric.endsWith("_reports_sensory_overload")),
    reversible: true,
  },
  {
    type: "self_regulation_support_add",
    title: "Add self-regulation support (care-team reported)",
    parentSummary:
      "Care-team observations point to focus or self-regulation difficulty. We recommend movement breaks and a visual timer during sessions.",
    currentValue: null,
    proposedValue: [...CARE_TEAM_REGULATION_SUPPORTS],
    matches: (signals) =>
      signals.filter(
        (s) =>
          s.metric.endsWith("_reports_focus_drop") ||
          s.metric.endsWith("_reports_regulation_difficulty"),
      ),
    reversible: true,
  },
  {
    type: "tutor_strategy_change",
    title: "Adjust tutor strategy (care-team reported)",
    parentSummary:
      "Care-team observations report lower engagement or academic struggle. We recommend a tutor strategy change (more scaffolding and interest-led framing).",
    currentValue: "current",
    proposedValue: "scaffold_and_interest_led",
    matches: (signals) =>
      signals.filter(
        (s) =>
          s.metric.endsWith("_reports_engagement_drop") ||
          s.metric.endsWith("_reports_academic_struggle"),
      ),
    reversible: true,
  },
];

export function generateRecommendations(input: GenerateCandidatesInput): ProfileRecommendation[] {
  const now = new Date().toISOString();
  const recommendations: ProfileRecommendation[] = [];
  for (const candidate of CANDIDATES) {
    const allMatched = candidate.matches(input.signals);
    const groups = new Map<string, LearnerSignal[]>();
    if (candidate.groupBy) {
      for (const signal of allMatched) {
        const key = candidate.groupBy(signal);
        if (key) groups.set(key, [...(groups.get(key) ?? []), signal]);
      }
    } else if (allMatched.length > 0) {
      groups.set("", allMatched);
    }
    for (const matched of groups.values()) {
      if (
        !INFORMATIONAL_RECOMMENDATION_TYPES.has(candidate.type) &&
        !hasSufficientEvidence(matched)
      ) {
        continue;
      }
      const proposedValue = candidate.buildProposedValue
        ? candidate.buildProposedValue(matched)
        : candidate.proposedValue;
      if (candidate.buildProposedValue && proposedValue == null) continue;
      const evidence = buildEvidenceFromSignals(matched);
      const scope = candidate.dedupScope ? candidate.dedupScope(matched, input.learnerId) : null;
      recommendations.push({
        id: randomUUID(),
        learnerId: input.learnerId,
        // Authoritative tenant scope is stamped by the route/store from the
        // learner row.
        tenantId: "",
        type: candidate.type,
        title: candidate.title,
        parentSummary: candidate.buildParentSummary?.(matched) ?? candidate.parentSummary,
        teacherSummary: candidate.buildTeacherSummary?.(matched) ?? null,
        therapistSummary: null,
        districtCategory: candidate.type,
        currentValue: candidate.currentValue,
        proposedValue,
        confidence: calibratedConfidence(evidence),
        evidenceSufficiency: INFORMATIONAL_RECOMMENDATION_TYPES.has(candidate.type)
          ? "minimal"
          : classifyEvidenceSufficiency(evidence),
        severity: "notice",
        evidence,
        safety: {
          requiresParentApproval: true,
          affectsIEP: candidate.affectsIEP ?? false,
          affectsInstructionalAccess: candidate.affectsInstructionalAccess ?? false,
          reversible: candidate.reversible ?? true,
        },
        status: "PENDING",
        dedupKey: dedupKeyFor(candidate.type, scope),
        // Parent always; teacher for teacher_review_request; caregiver +
        // therapist as INFORM audiences only for regulation/communication
        // support types (CARE_TEAM_INFORM_TYPES — conservative on purpose).
        requiredRecipients:
          candidate.buildRequiredRecipients?.(matched) ?? defaultRequiredRecipients(candidate.type),
        policyVersion: CANDIDATE_POLICY_VERSION,
        createdAt: now,
        updatedAt: now,
      });
    }
  }
  // GL-A7-2: deterministic presentation order — strongest evidence first.
  return rankRecommendations(recommendations);
}
