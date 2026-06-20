/**
 * Living-IEP dynamic-update engine (PROMPT 1 — the missing loop). Subscribes to the event spine
 * (probe + mastery signals) and, on a qualifying signal, generates a *proposal* that requires
 * N-of-M team agreement before it applies. It NEVER auto-applies a change to a child's IEP.
 */
import { and, asc, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as schema from "../../db/schema";
import { subscribe, publish } from "../../events/bus";
import { EVENTS, type AivoEvent, type ProbeRecordedPayload } from "../../events/types";
import { fourPointRule } from "../../brain/pedagogy";
import { generate } from "../../brain/llm";

/** Default required signers for an agreement (N-of-M). */
const DEFAULT_NEEDED = 3;

async function onProbeRecorded(db: Db, event: AivoEvent): Promise<void> {
  const p = event.payload as unknown as ProbeRecordedPayload;
  const [series] = await db.select().from(schema.cbmSeries).where(eq(schema.cbmSeries.id, p.seriesId));
  if (!series || !series.goalId) return;

  const probes = await db.select().from(schema.cbmProbes).where(eq(schema.cbmProbes.seriesId, series.id)).orderBy(asc(schema.cbmProbes.week));
  const scores = probes.map((x) => x.score);
  const totalWeeks = Math.max(scores.length, 12);
  if (fourPointRule(scores, series.baseline, series.goal, totalWeeks) !== "raise_goal") return;

  const [profile] = await db.select().from(schema.iepProfiles).where(and(eq(schema.iepProfiles.tenantId, event.tenantId), eq(schema.iepProfiles.learnerId, p.learnerId)));
  const [goal] = await db.select().from(schema.iepGoals).where(eq(schema.iepGoals.id, series.goalId));
  if (!profile || !goal) return;

  // Don't stack proposals for the same goal.
  const open = await db.select().from(schema.iepProposals).where(and(eq(schema.iepProposals.learnerId, p.learnerId), eq(schema.iepProposals.status, "open")));
  if (open.some((o) => (o.proposedChange as { goalId?: string }).goalId === goal.id)) return;

  const curr = parseInt(goal.target) || 80;
  const next = Math.min(95, curr + 5);
  const fallback = `${goal.domain} goal is pacing ahead — raise target from ${goal.target} → ${next}% accuracy? Based on ${scores.length} probes with the last 4 above the aim line. Updates PLAAFP + goal if the team agrees.`;
  const g = await generate({
    system: "You draft a concise, decision-support IEP update proposal for team review. One or two sentences. Never auto-apply; never invent data.",
    prompt: `A learner's ${goal.domain} CBM probes are consistently above the aim line (baseline ${series.baseline}, goal ${series.goal}). Propose raising the goal target from ${goal.target} to ${next}%.`,
    maxTokens: 120, fallback,
  });

  const [proposal] = await db.insert(schema.iepProposals).values({
    tenantId: event.tenantId, learnerId: p.learnerId, profileId: profile.id,
    title: g.text, rationale: `${scores.length} probes; last 4 above the aim line (least-squares trend positive).`,
    appliesTo: `${goal.domain} goal + PLAAFP`, needed: DEFAULT_NEEDED, status: "open",
    proposedChange: { goalId: goal.id, field: "target", from: goal.target, to: `${next}%` },
    sourceEventIds: [event.id],
  }).returning();

  await publish(db, { type: EVENTS.IEP_PROPOSAL_CREATED, tenantId: event.tenantId, subjectId: p.learnerId, source: "iep-engine", payload: { proposalId: proposal.id, goalId: goal.id } });
}

/** Wire the engine into the event spine. Idempotent-safe to call once at bootstrap. */
export function registerIepEngine(): void {
  subscribe(EVENTS.PROBE_RECORDED, onProbeRecorded);
}
