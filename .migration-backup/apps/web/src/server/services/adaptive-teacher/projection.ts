/**
 * Day-One Adaptive Intelligence — teacher class/queue/report projection
 * (design_handoff_aivo_day_one_intelligence TEACHER-CLASS-01 / TEACHER-QUEUE-02 /
 * TEACHER-REPORTS-07 core, self-contained web topology).
 *
 * Everything is DERIVED AT READ TIME from real web-local stores — no new
 * tables, no cached aggregates that can drift:
 *   · roster            ← the SAME seam every staff surface uses
 *                         (core/scope.readableLearnerIds → ACCEPTED
 *                         learner_teachers links, tenant-scoped);
 *   · reviews/retention ← web_retention_checks (the composer's deterministic
 *                         scheduler is run first so due-ness is truthful even
 *                         for learners who have not opened their Today plan);
 *   · activity          ← web_lesson_shell_sessions (completed lesson runs);
 *   · immediate success ← web_lesson_shell_summaries (outcomes captured at
 *                         completion: stars, independent/supported split);
 *   · queue dismissals  ← web_adaptive_plan_events (existing append-only
 *                         ledger; a dismissal is durable ONLY when a real
 *                         plan row exists to anchor it — see
 *                         recordQueueDismiss).
 *
 * Honesty rules enforced here (doc 03):
 *   · unknown never renders as zero — report dimensions carry an explicit
 *     "no-evidence" state; learners with no sessions are counted apart from
 *     learners with stale sessions;
 *   · urgency is DETERMINISTIC from evidence age + counts (documented
 *     thresholds below) — same rows, same clock ⇒ same queue;
 *   · a dismissal only holds while it is at least as new as the row's
 *     freshest evidence — newer evidence reopens the row.
 */
import { and, desc, eq, inArray } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { readableLearnerIds, teacherCanAccessLearner } from "../../core/scope";
import { ensureRetentionChecks } from "../adaptive-plan/composer";
import type {
  ClassOverviewStripVM,
  QueueActionOutcome,
  QueueEvidenceVM,
  QueueProposedActionKey,
  QueueReasonCode,
  QueueRowStatus,
  QueueRowType,
  QueueRowVM,
  QueueUrgency,
  ReportActivityDim,
  ReportImmediateDim,
  ReportRetentionDim,
  TeacherLearnerRef,
  TeacherQueueVM,
  TeacherReportRowVM,
  TeacherReportVM,
} from "./types";

export const TEACHER_PROJECTION_VERSION = "web-teacher-proj-v1";

const DAY_MS = 86_400_000;

/** Evidence older than this (days since last completed session) is stale. */
export const STALE_EVIDENCE_DAYS = 7;
/** A 'restored' outcome within this window marks retention fragile. */
export const FRAGILE_WINDOW_DAYS = 21;
/** A 'remembered' outcome within this window is a recent positive signal. */
export const POSITIVE_WINDOW_DAYS = 7;

/** Ledger event type for a recorded teacher queue dismissal. */
export const QUEUE_DISMISS_EVENT = "teacher_queue_dismissed";

const daysBetween = (from: Date, to: Date): number =>
  Math.max(0, Math.floor((to.getTime() - from.getTime()) / DAY_MS));

export const queueRowId = (type: QueueRowType, learnerId: string): string =>
  "tq:" + type + ":" + learnerId;

// ---------------------------------------------------------------------------
// Signal gathering — one bulk read per store, scoped to the actor's roster
// ---------------------------------------------------------------------------

interface LearnerSignals {
  ref: TeacherLearnerRef;
  /** Due (scheduled ≤ now) and unanswered checks. */
  dueChecks: { id: string; createdAt: Date; scheduledFor: Date }[];
  /** Answered checks (outcome + respondedAt present). */
  answered: { id: string; outcome: string; respondedAt: Date }[];
  /** All-time due-now count is derived from dueChecks; totals from these. */
  sessionsCompleted: number;
  lastCompletedAt: Date | null;
  summaries: {
    createdAt: Date;
    stars: number | null;
    lessonsCounted: boolean;
    independentSolo: number | null;
    independentSupported: number | null;
  }[];
  /** Latest durable dismissal per queue-row id (from the plan-event ledger). */
  dismissals: Map<string, { at: Date; reason: string | null }>;
}

