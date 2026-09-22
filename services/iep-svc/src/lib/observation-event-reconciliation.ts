/**
 * C06 — reconciliation of historical "observation without its announcing
 * event" gaps in `sped_goal_observations`.
 *
 * Before C06 the direct human route wrote the observation row and THEN
 * enqueued the `iep.goal_observation.recorded` outbox row on the pool
 * handle, so an outbox failure (or a crash between the two statements)
 * left a goal-linked observation whose event never existed, and a replay
 * returned the row without repairing it. New writes are atomic
 * (`evidence-ingestion.ts`; the correction route binds its row to its
 * `corrected` envelope the same way); this module repairs the rows that
 * were written before that, and only those.
 *
 * Contract:
 *   - Scan = goal-linked rows (`goal_id IS NOT NULL`) whose
 *     `recorded_event_id` is NULL (partial index 0283). Unlinked rows are
 *     not scanned (their event is enqueued by the human assign-goal route)
 *     and are reported as context only.
 *   - `bind_existing_event`: an outbox row already announces the observation
 *     (`envelope->'payload'->>'observationId'` = row id; `recorded` for an
 *     ingested/assigned row, `corrected` for a correction row). The pointer
 *     is set to that envelope id; NO second event. Applies to every scanned
 *     row, retired or not.
 *   - `enqueue_missing_event`: a live (not excluded, not superseded, not a
 *     correction) row with no announcing event at all — a true historical
 *     gap. The enqueued payload carries ids only (observation, goal, plan,
 *     source event) exactly like the live path — never a value, never a
 *     score. Value columns are never read for the payload and never written.
 *   - `needsDecision` (NOT candidates, never acted on): an excluded,
 *     superseded or correction row with no announcing event. There is no
 *     exclusion event in `@aivo/events` and a superseded/excluded row is
 *     retired from progress, so announcing it as freshly `recorded` would
 *     mislead consumers; a correction row without its `corrected` event
 *     cannot have that event reconstructed here (the correction reason is
 *     part of it). These rows are listed separately with a reason so the
 *     candidate list CAN reach zero and a human owns the decision. They are
 *     paged and counted apart from candidates so they never starve true
 *     gaps out of a limited run.
 *   - Idempotent: every write is guarded on `recorded_event_id IS NULL`, so
 *     a concurrent live replay repair and a second run can never
 *     double-enqueue. After one apply run the same scan yields zero
 *     candidates (only `needsDecision` rows can remain, unchanged).
 *   - Auditable: dry runs write nothing; an apply run stamps every enqueued
 *     envelope with `reconciliation: { runId }`, uses `reconcile:<runId>`
 *     as the correlation id, and appends one hash-chained `audit_events`
 *     row per repair IN THE SAME TRANSACTION as that repair (the guarded
 *     pointer update, the enqueue when one is needed, and the audit row
 *     commit together). A committed repair is therefore always on the
 *     audit trail — a `bind_existing_event` repair, whose only change is
 *     the pointer, is traceable to its run through that row — and an
 *     audit-row failure rolls the repair back so it stays a candidate. A
 *     mid-run failure surfaces as `ReconciliationApplyError`, which carries
 *     the run id, the failed candidate and the committed (audited) subset,
 *     so a partial run is fully correlatable; the untouched candidates
 *     remain candidates for the next run.
 */
import { and, asc, eq, inArray, isNotNull, isNull, or, sql } from "drizzle-orm";
import { appendAudit, auditEvents, spedGoalObservations, spedOutbox, type Database } from "@aivo/db";
import { EVENTS } from "@aivo/events";
import { enqueueOutboxEvent } from "./outbox.js";

export type ReconciliationAction = "enqueue_missing_event" | "bind_existing_event";

export type NeedsDecisionReason = "excluded_without_event" | "superseded_without_event" | "correction_without_event";

interface ScannedRow {
  observationId: string;
  tenantId: string;
  learnerId: string;
  planId: string | null;
  goalId: string;
  sourceEventId: string;
  observedAt: string;
  createdAt: string;
}

export interface ReconciliationCandidate extends ScannedRow {
  /** Envelope id of an outbox row that already announces this observation, when one exists. */
  existingEventId: string | null;
  /** Event type of that envelope (`recorded` or `corrected`). */
  existingEventType: string | null;
  action: ReconciliationAction;
}

