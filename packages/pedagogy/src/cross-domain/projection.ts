/**
 * shared-capability-projection/v1 — what one authorized learner's committed
 * source evidence can safely tell ANOTHER domain's lesson.
 *
 * Learner-scoped and derived: it is recomputed from qualified observations
 * the existing evidence owners already hold (lesson outcomes, mastery
 * observations). It is not a truth store and never a global ability label.
 *
 * Three things are kept apart:
 *   - per-skill source evidence: independent vs supported, correct vs not,
 *     recency, and the evidence ids — sufficient only for THAT skill;
 *   - access/language context: decoding (text read by the learner) and oral
 *     comprehension (the same kind of content heard) are separate facets.
 *     They carry a status (measured / provisional / not_assessed), never a
 *     numeric grade, and never a reading band copied into another subject;
 *   - nothing about "how the learner learns" as a fixed trait: strategy
 *     usefulness lives in transfer hypotheses (trial.ts), bound to contexts.
 */

export const SHARED_CAPABILITY_PROJECTION_SCHEMA = "shared-capability-projection/v1" as const;

/** One qualified, committed observation from an evidence owner. */
export interface SourceObservation {
  /** Stable id from the owning store (e.g. `<sessionId>:step:<stepId>`). */
  evidenceId: string;
  tenantId: string;
  learnerId: string;
  /** Canonical subject slug (brand LEARNER_SUBJECTS / catalogue subject). */
  subject: string;
  /** Canonical catalogue skill id (normalized). */
  skillId: string;
  result: "correct" | "incorrect" | "support" | "accepted";
  /** Independence as the owning runtime classified it. */
  independence: "independent" | "guided" | "supported";
  /** Supports actually delivered on the item (support-catalog keys). */
  supportsDelivered: readonly string[];
  /**
   * Whether `supportsDelivered` is known for THIS item (a per-step delivery
   * record, or a session where read-aloud was not available at all). An item
   * whose delivery is unknown still counts as skill evidence but is left out
   * of the decoding / oral-comprehension facets — never guessed into one.
   * Absent = known (observations built before the field existed).
   */
  deliveryKnown?: boolean;
  observedAt: string;
  /** False when the owner later corrected/retracted it — excluded, never deleted. */
  valid: boolean;
}

export type SkillEvidenceStatus = "evidenced" | "mixed" | "insufficient" | "stale";

export interface SkillEvidence {
  subject: string;
  skillId: string;
  independentCorrect: number;
  independentIncorrect: number;
  supportedOrGuided: number;
  lastObservedAt: string | null;
  status: SkillEvidenceStatus;
  evidenceIds: string[];
}

export type AccessFacetStatus = "measured" | "provisional" | "not_assessed";

export interface AccessFacet {
  status: AccessFacetStatus;
  /** Whether the learner did well on this facet in the qualifying window. */
  observedOutcome: "strong" | "difficulty" | "mixed" | null;
  correct: number;
  incorrect: number;
  evidenceIds: string[];
  lastObservedAt: string | null;
}

export interface SharedCapabilityProjection {
  schema: typeof SHARED_CAPABILITY_PROJECTION_SCHEMA;
  learnerScope: { tenantId: string; learnerId: string };
  computedAt: string;
  /** Digest over the evidence ids used — the revision pin a plan binds. */
  revision: string;
  skills: Record<string, SkillEvidence>;
  access: { decoding: AccessFacet; oralComprehension: AccessFacet };
  excludedEvidenceIds: string[];
}

export interface ProjectionPolicy {
  /** Independent correct observations for "evidenced" (default 2 — configured, reported). */
  minIndependentCorrect: number;
  maxAgeDays: number;
  /** Observations per access facet for "measured" (fewer → provisional). */
  minAccessObservations: number;
}

export const DEFAULT_PROJECTION_POLICY: ProjectionPolicy = {
  minIndependentCorrect: 2,
  maxAgeDays: 90,
  minAccessObservations: 3,
};

const DAY = 86_400_000;

function digest(parts: readonly string[]): string {
  let h = 0x811c9dc5;
  for (const p of [...parts].sort()) for (let i = 0; i < p.length; i++) h = Math.imul(h ^ p.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, "0");
}