export interface RosterSignals {
  learners: LearnerSignals[];
}

/**
 * Resolve the actor's learner set through the SAME scope seam as every other
 * staff surface, then bulk-load the real signal rows. Tenant scoping is
 * applied on every query; learners outside the readable set are never read.
 */
export async function gatherRosterSignals(db: Db, actor: Actor, now: Date): Promise<RosterSignals> {
  const idSet = await readableLearnerIds(db, actor);
  // Admin roles resolve to null (tenant-wide); the teacher routes never admit
  // them, but fail CLOSED here regardless — this projection is roster-scoped.
  const ids = idSet ? [...idSet] : [];
  if (ids.length === 0) return { learners: [] };

  const learnerRows = await db
    .select({
      id: s.learners.id,
      firstName: s.learners.firstName,
      lastName: s.learners.lastName,
      grade: s.learners.grade,
    })
    .from(s.learners)
    .where(and(eq(s.learners.tenantId, actor.tenantId), inArray(s.learners.id, ids)));

  const rosterIds = learnerRows.map((r) => r.id);
  if (rosterIds.length === 0) return { learners: [] };

  // Truthful due-ness: run the composer's idempotent, deterministic retention
  // scheduler for each roster learner so checks exist even when the learner
  // has not opened their Today plan since a lesson became review-eligible.
  for (const learnerId of rosterIds) {
    await ensureRetentionChecks(db, actor.tenantId, learnerId, now);
  }

  const checks = await db
    .select({
      id: s.webRetentionChecks.id,
      learnerId: s.webRetentionChecks.learnerId,
      scheduledFor: s.webRetentionChecks.scheduledFor,
      createdAt: s.webRetentionChecks.createdAt,
      outcome: s.webRetentionChecks.outcome,
      respondedAt: s.webRetentionChecks.respondedAt,
    })
    .from(s.webRetentionChecks)
    .where(
      and(
        eq(s.webRetentionChecks.tenantId, actor.tenantId),
        inArray(s.webRetentionChecks.learnerId, rosterIds),
      ),
    );

  const sessions = await db
    .select({
      learnerId: s.webLessonShellSessions.learnerId,
      completedAt: s.webLessonShellSessions.completedAt,
    })
    .from(s.webLessonShellSessions)
    .where(
      and(
        eq(s.webLessonShellSessions.tenantId, actor.tenantId),
        eq(s.webLessonShellSessions.mode, "lesson"),
        eq(s.webLessonShellSessions.status, "completed"),
        inArray(s.webLessonShellSessions.learnerId, rosterIds),
      ),
    );

  const summaries = await db
    .select({
      learnerId: s.webLessonShellSummaries.learnerId,
      createdAt: s.webLessonShellSummaries.createdAt,
      summary: s.webLessonShellSummaries.summary,
    })
    .from(s.webLessonShellSummaries)
    .where(
      and(
        eq(s.webLessonShellSummaries.tenantId, actor.tenantId),
        inArray(s.webLessonShellSummaries.learnerId, rosterIds),
      ),
    );

  const dismissEvents = await db
    .select({
      learnerId: s.webAdaptivePlanEvents.learnerId,
      itemId: s.webAdaptivePlanEvents.itemId,
      payload: s.webAdaptivePlanEvents.payload,
      createdAt: s.webAdaptivePlanEvents.createdAt,
    })
    .from(s.webAdaptivePlanEvents)
    .where(
      and(
        eq(s.webAdaptivePlanEvents.tenantId, actor.tenantId),
        eq(s.webAdaptivePlanEvents.eventType, QUEUE_DISMISS_EVENT),
        inArray(s.webAdaptivePlanEvents.learnerId, rosterIds),
      ),
    );

  const byLearner = new Map<string, LearnerSignals>();
  for (const row of learnerRows) {
    byLearner.set(row.id, {
      ref: {
        id: row.id,
        name: (row.firstName + " " + row.lastName).trim(),
        grade: row.grade,
      },
      dueChecks: [],
      answered: [],
      sessionsCompleted: 0,
      lastCompletedAt: null,
      summaries: [],
      dismissals: new Map(),
    });
  }

  for (const check of checks) {
    const sig = byLearner.get(check.learnerId);
    if (!sig) continue;
    if (check.outcome != null && check.respondedAt != null) {
      sig.answered.push({ id: check.id, outcome: check.outcome, respondedAt: check.respondedAt });
    } else if (check.outcome == null && check.scheduledFor.getTime() <= now.getTime()) {
      sig.dueChecks.push({ id: check.id, createdAt: check.createdAt, scheduledFor: check.scheduledFor });
    }
  }
  for (const session of sessions) {
    const sig = byLearner.get(session.learnerId);
    if (!sig || !session.completedAt) continue;
    sig.sessionsCompleted += 1;
    if (!sig.lastCompletedAt || session.completedAt.getTime() > sig.lastCompletedAt.getTime()) {
      sig.lastCompletedAt = session.completedAt;
    }
  }
  for (const row of summaries) {
    const sig = byLearner.get(row.learnerId);
    if (!sig) continue;
    const summary = row.summary as {
      stars?: number;
      independent?: { solo?: number; supported?: number };
    } | null;
    sig.summaries.push({
      createdAt: row.createdAt,
      stars: typeof summary?.stars === "number" ? summary.stars : null,
      lessonsCounted: true,
      independentSolo:
        typeof summary?.independent?.solo === "number" ? summary.independent.solo : null,
      independentSupported:
        typeof summary?.independent?.supported === "number" ? summary.independent.supported : null,
    });
  }
  for (const event of dismissEvents) {
    const sig = byLearner.get(event.learnerId);
    if (!sig) continue;
    const prior = sig.dismissals.get(event.itemId);
    if (!prior || event.createdAt.getTime() > prior.at.getTime()) {
      const reason = (event.payload as { reason?: unknown } | null)?.reason;
      sig.dismissals.set(event.itemId, {
        at: event.createdAt,
        reason: typeof reason === "string" ? reason : null,
      });
    }
  }

  // Deterministic order: by display name, then id (stable tiebreak).
  const learners = [...byLearner.values()].sort((a, b) =>
    a.ref.name === b.ref.name ? (a.ref.id < b.ref.id ? -1 : 1) : a.ref.name.localeCompare(b.ref.name),
  );
  return { learners };
}

