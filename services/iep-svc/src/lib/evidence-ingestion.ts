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
 * Replay identity (C06): a retried request is idempotent on the LOGICAL
 * key (tenant, learner, producer sourceEventId — `source_event_root`, which
 * covers every `<key>:<goal>` row of a multi-goal observation) AND on the
 * normalized input — `input_fingerprint` (a pre-0283 row without one is
 * compared column by column). The family of a key is looked up BEFORE any
 * write, so a reused key with a different learner (A05 ownership), a
 * different payload or a different goal binding is refused, never silently
 * answered with the original row and never written as extra rows. A
 * legitimate replay returns the original scoped result (linked rows, or the
 * unlinked row + its task) and, when a historical row is missing its
 * recorded event, repairs it in the same transaction.
 */
import { and, asc, eq, inArray, isNull, or } from "drizzle-orm";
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
import { resolveGoalLinks, type IncomingEvidence, type LinkageResolution } from "../domain/progress/linkage.js";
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

type StoredObservation = typeof spedGoalObservations.$inferSelect;
type SkillRef = { skillGraphId: string; skillId: string };

const skillKey = (r: SkillRef) => `${r.skillGraphId}::${r.skillId}`;
const sortedSkillKeys = (refs: unknown): string[] =>
  (Array.isArray(refs) ? (refs as SkillRef[]) : []).map(skillKey).sort();
const sortedStrings = (xs: unknown): string[] => (Array.isArray(xs) ? [...(xs as string[])] : []).sort();
const sameList = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/**
 * Pre-0283 rows carry no fingerprint, but their stored columns ARE the
 * payload of record and can be compared field by field: the value triple
 * and normalized value (`real` columns — compare through `Math.fround`),
 * the observedAt instant, channel/support detail/access barriers, quality,
 * instrument/sourceKind/setting, observer role/id, skill refs (as a set),
 * the evidence artifact (structurally) and the RESOLVED plan id. Goal
 * binding is compared at family level (`legacyGoalBindingMatches`).
 */
function storedRowMatchesInput(row: StoredObservation, input: EvidenceInput, resolvedPlanId: string): boolean {
  const num = (stored: number | null, given: number | undefined) =>
    given === undefined ? stored === null : stored !== null && Math.fround(given) === stored;
  const str = (stored: string | null, given: string | undefined) => (stored ?? null) === (given ?? null);
  return (
    row.planId === resolvedPlanId &&
    row.sourceKind === input.sourceKind &&
    row.instrument === input.instrument &&
    str(row.observerId, input.observerId) &&
    row.observerRole === input.observerRole &&
    row.setting === input.setting &&
    row.channel === input.channel &&
    str(row.supportDetail, input.supportDetail) &&
    sameList(sortedStrings(row.accessBarriers), sortedStrings(input.accessBarriers ?? [])) &&
    sameList(sortedSkillKeys(row.skillRefs), sortedSkillKeys(input.skillRefs ?? [])) &&
    num(row.valueRaw, input.value?.raw) &&
    num(row.valueNumerator, input.value?.numerator) &&
    num(row.valueDenominator, input.value?.denominator) &&
    num(row.normalizedValue, input.normalizedValue) &&
    row.quality === input.quality &&
    row.observedAt.getTime() === Date.parse(input.observedAt) &&
    contentHashOf(row.evidenceArtifact ?? null) === contentHashOf(input.evidenceArtifact ?? null)
  );
}

/**
 * Goal binding for a legacy (unfingerprinted) family: every stored row must
 * be bound to a goal the retry names (explicit `goalId`) or resolves to
 * (skill refs) — or to none (an unlinked row a human may have assigned
 * since). A stored row on a goal the retry does not reach is a divergent
 * binding, not a replay.
 */
