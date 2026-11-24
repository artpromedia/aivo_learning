import type { Receipt, Source } from "@aivo/prelearner/domain";
import type {
  LoadedBaselineReadiness,
  ReadinessRequirementEntry,
} from "./baseline-readiness.js";

/** Bridge the old readiness snapshot to named signed reports. A role-only legacy
 * appointment must be reconciled by its coordinator. A previous assessment row
 * is never evidence for an unresolved or different person. Document obligations survive. */
export function scopePreparationPolicy(
  loaded: LoadedBaselineReadiness,
  receipts: Receipt[],
  source: Source,
  afterStart = false,
): LoadedBaselineReadiness {
  const adultTypes = new Set([
    "parent_assessment",
    "caregiver_assessment",
    "teacher_assessment",
    "therapist_assessment",
  ]);
  const originals = new Map(loaded.requirements.map((r) => [r.id, r]));
  const required: ReadinessRequirementEntry[] = [];
  const cleared = new Set<string>();
  for (const e of loaded.readiness.required) {
    if (!adultTypes.has(e.evidenceType)) {
      required.push(e);
      continue;
    }
    const old = originals.get(e.requirementId);
    if (e.requirementId) cleared.add(e.requirementId);
    const legacySource = old?.source ?? e.source;
    const otherSponsor =
      (source === "district" && legacySource === "parent") ||
      (source === "family" &&
        ["district", "school", "programme"].includes(legacySource));
    if (otherSponsor || afterStart || e.completionStatus === "waived") continue;
    // The system-created family parent is represented by the collection's
    // coordinator row. A district collection has its own teacher coordinator.
    if (
      old?.source === "system" &&
      old.evidenceType === "parent_assessment" &&
      old.relationshipRole === "parent" &&
      (!old.assessorUserId || old.assessorUserId === loaded.learner.parentId)
    )
      continue;
    const byRole: Record<string, string[]> = {
      parent_assessment: ["primary", "second"],
      caregiver_assessment: ["caregiver"],
      teacher_assessment: ["teacher"],
      therapist_assessment: ["therapist"],
    };
    const match =
      old?.assessorUserId &&
      receipts.some(
        (r) =>
          r.respondentId === old.assessorUserId &&
          r.source === source &&
          byRole[e.evidenceType]?.includes(r.role),
      );
    if (!match)
      required.push({
        ...e,
        completionStatus: "pending",
        assessmentStatus: "accepted",
        syncStatus: "none",
        blockingReason: "baseline_required_assessment_incomplete",
      });
  }
  for (const r of receipts)
    required.push({
      requirementId: null,
      evidenceType: "prelearner_submission",
      scope: "member_specific",
      relationshipId: null,
      member: {
        id: r.respondentId,
        displayName: r.respondentName,
        role: r.role,
        discipline: null,
      },
      relationshipStatus: "accepted",
      assessmentStatus: "completed",
      syncStatus: "canonical_complete",
      completionStatus: "completed",
      dueAt: null,
      waiverAllowed: false,
      source: r.source,
      blockingReason: null,
      validity: "prelearner:" + r.submissionId,
    });
  const unresolved = required.filter(
    (r) =>
      r.completionStatus !== "completed" && r.completionStatus !== "waived",
  );
  const blockers = loaded.readiness.blockers.filter(
    (b) => !b.requirementId || !cleared.has(b.requirementId),
  );
  for (const r of unresolved)
    if (
      r.requirementId &&
      !blockers.some((b) => b.requirementId === r.requirementId)
    )
      blockers.push({
        code: r.blockingReason || "baseline_required_assessment_incomplete",
        requirementId: r.requirementId,
        evidenceType: r.evidenceType,
      });
  const independentBlocker = blockers.some((b) => !b.requirementId);
  return {
    ...loaded,
    satisfiedEvidence: loaded.satisfiedEvidence.filter(
      (e) => !cleared.has(e.requirementId),
    ),
    readiness: {
      ...loaded.readiness,
      required,
      optional: loaded.readiness.optional.filter(
        (e) => !adultTypes.has(e.evidenceType),
      ),
      blockers,
      nextActions: loaded.readiness.nextActions.filter(
        (a) => !a.requirementId || !cleared.has(a.requirementId),
      ),
      canStart: !independentBlocker && !unresolved.length,
      canFinalize: !independentBlocker && !unresolved.length,
      status:
        independentBlocker || unresolved.length
          ? "waiting_for_required_inputs"
          : "ready",
    },
  };
}
