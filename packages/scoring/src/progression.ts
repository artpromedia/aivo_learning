/** Reviewable candidate thresholds, NOT calibrated mastery or approved efficacy. */
export const PROGRESSION_POLICY = {
  policyVersion: "candidate-policy-v2",
  evidenceVersion: "current-skill-evidence/1",
  qualification: "pending_owner_review",
  ownerApprovalRef: null,
  minItems: 4, minForms: 3, minSessions: 3, minContexts: 2,
  minScore: 0.8, minConfidenceLowerBound: 0.5,
  maxAgeDays: 30, minRetentionHours: 48, windowItems: 12,
} as const;

export interface CurrentSkillEvidence {
  tenantId: string; learnerId: string; subjectKey: string; skillId: string; objectiveId: string;
  curriculumVersionId: string; profileRevisionId: string; language: string; rubricVersion: string;
  observedAt: string; lastIndependentAt: string | null;
  barrier: string | null; exposure: number; latestIndependent: boolean; latestSessionId: string;
  independentCount: number; distinctItems: number; distinctForms: number; distinctSessions: number;
  distinctContexts: number; retention: boolean;
  windowScore: number | null; currentScore: number | null; confidenceLowerBound: number;
}

export function progressionReadiness(e: CurrentSkillEvidence, now = new Date()) {
  const p = PROGRESSION_POLICY;
  const fresh = e.lastIndependentAt !== null && now.getTime() - Date.parse(e.lastIndependentAt) <= p.maxAgeDays * 86_400_000;
  const regression = fresh && e.currentScore !== null && e.currentScore < p.minScore;
  const sufficient = fresh && !e.barrier && e.latestIndependent && e.exposure === 1
    && e.independentCount >= p.minItems && e.distinctItems >= p.minItems
    && e.distinctForms >= p.minForms && e.distinctSessions >= p.minSessions
    && e.distinctContexts >= p.minContexts && e.retention
    && (e.windowScore ?? 0) >= p.minScore && (e.currentScore ?? 0) >= p.minScore
    && e.confidenceLowerBound >= p.minConfidenceLowerBound;
  return { sufficient, regression, fresh,
    // Registration is not owner approval. No deployment flag or parent click can confer it.
    approvedForPromotion: sufficient && Boolean(p.ownerApprovalRef),
    approvedForFade: sufficient && Boolean(p.ownerApprovalRef),
    policyVersion: p.policyVersion, evidenceVersion: p.evidenceVersion, qualification: p.qualification,
  };
}
