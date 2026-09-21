/**
 * Shared evidence -> goal-observation ingestion core.
 *
 * Used by BOTH the direct `POST /api/iep/observations` route and the
 * internal event consumer (`workers/consumers.ts`) so linkage/idempotency/
 * unlinked-task behavior is identical regardless of entry point. See
 * `routes/observations.ts` module doc for the two schema-driven design
 * notes this implementation follows (no nullable "unlinked observation"
 * row; multi-goal source-event-id suffixing).
 *
 * Transaction ownership (C06): `ingestEvidence` takes a TRANSACTION handle
 * (`IngestionTx`), never the pool — the observation row(s), every goal
 * link, the unlinked-evidence task and the `iep.goal_observation.recorded`
 * outbox row commit or roll back as ONE unit. There is exactly one owner
 * per entry point: the internal consumer's `db.transaction` (which also
 * holds the consumer claim) and, for the human route, `ingestEvidenceAtomically`
 * below. The type makes passing the plain `Database` a compile error, so
 * the pre-C06 "observation committed, event lost" split cannot come back.
 *
 * Replay identity (C06): a retried request is idempotent on
 * (tenant, sourceEventId) AND on the normalized input — `input_fingerprint`.
 * A reused key with a different learner (A05 ownership) or a different
 * payload is refused, never silently answered with the original row. A
 * legitimate replay returns the original row(s) and, when a historical
 * row is missing its recorded event, repairs it in the same transaction.
 */
import { and, eq, isNull } from "drizzle-orm";
import {
  spedGoalObservations,
  spedGoals,
  spedIepPlans,
  spedMeasurementPlans,
  spedTasks,
  type Database,
} from "@aivo/db";
import { EVENTS } from "@aivo/events";
import type { IepGoal, IepGoalMeasurementPlan } from "@aivo/iep-contracts";
import { resolveGoalLinks, type IncomingEvidence } from "../domain/progress/linkage.js";
import { contentHashOf } from "./canonical-json.js";
import { enqueueOutboxEvent } from "./outbox.js";

/**
 * The drizzle transaction handle `db.transaction(async (tx) => ...)` hands
 * out. `ingestEvidence` accepts ONLY this — a pool handle (`Database`) is
 * not assignable (no `rollback`), which is the point.
 */
export type IngestionTx = Parameters<Parameters<Database["transaction"]>[0]>[0];

export interface EvidenceInput {
  tenantId: string;
  learnerId: string;
  planId?: string;
  goalId?: string;
  objectiveId?: string;
  skillRefs?: { skillGraphId: string; skillId: string }[];
  sourceKind: string;
  instrument: string;
  observerId?: string;
  observerRole: string;
  setting: string;
  channel: "independent" | "supported";
  supportDetail?: string;
  accessBarriers?: string[];
  /**
   * Absent = the source reported NO measurement: persisted as an explicit
   * unknown (NULL value_raw), never a fabricated 0 — a measured zero and
   * "not reported" must stay distinguishable in the legal record. The
   * direct human route keeps `value` required in its body schema.
   */
  value?: { raw: number; numerator?: number; denominator?: number };
  normalizedValue?: number;
  quality: "high" | "medium" | "low";
  observedAt: string;
  evidenceArtifact?: unknown;
  sourceEventId: string;
  /**
   * The human actor's uuid (`created_by`). ABSENT for system-produced
   * consumer rows: `created_by` is a uuid column that is null only for
   * system rows (schema doc), and `recordSource` carries the provenance —
   * a fake "system:*" string is not a uuid and would fail every insert.
   */
  actorId?: string;
  /** contracts RECORD_SOURCES member — "human_entry" for a direct API call, "integration_sync" for a durable consumer. */
  recordSource: "human_entry" | "integration_sync" | "system";
  correlationId?: string;
}

export type EvidenceIngestionResult =
  | { linked: true; observations: unknown[] }
  | { linked: false; reason: string; taskId: string | null; observationId: string | null };

/**
 * A05: the evidence write tried to bind a plan/goal or replay a source-event
 * that belongs to a DIFFERENT learner than the authorized one. Callers map
 * this to a 4xx WITHOUT echoing any private row (never a 500, never a
 * disclosure). `code` is stable for tests/telemetry.
 */
export class EvidenceOwnershipError extends Error {
  readonly code: "plan_learner_mismatch" | "source_event_owner_mismatch";
  constructor(code: EvidenceOwnershipError["code"], message: string) {
    super(message);
    this.name = "EvidenceOwnershipError";
    this.code = code;
  }
}

