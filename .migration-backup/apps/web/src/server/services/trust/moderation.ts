/**
 * Content-moderation queue + appeals (T&S). Blocked AI content opens a case a human moderator decides
 * (approve / soft-block / hard-block / escalate); a learner/guardian can appeal a block, which a
 * reviewer upholds or overturns. Ported from the legacy moderation-svc. Tenant-scoped + audited.
 */
import { and, desc, eq, inArray } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { appendAudit } from "../../core/audit";

export type ModerationDecision = "approved" | "soft_block" | "hard_block" | "escalated";

/** Open a pending moderation case for blocked content. Best-effort (called from the guardrail screen). */
export async function openModerationCase(
  db: Db,
  input: { tenantId: string; learnerId: string; guardrailKey: string; severity: string; excerptRedacted: string; reason: string },
): Promise<s.ModerationCaseRow> {
  const [row] = await db
    .insert(s.moderationCases)
    .values({
      tenantId: input.tenantId, learnerId: input.learnerId, guardrailKey: input.guardrailKey,
      severity: input.severity, excerptRedacted: input.excerptRedacted, reason: input.reason, decision: "pending",
    })
    .returning();
  return row;
}

/** The open moderation queue (pending + appeal-requested), newest first. */
export async function getModerationQueue(db: Db, actor: Actor): Promise<s.ModerationCaseRow[]> {
  const rows = await db.select().from(s.moderationCases).where(eq(s.moderationCases.tenantId, actor.tenantId)).orderBy(desc(s.moderationCases.createdAt));
  return rows.filter((r) => r.decision === "pending" || r.appealStatus === "requested");
}

/** Moderator decision on a case. Audited. */
export async function decideModeration(db: Db, actor: Actor, id: string, decision: ModerationDecision, reason = ""): Promise<s.ModerationCaseRow | null> {
  const [c] = await db.select().from(s.moderationCases).where(and(eq(s.moderationCases.tenantId, actor.tenantId), eq(s.moderationCases.id, id)));
  if (!c) return null;
  const [row] = await db.update(s.moderationCases).set({ decision, reason: reason || c.reason, decidedBy: actor.id, decidedAt: new Date() }).where(eq(s.moderationCases.id, id)).returning();
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "moderation_decide", resource: `moderation/${id}`, subjectId: c.learnerId, outcome: decision === "approved" ? "OK" : "Blocked", details: { decision } });
  return row;
}

/** A learner/guardian appeals a block. Only a (soft/hard) block can be appealed. */
export async function requestAppeal(db: Db, actor: Actor, id: string, note: string): Promise<s.ModerationCaseRow | null> {
  const [c] = await db.select().from(s.moderationCases).where(and(eq(s.moderationCases.tenantId, actor.tenantId), eq(s.moderationCases.id, id)));
  if (!c) return null;
  if (!["soft_block", "hard_block"].includes(c.decision)) return null; // nothing to appeal
  const [row] = await db.update(s.moderationCases).set({ appealStatus: "requested", appealNote: note, appealBy: actor.id }).where(eq(s.moderationCases.id, id)).returning();
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "moderation_appeal", resource: `moderation/${id}`, subjectId: c.learnerId });
  return row;
}

/** A reviewer resolves an appeal: uphold (keep block) or overturn (approve). Audited. */
export async function resolveAppeal(db: Db, actor: Actor, id: string, outcome: "uphold" | "overturn"): Promise<s.ModerationCaseRow | null> {
  const [c] = await db.select().from(s.moderationCases).where(and(eq(s.moderationCases.tenantId, actor.tenantId), eq(s.moderationCases.id, id)));
  if (!c || c.appealStatus !== "requested") return null;
  const appealStatus = outcome === "uphold" ? "upheld" : "overturned";
  const decision = outcome === "overturn" ? "approved" : c.decision;
  const [row] = await db.update(s.moderationCases).set({ appealStatus, decision, decidedBy: actor.id, decidedAt: new Date() }).where(eq(s.moderationCases.id, id)).returning();
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "moderation_appeal_resolve", resource: `moderation/${id}`, subjectId: c.learnerId, outcome: outcome === "overturn" ? "OK" : "Blocked", details: { outcome } });
  return row;
}

/** Count of cases needing attention (pending or under appeal) — for the Trust KPI strip. */
export async function moderationBacklog(db: Db, tenantId: string): Promise<number> {
  const rows = await db.select({ decision: s.moderationCases.decision, appealStatus: s.moderationCases.appealStatus }).from(s.moderationCases).where(and(eq(s.moderationCases.tenantId, tenantId), inArray(s.moderationCases.decision, ["pending", "soft_block", "hard_block"])));
  return rows.filter((r) => r.decision === "pending" || r.appealStatus === "requested").length;
}
