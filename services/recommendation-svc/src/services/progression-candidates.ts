/**
 * Upward progression + re-baseline candidate rules (adaptive-learning E2E
 * Sprint 4).
 *
 * The static CANDIDATES table adds supports. These dynamic builders move
 * the delivery band in BOTH directions:
 *
 *   - DOWNWARD delivery_level_change (E2): sustained low INDEPENDENT
 *     success on recorded lesson evidence -> lower one subject's band one
 *     step, under the versioned DOWNWARD_DELIVERY_POLICY (see there). Built
 *     by the Main Brain monitor, which holds the per-session evidence.
 *
 *   - UPWARD delivery_level_change: >= UPWARD_MIN_SKILLS distinct skills in
 *     one subject sustained at on-grade level (score >= 0.65, confidence
 *     >= 0.6) while the learner's delivery level is still below their
 *     enrolled grade band -> propose raising the delivery level one band
 *     toward the grade band. Parent approval required; reversible.
 *
 *   - rebaseline_request, when any of:
 *       (a) the last completed baseline is older than REBASELINE_MAX_AGE_DAYS,
 *       (b) >= REBASELINE_LEVEL_SHIFT_SKILLS distinct skills changed level
 *           since the baseline (the placement no longer matches reality), or
 *       (c) stall — >= REBASELINE_STALL_SIGNALS mastery signals in one
 *           subject with average absolute score movement < REBASELINE_STALL_DELTA.
 *
 * Both are deduplicated against existing PENDING recommendations so the
 * per-lesson signal stream can't spam parents with duplicates.
 */
import { randomUUID } from "node:crypto";
import { calibratedConfidence } from "./candidate-scoring.js";
import {
  BASELINE_CORE_V2_GRADE_LADDER,
  BASELINE_EVIDENCE_MAX_AGE_DAYS,
  DELIVERY_POLICY_V2_VERSION,
  GRADE_BANDS,
  canonicalSubjectKey,
  gradeBandIndex,
  isMasteryEligibleForStepUp,
  masteryLevelFromScore,
  normalizeGradeBand,
  projectOperationalBandV2,
  type AuthoredGradeLadder,
  type GradeBand,
} from "@aivo/scoring";
import { buildEvidenceFromSignals, type LearnerSignal } from "./recommendation-evidence-builder.js";
import type { SubjectSessionEvidence } from "./lesson-evidence-window.js";
import { hasSufficientEvidence } from "./recommendation-policy.js";
import { CANDIDATE_POLICY_VERSION, DAY_MS, DOWNWARD_DELIVERY_POLICY_VERSION, progressionExpiresAt } from "./progression-timing.js";
import type { GenerateCandidatesInput } from "./recommendation-generator.js";
import {
  dedupKeyFor,
  defaultRequiredRecipients,
  type EvidenceSufficiency,
  type ProfileRecommendation,
  type RecommendationEvidence,
} from "./types.js";
import {
  compareParentReportWithPlacement,
  parentReportSummary,
  type PlacementParentReport,
} from "./placement-parent-report.js";
import {
  DIFFICULTY_VISIBLE_ROLES,
  isPlacementConsentRecommendation,
  PLACEMENT_PROBE_CHANGE_KIND,
  PLACEMENT_V2_CHANGE_KIND,
} from "./difficulty-approvers.js";

/** Documented sufficiency ladder shared by every candidate factory. */
export function classifyEvidenceSufficiency(
  evidence: RecommendationEvidence[],
): EvidenceSufficiency {
  if (evidence.length === 0) return "insufficient";
  const strongBaseline = evidence.some(
    (e) => e.source === "baseline" && typeof e.value === "number" && Math.abs(e.value) >= 0.7,
  );
  if (evidence.length >= 4 || (strongBaseline && evidence.length >= 2)) return "strong";
  if (evidence.length >= 3 || strongBaseline) return "adequate";
  if (evidence.length >= 2) return "minimal";
  return "insufficient";
}

/** Policy version stamped on generated candidates (threshold registry). */
export { CANDIDATE_POLICY_VERSION, DOWNWARD_DELIVERY_POLICY_VERSION };

export const UPWARD_MIN_SKILLS = 3;
export const UPWARD_MIN_SCORE = 0.65;
export const UPWARD_MIN_CONFIDENCE = 0.6;
export const UPWARD_MIN_COMPLETED_SESSIONS = 2;
export const SUBJECT_COOLDOWN_DAYS = 14;

export interface CompletedProgressionEvidence {
  subjectKey: string;
  skillId: string;
  sessionId: string;
}
/**
 * Above-grade stretch (Phase 1, G4). The documented product decision is that
 * stretch beyond the enrolled grade flows through THIS parent-approved loop,
 * never through baseline placement — twice-exceptional learners (common in
 * this population) otherwise hit a hard ceiling at their enrolled grade.
 * The evidence bar is deliberately higher than the below-grade rule:
 * sustained "stretching"-level mastery at ≥ STRETCH_MIN_SCORE, and at most
 * ONE band above the enrolled grade.
 */