export interface NeedsDecisionRow extends ScannedRow {
  reason: NeedsDecisionReason;
}

export interface ReconciliationOptions {
  /** Restrict the scan to one tenant. */
  tenantId?: string;
  /** Max candidates per run (oldest observed first); `needsDecision` rows are paged separately with the same limit. */
  limit?: number;
  /** Stable id stamped on envelopes / audit rows; defaults to a fresh uuid. */
  runId?: string;
  now?: () => Date;
}

export interface ReconciliationPlan {
  runId: string;
  scannedAt: string;
  tenantId: string | null;
  limit: number;
  /** Live gap rows beyond `limit` (0 when the scan was exhaustive). */
  remainingBeyondLimit: number;
  /** Retired/correction gap rows beyond `limit` (0 when exhaustive). */
  retiredBeyondLimit: number;
  /** Context only — unlinked rows are not scanned. */
  unlinkedRows: number;
  /** Rows an apply run acts on. */
  candidates: ReconciliationCandidate[];
  /** Rows an apply run never touches; a human decides. */
  needsDecision: NeedsDecisionRow[];
  summary: Record<ReconciliationAction, number>;
  needsDecisionSummary: Record<NeedsDecisionReason, number>;
}

export interface ReconciliationApplyResult {
  enqueued: { observationId: string; eventId: string }[];
  bound: { observationId: string; eventId: string }[];
  /** Candidates whose guarded update matched nothing (repaired concurrently between plan and apply). */
  alreadyRepaired: string[];
  /**
   * One hash-chained `audit_events` row per committed repair, written in
   * the repair's own transaction (so `auditRowIds.length` always equals
   * `enqueued.length + bound.length`).
   */
  auditRowIds: string[];
  /**
   * Always `null`: the audit row commits with its repair or the repair rolls
   * back, so there is no "repaired but unaudited" state to report. Kept so
   * the report shape (and its readers) stay stable.
   */
  auditError: null;
}

/**
 * Thrown by `applyObservationEventReconciliation` when a candidate's
 * transaction fails. Everything in `partial` is committed AND audited (each
 * repair carries its audit row); `failed` is the candidate whose transaction
 * rolled back (untouched, still a candidate); the candidates after it were
 * not attempted. `message` names the run id, the failed candidate and the
 * committed count and ends with the underlying error's message.
 */
export class ReconciliationApplyError extends Error {
  override readonly name = "ReconciliationApplyError";
  readonly runId: string;
  readonly partial: ReconciliationApplyResult;
  readonly failed: { observationId: string; tenantId: string; action: ReconciliationAction; eventId: string };
  readonly notAttempted: string[];
  override readonly cause: unknown;

  constructor(args: {
    runId: string;
    partial: ReconciliationApplyResult;
    failed: { observationId: string; tenantId: string; action: ReconciliationAction; eventId: string };
    notAttempted: string[];
    cause: unknown;
  }) {
    const committed = args.partial.enqueued.length + args.partial.bound.length;
    const causeMessage = args.cause instanceof Error ? args.cause.message : String(args.cause);
    super(
      `reconciliation run ${args.runId} failed on candidate ${args.failed.observationId} (${args.failed.action}) after ${committed} committed and audited repair(s), ${args.notAttempted.length} not attempted: ${causeMessage}`,
    );
    this.runId = args.runId;
    this.partial = args.partial;
    this.failed = args.failed;
    this.notAttempted = args.notAttempted;
    this.cause = args.cause;
  }
}

export interface ReconciliationReport extends ReconciliationPlan {
  mode: "dry_run" | "apply";
  applied: ReconciliationApplyResult | null;
}

const DEFAULT_LIMIT = 500;

function emptySummary(): Record<ReconciliationAction, number> {
  return { enqueue_missing_event: 0, bind_existing_event: 0 };
}
function emptyNeedsDecisionSummary(): Record<NeedsDecisionReason, number> {
  return { excluded_without_event: 0, superseded_without_event: 0, correction_without_event: 0 };
}

