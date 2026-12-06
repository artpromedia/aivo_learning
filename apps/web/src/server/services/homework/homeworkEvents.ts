/**
 * homework.session.completed → cross-service mastery write-back (the consumer side of the chain).
 *
 * When a Socratic homework session closes, the homework engine emits HOMEWORK_SESSION_COMPLETED with the
 * per-skill mastery the session produced (`masteryUpdates: { skill -> 0..1 }`) plus the XP the learner
 * earned. This module owns the REAL, idempotent write-back of that evidence into the spine:
 *
 *   • registerHomeworkMasteryConsumer — a DURABLE consumer ("homework-mastery-writeback") on
 *     HOMEWORK_SESSION_COMPLETED that, for each skill in `masteryUpdates`:
 *       1. reads the learner's CURRENT mastery from the real per-learner store (brain_states.masteryLevels,
 *          the canonical `{ subject: 0..1 }` model — same store the dyslexia/SLP paths mutate),
 *       2. writes the new value back onto that brain state (absolute set, so a replay is a true no-op),
 *       3. publishes EVENTS.MASTERY_UPDATED { learnerId, subject, skill, before, after } so the existing
 *          progressSync consumer blends it onto the matching IEP goal (closes the homework → IEP loop),
 *     then awards XP by publishing EVENTS.XP_EARNED with the payload's `xpEarned`, and writes a FERPA
 *     audit entry for the child-record mutation.
 *
 * Idempotency is layered: subscribeDurable short-circuits a duplicate (consumerId, eventId), AND each
 * downstream MASTERY_UPDATED publish carries the source event id so a stray redelivery off the durable
 * path still cannot double-publish or double-award. The brain_states write is an absolute set, never an
 * increment, so even a partial replay converges. Tenant-scoped throughout.
 */
import { and, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import { appendAudit } from "../../core/audit";
import { publish } from "../../events/bus";
import { subscribeDurable } from "../../events/durable";
import { EVENTS, type AivoEvent, type HomeworkSessionCompletedPayload } from "../../events/types";

const CONSUMER_ID = "homework-mastery-writeback";
const SOURCE = "homework";

/** Clamp a mastery value into the canonical 0..1 brain-state range. */
function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(1, n));
}

/**
 * Has a MASTERY_UPDATED already been published for this (skill, source homework event)? Keyed by the
 * source event id stamped into the published payload, so a redelivery that somehow bypassed the durable
 * offset still cannot double-publish/double-award. Tenant-scoped.
 */
async function homeworkEventAlreadyProcessed(db: Db, tenantId: string, eventId: string): Promise<boolean> {
  const masteryRows = await db
    .select({ payload: s.eventLog.payload })
    .from(s.eventLog)
    .where(and(eq(s.eventLog.tenantId, tenantId), eq(s.eventLog.type, EVENTS.MASTERY_UPDATED)));
  if (masteryRows.some((r) => (r.payload as { sourceEventId?: string })?.sourceEventId === eventId)) {
    return true;
  }
  const xpRows = await db
    .select({ payload: s.eventLog.payload })
    .from(s.eventLog)
    .where(and(eq(s.eventLog.tenantId, tenantId), eq(s.eventLog.type, EVENTS.XP_EARNED)));
  if (xpRows.some((r) => (r.payload as { sourceEventId?: string })?.sourceEventId === eventId)) {
    return true;
  }
  const auditRows = await db
    .select({ details: s.auditEvents.details })
    .from(s.auditEvents)
    .where(and(eq(s.auditEvents.tenantId, tenantId), eq(s.auditEvents.action, "homework_mastery_writeback")));
  return auditRows.some((r) => (r.details as { sourceEventId?: string })?.sourceEventId === eventId);
}

/**
 * BH05 / HW-04 / HW14 / HW19:
 * Guided/assisted original homework (`practice_only`) and legacy unverified /
 * self-reported homework (`participation_only` or omitted `evidenceAuthority`)
 * MUST NOT mutate canonical `brain_states` or publish `MASTERY_UPDATED` onto
 * IEP goals. Only events carrying `evidenceAuthority === "verified_independent"`
 * from a fresh, server-verified independent target check may write mastery.
 */