export const STRETCH_MIN_SCORE = 0.85;
/**
 * The baseline-evidence age window, owned by @aivo/scoring so the re-baseline
 * trigger and the profile's "stale evidence" state can never disagree
 * (implementation contract §9 Q9). Re-exported under its historical name.
 */
export const REBASELINE_MAX_AGE_DAYS = BASELINE_EVIDENCE_MAX_AGE_DAYS;
export const REBASELINE_LEVEL_SHIFT_SKILLS = 5;
export const REBASELINE_STALL_SIGNALS = 10;
export const REBASELINE_STALL_DELTA = 0.05;

/**
 * DOWNWARD delivery-level policy (E2). The historic "Lower delivery level"
 * rule keyed on `long_text_abandon_rate`, a metric no producer emits, so a
 * downward proposal could never be generated. The rebuilt rule reads the
 * evidence production always records — `adaptive_mastery_evidence`, one row
 * per lesson session x skill with per-response `attempted` / `correct`
 * counts — summarised per subject session (lesson-evidence-window
 * summarizeSubjectSessions).
 *
 * Propose lowering ONE subject's delivery band by ONE band when:
 *   - in EACH of the learner's last `sessionsConsidered` sessions in that
 *     subject, independent success (correct ÷ independently scored
 *     responses) is below `maxIndependentSuccess` — every session, so one
 *     bad session can never trigger it (no single-session regression; a
 *     pooled rate over three sessions could be dragged under the bar by
 *     one session alone);
 *   - each of those sessions has ≥ `minIndependentResponsesPerSession`
 *     independently scored RESPONSES (`countingUnit`: per-response counts
 *     ARE available in the evidence, so the response-level bar applies —
 *     not the ≥ 4-skill-outcome fallback);
 *   - none of those sessions carries an access_barrier row, and no
 *     access_barrier finding is open for the subject (a barrier is never
 *     low ability);
 *   - the subject's current band is above the lowest band;
 *   - no delivery-level change for the subject (or a global one) is
 *     pending, or was applied / decided within `cooldownDays`.
 * Supported responses (scaffold rung > 1, hints, mastered_with_support)
 * never count, in either direction.
 *
 * GOVERNANCE: the owner approved these thresholds in VD9. Changing a number is a policy
 * change: bump DOWNWARD_DELIVERY_POLICY_VERSION (registered in
 * @aivo/aivo-intelligence-contracts POLICY_VERSION_REGISTRY, stamped on
 * every row this rule creates) and record the approver.
 */

export interface DownwardDeliveryPolicy {
  version: typeof DOWNWARD_DELIVERY_POLICY_VERSION;
  /** Independent success must be BELOW this in every considered session. */
  maxIndependentSuccess: number;
  /** The learner's last N sessions in the subject. */
  sessionsConsidered: number;
  /** Independently scored responses each considered session must contain. */
  minIndependentResponsesPerSession: number;
  /** What the per-session minimum counts. */
  countingUnit: "independent_responses";
  /** Subject cooldown after an applied, declined, or expired change. */
  cooldownDays: number;
  /** Bands a single proposal lowers. */
  bandsPerProposal: number;
  approval: {
    status: "approved";
    requiredApprovers: readonly string[];
    approvedBy: string | null;
    approvedAt: string | null;
  };
}

export const DOWNWARD_DELIVERY_POLICY: DownwardDeliveryPolicy = Object.freeze({
  version: DOWNWARD_DELIVERY_POLICY_VERSION,
  maxIndependentSuccess: 0.55,
  sessionsConsidered: 3,
  minIndependentResponsesPerSession: 8,
  countingUnit: "independent_responses" as const,
  cooldownDays: SUBJECT_COOLDOWN_DAYS,
  bandsPerProposal: 1,
  approval: Object.freeze({
    status: "approved" as const,
    requiredApprovers: Object.freeze(["educational_measurement_owner", "product_owner"]),
    approvedBy: "product_owner",
    approvedAt: "2026-12-05",
  }),
});

const ON_GRADE_LEVELS = new Set(["on_grade_level", "stretching"]);

interface MasterySignalMeta {
  skillId?: string;
  subjectId?: string;
  /** Canonical subject key (Wave C, G1) — see @aivo/scoring canonicalSubjectKey. */
  subjectKey?: string;
  /** WS1.4: grade band of the skill assessed (must be >= deliveryBand to count toward step-up). */
  skillGradeBand?: string;
  levelBefore?: string;
  levelAfter?: string;
  before?: number;
  after?: number;
  confidence?: number;
  /**
   * "snapshot" marks current-state evidence the emitter includes alongside a
   * real movement (e.g. the subject's other on-grade skills) so the upward
   * rule can see sustained mastery from single-skill lessons. Snapshots
   * carry no movement and are EXCLUDED from the rebaseline level-shift and
   * stall computations.
   */
  kind?: string;
}

function masterySignals(signals: LearnerSignal[]): Array<LearnerSignal & { meta: MasterySignalMeta }> {
  return signals
    .filter((s) => s.metric === "mastery_signal" && typeof s.value === "number")
    .map((s) => ({ ...s, meta: (s.metadata ?? {}) as MasterySignalMeta }));
}