// ---------------------------------------------------------------------------
// Pure derivations
// ---------------------------------------------------------------------------

const withinDays = (at: Date, now: Date, days: number): boolean =>
  now.getTime() - at.getTime() <= days * DAY_MS;

function recentRestored(sig: LearnerSignals, now: Date) {
  return sig.answered.filter((a) => a.outcome === "restored" && withinDays(a.respondedAt, now, FRAGILE_WINDOW_DAYS));
}
function recentRemembered(sig: LearnerSignals, now: Date) {
  return sig.answered.filter((a) => a.outcome === "remembered" && withinDays(a.respondedAt, now, POSITIVE_WINDOW_DAYS));
}
function isStale(sig: LearnerSignals, now: Date): boolean {
  return sig.lastCompletedAt != null && !withinDays(sig.lastCompletedAt, now, STALE_EVIDENCE_DAYS);
}

/** TEACHER-CLASS-01 attention strip — pure over gathered signals. */
export function classOverviewStrip(signals: RosterSignals, now: Date): ClassOverviewStripVM {
  let reviewsOverdue = 0;
  let fragileRetention = 0;
  let staleEvidence = 0;
  let noEvidenceYet = 0;
  let positiveSignals = 0;
  for (const sig of signals.learners) {
    if (sig.dueChecks.length > 0) reviewsOverdue += 1;
    if (recentRestored(sig, now).length > 0) fragileRetention += 1;
    if (sig.lastCompletedAt == null) noEvidenceYet += 1;
    else if (isStale(sig, now)) staleEvidence += 1;
    if (recentRemembered(sig, now).length > 0) positiveSignals += 1;
  }
  return {
    rosterCount: signals.learners.length,
    reviewsOverdue,
    fragileRetention,
    staleEvidence,
    noEvidenceYet,
    positiveSignals,
  };
}

