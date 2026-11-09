/**
 * First-run setup state for roster reads (design_handoff_home_experience
 * doc 12 row 17): which learners have a SUBMITTED parent assessment and a
 * completed baseline, from the local evidence stores — the same tables the
 * brain readiness service reads. `status: "setup_needed"` used to be derived
 * from IEP existence, which answered a different question entirely (a learner
 * with a finished baseline but no IEP read as "setup needed" forever).
 *
 * Batched (one round-trip per store) so the roster list stays cheap. The
 * per-learner canonical fallback to assessment-svc (microservices topology)
 * deliberately stays on the readiness read — surfaces that need the
 * authoritative answer read `GET /api/brain/:learnerId/readiness`.
 */
import { and, eq, inArray } from "drizzle-orm";
import * as s from "@/server/db/schema";
import type { getDb } from "@/server/db/client";

type Db = Awaited<ReturnType<typeof getDb>>;

export interface SetupState {
  /** Learner ids with a submitted parent assessment. */
  assessed: ReadonlySet<string>;
  /** Learner ids with a completed baseline row. */
  baselined: ReadonlySet<string>;
}

export async function resolveSetupState(
  db: Db,
  tenantId: string,
  learnerIds: string[],
): Promise<SetupState> {
  if (learnerIds.length === 0) return { assessed: new Set(), baselined: new Set() };
  const [assessments, baselines] = await Promise.all([
    db
      .select({ learnerId: s.learnerAssessments.learnerId })
      .from(s.learnerAssessments)
      .where(
        and(
          eq(s.learnerAssessments.tenantId, tenantId),
          eq(s.learnerAssessments.submitted, true),
          inArray(s.learnerAssessments.learnerId, learnerIds),
        ),
      ),
    db
      .select({ learnerId: s.learnerBaselines.learnerId })
      .from(s.learnerBaselines)
      .where(
        and(
          eq(s.learnerBaselines.tenantId, tenantId),
          inArray(s.learnerBaselines.learnerId, learnerIds),
        ),
      ),
  ]);
  return {
    assessed: new Set(assessments.map((r) => r.learnerId)),
    baselined: new Set(baselines.map((r) => r.learnerId)),
  };
}

/** The first-run gate: both required inputs are in. */
export function setupComplete(state: SetupState, learnerId: string): boolean {
  return state.assessed.has(learnerId) && state.baselined.has(learnerId);
}
