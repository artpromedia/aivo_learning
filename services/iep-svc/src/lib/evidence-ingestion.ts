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
 * write — under a transaction-scoped advisory lock on (tenant, producer
 * key), so concurrent writers of one key are serialized whatever row shape
 * they produce — so a reused key with a different learner (A05 ownership),
 * a different payload or a different goal binding is refused, never
 * silently answered with the original row and never written as extra rows.
 * A legitimate replay returns the original scoped result (linked rows, or
 * the unlinked row + its task) and, when a LIVE historical row is missing
 * its recorded event, repairs it in the same transaction (a retired row is
 * left to the reconciliation's `needsDecision` list — same policy). The
 * replay is compared against the plan the family was RECORDED under — the
 * IMMUTABLE `input_fingerprint_plan_id` (0292) the fingerprint was computed
 * with, never the row's `plan_id`, which a human assignment may re-scope —
 * so a plan archived or replaced between the request and its retry, or a
 * cross-plan assignment of the row in between, does not turn the retry into
 * a `no_active_plan` or payload-mismatch refusal.
 */
import { and, asc, desc, eq, inArray, isNull, notInArray, or, sql } from "drizzle-orm";
import {
  spedGoalObservations,
  spedGoals,
  spedIepPlans,
  spedMeasurementPlans,
  spedObjectives,
  spedTasks,
  type Database,
} from "@aivo/db";
import { EVENTS } from "@aivo/events";
import type { IepGoal, IepGoalMeasurementPlan } from "@aivo/iep-contracts";
import {
  resolveGoalLinks,
  type IncomingEvidence,
  type LinkageResolution,
  type ObjectiveSkillLink,
} from "../domain/progress/linkage.js";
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
  /**
   * The observer the SERVER binds to the row (the signed-in person on the
   * human route). Stored as `observer_id`, and deliberately NOT part of the
   * replay identity: who is signed in is not something a retry can vary, and
   * keeping it out means a row recorded before the binding existed (observer
   * NULL) is still recognised as the same request when it is replayed.
   */
  recordObserverId?: string;
  observerRole: string;
  setting: string;
  channel: "independent" | "supported";
  supportDetail?: string;
  accessBarriers?: string[];
  /**
   * IEP-02: When true (durable event consumers), allows pre-activation
   * non-terminal IEP plans (`evidence_collecting`, `drafting`, `in_review`,
   * `ready_for_signatures`) to park incoming baseline/canonical evidence as
   * unlinked observations + human-assignment tasks instead of dropping them.
   */
  allowDraftPlanParking?: boolean;
  /**
   * IEP-10: Explicit measurement unit & scale carried by upstream signals
   * (e.g. `probability_0_1` / `mastery_probability` on `brain.mastery.updated`).
   * Used to prevent internal 0..1 mastery estimates from contaminating goal
   * progress measured in native units (`percent`, `wcpm`, `frequency`, etc.).
   */
  measurementUnit?: string;
  measurementScale?: string;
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
    ...(input.measurementUnit !== undefined ? { measurementUnit: input.measurementUnit } : {}),
    ...(input.measurementScale !== undefined ? { measurementScale: input.measurementScale } : {}),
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
 * IEP-10: Determines whether an incoming `mastery_evidence` signal may enter
 * legal IEP goal progress computation for a given measurement plan.
 *
 * Internal `brain.mastery.updated` events carry 0..1 mastery probabilities
 * (`scale: "probability_0_1"`, `unit: "mastery_probability"`). Those estimates
 * MUST NOT enter `computeGoalProgress` on goals measured in native units
 * (`percent`, `wcpm`, `frequency`, `duration`, `rubric`, etc.). Only an
 * explicit, non-probability measurement unit matching the goal's measurement
 * plan unit is admitted to direct goal linkage.
 */
export function isCompatibleMasteryMeasurement(
  input: Pick<EvidenceInput, "sourceKind" | "measurementUnit" | "measurementScale">,
  measurementPlan?: Pick<IepGoalMeasurementPlan, "unit"> | null,
): boolean {
  if (input.sourceKind !== "mastery_evidence") return true;
  if (!measurementPlan) return false;
  const incomingUnit = (input.measurementUnit ?? "").trim().toLowerCase();
  const incomingScale = (input.measurementScale ?? "").trim().toLowerCase();
  const planUnit = String(measurementPlan.unit ?? "").trim().toLowerCase();
  if (!incomingUnit || !planUnit) return false;
  if (incomingScale === "probability_0_1" || incomingUnit === "mastery_probability") {
    return planUnit === "mastery_probability" || planUnit === "probability_0_1";
  }
  return incomingUnit === planUnit;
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
 * and normalized value (`real` columns — compared at float32 on BOTH sides,
 * see `num`), the observedAt instant, channel/support detail/access
 * barriers, quality, instrument/sourceKind/setting, observer role/id, skill
 * refs (as a set), the evidence artifact (structurally) and the RESOLVED
 * plan id. Goal binding is compared at family level
 * (`legacyGoalBindingMatches`).
 */
function storedRowMatchesInput(row: StoredObservation, input: EvidenceInput, resolvedPlanId: string): boolean {
  // `real` columns: Postgres stores float32 and (>= 12) prints it back as
  // the SHORTEST decimal that round-trips (`62.1`, `0.3`), which the driver
  // parses as a double — so `stored` is 62.1, not Math.fround(62.1)
  // (62.099998...). Rounding only the given side refused every identical
  // retry of a non-dyadic fraction as a "different payload"; both sides go
  // through float32 so equality means "the same stored measurement".
  const num = (stored: number | null, given: number | undefined) =>
    given === undefined ? stored === null : stored !== null && Object.is(Math.fround(given), Math.fround(stored));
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

/**
 * The plan an evidence write binds to, with its goals.
 *
 * - `planId` (explicit, from the caller) — must belong to the authorized
 *   learner (A05, below), whatever its lifecycle state.
 * - `replayPlanId` (C06, verify-round-2 N1 / round-3 Y1) — the plan the
 *   key's EXISTING family was fingerprinted against (`recordedPlanIdOf`). A
 *   retry is compared against the plan the original write resolved, not
 *   against whatever plan is active NOW and not against the row's current
 *   `plan_id`: after the learner's plan was archived (no active plan) or
 *   replaced (a different active plan), or after a human re-scoped the row
 *   onto a goal of the newer plan, an identical retry is still a replay of
 *   the original row — it must never be refused as `no_active_plan` ("not
 *   recorded" — it was) or as a payload mismatch (only the resolved plan id
 *   differed). Bound to the learner like an explicit id; falls back to the
 *   active plan if the stored id no longer resolves for this learner.
 * - otherwise the learner's ACTIVE plan (or, when `allowDraftPlanParking` is
 *   enabled by durable consumers, the learner's latest non-terminal pre-active
 *   plan so baseline/canonical evidence is parked rather than dropped — IEP-02).
 */
async function loadActivePlanGoals(
  db: IngestionTx,
  tenantId: string,
  learnerId: string,
  planId?: string,
  replayPlanId?: string,
  allowDraftPlanParking?: boolean,
) {
  // A05 fix: an EXPLICIT planId must be proven to belong to the authorized
  // learner before its goals are loaded. Filtering by id+tenant alone let a
  // staffer authorized on child A pass child B's planId and mix B's
  // plan/version/goals into A's evidence write. We bind the query to the
  // learner AND double-check the returned row's learnerId (tenant-only RLS
  // cannot catch this same-tenant cross-child mix).
  const byIdForLearner = (id: string) =>
    db
      .select()
      .from(spedIepPlans)
      .where(and(eq(spedIepPlans.id, id), eq(spedIepPlans.tenantId, tenantId), eq(spedIepPlans.learnerId, learnerId)));
  const activeForLearner = () =>
    db
      .select()
      .from(spedIepPlans)
      .where(and(eq(spedIepPlans.tenantId, tenantId), eq(spedIepPlans.learnerId, learnerId), eq(spedIepPlans.lifecycleState, "active")));
  let [plan] = planId ? await byIdForLearner(planId) : replayPlanId ? await byIdForLearner(replayPlanId) : await activeForLearner();
  if (!plan && !planId && replayPlanId) [plan] = await activeForLearner();
  if (!plan && !planId && allowDraftPlanParking) {
    [plan] = await db
      .select()
      .from(spedIepPlans)
      .where(
        and(
          eq(spedIepPlans.tenantId, tenantId),
          eq(spedIepPlans.learnerId, learnerId),
          notInArray(spedIepPlans.lifecycleState, ["archived", "superseded"]),
        ),
      )
      .orderBy(desc(spedIepPlans.createdAt))
      .limit(1);
  }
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
    return {
      plan: plan ?? null,
      goals: [] as IepGoal[],
      activePlansByGoal: new Map<string, IepGoalMeasurementPlan>(),
      objectivesByGoal: new Map<string, ObjectiveSkillLink[]>(),
    };
  }

  const goalRows = await db.select().from(spedGoals).where(eq(spedGoals.versionId, plan.activeVersionId));
  const objectiveRows = goalRows.length > 0
    ? await db
        .select({ id: spedObjectives.id, goalId: spedObjectives.goalId, skillRefs: spedObjectives.skillRefs })
        .from(spedObjectives)
        .where(and(eq(spedObjectives.tenantId, tenantId), inArray(spedObjectives.goalId, goalRows.map((goal) => goal.id))))
        .orderBy(asc(spedObjectives.sequence), asc(spedObjectives.id))
    : [];
  const objectivesByGoal = new Map<string, ObjectiveSkillLink[]>();
  for (const objective of objectiveRows) {
    const items = objectivesByGoal.get(objective.goalId) ?? [];
    items.push({
      id: objective.id,
      skillRefs: Array.isArray(objective.skillRefs)
        ? objective.skillRefs as { skillGraphId: string; skillId: string }[]
        : [],
    });
    objectivesByGoal.set(objective.goalId, items);
  }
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
  return { plan, goals: goalRows as unknown as IepGoal[], activePlansByGoal, objectivesByGoal };
}

type ActivePlan = NonNullable<Awaited<ReturnType<typeof loadActivePlanGoals>>["plan"]>;

/**
 * The plan a family's replay is pinned to (C06 fix round 4, verify-round-3
 * Y1). A fingerprinted row is compared against `input_fingerprint_plan_id`
 * (0292): the plan its fingerprint was computed with, written once and never
 * rewritten — unlike `plan_id`, which the assign-goal route re-scopes to the
 * linked goal's plan (an unlinked row recorded under P1 and assigned to a
 * goal of the learner's newer P2 keeps a P1 fingerprint under a P2 plan_id).
 * Only a family with no fingerprint plan on record (pre-0283 rows compared
 * column by column, or fingerprinted rows written before 0292 that the
 * migration's backfill could not pin) falls back to the current `plan_id`,
 * which for a legacy row is what the column comparison checks anyway.
 */
function recordedPlanIdOf(family: StoredObservation[]): string | undefined {
  return (
    family.find((r) => r.inputFingerprint && r.inputFingerprintPlanId)?.inputFingerprintPlanId ??
    family.find((r) => r.planId)?.planId ??
    undefined
  );
}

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

function findMatchedGoalIdsForUnlinked(
  input: EvidenceInput,
  goals: { id: string; skillRefs: { skillGraphId: string; skillId: string }[] }[],
  activePlansByGoal: Map<string, { skillRefs?: { skillGraphId: string; skillId: string }[] }>,
  objectivesByGoal: Map<string, { id: string; skillRefs: { skillGraphId: string; skillId: string }[] }[]>,
): string[] {
  if (input.goalId) return [input.goalId];
  const evidenceSkills = new Set((input.skillRefs ?? []).map((r) => `${r.skillGraphId}::${r.skillId}`));
  if (evidenceSkills.size === 0) return [];
  const matched: string[] = [];
  for (const goal of goals) {
    const plan = activePlansByGoal.get(goal.id);
    const goalSkills = new Set([...(plan?.skillRefs ?? []), ...goal.skillRefs].map((r) => `${r.skillGraphId}::${r.skillId}`));
    const goalOverlaps = [...evidenceSkills].some((k) => goalSkills.has(k));
    const objOverlaps =
      !goalOverlaps &&
      Boolean(
        objectivesByGoal.get(goal.id)?.some((candidate) =>
          candidate.skillRefs.some((ref) => evidenceSkills.has(`${ref.skillGraphId}::${ref.skillId}`)),
        ),
      );
    if (goalOverlaps || objOverlaps) matched.push(goal.id);
  }
  return matched.sort();
}

function unlinkedTaskDedupeKey(input: EvidenceInput, matchedGoalId?: string): string {
  if (matchedGoalId) {
    return `unlinked-mastery:${input.tenantId}:${input.learnerId}:${matchedGoalId}`;
  }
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
  matchedGoalId?: string,
): Promise<{ id: string; resolutionReason: string }> {
  const dedupeKey = unlinkedTaskDedupeKey(input, matchedGoalId);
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
 * C06 replay repair: a LIVE goal-linked row whose recorded event never made
 * it (a pre-C06 split write, or a row a rolled-back reconciliation left
 * behind) gets its event NOW, in this transaction, from the STORED row —
 * ids only, never a value the retry might carry. The guarded update means
 * two concurrent replays cannot both enqueue.
 *
 * A retired row (excluded, or superseded by a correction) is NOT repaired
 * here — the same policy as `observation-event-reconciliation.ts`, which
 * lists such rows under `needsDecision` instead of announcing a retired
 * observation as freshly `recorded`. The replay still returns the row (it
 * is the original scoped result); only the late announcement is withheld
 * until a human decides.
 */
async function repairRecordedEvent(db: IngestionTx, row: StoredObservation, fallbackPlanId: string, correlationId?: string): Promise<void> {
  if (!row.goalId || row.recordedEventId) return;
  if (row.excludedAt || row.supersededById) return;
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
  matchedGoalId?: string,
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
    // The stamp records the plan the fingerprint was computed with beside
    // it, so a later re-scoping of `plan_id` cannot change what the next
    // retry is compared against.
    await db
      .update(spedGoalObservations)
      .set({ inputFingerprint: fingerprint, inputFingerprintPlanId: plan.id })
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
    matchedGoalId,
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
 * now — is either a verified replay or a refusal, never extra rows.
 *
 * Concurrency: writers of one logical key are serialized by a transaction-
 * scoped advisory lock on (tenant, producer key), taken as the FIRST
 * statement below and released with the caller's commit/rollback. The
 * (tenant, source_event_id) unique index alone is not enough: an explicit-
 * goal or unlinked write stores the row key `k` while a multi-goal write
 * stores `k:<goal>` per goal, so two concurrent first writes of DIFFERENT
 * shapes never collide on it and would both commit (three rows for one
 * source event). With the lock, the second writer's family lookup runs
 * after the first writer's commit (READ COMMITTED) and is a verified replay
 * or a 409 — never extra rows. Both entry points pass through here, so the
 * human route and the internal consumer are serialized against each other
 * too. The lock is keyed on the same value in every entry point and is the
 * only lock this function takes, so it cannot deadlock with the consumer's
 * claim row (the claim is taken before, never after, this lock).
 */
export async function ingestEvidence(db: IngestionTx, input: EvidenceInput): Promise<EvidenceIngestionResult> {
  await db.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${`${input.tenantId}:${input.sourceEventId}`}, 0))`);

  // The family is consulted FIRST (under the lock): a reused key owned by
  // another learner is refused before any plan is resolved (A05), and an
  // owned family pins the plan the retry is compared against — the plan the
  // original write fingerprinted (`input_fingerprint_plan_id`), not the one
  // active now and not the row's current `plan_id` (see `recordedPlanIdOf`
  // and `loadActivePlanGoals`).
  const family = await loadFamily(db, input.tenantId, input.sourceEventId);
  if (family.some((r) => r.learnerId !== input.learnerId)) {
    throw new EvidenceOwnershipError("source_event_owner_mismatch", "sourceEventId is already in use for a different learner");
  }
  const replayPlanId = recordedPlanIdOf(family);

  const { plan, goals, activePlansByGoal, objectivesByGoal } = await loadActivePlanGoals(
    db,
    input.tenantId,
    input.learnerId,
    input.planId,
    replayPlanId,
    input.allowDraftPlanParking,
  );
  if (!plan) {
    // Reachable for a FIRST write (empty family) — nothing is recorded — or,
    // degenerately, for an owned family none of whose rows carries a plan id
    // while the learner has no active plan: the retry cannot be compared
    // against a plan, and nothing is written either way.
    return { linked: false, reason: "no_active_plan", taskId: null, observationId: null };
  }
  const fingerprint = evidenceInputFingerprint(input, plan.id);

  const evidence: IncomingEvidence = {
    sourceEventId: input.sourceEventId,
    skillRefs: input.skillRefs ?? [],
    explicitGoalId: input.goalId,
    explicitObjectiveId: input.objectiveId,
  };
  const rawResolution = resolveGoalLinks(evidence, goals, activePlansByGoal, objectivesByGoal);
  const incompatibleGoalIds =
    rawResolution.outcome === "linked" && input.sourceKind === "mastery_evidence"
      ? rawResolution.links
          .filter((link) => !isCompatibleMasteryMeasurement(input, activePlansByGoal.get(link.goalId)))
          .map((link) => link.goalId)
      : [];
  const incompatibleMasteryUnit = incompatibleGoalIds.length > 0;
  const isProbabilityScaleMastery =
    input.sourceKind === "mastery_evidence" &&
    ((input.measurementScale ?? "").trim().toLowerCase() === "probability_0_1" ||
      (input.measurementUnit ?? "").trim().toLowerCase() === "mastery_probability");
  const resolution: LinkageResolution = incompatibleMasteryUnit
    ? { outcome: "unlinked", reason: "incompatible_measurement_unit" }
    : rawResolution;
  const isImplicitSkillMastery =
    input.sourceKind === "mastery_evidence" &&
    !input.goalId &&
    !input.objectiveId &&
    (input.skillRefs?.length ?? 0) > 0;
  const dedupeGoalId =
    isImplicitSkillMastery && resolution.outcome === "unlinked"
      ? resolution.reason === "incompatible_measurement_unit"
        ? [...incompatibleGoalIds].sort()[0]
        : resolution.reason === "goal_has_no_active_plan"
          ? findMatchedGoalIdsForUnlinked(input, goals, activePlansByGoal, objectivesByGoal)[0]
          : undefined
      : undefined;

  if (family.length > 0) return replayFamily(db, input, plan, resolution, fingerprint, family, dedupeGoalId);

  const replayAfterConflict = async (): Promise<EvidenceIngestionResult> => {
    // Defensive: with the advisory lock above, another writer of THIS key
    // cannot commit between our family lookup and our insert, so the
    // (tenant, source_event_id) index can only refuse our first row for a
    // row written outside the lock (a fixture, a migration, a row whose
    // producer key merely ends in `:<our goal id>`). Replay whatever is
    // committed under the same rules, or fail loudly — never write beside it.
    const committed = await loadFamily(db, input.tenantId, input.sourceEventId);
    if (committed.length === 0) {
      throw new Error(`sourceEventId ${input.sourceEventId} conflicted with a row outside its family; retry the request`);
    }
    return replayFamily(db, input, plan, resolution, fingerprint, committed, dedupeGoalId);
  };

  if (resolution.outcome === "unlinked") {
    // Finding 12: a lesson mastery signal carrying skillRefs (with no explicit
    // goal/objective id) whose skill no goal or objective of the plan names
    // writes nothing — no unlinked observation row and no case-manager task.
    if (isImplicitSkillMastery && resolution.reason === "no_matching_goal") {
      return { linked: false, reason: "no_matching_goal", taskId: null, observationId: null };
    }
    const quarantineRawAsNormalized = incompatibleMasteryUnit || isProbabilityScaleMastery;
    const unlinkedSupportDetail = incompatibleMasteryUnit
      ? [input.supportDetail, "contextual_mastery_estimate_incompatible_with_goal_unit"].filter(Boolean).join("; ")
      : input.supportDetail;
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
        observerId: input.recordObserverId ?? input.observerId,
        observerRole: input.observerRole,
        setting: input.setting,
        channel: input.channel,
        supportDetail: unlinkedSupportDetail,
        accessBarriers: input.accessBarriers ?? [],
        valueRaw: quarantineRawAsNormalized ? undefined : input.value?.raw,
        valueNumerator: quarantineRawAsNormalized ? undefined : input.value?.numerator,
        valueDenominator: quarantineRawAsNormalized ? undefined : input.value?.denominator,
        normalizedValue: input.normalizedValue ?? (quarantineRawAsNormalized ? input.value?.raw : undefined),
        quality: input.quality,
        observedAt: new Date(input.observedAt),
        evidenceArtifact: input.evidenceArtifact,
        sourceEventId: input.sourceEventId,
        // No recorded_event_id: an unlinked row has no goal to announce. The
        // `assign-goal` route enqueues the event when a human links it (and
        // may re-scope `plan_id` to the goal's plan — the fingerprint stays
        // pinned to the plan it was computed with).
        inputFingerprint: fingerprint,
        inputFingerprintPlanId: plan.id,
        createdBy: input.actorId,
        source: input.recordSource,
      })
      .onConflictDoNothing({ target: [spedGoalObservations.tenantId, spedGoalObservations.sourceEventId] })
      .returning({ id: spedGoalObservations.id });
    if (!observationRow) return replayAfterConflict();

    // The task is written in the SAME transaction as the observation row
    // above (the caller's): an unlinked observation never exists without its
    // human-assignment task, and a task never points at an uncommitted row.
    const task = await ensureUnlinkedTask(db, input, plan, resolution.reason, observationRow.id, dedupeGoalId);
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
        observerId: input.recordObserverId ?? input.observerId,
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
        inputFingerprintPlanId: plan.id,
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
