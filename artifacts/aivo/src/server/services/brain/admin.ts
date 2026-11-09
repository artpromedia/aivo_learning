/**
 * AIVO Brain console (S3) — master brain · clone fleet · improvement pipeline.
 * Builds AivoBrain.dc.html on real data: stats from TUTORS + brain_states, the clone fleet from
 * brain_states + learners, and the improvement queue from brain_improvements. The improvement loop
 * NEVER auto-applies — a human approves / amends (edits the value) / denies; on approve|amend the
 * change is applied to the clone (version bump + snapshot + unified decision trace) and audited.
 */
import { and, desc, eq, sql } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { appendAudit } from "../../core/audit";
import { cached, cacheDel } from "../../core/cache";
import { publish } from "../../events/bus";
import { EVENTS } from "../../events/types";
import { TUTORS } from "../../brain/tutors";
import type { MasterBrain, BrainClone, BrainPipeline, BrainImprovement } from "@/lib/contracts/types";

const MODEL_VERSION = "v4.2";
/** Master-brain stats are a read-heavy admin dashboard; cache the compute briefly, per tenant. */
const BRAIN_MASTER_TTL_MS = Number(process.env.BRAIN_CACHE_TTL_MS ?? 30_000);
export const brainMasterKey = (tenantId: string) => `brain:master:${tenantId}`;
const LEVEL_CODE: Record<string, string> = { STANDARD: "L1", SUPPORTED: "L2", LOW_VERBAL: "L3", NON_VERBAL: "L4", PRE_SYMBOLIC: "L5" };
const fmtK = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));
const masteryPct = (levels: unknown): number => {
  const vals = Object.values((levels ?? {}) as Record<string, number>).filter((v) => typeof v === "number");
  return vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 100) : 0;
};
const WEEK_MS = 7 * 86_400_000;

export async function getMasterBrain(db: Db, actor: Actor): Promise<MasterBrain> {
  // Every view is audited (outside the cache). Only the computed stats are memoized per tenant.
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "view_master_brain", resource: "brain/master" });

  return cached<MasterBrain>(brainMasterKey(actor.tenantId), BRAIN_MASTER_TTL_MS, async () => {
    const clones = await db.select().from(s.brainStates).where(eq(s.brainStates.tenantId, actor.tenantId));
    const [{ n: skillsMapped } = { n: 0 }] = await db.select({ n: sql<number>`count(*)` }).from(s.standards).where(eq(s.standards.tenantId, actor.tenantId));

    // per-tutor usage = number of clones with that tutor active (real, tenant-scoped)
    const usage = new Map<string, number>();
    for (const c of clones) for (const tk of c.activeTutors ?? []) usage.set(tk, (usage.get(tk) ?? 0) + 1);
    const tints = ["#A78BFA", "#6EE7B7", "#FCD34D", "#A5B4FC", "#67E8F9", "#F9A8D4", "#C4B5FD", "#5EEAD4", "#F0ABFC", "#86EFAC", "#7DD3FC", "#FCA5A5", "#FDBA74", "#F0ABFC"];
    const domainList = Object.values(TUTORS).map((tt, i) => ({
      key: tt.key, tutor: tt.name, subject: tt.subject, emoji: tt.emoji, tint: tints[i % tints.length], skills: fmtK(usage.get(tt.key) ?? 0),
    }));

    const now = Date.now();
    return {
      domains: Object.keys(TUTORS).length,
      skillsMapped: Number(skillsMapped),
      activeClones: clones.length,
      clonesThisWeek: clones.filter((c) => now - new Date(c.createdAt).getTime() < WEEK_MS).length,
      modelVersion: MODEL_VERSION,
      domainList,
    };
  });
}

export async function listClones(db: Db, actor: Actor): Promise<BrainClone[]> {
  const clones = await db.select().from(s.brainStates).where(eq(s.brainStates.tenantId, actor.tenantId)).orderBy(desc(s.brainStates.updatedAt));
  const learners = await db.select().from(s.learners).where(eq(s.learners.tenantId, actor.tenantId));
  const tenants = await db.select().from(s.tenants);
  const improvements = await db.select().from(s.brainImprovements).where(and(eq(s.brainImprovements.tenantId, actor.tenantId), eq(s.brainImprovements.status, "open")));
  const learnerById = new Map(learners.map((l) => [l.id, l]));
  const tenantById = new Map(tenants.map((t) => [t.id, t]));
  const pendingByLearner = new Map<string, number>();
  for (const im of improvements) pendingByLearner.set(im.learnerId, (pendingByLearner.get(im.learnerId) ?? 0) + 1);

  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "view_brain_fleet", resource: "brain/fleet" });
  return clones.map((c) => {
    const l = learnerById.get(c.learnerId);
    return {
      learnerId: c.learnerId,
      name: l ? `${l.firstName} ${l.lastName}` : c.learnerId,
      tenant: tenantById.get(c.tenantId)?.name ?? "—",
      level: LEVEL_CODE[c.functioningLevel] ?? c.functioningLevel,
      masteryPct: masteryPct(c.masteryLevels),
      pendingRecs: pendingByLearner.get(c.learnerId) ?? 0,
    };
  });
}