function newRecommendation(
  input: Pick<GenerateCandidatesInput, "learnerId">,
  fields: Pick<
    ProfileRecommendation,
    "type" | "title" | "parentSummary" | "currentValue" | "proposedValue" | "evidence"
  > & {
    affectsInstructionalAccess?: boolean;
    dedupScope?: string | null;
    /** Registered policy id for the row (defaults to CANDIDATE_POLICY_VERSION). */
    policyVersion?: string;
    requiredRecipients?: ProfileRecommendation["requiredRecipients"];
  },
  at = new Date(),
): ProfileRecommendation {
  const now = at.toISOString();
  const policyVersion = fields.policyVersion ?? CANDIDATE_POLICY_VERSION;
  return {
    id: randomUUID(),
    learnerId: input.learnerId,
    // Authoritative tenant scope is stamped by the route/store from the
    // learner row; candidates carry an empty placeholder until then.
    tenantId: "",
    type: fields.type,
    title: fields.title,
    parentSummary: fields.parentSummary,
    teacherSummary: null,
    therapistSummary: null,
    districtCategory: fields.type,
    currentValue: fields.currentValue,
    proposedValue: fields.proposedValue,
    confidence: calibratedConfidence(fields.evidence),
    evidenceSufficiency: classifyEvidenceSufficiency(fields.evidence),
    severity: "notice",
    evidence: fields.evidence,
    safety: {
      requiresParentApproval: true,
      affectsIEP: false,
      affectsInstructionalAccess: fields.affectsInstructionalAccess ?? false,
      reversible: true,
    },
    status: "PENDING",
    dedupKey: dedupKeyFor(fields.type, fields.dedupScope ?? null),
    requiredRecipients: fields.requiredRecipients ?? defaultRequiredRecipients(fields.type),
    policyVersion,
    expiresAt:
      fields.type === "delivery_level_change" &&
      (policyVersion === CANDIDATE_POLICY_VERSION || policyVersion === DOWNWARD_DELIVERY_POLICY_VERSION)
        ? progressionExpiresAt(at)
        : undefined,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * UPWARD delivery-level candidates, one per qualifying subject.
 */
export function buildUpwardDeliveryCandidates(
  input: GenerateCandidatesInput,
  completedEvidence: readonly CompletedProgressionEvidence[] = [],
  now = new Date(),
): ProfileRecommendation[] {
  const globalBand = normalizeGradeBand(input.currentProfile?.deliveryLevel);
  const gradeBand = normalizeGradeBand(input.currentProfile?.gradeBand);
  if (!gradeBand) return [];

  const qualifying = masterySignals(input.signals).filter(
    (s) =>
      (s.value as number) >= UPWARD_MIN_SCORE &&
      ON_GRADE_LEVELS.has(s.meta.levelAfter ?? "") &&
      typeof s.meta.confidence === "number" &&
      Number.isFinite(s.meta.confidence) && s.meta.confidence >= UPWARD_MIN_CONFIDENCE,
  );

  // Wave C (G1): group by the canonical subject key when the emitter tagged
  // it (so the candidate raises THAT subject's band); fall back to the raw
  // subjectId for legacy emitters.
  const bySubject = new Map<string, { signals: typeof qualifying; subjectKey?: string }>();
  for (const s of qualifying) {
    const groupKey = s.meta.subjectKey ?? s.meta.subjectId;
    if (!groupKey) continue;
    const entry = bySubject.get(groupKey);
    if (entry) entry.signals.push(s);
    else bySubject.set(groupKey, { signals: [s], subjectKey: s.meta.subjectKey });
  }

  const out: ProfileRecommendation[] = [];
  for (const [groupKey, { signals: rawSubjectSignals, subjectKey }] of bySubject) {
    function evidenceFor(signals: typeof qualifying): RecommendationEvidence[] | undefined {
      if (!signals.some((signal) => signal.meta.kind !== "snapshot")) return;
      const skills = new Set(signals.map((signal) => signal.meta.skillId));
      const sessions = new Set(completedEvidence
        .filter((row) => canonicalSubjectKey(row.subjectKey) === canonicalSubjectKey(groupKey) && skills.has(row.skillId))
        .map((row) => row.sessionId));
      if (sessions.size < UPWARD_MIN_COMPLETED_SESSIONS) return;
      const evidence = buildEvidenceFromSignals(signals);
      if (!hasSufficientEvidence(evidence)) return;
      return evidence.map((item) => ({
        ...item,
        metadata: { ...item.metadata, completedSessionIds: [...sessions] },
      }));
    }
    // The subject's OWN band (per-subject placement) wins over the global.
    const subjectBand = subjectKey
      ? normalizeGradeBand(input.currentProfile?.deliveryLevels?.[subjectKey])
      : null;
    const deliveryBand = subjectBand ?? globalBand;
    if (!deliveryBand) continue;

    // WS1.4: Grade-aware mastery filter — only count mastery evidence when
    // skillGradeBand >= learner's current deliveryBand so mastering lower-grade
    // skills (e.g. grade-3 skills while delivered at grade 4) cannot drive a step-up.
    const subjectSignals = rawSubjectSignals.filter((s) => {
      const eligible = isMasteryEligibleForStepUp({
        skillGradeBand: s.meta.skillGradeBand,
        deliveryBand,
      });
      if (!eligible) return false;
      const gradeAwareLevel = masteryLevelFromScore(s.value as number, {
        skillGradeBand: s.meta.skillGradeBand,
        deliveryBand,
      });
      return ON_GRADE_LEVELS.has(gradeAwareLevel);
    });
    if (subjectSignals.length === 0) continue;

    const atOrAboveGrade = gradeBandIndex(deliveryBand) >= gradeBandIndex(gradeBand);
    if (atOrAboveGrade) {
      // ---- Above-grade stretch: exactly-at-grade only, one band, high bar.
      if (gradeBandIndex(deliveryBand) !== gradeBandIndex(gradeBand)) continue;
      if (gradeBandIndex(gradeBand) >= GRADE_BANDS.length - 1) continue; // already grade 12
      const stretchSignals = subjectSignals.filter(
        (s) =>
          s.meta.levelAfter === "stretching" && (s.value as number) >= STRETCH_MIN_SCORE,
      );
      const stretchSkills = new Set(stretchSignals.map((s) => s.meta.skillId).filter(Boolean));
      if (stretchSkills.size < UPWARD_MIN_SKILLS) continue;
      const stretchEvidence = evidenceFor(stretchSignals);
      if (!stretchEvidence) continue;
      const stretchBand = GRADE_BANDS[gradeBandIndex(gradeBand) + 1] as GradeBand;
      const subjectId = stretchSignals[0]?.meta.subjectId ?? groupKey;
      out.push(
        newRecommendation(input, {
          type: "delivery_level_change",
          title: "Offer stretch material — one grade ahead",
          parentSummary:
            `Your learner is consistently exceeding grade-level expectations on ` +
            `${stretchSkills.size} skills in this subject. We recommend offering material one ` +
            `grade ahead (grade ${stretchBand}) in this subject so they stay challenged. ` +
            `Their enrolled grade does not change, and this is easy to reverse.`,
          currentValue: deliveryBand,
          proposedValue: {
            subjectId,
            ...(subjectKey ? { subjectKey } : {}),
            from: deliveryBand,
            to: stretchBand,
          },
          evidence: stretchEvidence,
          affectsInstructionalAccess: true,
          dedupScope: groupKey,
          requiredRecipients: DIFFICULTY_VISIBLE_ROLES.map((role) => ({ role })),
        }, now),
      );
      continue;
    }

    const nextBand = GRADE_BANDS[
      Math.min(gradeBandIndex(deliveryBand) + 1, gradeBandIndex(gradeBand))
    ] as GradeBand;

    const distinctSkills = new Set(subjectSignals.map((s) => s.meta.skillId).filter(Boolean));
    if (distinctSkills.size < UPWARD_MIN_SKILLS) continue;
    const evidence = evidenceFor(subjectSignals);
    if (!evidence) continue;
    const subjectId = subjectSignals[0]?.meta.subjectId ?? groupKey;
    out.push(
      newRecommendation(input, {
        type: "delivery_level_change",
        title: "Raise delivery level — sustained mastery",
        parentSummary:
          `Your learner has mastered ${distinctSkills.size} skills at grade level in this subject ` +
          `while working below their enrolled grade. We recommend raising the delivery level one ` +
          `band (toward grade ${gradeBand}) so the material keeps pace with them.`,
        currentValue: deliveryBand,
        proposedValue: {
          subjectId,
          ...(subjectKey ? { subjectKey } : {}),
          from: deliveryBand,
          to: nextBand,
        },
        evidence,
        affectsInstructionalAccess: true,
        dedupScope: groupKey,
        requiredRecipients: DIFFICULTY_VISIBLE_ROLES.map((role) => ({ role })),
      }, now),
    );
  }
  return out;
}

/**
 * Re-baseline candidate (at most one), per the three trigger conditions.
 */
export function buildRebaselineCandidate(
  input: GenerateCandidatesInput,
  now: Date = new Date(),
): ProfileRecommendation | null {
  const mastery = masterySignals(input.signals);

  // (a) Baseline age.
  const completedAtIso = input.currentProfile?.baselineCompletedAt;
  if (completedAtIso) {
    const ageDays = (now.getTime() - new Date(completedAtIso).getTime()) / 86_400_000;
    if (Number.isFinite(ageDays) && ageDays >= REBASELINE_MAX_AGE_DAYS) {
      return newRecommendation(input, {
        type: "rebaseline_request",
        title: "Time for a fresh baseline",
        parentSummary:
          `It has been ${Math.floor(ageDays)} days since the last baseline. A fresh, short ` +
          `check-in (seeded from what we already know) keeps lessons matched to your learner's ` +
          `current level.`,
        currentValue: completedAtIso,
        proposedValue: { reason: "baseline_age", ageDays: Math.floor(ageDays) },
        evidence: buildEvidenceFromSignals([
          {
            source: "baseline",
            metric: "baseline_age_days",
            value: Math.floor(ageDays),
            summary: `Last baseline completed ${Math.floor(ageDays)} days ago.`,
            occurredAt: completedAtIso,
          },
        ]),
      });
    }
  }

  // (b) Level shifts since the baseline (snapshots carry no movement).
  const shifted = mastery.filter(
    (s) =>
      s.meta.kind !== "snapshot" &&
      s.meta.levelBefore &&
      s.meta.levelAfter &&
      s.meta.levelBefore !== s.meta.levelAfter,
  );
  const shiftedSkills = new Set(shifted.map((s) => s.meta.skillId).filter(Boolean));
  if (shiftedSkills.size >= REBASELINE_LEVEL_SHIFT_SKILLS) {
    const evidence = buildEvidenceFromSignals(shifted);
    if (hasSufficientEvidence(evidence)) {
      return newRecommendation(input, {
        type: "rebaseline_request",
        title: "Re-baseline — placement has moved",
        parentSummary:
          `${shiftedSkills.size} skills have changed level since the last baseline, so the ` +
          `original placement no longer reflects your learner. A short re-baseline (seeded from ` +
          `current estimates) will recalibrate their lessons.`,
        currentValue: "baseline_placement",
        proposedValue: { reason: "level_shift", skillsChanged: shiftedSkills.size },
        evidence,
      });
    }
  }

  // (c) Stall within one subject (movement signals only — snapshots would
  // register as zero movement and fake a stall).
  const movementSignals = mastery.filter((s) => s.meta.kind !== "snapshot");
  const bySubject = new Map<string, typeof movementSignals>();
  for (const s of movementSignals) {
    const subjectId = s.meta.subjectId;
    if (!subjectId) continue;
    const list = bySubject.get(subjectId);
    if (list) list.push(s);
    else bySubject.set(subjectId, [s]);
  }
  for (const [, subjectSignals] of bySubject) {
    if (subjectSignals.length < REBASELINE_STALL_SIGNALS) continue;
    const deltas = subjectSignals
      .filter((s) => typeof s.meta.before === "number" && typeof s.meta.after === "number")
      .map((s) => Math.abs((s.meta.after as number) - (s.meta.before as number)));
    if (deltas.length < REBASELINE_STALL_SIGNALS) continue;
    const avgMovement = deltas.reduce((a, b) => a + b, 0) / deltas.length;
    if (avgMovement >= REBASELINE_STALL_DELTA) continue;
    const evidence = buildEvidenceFromSignals(subjectSignals);
    if (!hasSufficientEvidence(evidence)) continue;
    return newRecommendation(input, {
      type: "rebaseline_request",
      title: "Re-baseline — progress has stalled",
      parentSummary:
        `Recent lessons in this subject show very little movement (${subjectSignals.length} ` +
        `sessions, average change under ${REBASELINE_STALL_DELTA}). A short re-baseline can find ` +
        `a better starting point.`,
      currentValue: "baseline_placement",
      proposedValue: { reason: "stall", signals: subjectSignals.length, avgMovement },
      evidence,
    });
  }

  return null;
}

/** Subject targeted by an upward proposal, for PENDING-dedup comparisons. */
function proposedSubject(rec: ProfileRecommendation): string | null {
  const v = rec.proposedValue;
  if (v && typeof v === "object" && "subjectId" in v) {
    return String((v as { subjectId: unknown }).subjectId);
  }
  return null;
}

/** Statuses that suppress a duplicate candidate (open lifecycle scope). */
const OPEN_STATUSES = new Set([
  "CORROBORATING",
  "READY_FOR_REVIEW",
  "PENDING",
  "CHANGES_REQUESTED",
  "APPROVED",
  "AMENDED",
  "APPLYING",
]);

/**
 * Drop candidates that duplicate an existing OPEN recommendation of the
 * same dedup key (falling back to type+subject for legacy rows without
 * one), or that land inside a declined/expired row's cooldown window.
 */
export function dedupeAgainstPending(
  candidates: ProfileRecommendation[],
  existing: ProfileRecommendation[],
  now: Date = new Date(),
): ProfileRecommendation[] {
  const open = existing.filter((r) => OPEN_STATUSES.has(r.status));
  const coolingDown = existing.filter(
    (r) => r.cooldownUntil && new Date(r.cooldownUntil).getTime() > now.getTime(),
  );
  return candidates.filter((candidate) => {
    if (candidate.type === "delivery_level_change" && !isPlacementConsentRecommendation(candidate) &&
        deliveryChangeBlocks(deliverySubjectOf(candidate), existing, now)) return false;
    const duplicate = open.some((p) => {
      if (candidate.dedupKey && p.dedupKey) return p.dedupKey === candidate.dedupKey;
      return (
        p.type === candidate.type &&
        (candidate.type !== "delivery_level_change" ||
          proposedSubject(p) === proposedSubject(candidate))
      );
    });
    if (duplicate) return false;
    const cooled = coolingDown.some(
      (p) => candidate.dedupKey && p.dedupKey === candidate.dedupKey,
    );
    return !cooled;
  });
}

// ── DOWNWARD delivery level (E2) ──────────────────────────────────────────

export interface DownwardDeliveryInput {
  learnerId: string;
  /** Per-subject sessions, oldest → newest (summarizeSubjectSessions). */
  sessionsBySubject: ReadonlyMap<string, readonly SubjectSessionEvidence[]>;
  currentProfile: {
    deliveryLevel?: string;
    deliveryLevels?: Record<string, string>;
    gradeBand?: string;
  };
  /** Subjects with an OPEN access_barrier finding. */
  openAccessBarrierSubjects: ReadonlySet<string>;
  /** The learner's existing recommendations (cooldown + pending checks). */
  existing: readonly ProfileRecommendation[];
}

/** The subject a delivery_level_change row targets; null = global band. */
function deliverySubjectOf(rec: ProfileRecommendation): string | null {
  const v = rec.proposedValue;
  if (v && typeof v === "object") {
    const o = v as { subjectKey?: unknown; subjectId?: unknown };
    if (typeof o.subjectKey === "string" && o.subjectKey) return canonicalSubjectKey(o.subjectKey);
    if (typeof o.subjectId === "string" && o.subjectId) return canonicalSubjectKey(o.subjectId);
  }
  return null;
}

/**
 * A delivery-level change for this subject (or a global one, which moves
 * every subject's fallback band) that blocks a progression proposal in
 * either direction: an open proposal, or a recently closed change.
 */
function deliveryChangeBlocks(
  subjectKey: string | null,
  existing: readonly ProfileRecommendation[],
  now: Date,
): boolean {
  const since = now.getTime() - SUBJECT_COOLDOWN_DAYS * DAY_MS;
  return existing.some((r) => {
    if (r.type !== "delivery_level_change") return false;
    // A placement-consent card changes what grade is taught, not how it is
    // presented (CC5): it neither blocks nor cools down a delivery change.
    if (isPlacementConsentRecommendation(r)) return false;
    const target = deliverySubjectOf(r);
    if (target !== null && subjectKey !== null && target !== subjectKey) return false;
    if (OPEN_STATUSES.has(r.status)) return true;
    const closedAt = r.status === "APPLIED" ? r.appliedAt ?? r.updatedAt
      : r.status === "DECLINED" ? r.decidedAt ?? r.updatedAt
      : r.status === "EXPIRED" ? r.expiresAt ?? r.updatedAt
      : null;
    return closedAt !== null && Date.parse(closedAt) > since;
  });
}

/**
 * DOWNWARD delivery-level candidates, at most one per subject, under
 * DOWNWARD_DELIVERY_POLICY. Pure. Lowers the DELIVERY band only: the
 * proposal carries { subjectKey, from, to } exactly like the upward one,
 * and the apply path writes `delivery_levels[subjectKey]` — the curriculum
 * target (grade_band / enrolled grade / targetCurriculumGrade) is never
 * part of the proposal.
 */
export function buildDownwardDeliveryCandidates(
  input: DownwardDeliveryInput,
  now: Date = new Date(),
): ProfileRecommendation[] {
  const policy = DOWNWARD_DELIVERY_POLICY;
  const globalBand = normalizeGradeBand(input.currentProfile.deliveryLevel);
  const out: ProfileRecommendation[] = [];
  for (const [subjectKey, sessions] of input.sessionsBySubject) {
    if (sessions.length < policy.sessionsConsidered) continue;
    const window = sessions.slice(-policy.sessionsConsidered);
    const qualifies = window.every(
      (s) =>
        s.independentResponses >= policy.minIndependentResponsesPerSession &&
        s.accessBarrierRows === 0 &&
        s.independentCorrect / s.independentResponses < policy.maxIndependentSuccess,
    );
    if (!qualifies) continue;
    if (input.openAccessBarrierSubjects.has(subjectKey)) continue;

    const subjectBand = normalizeGradeBand(input.currentProfile.deliveryLevels?.[subjectKey]);
    const band = subjectBand ?? globalBand;
    if (!band) continue;
    const idx = gradeBandIndex(band);
    if (idx <= 0) continue; // already the lowest band
    if (deliveryChangeBlocks(subjectKey, input.existing, now)) continue;
    const lower = GRADE_BANDS[Math.max(0, idx - policy.bandsPerProposal)] as GradeBand;

    const responses = window.reduce((a, s) => a + s.independentResponses, 0);
    const correct = window.reduce((a, s) => a + s.independentCorrect, 0);
    const signals: LearnerSignal[] = window.map((s) => ({
      source: "lesson",
      metric: "independent_success_rate",
      value: Math.round((s.independentCorrect / s.independentResponses) * 10_000) / 10_000,
      summary:
        `${s.independentCorrect} of ${s.independentResponses} ${subjectKey} answers correct ` +
        `without help in one session.`,
      occurredAt: s.at.toISOString(),
      metadata: {
        sessionId: s.sessionId,
        subjectKey,
        independentResponses: s.independentResponses,
        independentCorrect: s.independentCorrect,
        supportedRows: s.supportedRows,
        accessBarrierRows: s.accessBarrierRows,
        evidenceIds: s.evidenceIds,
        policyVersion: policy.version,
      },
    }));
    const evidence = buildEvidenceFromSignals(signals);
    if (!hasSufficientEvidence(evidence)) continue;
    const pct = Math.round((correct / responses) * 100);
    out.push(
      newRecommendation(input, {
        type: "delivery_level_change",
        title: "Lower delivery level — a gentler step for now",
        parentSummary:
          `In the last ${window.length} ${subjectKey} sessions, your learner answered ` +
          `${correct} of ${responses} questions correctly without help (${pct}%), and each of ` +
          `those sessions was hard going on its own. Answers given with hints or extra support ` +
          `were not counted against them, and none of these sessions showed a problem with how ` +
          `answers had to be given. We recommend presenting ${subjectKey} material one level ` +
          `lower (grade ${lower} instead of grade ${band}) for now, so lessons rebuild ` +
          `confidence. Their grade-level goal does not change, and this is easy to reverse.`,
        currentValue: band,
        proposedValue: {
          subjectId: subjectKey,
          subjectKey,
          from: band,
          to: lower,
          direction: "lower",
          policyVersion: policy.version,
        },
        evidence,
        affectsInstructionalAccess: true,
        dedupScope: subjectKey,
        policyVersion: policy.version,
        requiredRecipients: DIFFICULTY_VISIBLE_ROLES.map((role) => ({ role })),
      }, now),
    );
  }
  return out;
}

export interface PlacementV2ConsentInput {
  learnerId: string;
  tenantId?: string;
  enrolledGrade: string;
  /** Per-subject baseline θ values (from the authored grade ladder). */
  subjectThetas: Record<string, number>;
  /** Currently served per-subject delivery bands (empty/partial for a new baseline). */
  currentDeliveryLevels?: Record<string, string | null | undefined>;
  /** Global currently served delivery level fallback (if subject key absent). */
  currentGlobalDeliveryLevel?: string | null;
  /** Authored grade ladder (defaults to BASELINE_CORE_V2_GRADE_LADDER). */
  ladder?: Readonly<AuthoredGradeLadder>;
  /**
   * When true (new baseline finalized after WS1.2), emit a parent-consent
   * recommendation for EVERY measured subject even if no prior band was served,
   * so no first v2 placement serves without parent consent.
   */
  isNewBaseline?: boolean;
  /** Optional baseline session/evidence id for audit traceability. */
  baselineSessionId?: string;
  /** J4: the latest completed parent assessment's reported comfort per domain. */
  parentReport?: PlacementParentReport | null;
  now?: Date;
}

/**
 * WS1.2 (Decision D2): Compute delivery-policy/2 next to the learner's current
 * band for every subject. Wherever v2 differs from the current band — or on
 * every measured subject for a newly finalized baseline — emit a parent-only
 * placement-change recommendation through the recommendation pipeline.
 *
 * Until the parent approves, the learner keeps the current band (default served
 * policy unchanged). Once approved, `persistAppliedRecommendation` writes the
 * governed placement revision and `delivery_levels[subject]` automatically with
 * no further manual step.
 */
export function buildPlacementV2ConsentCandidates(
  input: PlacementV2ConsentInput,
): ProfileRecommendation[] {
  const enrolledBand = normalizeGradeBand(input.enrolledGrade);
  if (!enrolledBand) return [];

  const ladder = input.ladder ?? BASELINE_CORE_V2_GRADE_LADDER;
  const now = (input.now ?? new Date()).toISOString();
  const out: ProfileRecommendation[] = [];
  const seenSubjects = new Set<string>();

  for (const [rawSubject, theta] of Object.entries(input.subjectThetas)) {
    if (typeof theta !== "number" || !Number.isFinite(theta)) continue;
    const subjectKey = canonicalSubjectKey(rawSubject);
    if (!subjectKey || seenSubjects.has(subjectKey)) continue;
    seenSubjects.add(subjectKey);

    const v2 = projectOperationalBandV2(theta, enrolledBand, ladder);
    const currentRaw =
      input.currentDeliveryLevels?.[subjectKey] ??
      input.currentDeliveryLevels?.[rawSubject] ??
      input.currentGlobalDeliveryLevel ??
      null;
    const currentBand = normalizeGradeBand(currentRaw);

    // Emit when v2 differs from current band, OR for a new baseline requiring
    // explicit parent consent before the first placement is served.
    const differs = currentBand !== v2.band;
    if (!differs && !input.isNewBaseline) continue;

    const evidence: RecommendationEvidence[] = [
      {
        source: "baseline",
        metric: "baseline_theta",
        value: Math.round(theta * 1000) / 1000,
        summary:
          `Baseline measurement for ${subjectKey} (θ=${theta.toFixed(2)}) places functional ` +
          `level at grade ${v2.band} under ${DELIVERY_POLICY_V2_VERSION}` +
          (currentBand ? ` (currently served at grade ${currentBand})` : "") +
          `.`,
        occurredAt: now,
        metadata: {
          subjectKey,
          enrolledBand,
          beforeBand: currentBand,
          afterBand: v2.band,
          policyVersion: DELIVERY_POLICY_V2_VERSION,
          ...(input.baselineSessionId ? { baselineSessionId: input.baselineSessionId } : {}),
        },
      },
    ];

    // J4: the approver sees where the parent's report and the baseline disagree.
    const comparison = compareParentReportWithPlacement(subjectKey, v2.band, enrolledBand, input.parentReport);
    if (comparison) {
      evidence.push({
        source: "parent_observation",
        contributorRole: "parent",
        metric: "parent_report_vs_baseline",
        value: comparison.agreement,
        summary: parentReportSummary(comparison),
        occurredAt: now,
        metadata: {
          ...comparison,
          ...(input.parentReport?.assessmentId ? { parentAssessmentId: input.parentReport.assessmentId } : {}),
          ...(input.parentReport?.submitterRelationship
            ? { submitterRelationship: input.parentReport.submitterRelationship }
            : {}),
        },
      });
    }
    const disagreement = comparison?.agreement === "disagrees" ? ` ${parentReportSummary(comparison)}` : "";

    const rec = newRecommendation(
      { learnerId: input.learnerId },
      {
        type: "delivery_level_change",
        title: currentBand
          ? `Update ${subjectKey} placement to grade ${v2.band} (parent consent required)`
          : `Confirm initial ${subjectKey} placement at grade ${v2.band} (parent consent required)`,
        parentSummary: currentBand
          ? `Our updated placement scale (${DELIVERY_POLICY_V2_VERSION}) shows your learner's ` +
            `${subjectKey} functional level is grade ${v2.band} (currently set to grade ${currentBand}, ` +
            `enrolled grade ${enrolledBand}). Approve to apply grade ${v2.band} automatically on the next lesson.` +
            disagreement
          : `Your learner's baseline places ${subjectKey} at grade ${v2.band} ` +
            `(enrolled grade ${enrolledBand}, ${DELIVERY_POLICY_V2_VERSION}). ` +
            `Approve to activate this placement automatically on the next lesson.` + disagreement,
        currentValue: currentBand ?? enrolledBand,
        proposedValue: {
          subjectId: subjectKey,
          subjectKey,
          from: currentBand ?? enrolledBand,
          to: v2.band,
          beforeBand: currentBand,
          afterBand: v2.band,
          policyVersion: DELIVERY_POLICY_V2_VERSION,
          changeKind: PLACEMENT_V2_CHANGE_KIND,
          requiresParentConsent: true,
          ...(comparison ? { parentReportAgreement: comparison.agreement } : {}),
        },
        evidence,
        affectsInstructionalAccess: true,
        dedupScope: `placement_v2:${subjectKey}`,
        policyVersion: DELIVERY_POLICY_V2_VERSION,
        // D2 consent is decided under the D3 approver rule, so every role
        // that may approve is informed.
        requiredRecipients: DIFFICULTY_VISIBLE_ROLES.map((role) => ({ role })),
      },
    );
    if (input.tenantId) rec.tenantId = input.tenantId;
    out.push(rec);
  }

  return out;
}

export interface PlacementProbeConsentInput {
  learnerId: string;
  tenantId?: string;
  subjectKey: string;
  /** The coarse band the completed probe lesson produced. */
  band: string;
  /** The band served before the probe (the enrolled-grade backfill). */
  currentBand?: string | null;
  /** Why the subject needed a probe (`insufficient_items` | `not_measured`). */
  reason?: string | null;
  sessionId?: string;
  now?: Date;
}

/**
 * J4 / D2: a completed placement probe proposes its subject's starting band
 * as a PENDING placement recommendation, decided under the same D3 approver
 * rule as the baseline's placement, instead of writing the band silently.
 */
export function buildPlacementProbeConsentCandidate(
  input: PlacementProbeConsentInput,
): ProfileRecommendation | null {
  const subjectKey = canonicalSubjectKey(input.subjectKey);
  const band = normalizeGradeBand(input.band);
  if (!subjectKey || !band) return null;
  const currentBand = normalizeGradeBand(input.currentBand ?? null);
  const now = (input.now ?? new Date()).toISOString();
  const rec = newRecommendation(
    { learnerId: input.learnerId },
    {
      type: "delivery_level_change",
      title: `Confirm ${subjectKey} starting level at grade ${band} (placement probe)`,
      parentSummary:
        `The baseline had no ${subjectKey} questions for your learner, so their first ${subjectKey} ` +
        `lesson worked as a short placement check. It suggests starting at grade ${band}` +
        (currentBand ? ` (currently set to grade ${currentBand})` : "") +
        `. This is a coarse, provisional level from one lesson. Approve to use it from the next lesson.`,
      currentValue: currentBand,
      proposedValue: {
        subjectId: subjectKey,
        subjectKey,
        from: currentBand,
        to: band,
        beforeBand: currentBand,
        afterBand: band,
        changeKind: PLACEMENT_PROBE_CHANGE_KIND,
        requiresParentConsent: true,
      },
      evidence: [
        {
          source: "lesson",
          metric: "placement_probe_band",
          value: band,
          summary: `Placement probe lesson for ${subjectKey} suggested grade ${band}.`,
          occurredAt: now,
          metadata: {
            subjectKey,
            beforeBand: currentBand,
            afterBand: band,
            ...(input.reason ? { probeReason: input.reason } : {}),
            ...(input.sessionId ? { lessonSessionId: input.sessionId } : {}),
          },
        },
      ],
      affectsInstructionalAccess: true,
      dedupScope: `placement_probe:${subjectKey}`,
      requiredRecipients: DIFFICULTY_VISIBLE_ROLES.map((role) => ({ role })),
    },
  );
  if (input.tenantId) rec.tenantId = input.tenantId;
  return rec;
}