/**
 * Deterministic urgency thresholds (TEACHER-QUEUE-02). Derived ONLY from
 * evidence age + counts so the same rows and clock always produce the same
 * queue:
 *   review-overdue    high ⇐ oldest due ≥7d OR ≥3 due · medium ⇐ ≥3d OR ≥2 · else low
 *   fragile-retention high ⇐ ≥2 restored in window · else medium
 *   stale-evidence    high ⇐ last session ≥14d ago · medium ⇐ no sessions ever · else low
 *   support-effective always info (a positive signal, never a warning)
 */
function deriveRow(
  sig: LearnerSignals,
  type: QueueRowType,
  now: Date,
): { urgency: QueueUrgency; reasonCodes: QueueReasonCode[]; evidence: QueueEvidenceVM; proposedActionKey: QueueProposedActionKey } | null {
  switch (type) {
    case "review-overdue": {
      if (sig.dueChecks.length === 0) return null;
      const oldest = sig.dueChecks.reduce((a, b) => (a.scheduledFor <= b.scheduledFor ? a : b));
      const overdueDays = daysBetween(oldest.scheduledFor, now);
      const count = sig.dueChecks.length;
      const urgency: QueueUrgency =
        overdueDays >= 7 || count >= 3 ? "high" : overdueDays >= 3 || count >= 2 ? "medium" : "low";
      const freshest = sig.dueChecks.reduce((a, b) => (a.createdAt >= b.createdAt ? a : b)).createdAt;
      return {
        urgency,
        reasonCodes: ["reviews-due", "oldest-overdue-days"],
        evidence: {
          checkIds: sig.dueChecks.map((c) => c.id).sort(),
          dueCount: count,
          overdueDays,
          freshestAt: freshest.toISOString(),
        },
        proposedActionKey: "scheduleReviewTime",
      };
    }
    case "fragile-retention": {
      const restored = recentRestored(sig, now);
      if (restored.length === 0) return null;
      const freshest = restored.reduce((a, b) => (a.respondedAt >= b.respondedAt ? a : b)).respondedAt;
      return {
        urgency: restored.length >= 2 ? "high" : "medium",
        reasonCodes: ["restored-recent"],
        evidence: {
          checkIds: restored.map((c) => c.id).sort(),
          restoredCount: restored.length,
          freshestAt: freshest.toISOString(),
        },
        proposedActionKey: "planRefresher",
      };
    }
    case "stale-evidence": {
      if (sig.lastCompletedAt == null) {
        return {
          urgency: "medium",
          reasonCodes: ["no-sessions-yet"],
          evidence: { checkIds: [], daysSinceLastSession: null, freshestAt: null },
          proposedActionKey: "checkIn",
        };
      }
      if (!isStale(sig, now)) return null;
      const days = daysBetween(sig.lastCompletedAt, now);
      return {
        urgency: days >= 14 ? "high" : "low",
        reasonCodes: ["last-session-days-ago"],
        evidence: {
          checkIds: [],
          daysSinceLastSession: days,
          freshestAt: sig.lastCompletedAt.toISOString(),
        },
        proposedActionKey: "checkIn",
      };
    }
    case "support-effective": {
      const remembered = recentRemembered(sig, now);
      if (remembered.length === 0) return null;
      const freshest = remembered.reduce((a, b) => (a.respondedAt >= b.respondedAt ? a : b)).respondedAt;
      return {
        urgency: "info",
        reasonCodes: ["remembered-recent"],
        evidence: {
          checkIds: remembered.map((c) => c.id).sort(),
          rememberedCount: remembered.length,
          freshestAt: freshest.toISOString(),
        },
        proposedActionKey: "keepCurrentSupports",
      };
    }
  }
}

/**
 * A recorded dismissal holds only while it is at least as new as the row's
 * freshest evidence; newer evidence reopens the row (deterministically).
 */