const scanColumns = {
  id: spedGoalObservations.id,
  tenantId: spedGoalObservations.tenantId,
  learnerId: spedGoalObservations.learnerId,
  planId: spedGoalObservations.planId,
  goalId: spedGoalObservations.goalId,
  sourceEventId: spedGoalObservations.sourceEventId,
  observedAt: spedGoalObservations.observedAt,
  createdAt: spedGoalObservations.createdAt,
  excludedAt: spedGoalObservations.excludedAt,
  supersededById: spedGoalObservations.supersededById,
  correctionOfId: spedGoalObservations.correctionOfId,
};

/** A live row: not excluded, not superseded, not a correction. */
const liveRow = and(
  isNull(spedGoalObservations.excludedAt),
  isNull(spedGoalObservations.supersededById),
  isNull(spedGoalObservations.correctionOfId),
);
/** A retired or correction row (the complement of `liveRow` among gap rows). */
const retiredRow = or(
  isNotNull(spedGoalObservations.excludedAt),
  isNotNull(spedGoalObservations.supersededById),
  isNotNull(spedGoalObservations.correctionOfId),
);

/**
 * Read-only scan. Returns the exact candidate list an apply run would act
 * on (same ordering, same guards), so a dry run is a faithful preview.
 */
export async function planObservationEventReconciliation(
  db: Database,
  opts: ReconciliationOptions = {},
): Promise<ReconciliationPlan> {
  const limit = opts.limit ?? DEFAULT_LIMIT;
  const runId = opts.runId ?? crypto.randomUUID();
  const now = opts.now ?? (() => new Date());

  const gapWhere = and(
    isNotNull(spedGoalObservations.goalId),
    isNull(spedGoalObservations.recordedEventId),
    opts.tenantId ? eq(spedGoalObservations.tenantId, opts.tenantId) : undefined,
  );
  const ordering = [asc(spedGoalObservations.observedAt), asc(spedGoalObservations.createdAt), asc(spedGoalObservations.id)];

  const livePage = await db
    .select(scanColumns)
    .from(spedGoalObservations)
    .where(and(gapWhere, liveRow))
    .orderBy(...ordering)
    .limit(limit + 1);
  const retiredPage = await db
    .select(scanColumns)
    .from(spedGoalObservations)
    .where(and(gapWhere, retiredRow))
    .orderBy(...ordering)
    .limit(limit + 1);
  const live = livePage.slice(0, limit);
  const retired = retiredPage.slice(0, limit);

  const [totals] = await db
    .select({
      liveGaps: sql<number>`count(*) FILTER (WHERE ${spedGoalObservations.goalId} IS NOT NULL AND ${spedGoalObservations.recordedEventId} IS NULL AND ${liveRow})`,
      retiredGaps: sql<number>`count(*) FILTER (WHERE ${spedGoalObservations.goalId} IS NOT NULL AND ${spedGoalObservations.recordedEventId} IS NULL AND ${retiredRow})`,
      unlinked: sql<number>`count(*) FILTER (WHERE ${spedGoalObservations.goalId} IS NULL)`,
    })
    .from(spedGoalObservations)
    .where(opts.tenantId ? eq(spedGoalObservations.tenantId, opts.tenantId) : undefined);

  // Outbox rows that already announce one of these observations. Matching
  // is by the envelope payload's observationId — the only durable link the
  // pre-C06 rows have — for the two announcing event types. A correction
  // row is announced by its `corrected` envelope, every other row by its
  // `recorded` one; the other type is accepted as a fallback (e.g. a
  // `recorded` envelope an earlier repair enqueued for a correction row).
  const existingByObservation = new Map<string, { recorded?: string; corrected?: string }>();
  const scanned = [...live, ...retired];
  if (scanned.length > 0) {
    const ids = scanned.map((r) => r.id);
    const outboxRows = await db
      .select({ eventType: spedOutbox.eventType, envelope: spedOutbox.envelope })
      .from(spedOutbox)
      .where(
        and(
          inArray(spedOutbox.eventType, [EVENTS.IEP_GOAL_OBSERVATION_RECORDED, EVENTS.IEP_GOAL_OBSERVATION_CORRECTED]),
          inArray(sql`${spedOutbox.envelope}->'payload'->>'observationId'`, ids),
        ),
      );
    for (const r of outboxRows) {
      const env = r.envelope as { id?: unknown; payload?: { observationId?: unknown } };
      const obsId = env?.payload?.observationId;
      const envId = env?.id;
      if (typeof obsId !== "string" || typeof envId !== "string") continue;
      const slot = existingByObservation.get(obsId) ?? {};
      const kind = r.eventType === EVENTS.IEP_GOAL_OBSERVATION_CORRECTED ? "corrected" : "recorded";
      if (!slot[kind]) slot[kind] = envId;
      existingByObservation.set(obsId, slot);
    }
  }

  const toScanned = (r: (typeof scanned)[number]): ScannedRow => ({
    observationId: r.id,
    tenantId: r.tenantId,
    learnerId: r.learnerId,
    planId: r.planId ?? null,
    goalId: r.goalId!,
    sourceEventId: r.sourceEventId,
    observedAt: r.observedAt.toISOString(),
    createdAt: r.createdAt.toISOString(),
  });
  const existingFor = (r: (typeof scanned)[number]): { id: string; type: string } | null => {
    const slot = existingByObservation.get(r.id);
    if (!slot) return null;
    const preferred = r.correctionOfId ? "corrected" : "recorded";
    const other = r.correctionOfId ? "recorded" : "corrected";
    if (slot[preferred]) return { id: slot[preferred]!, type: EVENTS[preferred === "corrected" ? "IEP_GOAL_OBSERVATION_CORRECTED" : "IEP_GOAL_OBSERVATION_RECORDED"] };
    if (slot[other]) return { id: slot[other]!, type: EVENTS[other === "corrected" ? "IEP_GOAL_OBSERVATION_CORRECTED" : "IEP_GOAL_OBSERVATION_RECORDED"] };
    return null;
  };

  const summary = emptySummary();
  const needsDecisionSummary = emptyNeedsDecisionSummary();
  const candidates: ReconciliationCandidate[] = [];
  const needsDecision: NeedsDecisionRow[] = [];
  for (const r of live) {
    const existing = existingFor(r);
    const action: ReconciliationAction = existing ? "bind_existing_event" : "enqueue_missing_event";
    summary[action] += 1;
    candidates.push({ ...toScanned(r), existingEventId: existing?.id ?? null, existingEventType: existing?.type ?? null, action });
  }
  for (const r of retired) {
    const existing = existingFor(r);
    if (existing) {
      summary.bind_existing_event += 1;
      candidates.push({ ...toScanned(r), existingEventId: existing.id, existingEventType: existing.type, action: "bind_existing_event" });
      continue;
    }
    const reason: NeedsDecisionReason = r.correctionOfId
      ? "correction_without_event"
      : r.excludedAt
        ? "excluded_without_event"
        : "superseded_without_event";
    needsDecisionSummary[reason] += 1;
    needsDecision.push({ ...toScanned(r), reason });
  }
  candidates.sort((a, b) => a.observedAt.localeCompare(b.observedAt) || a.createdAt.localeCompare(b.createdAt) || a.observationId.localeCompare(b.observationId));

  return {
    runId,
    scannedAt: now().toISOString(),
    tenantId: opts.tenantId ?? null,
    limit,
    remainingBeyondLimit: livePage.length > limit ? Math.max(0, Number(totals?.liveGaps ?? 0) - live.length) : 0,
    retiredBeyondLimit: retiredPage.length > limit ? Math.max(0, Number(totals?.retiredGaps ?? 0) - retired.length) : 0,
    unlinkedRows: Number(totals?.unlinked ?? 0),
    candidates,
    needsDecision,
    summary,
    needsDecisionSummary,
  };
}