function facet(observations: SourceObservation[], policy: ProjectionPolicy): AccessFacet {
  const scored = observations.filter((o) => o.result === "correct" || o.result === "incorrect" || o.result === "support");
  const correct = scored.filter((o) => o.result === "correct").length;
  const incorrect = scored.length - correct;
  const last = scored.map((o) => o.observedAt).sort().at(-1) ?? null;
  if (scored.length === 0) return { status: "not_assessed", observedOutcome: null, correct: 0, incorrect: 0, evidenceIds: [], lastObservedAt: null };
  const share = correct / scored.length;
  return {
    status: scored.length >= policy.minAccessObservations ? "measured" : "provisional",
    observedOutcome: share >= 0.75 ? "strong" : share <= 0.4 ? "difficulty" : "mixed",
    correct,
    incorrect,
    evidenceIds: scored.map((o) => o.evidenceId).sort(),
    lastObservedAt: last,
  };
}

/**
 * Project a learner's observations. Throws if any observation belongs to a
 * different tenant/learner than the scope — a projection is never assembled
 * across children.
 */
export function projectSharedCapabilities(
  scope: { tenantId: string; learnerId: string },
  observations: readonly SourceObservation[],
  now: Date,
  policy: ProjectionPolicy = DEFAULT_PROJECTION_POLICY,
): SharedCapabilityProjection {
  for (const o of observations) {
    if (o.tenantId !== scope.tenantId || o.learnerId !== scope.learnerId) {
      throw new Error("cross-learner observation in a learner-scoped projection");
    }
  }
  const excluded = observations.filter((o) => !o.valid).map((o) => o.evidenceId).sort();
  const windowStart = now.getTime() - policy.maxAgeDays * DAY;
  const valid = observations.filter((o) => o.valid);

  const skills: Record<string, SkillEvidence> = {};
  for (const o of valid) {
    const s = (skills[o.skillId] ??= {
      subject: o.subject,
      skillId: o.skillId,
      independentCorrect: 0,
      independentIncorrect: 0,
      supportedOrGuided: 0,
      lastObservedAt: null,
      status: "insufficient",
      evidenceIds: [],
    });
    s.evidenceIds.push(o.evidenceId);
    if (!s.lastObservedAt || o.observedAt > s.lastObservedAt) s.lastObservedAt = o.observedAt;
    if (o.result === "accepted") continue; // participation: never evidence of the skill
    const recent = new Date(o.observedAt).getTime() >= windowStart;
    if (!recent) continue;
    if (o.independence !== "independent") s.supportedOrGuided += 1;
    else if (o.result === "correct") s.independentCorrect += 1;
    else s.independentIncorrect += 1;
  }
  for (const s of Object.values(skills)) {
    s.evidenceIds.sort();
    const stale = !s.lastObservedAt || new Date(s.lastObservedAt).getTime() < windowStart;
    s.status = stale
      ? "stale"
      : s.independentCorrect >= policy.minIndependentCorrect && s.independentCorrect > s.independentIncorrect * 2
        ? "evidenced"
        : s.independentCorrect > 0 && s.independentIncorrect > 0
          ? "mixed"
          : "insufficient";
  }

  // Reading-subject items split by delivery: text the learner read
  // themselves (decoding facet) vs the same kind of content read aloud
  // (oral comprehension facet). Read-aloud success NEVER counts as decoding.
  const reading = valid.filter(
    (o) =>
      o.subject === "reading" &&
      o.independence === "independent" &&
      o.deliveryKnown !== false &&
      new Date(o.observedAt).getTime() >= windowStart,
  );
  const heard = reading.filter((o) => o.supportsDelivered.includes("read_aloud"));
  const read = reading.filter((o) => !o.supportsDelivered.includes("read_aloud"));

  return {
    schema: SHARED_CAPABILITY_PROJECTION_SCHEMA,
    learnerScope: { ...scope },
    computedAt: now.toISOString(),
    revision: digest(valid.map((o) => o.evidenceId)),
    skills,
    access: { decoding: facet(read, policy), oralComprehension: facet(heard, policy) },
    excludedEvidenceIds: excluded,
  };
}