/**
 * C06: the (tenant, sourceEventId) key is already held by THIS learner, but
 * the retried input is not the same observation (different value, time,
 * channel, goal binding, ...). Returning the original row would launder a
 * conflicting write into a "successful" replay; callers map this to 409
 * without echoing the stored row's values. `code` is stable for tests.
 */
export class EvidenceReplayConflictError extends Error {
  readonly code: "source_event_payload_mismatch";
  constructor(message: string) {
    super(message);
    this.name = "EvidenceReplayConflictError";
    this.code = "source_event_payload_mismatch";
  }
}

const FINGERPRINT_VERSION = 1;

/**
 * Normalized-input fingerprint the replay check is bound to. Covers every
 * field that makes this a specific observation of a specific child against
 * a specific plan/goal: identity (tenant, learner, RESOLVED plan id, explicit
 * goal/objective, skill refs), the measurement (value triple, normalized
 * value, quality, channel, support detail, access barriers), when/where/how
 * it was observed, the artifact ref and the source key. Deliberately NOT
 * covered: the acting user, request correlation id and record source — a
 * retry by a colleague or from a redelivery is still the same observation.
 * Order-insensitive for skill refs / barriers; `observedAt` is compared as
 * an instant, not as the caller's string formatting.
 */
export function evidenceInputFingerprint(input: EvidenceInput, resolvedPlanId: string): string {
  const skillKey = (r: { skillGraphId: string; skillId: string }) => `${r.skillGraphId}::${r.skillId}`;
  const skillRefs = (input.skillRefs ?? [])
    .map((r) => ({ skillGraphId: r.skillGraphId, skillId: r.skillId }))
    .sort((a, b) => skillKey(a).localeCompare(skillKey(b)));
  const observedAtMs = Date.parse(input.observedAt);
  const digest = contentHashOf({
    v: FINGERPRINT_VERSION,
    tenantId: input.tenantId,
    learnerId: input.learnerId,
    planId: resolvedPlanId,
    goalId: input.goalId ?? null,
    objectiveId: input.objectiveId ?? null,
    skillRefs,
    sourceKind: input.sourceKind,
    instrument: input.instrument,
    observerId: input.observerId ?? null,
    observerRole: input.observerRole,
    setting: input.setting,
    channel: input.channel,
    supportDetail: input.supportDetail ?? null,
    accessBarriers: [...(input.accessBarriers ?? [])].sort(),
    value: input.value
      ? { raw: input.value.raw, numerator: input.value.numerator ?? null, denominator: input.value.denominator ?? null }
      : null,
    normalizedValue: input.normalizedValue ?? null,
    quality: input.quality,
    observedAt: Number.isFinite(observedAtMs) ? new Date(observedAtMs).toISOString() : input.observedAt,
    evidenceArtifact: input.evidenceArtifact ?? null,
    sourceEventId: input.sourceEventId,
  });
  return `sha256:${digest}`;
}

/**
 * A stored row with a fingerprint must match the retried input's. Rows
 * written before 0283 carry NULL and cannot be compared — they are accepted
 * as replays exactly as before (ownership is still checked by the caller).
 */
function assertReplayPayloadMatches(existing: { inputFingerprint: string | null }, fingerprint: string): void {
  if (existing.inputFingerprint && existing.inputFingerprint !== fingerprint) {
    throw new EvidenceReplayConflictError(
      "sourceEventId is already recorded for this learner with a different observation payload",
    );
  }
}

/**
 * The human route's transaction owner: opens ONE transaction around
 * `ingestEvidence` so observation + goal links + task + outbox event commit
 * together, and every thrown refusal (ownership, payload conflict, any
 * Postgres error) rolls all of them back — never a half-written observation
 * and never an observation without its event. The internal consumer does
 * NOT use this: its own `db.transaction` (holding the consumer claim) is
 * that path's single owner, and it passes its `tx` straight in.
 */
export async function ingestEvidenceAtomically(db: Database, input: EvidenceInput): Promise<EvidenceIngestionResult> {
  return db.transaction(async (tx) => ingestEvidence(tx, input));
}

