/**
 * Codecs between the canonical LearnerSkillState wire shape and the two
 * OTHER representations that ship in main (GL-A6-1: the same state was
 * defined four times with no cross-check — these conversions plus their
 * parity fixtures are the cross-check).
 *
 * - mastery-svc live wire JSON (GET /api/mastery/{learner_id}):
 *   `{ p, theta, trend, n_obs, subject, recent_p }` per skill id;
 * - checkpoint compact form (learner_observed_state_checkpoints
 *   .skill_states jsonb): `{ p, n, independent, supported, trend, barrier,
 *   uncertainty }` per skill id.
 *
 * Zero-dependency by design (plain TS), like the `index` entry.
 */

import type { LearnerSkillState, MasteryTrend } from "./learner-state.js";
import type { SubjectId } from "./vocabulary.js";
import { canonicalizeSubject } from "./vocabulary.js";

/* -------------------- mastery-svc live wire form ---------------------- */

/** One skill's entry in mastery-svc's live read (snake_case wire JSON). */
export interface MasteryWireSkillState {
  p: number;
  theta: number;
  trend: string;
  n_obs: number;
  subject: string;
  recent_p?: number[];
}

const KNOWN_TRENDS: readonly MasteryTrend[] = [
  "rising",
  "stable",
  "declining",
  "volatile",
  "unknown",
];

function normalizeTrend(raw: string | null | undefined): MasteryTrend {
  return (KNOWN_TRENDS as readonly string[]).includes(raw ?? "")
    ? (raw as MasteryTrend)
    : "unknown";
}

/**
 * Decode one mastery-svc wire entry into the canonical shape. Fields the
 * live read does not carry (channel tallies, mastery flags, versions) are
 * honestly absent/zero — the codec never invents data. Returns null when
 * the subject cannot be canonicalized (caller decides; never guessed).
 */
export function learnerSkillStateFromMasteryWire(args: {
  learnerId: string;
  skillId: string;
  wire: MasteryWireSkillState;
  tenantId?: string;
  modelVersion?: string;
  computedAt: string;
}): LearnerSkillState | null {
  const subjectId = canonicalizeSubject(args.wire.subject) as SubjectId | null;
  if (!subjectId) return null;
  return {
    ...(args.tenantId !== undefined ? { tenantId: args.tenantId } : {}),
    learnerId: args.learnerId,
    subjectId,
    skillId: args.skillId,
    pMastery: args.wire.p,
    theta: args.wire.theta,
    nObs: args.wire.n_obs,
    independentObs: 0,
    supportedObs: 0,
    accessBarrierCount: 0,
    masteredIndependently: false,
    masteredWithSupport: false,
    trend: normalizeTrend(args.wire.trend),
    ...(args.wire.recent_p !== undefined ? { recentP: args.wire.recent_p } : {}),
    modelVersion: args.modelVersion ?? "bkt-v1",
    computedAt: args.computedAt,
  };
}

/* ---------------------- checkpoint compact form ----------------------- */

/** One skill's entry in a checkpoint's skill_states jsonb (compact form). */
export interface CheckpointSkillState {
  /**
   * Independent estimate, or null when the Main Brain monitor had NO
   * independent session for the skill (lesson-evidence window with only
   * supported / barrier evidence). Null is "no independent estimate", never
   * an ability of zero; 0 is a real estimate.
   */
  p: number | null;
  n: number;
  independent: number;
  supported: number;
  trend: string;
  barrier: number;
  uncertainty?: number | null;
}

/** logit(p), clamped to keep the checkpoint round-trip finite. */
function logit(p: number): number {
  const clamped = Math.min(1 - 1e-6, Math.max(1e-6, p));
  return Math.log(clamped / (1 - clamped));
}

/** True when a compact entry carries an independent estimate (0 counts). */
export function checkpointHasIndependentEstimate(
  compact: Pick<CheckpointSkillState, "p">,
): compact is { p: number } {
  return compact.p !== null && compact.p !== undefined;
}

interface CheckpointDecodeArgs<C extends CheckpointSkillState> {
  learnerId: string;
  subjectId: SubjectId;
  skillId: string;
  compact: C;
  observedStateVersion: number;
  tenantId?: string;
  modelVersion?: string;
  computedAt: string;
}

/**
 * Decode one checkpoint entry into the canonical state. A canonical
 * LearnerSkillState requires a posterior, so an entry with `p: null` (no
 * independent estimate) decodes to null — never to a fabricated zero /
 * floor-logit posterior. Its tallies stay on the compact entry the caller
 * holds. A numeric `p` (including 0) always decodes.
 */
export function learnerSkillStateFromCheckpoint(
  args: CheckpointDecodeArgs<CheckpointSkillState & { p: number }>,
): LearnerSkillState;
export function learnerSkillStateFromCheckpoint(
  args: CheckpointDecodeArgs<CheckpointSkillState>,
): LearnerSkillState | null;
export function learnerSkillStateFromCheckpoint(
  args: CheckpointDecodeArgs<CheckpointSkillState>,
): LearnerSkillState | null {
  const c = args.compact;
  if (!checkpointHasIndependentEstimate(c)) return null;
  return {
    ...(args.tenantId !== undefined ? { tenantId: args.tenantId } : {}),
    learnerId: args.learnerId,
    subjectId: args.subjectId,
    skillId: args.skillId,
    pMastery: c.p,
    theta: logit(c.p),
    nObs: c.n,
    independentObs: c.independent,
    supportedObs: c.supported,
    accessBarrierCount: c.barrier,
    ...(c.uncertainty != null ? { uncertainty: c.uncertainty } : {}),
    masteredIndependently: false,
    masteredWithSupport: false,
    trend: normalizeTrend(c.trend),
    modelVersion: args.modelVersion ?? "bkt-v1",
    observedStateVersion: args.observedStateVersion,
    computedAt: args.computedAt,
  };
}

export function checkpointFromLearnerSkillState(
  state: LearnerSkillState,
): CheckpointSkillState & { p: number } {
  return {
    p: state.pMastery,
    n: state.nObs,
    independent: state.independentObs,
    supported: state.supportedObs,
    trend: state.trend,
    barrier: state.accessBarrierCount,
    uncertainty: state.uncertainty ?? null,
  };
}