function toImprovement(row: s.BrainImprovementRow, learnerName: string): BrainImprovement {
  return {
    id: row.id, learnerId: row.learnerId, learner: learnerName, domain: row.domain, text: row.text,
    changeFrom: row.changeFrom, changeTo: row.changeTo, appliedValue: row.appliedValue, signal: row.signal,
    audience: row.audience as "parent" | "teacher", status: row.status as BrainImprovement["status"],
  };
}

export async function getPipeline(db: Db, actor: Actor): Promise<BrainPipeline> {
  const rows = await db.select().from(s.brainImprovements).where(eq(s.brainImprovements.tenantId, actor.tenantId)).orderBy(desc(s.brainImprovements.createdAt));
  const learners = await db.select().from(s.learners).where(eq(s.learners.tenantId, actor.tenantId));
  const nameById = new Map(learners.map((l) => [l.id, `${l.firstName} ${l.lastName}`]));
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "view_brain_pipeline", resource: "brain/pipeline" });

  const decided = rows.filter((r) => r.status !== "open").length;
  const merged = rows.filter((r) => r.status === "approved" || r.status === "amended").length;
  const queue = rows
    .slice()
    .sort((a, b) => (a.status === "open" ? -1 : 1) - (b.status === "open" ? -1 : 1))
    .map((r) => toImprovement(r, nameById.get(r.learnerId) ?? r.learnerId));
  return { stages: { proposed: rows.length, reported: rows.length, decided, merged }, queue };
}

/**
 * Human decision on a proposed improvement. approve = apply the proposed value; amend = apply the
 * human-edited value; deny = no change. On apply, the clone version bumps, a snapshot is written, and
 * a unified decision trace records {signal, profile, rule, action, outcome}. Tenant-scoped + audited.
 */
export async function decideImprovement(
  db: Db, actor: Actor, id: string, input: { decision: "approve" | "amend" | "deny"; amendedValue?: string },
): Promise<BrainImprovement | null> {
  const [imp] = await db.select().from(s.brainImprovements).where(and(eq(s.brainImprovements.tenantId, actor.tenantId), eq(s.brainImprovements.id, id)));
  if (!imp) return null;

  const status = input.decision === "approve" ? "approved" : input.decision === "amend" ? "amended" : "denied";
  const appliedValue = input.decision === "approve" ? imp.changeTo : input.decision === "amend" ? (input.amendedValue?.trim() || imp.changeTo) : "";
  await db.update(s.brainImprovements).set({ status, appliedValue, decidedBy: actor.id, decidedAt: new Date() }).where(eq(s.brainImprovements.id, id));

  if (input.decision !== "deny") {
    // apply to the clone: version bump + append-only snapshot (the "clone updates" stage)
    const [state] = await db.select().from(s.brainStates).where(and(eq(s.brainStates.tenantId, actor.tenantId), eq(s.brainStates.learnerId, imp.learnerId)));
    if (state) {
      await db.update(s.brainStates).set({ version: state.version + 1, updatedAt: new Date() }).where(eq(s.brainStates.id, state.id));
      await db.insert(s.brainStateSnapshots).values({ tenantId: actor.tenantId, learnerId: imp.learnerId, trigger: "adaptation_applied", snapshot: { improvementId: id, domain: imp.domain, applied: appliedValue, version: state.version + 1 } });
    }
    // unified decision trace (the data behind StandardsProgress's trace tab)
    await db.insert(s.decisionTraces).values({
      tenantId: actor.tenantId, learnerId: imp.learnerId, subject: imp.domain,
      decision: `${input.decision} improvement: ${imp.text}`,
      signal: { stage: "signal", title: "Improvement signal", detail: imp.signal, kind: "signal" },
      profile: { stage: "profile", title: "Learner clone", detail: imp.domain, kind: "profile" },
      rule: { name: "human_review_gate", threshold: imp.audience, confidence: input.decision === "amend" ? 0.9 : 1 },
      action: { stage: "action", title: status, detail: `${imp.changeFrom} → ${appliedValue}`, kind: "action" },
      outcome: { status: "applied", appliedAt: new Date().toISOString() },
      confidence: 1, sourceEventIds: [], flagged: false, overridden: input.decision === "amend",
    });
  }

  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "decide_brain_improvement", resource: `brain/improvement/${id}`, subjectId: imp.learnerId, details: { decision: input.decision } });
  await publish(db, { type: EVENTS.DECISION_TRACED, tenantId: actor.tenantId, subjectId: imp.learnerId, source: "brain", payload: { learnerId: imp.learnerId, improvementId: id, decision: input.decision } });
  await cacheDel(brainMasterKey(actor.tenantId)); // brain_states changed → bust the master-brain cache

  const learners = await db.select().from(s.learners).where(and(eq(s.learners.tenantId, actor.tenantId), eq(s.learners.id, imp.learnerId)));
  const name = learners[0] ? `${learners[0].firstName} ${learners[0].lastName}` : imp.learnerId;
  return toImprovement({ ...imp, status, appliedValue }, name);
}