export async function applyHomeworkMastery(db: Db, event: AivoEvent): Promise<void> {
  const p = event.payload as unknown as HomeworkSessionCompletedPayload;
  const learnerId = p.learnerId || event.subjectId;
  const tenantId = event.tenantId;

  // Belt-and-suspenders: if this homework event already produced its side-effects, no-op.
  if (await homeworkEventAlreadyProcessed(db, tenantId, event.id)) return;

  const evidenceAuthority = p.evidenceAuthority ?? "participation_only";
  const allowCanonicalMastery = evidenceAuthority === "verified_independent";
  const applied: Array<{ skill: string; before: number; after: number }> = [];

  if (allowCanonicalMastery) {
    const [state] = await db
      .select()
      .from(s.brainStates)
      .where(and(eq(s.brainStates.tenantId, tenantId), eq(s.brainStates.learnerId, learnerId)));

    const current = state ? { ...((state.masteryLevels as Record<string, number>) ?? {}) } : {};
    const updates = p.masteryUpdates ?? {};

    for (const [skill, rawValue] of Object.entries(updates)) {
      const before = clamp01(typeof current[skill] === "number" ? current[skill] : 0);
      const after = clamp01(rawValue);
      current[skill] = after; // absolute set → replay-safe
      applied.push({ skill, before, after });
    }

    if (state && applied.length > 0) {
      await db
        .update(s.brainStates)
        .set({ masteryLevels: current, updatedAt: new Date() })
        .where(eq(s.brainStates.id, state.id));
    }

    for (const u of applied) {
      await publish(db, {
        type: EVENTS.MASTERY_UPDATED,
        tenantId,
        subjectId: learnerId,
        source: SOURCE,
        payload: {
          learnerId,
          subject: p.subject,
          skill: u.skill,
          before: u.before,
          after: u.after,
          sourceEventId: event.id,
        },
      });
    }
    if (applied.length > 0) {
      const { clearReadingMasteryRecheckOnMeasuredEvidence } = await import("../special-needs/recheck");
      await clearReadingMasteryRecheckOnMeasuredEvidence(db, {
        tenantId,
        learnerId,
        subject: p.subject,
        source: SOURCE,
        eventId: event.id,
      });
    }
  }

  // Award participation/session XP on the spine (engagement/gamification consumes XP_EARNED).
  if (p.xpEarned && p.xpEarned > 0) {
    await publish(db, {
      type: EVENTS.XP_EARNED,
      tenantId,
      subjectId: learnerId,
      source: SOURCE,
      payload: {
        learnerId,
        amount: p.xpEarned,
        reason: "homework_session_completed",
        sessionId: p.sessionId,
        sourceEventId: event.id,
      },
    });
  }

  // FERPA: every child-record processing event is audited with explicit evidence authority.
  await appendAudit(db, {
    tenantId,
    actorId: CONSUMER_ID,
    actorRole: "system",
    action: "homework_mastery_writeback",
    resource: `homework/session/${p.sessionId}`,
    subjectId: learnerId,
    outcome: "OK",
    details: {
      sourceEventId: event.id,
      sessionId: p.sessionId,
      subject: p.subject,
      evidenceAuthority,
      masterySuppressed: !allowCanonicalMastery,
      skills: applied.map((a) => a.skill),
      problemsAttempted: p.problemsAttempted,
      problemsCorrect: p.problemsCorrect,
      xpEarned: p.xpEarned,
    },
  });
}

let registered = false;
/**
 * Wire the homework-session → mastery-write-back subscriber. Durable + idempotent: a redelivered or
 * replayed HOMEWORK_SESSION_COMPLETED never double-writes brain mastery, double-publishes MASTERY_UPDATED,
 * or double-awards XP; a transient failure retries then dead-letters rather than being silently lost.
 * Idempotent registration; called from bootstrap.
 */
export function registerHomeworkMasteryConsumer(): void {
  if (registered) return;
  registered = true;
  subscribeDurable(EVENTS.HOMEWORK_SESSION_COMPLETED, CONSUMER_ID, async (db, event) => {
    await applyHomeworkMastery(db, event);
  });
}

/** Test-only: allow re-registration in an isolated test process. */
export function _resetHomeworkConsumerForTests(): void {
  registered = false;
}