function statusOf(
  sig: LearnerSignals,
  rowId: string,
  freshestAt: string | null,
): { status: QueueRowStatus; dismissedReason: string | null } {
  const dismissal = sig.dismissals.get(rowId);
  if (!dismissal) return { status: "open", dismissedReason: null };
  const freshest = freshestAt ? new Date(freshestAt).getTime() : 0;
  if (dismissal.at.getTime() >= freshest) {
    return { status: "dismissed", dismissedReason: dismissal.reason };
  }
  return { status: "open", dismissedReason: null };
}

const URGENCY_RANK: Record<QueueUrgency, number> = { high: 0, medium: 1, low: 2, info: 3 };
const TYPE_ORDER: QueueRowType[] = [
  "review-overdue",
  "fragile-retention",
  "stale-evidence",
  "support-effective",
];

/** TEACHER-QUEUE-02 — pure derivation of the intervention queue. */
export function interventionQueue(signals: RosterSignals, now: Date): TeacherQueueVM {
  const rows: QueueRowVM[] = [];
  for (const sig of signals.learners) {
    for (const type of TYPE_ORDER) {
      const derived = deriveRow(sig, type, now);
      if (!derived) continue;
      const id = queueRowId(type, sig.ref.id);
      const { status, dismissedReason } = statusOf(sig, id, derived.evidence.freshestAt);
      rows.push({
        id,
        learnerRef: sig.ref,
        type,
        urgency: derived.urgency,
        reasonCodes: derived.reasonCodes,
        evidence: derived.evidence,
        proposedActionKey: derived.proposedActionKey,
        status,
        dismissedReason,
      });
    }
  }
  rows.sort((a, b) => {
    const rank = URGENCY_RANK[a.urgency] - URGENCY_RANK[b.urgency];
    if (rank !== 0) return rank;
    const name = a.learnerRef.name.localeCompare(b.learnerRef.name);
    if (name !== 0) return name;
    return TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type);
  });
  return { rows };
}

/** TEACHER-REPORTS-07 core — activity ≠ immediate ≠ retention, Unknown explicit. */
export function teacherReport(signals: RosterSignals): TeacherReportVM {
  const rows: TeacherReportRowVM[] = signals.learners.map((sig) => {
    const activity: ReportActivityDim =
      sig.sessionsCompleted > 0 && sig.lastCompletedAt
        ? {
            state: "known",
            sessionsCompleted: sig.sessionsCompleted,
            lastCompletedAt: sig.lastCompletedAt.toISOString(),
          }
        : { state: "no-evidence" };

    let immediate: ReportImmediateDim;
    if (sig.summaries.length === 0) {
      immediate = { state: "no-evidence" };
    } else {
      const stars = sig.summaries.reduce((sum, x) => sum + (x.stars ?? 0), 0);
      const solo = sig.summaries.reduce<number | null>(
        (sum, x) => (x.independentSolo == null ? sum : (sum ?? 0) + x.independentSolo),
        null,
      );
      const supported = sig.summaries.reduce<number | null>(
        (sum, x) => (x.independentSupported == null ? sum : (sum ?? 0) + x.independentSupported),
        null,
      );
      immediate = {
        state: "known",
        lessonsWithOutcome: sig.summaries.length,
        starsEarned: stars,
        ...(solo != null ? { independentSolo: solo } : {}),
        ...(supported != null ? { independentSupported: supported } : {}),
      };
    }

    const counts = { remembered: 0, almost: 0, restored: 0 };
    for (const a of sig.answered) {
      if (a.outcome === "remembered") counts.remembered += 1;
      else if (a.outcome === "almost") counts.almost += 1;
      else if (a.outcome === "restored") counts.restored += 1;
    }
    const retention: ReportRetentionDim =
      sig.answered.length > 0
        ? { state: "known", ...counts, dueNow: sig.dueChecks.length }
        : { state: "no-evidence", dueNow: sig.dueChecks.length };

    const stamps = [
      sig.lastCompletedAt?.getTime() ?? null,
      sig.answered.reduce<number | null>(
        (max, a) => (max == null || a.respondedAt.getTime() > max ? a.respondedAt.getTime() : max),
        null,
      ),
      sig.summaries.reduce<number | null>(
        (max, x) => (max == null || x.createdAt.getTime() > max ? x.createdAt.getTime() : max),
        null,
      ),
    ].filter((t): t is number => t != null);
    const freshestAt = stamps.length > 0 ? new Date(Math.max(...stamps)).toISOString() : null;

    return { learnerRef: sig.ref, activity, immediate, retention, freshestAt };
  });
  return { rows };
}

