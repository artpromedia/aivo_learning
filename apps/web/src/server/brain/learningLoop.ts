/**
 * Closed learning loop (AGENTIC IMPROVEMENT #3 — the legacy engine never fed trace OUTCOMES back
 * into action/policy selection; each decision was open-loop). This reads the learner's recent
 * decision traces for a given action and computes its realized efficacy (did mastery actually move,
 * was it blocked/overridden), then nudges the action's confidence and flags low-efficacy actions
 * so the planner can be biased away from moves that aren't working for THIS learner.
 *
 * The planner's primary choice stays deterministic and safety-first; the loop only modulates
 * confidence and surfaces a recommendation — it never overrides a regulation/safety action.
 */
import { and, desc, eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { decisionTraces } from "../db/schema";

export interface ActionEfficacy {
  action: string;
  samples: number;
  successRate: number;   // fraction of prior uses where mastery improved and it wasn't blocked/overridden
  recommendDemote: boolean;
}

/** Realized efficacy of an action for a learner, from the last `window` traces that used it. */
export async function actionEfficacy(db: Db, tenantId: string, learnerId: string, action: string, window = 12): Promise<ActionEfficacy> {
  const rows = await db
    .select()
    .from(decisionTraces)
    .where(and(eq(decisionTraces.tenantId, tenantId), eq(decisionTraces.learnerId, learnerId)))
    .orderBy(desc(decisionTraces.occurredAt))
    .limit(window);

  const used = rows.filter((r) => (r.rule as { name?: string })?.name === action);
  if (used.length === 0) return { action, samples: 0, successRate: 0.5, recommendDemote: false };

  let success = 0;
  for (const r of used) {
    const o = (r.outcome ?? {}) as { masteryBefore?: number; masteryAfter?: number; blocked?: boolean };
    const improved = typeof o.masteryAfter === "number" && typeof o.masteryBefore === "number" ? o.masteryAfter > o.masteryBefore : false;
    if (improved && !o.blocked && !r.overridden) success += 1;
  }
  const successRate = Math.round((success / used.length) * 100) / 100;
  // Demote an action only with enough evidence that it's underperforming for this learner.
  return { action, samples: used.length, successRate, recommendDemote: used.length >= 3 && successRate < 0.34 };
}

/**
 * Confidence after the loop: blend the rule's prior confidence with realized efficacy.
 * No history → unchanged. Strong efficacy → modest boost; weak efficacy → modest cut. Bounded.
 */
export function adjustedConfidence(base: number, eff: ActionEfficacy): number {
  if (eff.samples === 0) return base;
  const weight = Math.min(0.3, 0.08 * eff.samples);   // trust grows with evidence, capped
  const blended = base * (1 - weight) + eff.successRate * weight;
  return Math.round(Math.max(0.4, Math.min(0.97, blended)) * 100) / 100;
}
