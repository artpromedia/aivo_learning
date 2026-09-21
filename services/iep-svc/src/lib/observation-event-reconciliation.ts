/**
 * C06 — reconciliation of historical "observation without its recorded
 * event" gaps in `sped_goal_observations`.
 *
 * Before C06 the direct human route wrote the observation row and THEN
 * enqueued the `iep.goal_observation.recorded` outbox row on the pool
 * handle, so an outbox failure (or a crash between the two statements)
 * left a goal-linked observation whose event never existed, and a replay
 * returned the row without repairing it. New writes are atomic
 * (`evidence-ingestion.ts`); this module repairs the rows that were written
 * before that, and only those.
 *
 * Contract:
 *   - Candidate = goal-linked row (`goal_id IS NOT NULL`) whose
 *     `recorded_event_id` is NULL. Unlinked rows are not candidates (their
 *     event is enqueued by the human assign-goal route) and are reported as
 *     context only.
 *   - Uses ONLY stored evidence: the enqueued payload carries ids
 *     (observation, goal, plan, source event) exactly like the live path —
 *     never a value, never a score. Value columns are never read for the
 *     payload and never written.
 *   - Idempotent: a row whose event already exists in `sped_outbox` (found
 *     by `envelope->'payload'->>'observationId'`) is BOUND to that envelope
 *     id instead of getting a second event; every write is guarded on
 *     `recorded_event_id IS NULL`, so a concurrent live replay repair and a
 *     second run can never double-enqueue. After one apply run the same
 *     scan yields zero candidates.
 *   - Excluded and superseded (corrected) rows are listed but skipped: the
 *     later exclusion/correction facts already carry their own events, and
 *     announcing a retired row as freshly recorded would mislead consumers.
 *     They stay visible in every dry run until a human resolves them.
 *   - Auditable: dry runs write nothing; an apply run stamps every enqueued
 *     envelope with `reconciliation: { runId }`, uses `reconcile:<runId>`
 *     as the correlation id, and appends one hash-chained `audit_events`
 *     row per tenant touched listing the observation ids.
 */
import { and, asc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { appendAudit, auditEvents, spedGoalObservations, spedOutbox, type Database } from "@aivo/db";
import { EVENTS } from "@aivo/events";
import { enqueueOutboxEvent } from "./outbox.js";

export type ReconciliationAction =
  | "enqueue_missing_event"
  | "bind_existing_event"
  | "skip_excluded"
  | "skip_superseded";

export interface ReconciliationCandidate {
  observationId: string;
  tenantId: string;
  learnerId: string;
  planId: string | null;
  goalId: string;
  sourceEventId: string;
  observedAt: string;
  createdAt: string;
  /** Envelope id of an outbox row that already announces this observation, when one exists. */
  existingEventId: string | null;
  action: ReconciliationAction;
}

export interface ReconciliationOptions {
  /** Restrict the scan to one tenant. */
  tenantId?: string;
  /** Max candidates per run (oldest observed first). */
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
  /** Goal-linked rows still lacking an event beyond `limit` (0 when the scan was exhaustive). */
  remainingBeyondLimit: number;
  /** Context only — unlinked rows are not candidates. */
  unlinkedRows: number;
  candidates: ReconciliationCandidate[];
  summary: Record<ReconciliationAction, number>;
}

export interface ReconciliationApplyResult {
  enqueued: { observationId: string; eventId: string }[];
  bound: { observationId: string; eventId: string }[];
  /** Candidates whose guarded update matched nothing (repaired concurrently between plan and apply). */
  alreadyRepaired: string[];
  skipped: string[];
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
  return { enqueue_missing_event: 0, bind_existing_event: 0, skip_excluded: 0, skip_superseded: 0 };
}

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

  const rows = await db
    .select({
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
    })
    .from(spedGoalObservations)
    .where(gapWhere)
    .orderBy(asc(spedGoalObservations.observedAt), asc(spedGoalObservations.createdAt), asc(spedGoalObservations.id))
    .limit(limit + 1);
  const remainingBeyondLimit = rows.length > limit ? 1 : 0;
  const page = rows.slice(0, limit);

  const [totals] = await db
    .select({
      gaps: sql<number>`count(*) FILTER (WHERE ${spedGoalObservations.goalId} IS NOT NULL AND ${spedGoalObservations.recordedEventId} IS NULL)`,
      unlinked: sql<number>`count(*) FILTER (WHERE ${spedGoalObservations.goalId} IS NULL)`,
    })
    .from(spedGoalObservations)
    .where(opts.tenantId ? eq(spedGoalObservations.tenantId, opts.tenantId) : undefined);

  // Outbox rows that already announce one of these observations. Matching
  // is by the envelope payload's observationId — the only durable link the
  // pre-C06 rows have — and restricted to the exact event type.
  const existingByObservation = new Map<string, string>();
  if (page.length > 0) {
    const ids = page.map((r) => r.id);
    const outboxRows = await db
      .select({ envelope: spedOutbox.envelope })
      .from(spedOutbox)
      .where(
        and(
          eq(spedOutbox.eventType, EVENTS.IEP_GOAL_OBSERVATION_RECORDED),
          inArray(sql`${spedOutbox.envelope}->'payload'->>'observationId'`, ids),
        ),
      );
    for (const r of outboxRows) {
      const env = r.envelope as { id?: unknown; payload?: { observationId?: unknown } };
      const obsId = env?.payload?.observationId;
      const envId = env?.id;
      if (typeof obsId === "string" && typeof envId === "string" && !existingByObservation.has(obsId)) {
        existingByObservation.set(obsId, envId);
      }
    }
  }

  const summary = emptySummary();
  const candidates: ReconciliationCandidate[] = page.map((r) => {
    const existingEventId = existingByObservation.get(r.id) ?? null;
    const action: ReconciliationAction = r.excludedAt
      ? "skip_excluded"
      : r.supersededById
        ? "skip_superseded"
        : existingEventId
          ? "bind_existing_event"
          : "enqueue_missing_event";
    summary[action] += 1;
    return {
      observationId: r.id,
      tenantId: r.tenantId,
      learnerId: r.learnerId,
      planId: r.planId ?? null,
      goalId: r.goalId!,
      sourceEventId: r.sourceEventId,
      observedAt: r.observedAt.toISOString(),
      createdAt: r.createdAt.toISOString(),
      existingEventId,
      action,
    };
  });

  return {
    runId,
    scannedAt: now().toISOString(),
    tenantId: opts.tenantId ?? null,
    limit,
    remainingBeyondLimit: remainingBeyondLimit ? Math.max(0, Number(totals?.gaps ?? 0) - page.length) : 0,
    unlinkedRows: Number(totals?.unlinked ?? 0),
    candidates,
    summary,
  };
}

/**
 * Apply a plan. Each candidate is its own short transaction: the guarded
 * pointer update and (for a missing event) the outbox enqueue commit
 * together, mirroring the live path. A candidate whose guard no longer
 * matches (a live replay repaired it meanwhile) is reported, not retried.
 */
export async function applyObservationEventReconciliation(
  db: Database,
  plan: ReconciliationPlan,
): Promise<ReconciliationApplyResult> {
  const result: ReconciliationApplyResult = {
    enqueued: [],
    bound: [],
    alreadyRepaired: [],
    skipped: [],
    auditRowIds: [],
    auditError: null,
  };
  const correlationId = `reconcile:${plan.runId}`;

  for (const c of plan.candidates) {
    if (c.action === "skip_excluded" || c.action === "skip_superseded") {
      result.skipped.push(c.observationId);
      continue;
    }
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
