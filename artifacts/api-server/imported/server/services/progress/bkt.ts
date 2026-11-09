/**
 * Bayesian Knowledge Tracing (S8 enrichment) — a calibrated P(known) mastery signal alongside the
 * existing EWMA/CBM analytics. Ports the BKT-as-HMM logic from the legacy
 * `aivo-pro/services/learning-session-svc/src/ml/knowledge_tracing.py` (Corbett & Anderson 1995):
 * per observation, Bayes-update the latent "known" belief, then apply the learn-transition. Pure +
 * tested; fed from the real CBM probe series (a probe counts as "correct" when it clears the aim
 * midpoint between baseline and goal).
 */
import { and, asc, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { assertCanReadLearner } from "../../core/scope";
import { appendAudit } from "../../core/audit";

export const BKT_PARAMS = { pInit: 0.3, pLearn: 0.2, pGuess: 0.2, pSlip: 0.1 };

/** P(known) after a sequence of correct/incorrect observations, as a 0–100 percentage. */
export function pKnown(correct: boolean[], params = BKT_PARAMS): number {
  let p = params.pInit;
  for (const c of correct) {
    const num = c ? p * (1 - params.pSlip) : p * params.pSlip;
    const den = c ? p * (1 - params.pSlip) + (1 - p) * params.pGuess : p * params.pSlip + (1 - p) * (1 - params.pGuess);
    const posterior = den > 0 ? num / den : p; // Bayes update on the observation
    p = posterior + (1 - posterior) * params.pLearn; // learn transition
  }
  return Math.round(p * 100);
}

export interface BktSeriesResult { seriesId: string; subject: string; pKnown: number; observations: number }

/** Per-series calibrated mastery for a learner, computed from the real CBM probe history. */
export async function getLearnerBkt(db: Db, actor: Actor, learnerId: string): Promise<BktSeriesResult[] | null> {
  if (!(await assertCanReadLearner(db, actor, learnerId))) return null;
  const series = await db.select().from(s.cbmSeries).where(and(eq(s.cbmSeries.tenantId, actor.tenantId), eq(s.cbmSeries.learnerId, learnerId)));
  const out: BktSeriesResult[] = [];
  for (const ser of series) {
    const probes = await db.select().from(s.cbmProbes).where(eq(s.cbmProbes.seriesId, ser.id)).orderBy(asc(s.cbmProbes.week));
    const aimMid = (ser.baseline + ser.goal) / 2;
    const correct = probes.map((pr) => pr.score >= aimMid);
    out.push({ seriesId: ser.id, subject: ser.subject, pKnown: pKnown(correct), observations: probes.length });
  }
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "view_bkt", resource: "progress/bkt", subjectId: learnerId });
  return out;
}