// ---------------------------------------------------------------------------
// Route-facing reads
// ---------------------------------------------------------------------------

export async function readClassOverview(db: Db, actor: Actor, now: Date) {
  const signals = await gatherRosterSignals(db, actor, now);
  return classOverviewStrip(signals, now);
}

export async function readTeacherQueue(db: Db, actor: Actor, now: Date) {
  const signals = await gatherRosterSignals(db, actor, now);
  return interventionQueue(signals, now);
}

export async function readTeacherReport(db: Db, actor: Actor, now: Date) {
  const signals = await gatherRosterSignals(db, actor, now);
  return teacherReport(signals);
}

// ---------------------------------------------------------------------------
// Queue actions — durable dismiss (only where a real ledger exists)
// ---------------------------------------------------------------------------

/**
 * Record a queue-row dismissal in the EXISTING append-only plan-event ledger
 * (web_adaptive_plan_events), anchored to the learner's most recent REAL plan
 * row — no new tables. When the learner has no plan row yet there is NO
 * durable place to write, so the result is a typed `unavailable` and nothing
 * pretends to be saved. Idempotent per (tenant, clientOpId): a replay returns
 * the original receipt.
 *
 * Approvals are NOT recordable here at all: nothing real would execute the
 * proposed action, so an approval record would be a fake receipt. The route
 * answers approve with a typed unavailable (platform action ledger is the
 * known open dependency).
 */
export async function recordQueueDismiss(
  db: Db,
  actor: Actor,
  input: {
    rowId: string;
    learnerId: string;
    rowType: QueueRowType;
    reason: string;
    clientOpId?: string | null;
  },
): Promise<QueueActionOutcome | "forbidden"> {
  // Same relationship guard as every teacher-initiated flow: ACCEPTED
  // learner_teachers link in this tenant — never a cross-roster write.
  const allowed = await teacherCanAccessLearner(db, actor, input.learnerId);
  if (!allowed) return "forbidden";

  const [plan] = await db
    .select({ id: s.webAdaptiveDailyPlans.id })
    .from(s.webAdaptiveDailyPlans)
    .where(
      and(
        eq(s.webAdaptiveDailyPlans.tenantId, actor.tenantId),
        eq(s.webAdaptiveDailyPlans.learnerId, input.learnerId),
      ),
    )
    .orderBy(desc(s.webAdaptiveDailyPlans.planDate))
    .limit(1);
  if (!plan) {
    return { recorded: false, state: "unavailable", reason: "no-durable-ledger" };
  }

  const inserted = await db
    .insert(s.webAdaptivePlanEvents)
    .values({
      tenantId: actor.tenantId,
      planId: plan.id,
      learnerId: input.learnerId,
      itemId: input.rowId,
      eventType: QUEUE_DISMISS_EVENT,
      payload: { reason: input.reason, rowType: input.rowType, teacherId: actor.id },
      clientOpId: input.clientOpId ?? null,
    })
    .onConflictDoNothing()
    .returning();
  const event =
    inserted[0] ??
    (input.clientOpId
      ? (
          await db
            .select()
            .from(s.webAdaptivePlanEvents)
            .where(
              and(
                eq(s.webAdaptivePlanEvents.tenantId, actor.tenantId),
                eq(s.webAdaptivePlanEvents.clientOpId, input.clientOpId),
              ),
            )
        )[0]
      : undefined);
  if (!event) {
    return { recorded: false, state: "unavailable", reason: "no-durable-ledger" };
  }
  return {
    recorded: true,
    receipt: {
      id: "OP-" + event.id,
      kind: "teacher.queue.dismiss",
      actor: "teacher",
      at: event.createdAt.toISOString(),
    },
  };
}