function legacyGoalBindingMatches(family: StoredObservation[], input: EvidenceInput, resolution: LinkageResolution): boolean {
  const allowedGoals = new Set<string | null>([null]);
  if (input.goalId) allowedGoals.add(input.goalId);
  else if (resolution.outcome === "linked") for (const l of resolution.links) allowedGoals.add(l.goalId);
  const allowedObjective = input.objectiveId ?? null;
  return family.every(
    (r) => allowedGoals.has(r.goalId) && (allowedObjective === null || r.objectiveId === null || r.objectiveId === allowedObjective),
  );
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

type ActivePlan = NonNullable<Awaited<ReturnType<typeof loadActivePlanGoals>>["plan"]>;

/**
 * The FAMILY of a logical key: every non-correction row in the tenant whose
 * `source_event_root` (0288, generated) is the producer key — the single
 * row of a single-goal or unlinked observation, or the `<key>:<goal>` rows
 * of a multi-goal one. `source_event_id = key` is included for rows a
 * fixture or migration wrote before the generated column existed. Tenant-
 * scoped on purpose: a foreign learner's rows must be FOUND so the reuse
 * can be refused without disclosure (A05).
 */
async function loadFamily(db: IngestionTx, tenantId: string, sourceEventId: string): Promise<StoredObservation[]> {
  return db
    .select()
    .from(spedGoalObservations)
    .where(
      and(
        eq(spedGoalObservations.tenantId, tenantId),
        isNull(spedGoalObservations.correctionOfId),
        or(eq(spedGoalObservations.sourceEventRoot, sourceEventId), eq(spedGoalObservations.sourceEventId, sourceEventId)),
      ),
    )
    .orderBy(asc(spedGoalObservations.createdAt), asc(spedGoalObservations.id));
}

function unlinkedTaskDedupeKey(input: EvidenceInput): string {
  return `unlinked-evidence:${input.tenantId}:${input.sourceEventId}`;
}

/**
 * The unlinked-evidence-assignment task for a row, in the caller's
 * transaction. Inserted on the first write; on a replay the existing task is
 * READ BACK (by its dedupe key) so the retrying client receives the original
 * scoped result — never `taskId: null` for a task that exists.
 */
async function ensureUnlinkedTask(
  db: IngestionTx,
  input: EvidenceInput,
  plan: ActivePlan,
  resolutionReason: string,
  observationId: string,
): Promise<{ id: string; resolutionReason: string }> {
  const dedupeKey = unlinkedTaskDedupeKey(input);
  const [inserted] = await db
    .insert(spedTasks)
    .values({
      tenantId: input.tenantId,
      districtId: plan.districtId,
      schoolId: plan.schoolId,
      learnerId: input.learnerId,
      planId: plan.id,
      kind: "unlinked_evidence_assignment",
      title: `Unlinked evidence needs a goal (${input.sourceKind})`,
      description: `Observation source event ${input.sourceEventId} did not resolve to any goal (${resolutionReason}). Assign it to a goal or discard.`,
      deepLink: `/iep/plans/${plan.id}/observations/unlinked/${encodeURIComponent(input.sourceEventId)}`,
      assigneeRole: "case_manager",
      dedupeKey,
      payload: { ...input, resolutionReason, observationId },
    })
    .onConflictDoNothing({ target: [spedTasks.tenantId, spedTasks.dedupeKey] })
    .returning({ id: spedTasks.id });
  if (inserted) return { id: inserted.id, resolutionReason };
  const [existing] = await db
    .select({ id: spedTasks.id, payload: spedTasks.payload })
    .from(spedTasks)
    .where(and(eq(spedTasks.tenantId, input.tenantId), eq(spedTasks.dedupeKey, dedupeKey)));
  if (!existing) throw new Error(`unlinked-evidence task for ${input.sourceEventId} neither inserted nor found`);
  const storedReason = (existing.payload as { resolutionReason?: unknown } | null)?.resolutionReason;
  return { id: existing.id, resolutionReason: typeof storedReason === "string" ? storedReason : resolutionReason };
}

/**
 * C06 replay repair: a goal-linked row whose recorded event never made it
 * (a pre-C06 split write, or a row a rolled-back reconciliation left
 * behind) gets its event NOW, in this transaction, from the STORED row —
 * ids only, never a value the retry might carry. The guarded update means
 * two concurrent replays cannot both enqueue.
 */
async function repairRecordedEvent(db: IngestionTx, row: StoredObservation, fallbackPlanId: string, correlationId?: string): Promise<void> {
  if (!row.goalId || row.recordedEventId) return;
  const repairedEventId = crypto.randomUUID();
  const [repaired] = await db
    .update(spedGoalObservations)
    .set({ recordedEventId: repairedEventId })
    .where(and(eq(spedGoalObservations.id, row.id), isNull(spedGoalObservations.recordedEventId)))
    .returning({ id: spedGoalObservations.id });
  if (!repaired) return;
  await enqueueOutboxEvent(db, {
    id: repairedEventId,
    eventType: EVENTS.IEP_GOAL_OBSERVATION_RECORDED,
    tenantId: row.tenantId,
    learnerId: row.learnerId,
    correlationId,
    payload: {
      observationId: row.id,
      goalId: row.goalId,
      planId: row.planId ?? fallbackPlanId,
      sourceEventId: row.sourceEventId,
      replayRepair: true,
    },
  });
}

/**
 * A retried key whose family already exists. In order:
 *   1. ownership — any row of another learner refuses the reuse (A05, no
 *      disclosure);
 *   2. identity — every row's fingerprint must equal the retry's; a pre-0283
 *      row (NULL fingerprint) is compared column by column against the retry
 *      and the family's goal binding against the retry's; any difference is
 *      a conflict (409), nothing is written;
 *   3. replay — verified legacy rows are stamped with the fingerprint, a
 *      goal-linked row missing its event is repaired, an unlinked row's task
 *      is read back, and the ORIGINAL scoped result is returned: the linked
 *      rows (also when a human assigned the goal since the first write), or
 *      the unlinked row + its task.
 */
async function replayFamily(
  db: IngestionTx,
  input: EvidenceInput,
  plan: ActivePlan,
  resolution: LinkageResolution,
  fingerprint: string,
  family: StoredObservation[],
): Promise<EvidenceIngestionResult> {
  if (family.some((r) => r.learnerId !== input.learnerId)) {
    throw new EvidenceOwnershipError("source_event_owner_mismatch", "sourceEventId is already in use for a different learner");
  }
  const conflict = () =>
    new EvidenceReplayConflictError("sourceEventId is already recorded for this learner with a different observation payload");
  const unverified: StoredObservation[] = [];
  for (const row of family) {
    if (row.inputFingerprint) {
      if (row.inputFingerprint !== fingerprint) throw conflict();
    } else {
      if (!storedRowMatchesInput(row, input, plan.id)) throw conflict();
      unverified.push(row);
    }
  }
  if (unverified.length > 0 && !legacyGoalBindingMatches(family, input, resolution)) throw conflict();
  for (const row of unverified) {
    await db
      .update(spedGoalObservations)
      .set({ inputFingerprint: fingerprint })
      .where(and(eq(spedGoalObservations.id, row.id), isNull(spedGoalObservations.inputFingerprint)));
  }

  const unlinkedRows = family.filter((r) => !r.goalId);
  if (unlinkedRows.length === 0) {
    for (const row of family) await repairRecordedEvent(db, row, plan.id, input.correlationId);
    const fresh = await db
      .select()
      .from(spedGoalObservations)
      .where(inArray(spedGoalObservations.id, family.map((r) => r.id)));
    const byId = new Map(fresh.map((r) => [r.id, r]));
    return { linked: true, observations: family.map((r) => byId.get(r.id) ?? r) };
  }
  // An unlinked observation is exactly one row; anything else under this key
  // is not a shape this module writes and cannot be replayed safely.
  if (family.length !== 1) throw conflict();
  const row = unlinkedRows[0]!;
  const task = await ensureUnlinkedTask(
    db,
    input,
    plan,
    resolution.outcome === "unlinked" ? resolution.reason : "no_matching_goal",
    row.id,
  );
  return { linked: false, reason: task.resolutionReason, taskId: task.id, observationId: row.id };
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
 *
 * Replay identity is the LOGICAL key: the family of (tenant, producer key)
 * is loaded BEFORE any write (`loadFamily`, index-backed via the generated
 * `source_event_root`), so a reused key — whatever goals it resolves to
 * now — is either a verified replay or a refusal, never extra rows. Two
 * concurrent first writes are serialized by the (tenant, source_event_id)
 * unique index: the loser's insert returns nothing and it replays the
 * winner's committed family.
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

  const family = await loadFamily(db, input.tenantId, input.sourceEventId);
  if (family.length > 0) return replayFamily(db, input, plan, resolution, fingerprint, family);

  const replayAfterConflict = async (): Promise<EvidenceIngestionResult> => {
    // The (tenant, source_event_id) index refused our first row: a
    // concurrent request committed this key between our family lookup and
    // our insert. Replay its committed family under the same rules.
    const committed = await loadFamily(db, input.tenantId, input.sourceEventId);
    if (committed.length === 0) {
      throw new Error(`sourceEventId ${input.sourceEventId} conflicted with a row outside its family; retry the request`);
    }
    return replayFamily(db, input, plan, resolution, fingerprint, committed);
  };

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
    if (!observationRow) return replayAfterConflict();

    // The task is written in the SAME transaction as the observation row
    // above (the caller's): an unlinked observation never exists without its
    // human-assignment task, and a task never points at an uncommitted row.
    const task = await ensureUnlinkedTask(db, input, plan, resolution.reason, observationRow.id);
    return { linked: false, reason: resolution.reason, taskId: task.id, observationId: observationRow.id };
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

    if (inserted.length === 0) {
      if (created.length === 0) return replayAfterConflict();
      // A conflict after our own first row landed means another writer is
      // committing a DIFFERENT shape of this key concurrently. Roll the
      // whole unit back (the throw aborts the caller's transaction); the
      // retry replays whatever committed.
      throw new Error(`sourceEventId ${input.sourceEventId} changed shape concurrently; retry the request`);
    }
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
  }

  return { linked: true, observations: created };
}