async function loadActivePlanGoals(db: IngestionTx, tenantId: string, learnerId: string, planId?: string) {
  // A05 fix: an EXPLICIT planId must be proven to belong to the authorized
  // learner before its goals are loaded. Filtering by id+tenant alone let a
  // staffer authorized on child A pass child B's planId and mix B's
  // plan/version/goals into A's evidence write. We bind the query to the
  // learner AND double-check the returned row's learnerId (tenant-only RLS
  // cannot catch this same-tenant cross-child mix).
  const [plan] = planId
    ? await db
        .select()
        .from(spedIepPlans)
        .where(
          and(
            eq(spedIepPlans.id, planId),
            eq(spedIepPlans.tenantId, tenantId),
            eq(spedIepPlans.learnerId, learnerId),
          ),
        )
    : await db
        .select()
        .from(spedIepPlans)
        .where(and(eq(spedIepPlans.tenantId, tenantId), eq(spedIepPlans.learnerId, learnerId), eq(spedIepPlans.lifecycleState, "active")));
  if (planId && !plan) {
    // The plan id was supplied but does not resolve for THIS learner. It may
    // not exist, or it belongs to another child — either way, refuse without
    // disclosing whether it exists elsewhere.
    throw new EvidenceOwnershipError(
      "plan_learner_mismatch",
      "planId does not reference an IEP plan for the authorized learner",
    );
  }
  if (plan && plan.learnerId !== learnerId) {
    throw new EvidenceOwnershipError(
      "plan_learner_mismatch",
      "planId does not reference an IEP plan for the authorized learner",
    );
  }
  if (!plan || !plan.activeVersionId) {
    return { plan: plan ?? null, goals: [] as IepGoal[], activePlansByGoal: new Map<string, IepGoalMeasurementPlan>() };
  }

  const goalRows = await db.select().from(spedGoals).where(eq(spedGoals.versionId, plan.activeVersionId));
  const activePlansByGoal = new Map<string, IepGoalMeasurementPlan>();
  const measurementPlanIds = goalRows.map((g) => g.measurementPlanId).filter((id): id is string => !!id);
  if (measurementPlanIds.length > 0) {
    const measurementPlanRows = await db.select().from(spedMeasurementPlans).where(eq(spedMeasurementPlans.tenantId, tenantId));
    const byId = new Map(measurementPlanRows.map((mp) => [mp.id, mp]));
    for (const g of goalRows) {
      if (!g.measurementPlanId) continue;
      const mp = byId.get(g.measurementPlanId);
      if (mp) activePlansByGoal.set(g.id, mp as unknown as IepGoalMeasurementPlan);
    }
  }
  return { plan, goals: goalRows as unknown as IepGoal[], activePlansByGoal };
}

/**
 * Resolve linkage and persist: either one `sped_goal_observations` row per
 * matched goal, or (no match) a LITERAL `sped_goal_observations` row with
 * null goal/measurement-plan/version links (the observed evidence itself is
 * still real and worth keeping — only the goal binding is missing) plus a
 * `sped_tasks` unlinked-evidence-assignment row so a human can resolve it
 * (`PATCH /api/iep/observations/:id/assign-goal`). Never guesses which goal
 * — see linkage.ts. The null-link row can never enter progress computation
 * (`domain/progress/compute.ts` filters on an exact `measurementPlanId`
 * match, and `null` never equals a uuid).
 *
 * MUST be called with the caller's transaction handle (see module doc):
 * every write below is one unit with the caller's other writes, and a
 * thrown error (ownership refusal, payload conflict, Postgres failure)
 * rolls the whole unit back. Each goal-linked row is inserted with its
 * `recorded_event_id` already pointing at the outbox row enqueued right
 * after it in the same transaction — an observation and its event exist
 * together or not at all.
 */
