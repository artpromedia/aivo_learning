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
 *     row per tenant touched listing the observation ids.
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
  /** One audit row per tenant touched; a failure here is reported, never hidden. */
  auditRowIds: string[];
  auditError: string | null;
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
 * pointer update and (for a missing event) the outbox enqueue commit
 * together, mirroring the live path. A candidate whose guard no longer
 * matches (a live replay repaired it meanwhile) is reported, not retried.
 * `needsDecision` rows are never touched.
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

  for (const c of plan.candidates) {
    const eventId = c.action === "bind_existing_event" ? c.existingEventId! : crypto.randomUUID();
    const outcome = await db.transaction(async (tx) => {
      const [updated] = await tx
        .update(spedGoalObservations)
        .set({ recordedEventId: eventId })
        .where(and(eq(spedGoalObservations.id, c.observationId), isNull(spedGoalObservations.recordedEventId)))
        .returning({ id: spedGoalObservations.id });
      if (!updated) return "already_repaired" as const;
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
        return "enqueued" as const;
      }
      return "bound" as const;
    });
    if (outcome === "already_repaired") result.alreadyRepaired.push(c.observationId);
    else if (outcome === "enqueued") result.enqueued.push({ observationId: c.observationId, eventId });
    else result.bound.push({ observationId: c.observationId, eventId });
  }

  // One hash-chained audit row per tenant touched. A failure here is
  // surfaced on the report (and fails the CLI) — the repairs above are
  // already committed and must not be hidden by a missing audit row.
  const touchedByTenant = new Map<string, { enqueued: string[]; bound: string[] }>();
  for (const c of plan.candidates) {
    const hit = result.enqueued.find((e) => e.observationId === c.observationId)
      ? "enqueued"
      : result.bound.find((b) => b.observationId === c.observationId)
        ? "bound"
        : null;
    if (!hit) continue;
    const bucket = touchedByTenant.get(c.tenantId) ?? { enqueued: [], bound: [] };
    bucket[hit].push(c.observationId);
    touchedByTenant.set(c.tenantId, bucket);
  }
  for (const [tenantId, bucket] of touchedByTenant) {
    try {
      const row = await appendAudit(db, "audit_events", auditEvents, {
        tenantId,
        userId: null,
        onBehalfOfId: null,
        eventType: "IEP_OBSERVATION_EVENT_RECONCILED",
        resourceType: "sped_goal_observation",
        resourceId: null,
        details: {
          runId: plan.runId,
          correlationId,
          enqueuedObservationIds: bucket.enqueued,
          boundObservationIds: bucket.bound,
          actor: "scripts/reconcile-observation-events.ts",
        },
        ipAddress: null,
        userAgent: null,
      });
      result.auditRowIds.push((row as { id?: string }).id ?? "");
    } catch (err) {
      result.auditError = `${result.auditError ? `${result.auditError}; ` : ""}tenant ${tenantId}: ${
        err instanceof Error ? err.message : String(err)
      }`;
    }
  }
  return result;
}

/** Plan, and — unless `dryRun` — apply. The report is the CLI's JSON output. */
export async function reconcileObservationEvents(
  db: Database,
  opts: ReconciliationOptions & { dryRun: boolean },
): Promise<ReconciliationReport> {
  const plan = await planObservationEventReconciliation(db, opts);
  if (opts.dryRun) return { ...plan, mode: "dry_run", applied: null };
  const applied = await applyObservationEventReconciliation(db, plan);
  return { ...plan, mode: "apply", applied };
}