/**
 * Apply a plan. Each candidate is its own short transaction: the guarded
 * pointer update, (for a missing event) the outbox enqueue AND the
 * hash-chained audit row commit together, mirroring the live path. A
 * candidate whose guard no longer matches (a live replay repaired it
 * meanwhile) is reported, not retried, and gets no audit row (nothing was
 * changed). `needsDecision` rows are never touched. A failure on any
 * candidate stops the run and is rethrown as `ReconciliationApplyError`
 * carrying the committed subset — every committed repair already has its
 * audit row, the failed candidate is untouched.
 */
export async function applyObservationEventReconciliation(
  db: Database,
  plan: ReconciliationPlan,
): Promise<ReconciliationApplyResult> {
  const result: ReconciliationApplyResult = {
    enqueued: [],
    bound: [],
    alreadyRepaired: [],
    auditRowIds: [],
    auditError: null,
  };
  const correlationId = `reconcile:${plan.runId}`;

  for (let i = 0; i < plan.candidates.length; i++) {
    const c = plan.candidates[i]!;
    const eventId = c.action === "bind_existing_event" ? c.existingEventId! : crypto.randomUUID();
    let outcome: { kind: "already_repaired" } | { kind: "enqueued" | "bound"; auditRowId: string };
    try {
      outcome = await db.transaction(async (tx) => {
        const [updated] = await tx
          .update(spedGoalObservations)
          .set({ recordedEventId: eventId })
          .where(and(eq(spedGoalObservations.id, c.observationId), isNull(spedGoalObservations.recordedEventId)))
          .returning({ id: spedGoalObservations.id });
        if (!updated) return { kind: "already_repaired" as const };
        if (c.action === "enqueue_missing_event") {
          await enqueueOutboxEvent(tx, {
            id: eventId,
            eventType: EVENTS.IEP_GOAL_OBSERVATION_RECORDED,
            tenantId: c.tenantId,
            learnerId: c.learnerId,
            correlationId,
            // Ids only — exactly the live payload plus the reconciliation
            // marker. No value/score is read from the row or invented.
            payload: {
              observationId: c.observationId,
              goalId: c.goalId,
              planId: c.planId,
              sourceEventId: c.sourceEventId,
              reconciliation: { runId: plan.runId, reason: "historical_gap" },
            },
          });
        }
        // The audit row is part of THIS transaction (`appendAudit` opens a
        // savepoint on the handle it is given and takes its chain lock for
        // the rest of the transaction): the repair cannot commit without
        // it, and it cannot outlive a rolled-back repair. Ids only.
        const audit = await appendAudit(tx, "audit_events", auditEvents, {
          tenantId: c.tenantId,
          userId: null,
          onBehalfOfId: null,
          eventType: "IEP_OBSERVATION_EVENT_RECONCILED",
          resourceType: "sped_goal_observation",
          resourceId: c.observationId,
          details: {
            runId: plan.runId,
            correlationId,
            action: c.action,
            observationId: c.observationId,
            eventId,
            enqueuedObservationIds: c.action === "enqueue_missing_event" ? [c.observationId] : [],
            boundObservationIds: c.action === "bind_existing_event" ? [c.observationId] : [],
            actor: "scripts/reconcile-observation-events.ts",
          },
          ipAddress: null,
          userAgent: null,
        });
        return { kind: c.action === "enqueue_missing_event" ? ("enqueued" as const) : ("bound" as const), auditRowId: (audit as { id?: string }).id ?? "" };
      });
    } catch (cause) {
      throw new ReconciliationApplyError({
        runId: plan.runId,
        partial: result,
        failed: { observationId: c.observationId, tenantId: c.tenantId, action: c.action, eventId },
        notAttempted: plan.candidates.slice(i + 1).map((n) => n.observationId),
        cause,
      });
    }
    if (outcome.kind === "already_repaired") {
      result.alreadyRepaired.push(c.observationId);
      continue;
    }
    result.auditRowIds.push(outcome.auditRowId);
    if (outcome.kind === "enqueued") result.enqueued.push({ observationId: c.observationId, eventId });
    else result.bound.push({ observationId: c.observationId, eventId });
  }
  return result;
}

/**
 * Plan, and — unless `dryRun` — apply. The report is the CLI's JSON output.
 * `beforeApply` runs between the plan and the first write (the CLI uses it
 * to print the run id before anything is committed). A failed apply rejects
 * with `ReconciliationApplyError` (see there for the committed subset).
 */
export async function reconcileObservationEvents(
  db: Database,
  opts: ReconciliationOptions & { dryRun: boolean; beforeApply?: (plan: ReconciliationPlan) => void | Promise<void> },
): Promise<ReconciliationReport> {
  const plan = await planObservationEventReconciliation(db, opts);
  if (opts.dryRun) return { ...plan, mode: "dry_run", applied: null };
  await opts.beforeApply?.(plan);
  const applied = await applyObservationEventReconciliation(db, plan);
  return { ...plan, mode: "apply", applied };
}