export async function ingestEvidence(db: IngestionTx, input: EvidenceInput): Promise<EvidenceIngestionResult> {
  const { plan, goals, activePlansByGoal } = await loadActivePlanGoals(db, input.tenantId, input.learnerId, input.planId);
  if (!plan) {
    return { linked: false, reason: "no_active_plan", taskId: null, observationId: null };
  }
  const fingerprint = evidenceInputFingerprint(input, plan.id);

  const evidence: IncomingEvidence = {
    sourceEventId: input.sourceEventId,
    skillRefs: input.skillRefs ?? [],
    explicitGoalId: input.goalId,
    explicitObjectiveId: input.objectiveId,
  };
  const resolution = resolveGoalLinks(evidence, goals, activePlansByGoal);

  if (resolution.outcome === "unlinked") {
    const [observationRow] = await db
      .insert(spedGoalObservations)
      .values({
        tenantId: input.tenantId,
        districtId: plan.districtId,
        schoolId: plan.schoolId,
        learnerId: input.learnerId,
        planId: plan.id,
        versionId: plan.activeVersionId ?? undefined,
        // goalId / measurementPlanId / measurementPlanVersion stay null —
        // this is the literal unlinked-evidence row.
        sourceKind: input.sourceKind,
        instrument: input.instrument,
        skillRefs: input.skillRefs ?? [],
        observerId: input.observerId,
        observerRole: input.observerRole,
        setting: input.setting,
        channel: input.channel,
        supportDetail: input.supportDetail,
        accessBarriers: input.accessBarriers ?? [],
        valueRaw: input.value?.raw,
        valueNumerator: input.value?.numerator,
        valueDenominator: input.value?.denominator,
        normalizedValue: input.normalizedValue,
        quality: input.quality,
        observedAt: new Date(input.observedAt),
        evidenceArtifact: input.evidenceArtifact,
        sourceEventId: input.sourceEventId,
        // No recorded_event_id: an unlinked row has no goal to announce. The
        // `assign-goal` route enqueues the event when a human links it.
        inputFingerprint: fingerprint,
        createdBy: input.actorId,
        source: input.recordSource,
      })
      .onConflictDoNothing({ target: [spedGoalObservations.tenantId, spedGoalObservations.sourceEventId] })
      .returning({ id: spedGoalObservations.id });

    if (!observationRow) {
      // The (tenant, sourceEventId) key already exists. Confirm it belongs to
      // this learner before creating an unlinked-evidence task for it; a
      // foreign child's key is refused without disclosure (A05).
      const [owned] = await db
        .select({ id: spedGoalObservations.id, inputFingerprint: spedGoalObservations.inputFingerprint })
        .from(spedGoalObservations)
        .where(
          and(
            eq(spedGoalObservations.tenantId, input.tenantId),
            eq(spedGoalObservations.sourceEventId, input.sourceEventId),
            eq(spedGoalObservations.learnerId, input.learnerId),
          ),
        );
      if (!owned) {
        throw new EvidenceOwnershipError(
          "source_event_owner_mismatch",
          "sourceEventId is already in use for a different learner",
        );
      }
      // C06: same key, same child — but is it the same observation? A
      // different payload under a reused key is a conflict, not a replay.
      assertReplayPayloadMatches(owned, fingerprint);
    }

    // The task is written in the SAME transaction as the observation row
    // above (the caller's): an unlinked observation never exists without its
    // human-assignment task, and a task never points at an uncommitted row.
    const dedupeKey = `unlinked-evidence:${input.tenantId}:${input.sourceEventId}`;
    const [task] = await db
      .insert(spedTasks)
      .values({
        tenantId: input.tenantId,
        districtId: plan.districtId,
        schoolId: plan.schoolId,
        learnerId: input.learnerId,
        planId: plan.id,
        kind: "unlinked_evidence_assignment",
        title: `Unlinked evidence needs a goal (${input.sourceKind})`,
        description: `Observation source event ${input.sourceEventId} did not resolve to any goal (${resolution.reason}). Assign it to a goal or discard.`,
        deepLink: `/iep/plans/${plan.id}/observations/unlinked/${encodeURIComponent(input.sourceEventId)}`,
        assigneeRole: "case_manager",
        dedupeKey,
        payload: { ...input, resolutionReason: resolution.reason, observationId: observationRow?.id ?? null },
      })
      .onConflictDoNothing({ target: [spedTasks.tenantId, spedTasks.dedupeKey] })
      .returning({ id: spedTasks.id });
    return { linked: false, reason: resolution.reason, taskId: task?.id ?? null, observationId: observationRow?.id ?? null };
  }

  const multiLink = resolution.links.length > 1;
  const created: unknown[] = [];
  for (const link of resolution.links) {
    const perGoalSourceEventId = multiLink ? `${input.sourceEventId}:${link.goalId}` : input.sourceEventId;
    const measurementPlan = activePlansByGoal.get(link.goalId);
    // The outbox envelope id is minted BEFORE the row insert so the row can
    // carry its `recorded_event_id` from birth; the enqueue below reuses the
    // same id. Both statements run on the caller's transaction handle.
    const recordedEventId = crypto.randomUUID();
    const inserted = await db
      .insert(spedGoalObservations)
      .values({
        tenantId: input.tenantId,
        districtId: plan.districtId,
        schoolId: plan.schoolId,
        learnerId: input.learnerId,
        planId: plan.id,
        versionId: plan.activeVersionId!,
        goalId: link.goalId,
        objectiveId: link.objectiveId,
        measurementPlanId: link.measurementPlanId,
        measurementPlanVersion: measurementPlan?.planVersion ?? 1,
        sourceKind: input.sourceKind,
        instrument: input.instrument,
        skillRefs: input.skillRefs ?? [],
        observerId: input.observerId,
        observerRole: input.observerRole,
        setting: input.setting,
        channel: input.channel,
        supportDetail: input.supportDetail,
        accessBarriers: input.accessBarriers ?? [],
        valueRaw: input.value?.raw,
        valueNumerator: input.value?.numerator,
        valueDenominator: input.value?.denominator,
        normalizedValue: input.normalizedValue,
        quality: input.quality,
        observedAt: new Date(input.observedAt),
        evidenceArtifact: input.evidenceArtifact,
        sourceEventId: perGoalSourceEventId,
        recordedEventId,
        inputFingerprint: fingerprint,
        createdBy: input.actorId,
        source: input.recordSource,
      })
      .onConflictDoNothing({ target: [spedGoalObservations.tenantId, spedGoalObservations.sourceEventId] })
      .returning();

    if (inserted.length > 0) {
      const row = inserted[0]!;
      created.push(row);
      // Same transaction, same envelope id the row already points at. If
      // this insert fails the row above rolls back with it (and vice versa).
      await enqueueOutboxEvent(db, {
        id: recordedEventId,
        eventType: EVENTS.IEP_GOAL_OBSERVATION_RECORDED,
        tenantId: input.tenantId,
        learnerId: input.learnerId,
        correlationId: input.correlationId,
        payload: { observationId: row.id, goalId: link.goalId, planId: plan.id, sourceEventId: perGoalSourceEventId },
      });
    } else {
      // A05 fix: a (tenant, sourceEventId) conflict means a row with this
      // event key already exists. Before treating it as a valid replay and
      // returning it, prove it belongs to the SAME authorized learner. A
      // foreign child's sourceEventId must never be disclosed nor accepted as
      // this learner's replay — so we scope the lookup by learnerId and, when
      // nothing matches, the key is owned by someone else: refuse.
      const [existing] = await db
        .select()
        .from(spedGoalObservations)
        .where(
          and(
            eq(spedGoalObservations.tenantId, input.tenantId),
            eq(spedGoalObservations.sourceEventId, perGoalSourceEventId),
            eq(spedGoalObservations.learnerId, input.learnerId),
          ),
        );
      if (!existing) {
        throw new EvidenceOwnershipError(
          "source_event_owner_mismatch",
          "sourceEventId is already in use for a different learner",
        );
      }
      // Semantic replay identity: the same event must resolve to the same
      // goal it originally linked. A divergent goal is a producer bug, not a
      // valid idempotent retry.
      if (existing.goalId && existing.goalId !== link.goalId) {
        throw new EvidenceOwnershipError(
          "source_event_owner_mismatch",
          "sourceEventId already links a different goal for this learner",
        );
      }
      // C06: same key, same child, same goal — the payload must match too.
      assertReplayPayloadMatches(existing, fingerprint);

      // C06 replay repair: a goal-linked row whose recorded event never
      // made it (a pre-C06 split write, or a row a rolled-back reconciliation
      // left behind) gets its event NOW, in this transaction, from the
      // STORED row — ids only, never a value the retry might carry. The
      // guarded update means two concurrent replays cannot both enqueue.
      let effective = existing;
      if (existing.goalId && !existing.recordedEventId) {
        const repairedEventId = crypto.randomUUID();
        const [repaired] = await db
          .update(spedGoalObservations)
          .set({ recordedEventId: repairedEventId })
          .where(and(eq(spedGoalObservations.id, existing.id), isNull(spedGoalObservations.recordedEventId)))
          .returning();
        if (repaired) {
          await enqueueOutboxEvent(db, {
            id: repairedEventId,
            eventType: EVENTS.IEP_GOAL_OBSERVATION_RECORDED,
            tenantId: existing.tenantId,
            learnerId: existing.learnerId,
            correlationId: input.correlationId,
            payload: {
              observationId: existing.id,
              goalId: existing.goalId,
              planId: existing.planId ?? plan.id,
              sourceEventId: existing.sourceEventId,
              replayRepair: true,
            },
          });
          effective = repaired;
        }
      }
      created.push(effective);
    }
  }

  return { linked: true, observations: created };
}
