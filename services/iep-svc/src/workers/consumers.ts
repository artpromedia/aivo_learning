/**
 * Wave-1 durable consumers: ASSESSMENT_CANONICAL_COMPLETED / MASTERY_UPDATED
 * -> evidence ingestion. Two entry points feed the SAME core
 * (`lib/evidence-ingestion.ts`):
 *
 *   1. `POST /api/iep/internal/events` — the HTTP outbox-delivery target a
 *      producer service's transactional outbox configures (mirrors
 *      assessment-svc's `services/outbox-delivery.ts` receiver contract:
 *      `{eventType, tenantId, learnerId, idempotencyKey, payload}`, plus the
 *      additive optional `occurredAt`, authenticated with `x-service-token`).
 *   2. `subscribeExternalEvidenceEvents` — a best-effort bus subscription
 *      (started in src/index.ts) for producers that publish onto the
 *      canonical `@aivo/events` subject directly instead of routing through
 *      a per-audience outbox row.
 *
 * Durability contract (F10): deterministic refusals (unsupported type,
 * missing tenant/learner) return BEFORE any write, so no claim is burned on
 * an event a later deploy could process. The `(consumer, event_id)` claim
 * (`sped_event_consumers`) and the ingestion writes share ONE transaction:
 * if ingestion throws, the claim rolls back with it, the HTTP route 500s,
 * and the producer outbox's redelivery does real work — a failed ingestion
 * can never be laundered into `{processed:false, reason:"duplicate"}`. The
 * claim key is namespaced `${tenantId}:${eventType}:${idempotencyKey}` so
 * one tenant's (or one producer stream's) key can never consume another's.
 * Refusals the core decides INSIDE that transaction (`no_active_plan`,
 * `payload_conflict`, `ownership_mismatch`) roll the claim back with it and
 * are answered as `{processed:false, reason}` — see
 * `processIncomingEvidenceEvent`.
 *
 * Contract note (flagged in the wave-1 report): as shipped today, neither
 * `AssessmentEvidencePayload` (assessment.canonical_completed) nor
 * `MasteryUpdatedPayload` (brain.mastery.updated) carries an explicit
 * goal/skill-graph link field — `MasteryUpdatedPayload.skill`/`.subject`
 * are free-form strings, and linkage NEVER matches on subject/skill name
 * text (rule B, `scripts/check-iep-canonical-plane.mjs`). This consumer
 * looks for OPTIONAL `skillRefs` / `goalId` / `objectiveId` fields a
 * producer may attach to the payload (harmless if absent); until a producer
 * actually populates them, every event from these two types resolves as
 * unlinked evidence and creates a `sped_tasks` row for human assignment —
 * which is the correct, honest behavior, never a guess.
 */
import type { FastifyInstance } from "fastify";
import { EVENTS, subjectFor, type EventName } from "@aivo/events";
import { matchesInternalServiceToken } from "@aivo/security";
import { createLogger } from "@aivo/observability";
import type { Database } from "@aivo/db";
import { claimEvent } from "../lib/consumers.js";
import { EvidenceOwnershipError, EvidenceReplayConflictError, ingestEvidence } from "../lib/evidence-ingestion.js";
import type { RealtimeBus } from "../realtime/bus.js";
import { ingestIepInternalEventSchema } from "../routes/schemas.js";

const CONSUMER_NAME = "iep-svc.external-evidence";
const SUPPORTED_EVENT_TYPES: ReadonlySet<string> = new Set([
  EVENTS.ASSESSMENT_CANONICAL_COMPLETED,
  EVENTS.MASTERY_UPDATED,
]);

export interface IncomingEvidenceEvent {
  eventType: string;
  tenantId?: string;
  learnerId?: string;
  idempotencyKey: string;
  /**
   * Producer's ORIGINAL event time (envelope `occurredAt`; the legacy bus
   * shape's `at`). When absent, ingestion falls back to receipt time — see
   * the labeled fallback in `processIncomingEvidenceEvent`.
   */
  occurredAt?: string;
  payload: Record<string, unknown>;
}

function pickString(payload: Record<string, unknown>, ...keys: string[]): string | undefined {
  for (const key of keys) {
    const v = payload[key];
    if (typeof v === "string" && v.length > 0) return v;
  }
  return undefined;
}

function pickSkillRefs(payload: Record<string, unknown>): { skillGraphId: string; skillId: string }[] {
  // Producers publish the additive `goalLinks: { goalId?, skillRefs? }`
  // envelope (@aivo/events GoalSkillLinks); older/flat payloads carry a
  // top-level `skillRefs`. Both are accepted; names/domains never are.
  const nested = (payload.goalLinks as Record<string, unknown> | undefined)?.skillRefs;
  const raw = Array.isArray(nested) ? nested : payload.skillRefs;
  if (!Array.isArray(raw)) return [];
  return (raw as Record<string, unknown>[]).filter(
    (r): r is { skillGraphId: string; skillId: string } =>
      !!r && typeof r === "object" && typeof r.skillGraphId === "string" && typeof r.skillId === "string",
  );
}

function pickGoalId(payload: Record<string, unknown>): string | undefined {
  const nested = (payload.goalLinks as Record<string, unknown> | undefined)?.goalId;
  if (typeof nested === "string" && nested.length > 0) return nested;
  return pickString(payload, "goalId", "explicitGoalId");
}

export interface ProcessResult {
  processed: boolean;
  reason?:
    | "duplicate"
    | "unsupported_event_type"
    | "missing_tenant_or_learner"
    | "no_active_plan"
    | "payload_conflict"
    | "ownership_mismatch";
  /**
   * What became of the evidence — stated explicitly so a producer never has
   * to infer it from `processed` + `reason`:
   *   applied    written to the learner's IEP evidence in this call;
   *   duplicate  already applied by an earlier delivery of the same key;
   *   deferred   NOT written and not lost: the learner has no plan yet, the
   *              claim is un-burned, and the evidence is reconciled from the
   *              canonical store when the first plan is created
   *              (`lib/pre-plan-evidence.ts`) or on redelivery;
   *   refused    will never be applied as sent (unsupported, malformed,
   *              conflicting payload, another learner's key).
   */
  disposition: "applied" | "duplicate" | "deferred" | "refused";
  ingestion?: Awaited<ReturnType<typeof ingestEvidence>>;
}

/** Minimal logger the consumer needs (the service's `@aivo/observability` logger satisfies it). */
export interface ConsumerLog {
  warn: (obj: Record<string, unknown>, msg?: string) => void;
}

/**
 * The service's structured logger — NOT Fastify's `req.log`: `buildApp`
 * mounts Fastify with `logger: false`, so a request logger would swallow
 * the refusal line that ops must see.
 */
const serviceLog: ConsumerLog = createLogger("iep-svc");

/**
 * Thrown INSIDE the claim + ingestion transaction when the learner has no
 * active IEP plan, so the transaction (and with it the consumer claim)
 * rolls back. Never leaves `processIncomingEvidenceEvent`.
 */
class NoActivePlanRefusal extends Error {
  constructor() {
    super("learner has no active IEP plan");
    this.name = "NoActivePlanRefusal";
  }
}

/**
 * Process one inbound evidence event: deterministic refusals first (no
 * write), then claim + ingest in ONE transaction via the shared
 * evidence-ingestion core.
 *
 * `no_active_plan` (C06): a learner without an active IEP plan is NOT a
 * deterministic refusal — the plan may be activated later — and ingestion
 * writes nothing for it, so the claim must not be burned either: the
 * transaction is rolled back and the result is `{processed:false,
 * reason:"no_active_plan"}`. A later redelivery (or replay) of the same
 * producer key, once a plan is active, does real work instead of being
 * laundered into `duplicate`. The HTTP answer stays 200 (the producer's
 * outbox has delivered it; most learners legitimately have no IEP, and a
 * 4xx/5xx would only drive bounded retries into a dead letter) — the
 * `reason` is the signal, and the un-burned claim is the guarantee.
 *
 * `payload_conflict` / `ownership_mismatch` (C06, verify-round-2 N2): the
 * shared core refuses a producer key that is already recorded for this
 * learner with a DIFFERENT payload (`EvidenceReplayConflictError`) or that
 * belongs to ANOTHER learner (`EvidenceOwnershipError`). Both are
 * deterministic — every redelivery of the same event would hit the same
 * refusal — so they are not surfaced as a 500 (which the producer's outbox
 * would retry with bounded backoff into its dead letter). The transaction is
 * rolled back (nothing written, claim NOT burned — a corrected redelivery
 * under the same key still gets to do real work), the refusal is logged at
 * warn with the key and code (never the stored row), and the answer is
 * `{processed:false, reason}` (200). Any other error (a Postgres failure, a
 * malformed scope) still propagates as a 500 for the producer's retry.
 */
export async function processIncomingEvidenceEvent(
  db: Database,
  event: IncomingEvidenceEvent,
  log: ConsumerLog = serviceLog,
): Promise<ProcessResult> {
  // Deterministic refusals BEFORE any write: an event this deploy cannot
  // process must not burn its claim — a later deploy that supports the type
  // (or a corrected redelivery) still gets to do real work.
  if (!SUPPORTED_EVENT_TYPES.has(event.eventType)) {
    return { processed: false, reason: "unsupported_event_type", disposition: "refused" };
  }
  if (!event.tenantId || !event.learnerId) {
    return { processed: false, reason: "missing_tenant_or_learner", disposition: "refused" };
  }

  const payload = event.payload ?? {};

  // Assistance/support conditions are the PRODUCER's to declare. Machine
  // evidence is never assumed independent: absent an explicit declaration it
  // is recorded in the supported channel with the gap named, so unverified
  // evidence can never enter the legal independent progress channel.
  // (Policy default flagged for team sign-off in the wave report.)
  const declaredChannel =
    payload.channel === "independent" || payload.channel === "supported" ? payload.channel : undefined;
  const channel = declaredChannel ?? "supported";
  const supportDetail =
    pickString(payload, "supportDetail") ?? (declaredChannel ? undefined : "channel not reported by producer");

  // Original observation time comes from the producer (envelope occurredAt /
  // legacy `at`, threaded through IncomingEvidenceEvent.occurredAt). Receipt
  // time is the documented LAST RESORT only — processing time is never
  // silently presented as observation time, and delayed/batched delivery
  // must not collapse a real timeline into delivery time.
  const occurredAt =
    typeof event.occurredAt === "string" && Number.isFinite(Date.parse(event.occurredAt))
      ? event.occurredAt
      : undefined;

  // ONE transaction spans claim + ingestion: a throw rolls the claim back
  // with every ingestion write (observation, unlinked task, outbox row), the
  // route 500s, and the producer's bounded-backoff redelivery retries the
  // whole unit. An event is never consumed before its effects commit.
  try {
    return await processInTransaction(db, event, { channel, supportDetail, occurredAt, payload });
  } catch (err) {
    if (err instanceof NoActivePlanRefusal) return { processed: false, reason: "no_active_plan", disposition: "deferred" };
    // Deterministic refusals from the shared core: the transaction (claim
    // included) has rolled back; answer instead of failing so the producer
    // does not retry an outcome that cannot change. Logged with the key and
    // the stable code only — never the stored row or its values.
    if (err instanceof EvidenceReplayConflictError || err instanceof EvidenceOwnershipError) {
      const reason = err instanceof EvidenceReplayConflictError ? "payload_conflict" : "ownership_mismatch";
      log.warn(
        {
          reason,
          code: err.code,
          eventType: event.eventType,
          tenantId: event.tenantId,
          learnerId: event.learnerId,
          idempotencyKey: event.idempotencyKey,
        },
        "[iep-svc] evidence event refused by the ingestion core (claim not burned)",
      );
      return { processed: false, reason, disposition: "refused" };
    }
    throw err;
  }
}

async function processInTransaction(
  db: Database,
  event: IncomingEvidenceEvent,
  derived: {
    channel: "independent" | "supported";
    supportDetail: string | undefined;
    occurredAt: string | undefined;
    payload: Record<string, unknown>;
  },
): Promise<ProcessResult> {
  const { channel, supportDetail, occurredAt, payload } = derived;
  return db.transaction(async (tx) => {
    const claimKey = `${event.tenantId}:${event.eventType}:${event.idempotencyKey}`;
    const isNew = await claimEvent(tx, CONSUMER_NAME, claimKey);
    if (!isNew) return { processed: false as const, reason: "duplicate" as const, disposition: "duplicate" as const };

    const isMasteryEvent = event.eventType === EVENTS.MASTERY_UPDATED;
    const measurementUnit = pickString(payload, "unit", "measurementUnit");
    const measurementScale = pickString(payload, "scale", "measurementScale");
    const isProbabilityScale =
      measurementScale === "probability_0_1" || measurementUnit === "mastery_probability";
    const numericScore =
      typeof payload.newScore === "number" && Number.isFinite(payload.newScore)
        ? payload.newScore
        : undefined;

    // C06 + IEP-02 + IEP-10: `ingestEvidence` runs on the consumer's transaction,
    // parks pre-activation evidence onto in-flight initial/draft plans when
    // present (`allowDraftPlanParking: true`), and gates `mastery_evidence`
    // values against goal measurement-plan units so 0..1 model probabilities
    // never contaminate native percent/frequency/duration/rubric measurements.
    const ingestion = await ingestEvidence(tx, {
      tenantId: event.tenantId!,
      learnerId: event.learnerId!,
      goalId: pickGoalId(payload),
      objectiveId: pickString(payload, "objectiveId", "explicitObjectiveId"),
      skillRefs: pickSkillRefs(payload),
      sourceKind: isMasteryEvent ? "mastery_evidence" : "external_assessment",
      instrument: pickString(payload, "canonicalSourceType", "instrument") ?? event.eventType,
      observerRole: "system",
      setting: "external",
      channel,
      supportDetail,
      allowDraftPlanParking: true,
      measurementUnit,
      measurementScale,
      // A score-less event is an EXPLICIT unknown (no `value`), never a
      // fabricated 0 — assessment.canonical_completed carries no score field
      // at all, and an invented zero would be a false below-aim data point.
      value: numericScore !== undefined ? { raw: numericScore } : undefined,
      normalizedValue: isProbabilityScale && numericScore !== undefined ? numericScore : undefined,
      quality: "medium",
      observedAt: occurredAt ?? new Date().toISOString(),
      evidenceArtifact: pickString(payload, "canonicalSourceId")
        ? { evidenceId: pickString(payload, "canonicalSourceId")!, kind: "assessment" as const }
        : undefined,
      sourceEventId: event.idempotencyKey,
      // created_by stays NULL — the honest marker for a system-produced row
      // (a "system:*" pseudo-uuid fails the insert); source carries the
      // integration provenance.
      recordSource: "integration_sync",
    });

    // Nothing was written for this learner (no active or pending draft plan):
    // roll the claim back with the (empty) unit so the key is still free for a
    // redelivery once a plan is created/activated.
    if (!ingestion.linked && ingestion.reason === "no_active_plan") throw new NoActivePlanRefusal();

    return { processed: true, disposition: "applied" as const, ingestion };
  });
}

/** `POST /api/iep/internal/events` — the HTTP-outbox-delivery receiver. */
export function registerInternalEventRoutes(app: FastifyInstance, db: Database): void {
  app.post(
    "/api/iep/internal/events",
    { schema: ingestIepInternalEventSchema },
    async (req, reply) => {
      const token = req.headers["x-service-token"];
      if (!matchesInternalServiceToken(Array.isArray(token) ? token[0] : token)) {
        return reply.status(401).send({ error: "service token required" });
      }
      const body = req.body as IncomingEvidenceEvent;
      if (!body?.eventType || !body?.idempotencyKey) {
        return reply.status(400).send({ error: "eventType and idempotencyKey are required" });
      }
      // No try/catch: an ingestion FAILURE rolls back claim + writes together
      // and surfaces as a 500 — the producer outbox owns the bounded retry,
      // and the redelivery is NOT a duplicate (nothing was claimed). A
      // deterministic REFUSAL (payload conflict / ownership mismatch) is
      // answered as `{processed:false, reason}` by the processor above.
      const result = await processIncomingEvidenceEvent(db, body);
      return reply.send(result);
    },
  );
}

/**
 * Best-effort bus subscription for producers that publish onto the
 * canonical subject directly (no HTTP outbox hop). Failures to subscribe
 * are logged, never fatal — the HTTP ingestion route above is the primary,
 * always-available path.
 */
export async function subscribeExternalEvidenceEvents(
  bus: RealtimeBus,
  db: Database,
  log: { warn: (obj: object, msg?: string) => void; error: (obj: object, msg?: string) => void },
): Promise<() => Promise<void>> {
  const unsubscribers: (() => void)[] = [];
  for (const type of SUPPORTED_EVENT_TYPES) {
    try {
      const unsub = await bus.subscribe(subjectFor(type as EventName), (raw) => {
        const envelope = raw as {
          id?: string;
          idempotencyKey?: string;
          tenantId?: string;
          learnerId?: string;
          /** Canonical envelope original-event time. */
          occurredAt?: string;
          /** Legacy jetstream publish shape (assessment-svc outbox-delivery). */
          at?: string;
          payload?: Record<string, unknown>;
        };
        const eventKey = envelope?.id ?? envelope?.idempotencyKey;
        if (!eventKey) return;
        // A processing failure here leaves NO claim (the tx rolled back), so
        // a bus redelivery — or the producer's HTTP outbox path — can still
        // complete the work; the error is logged, never swallowed as done.
        processIncomingEvidenceEvent(db, {
          eventType: type,
          tenantId: envelope.tenantId,
          learnerId: envelope.learnerId,
          idempotencyKey: eventKey,
          occurredAt: typeof envelope.occurredAt === "string" ? envelope.occurredAt : envelope.at,
          payload: envelope.payload ?? {},
        }).catch((err) => log.error({ err: String(err), type }, "[iep-svc] evidence-event processing failed"));
      });
      unsubscribers.push(unsub);
    } catch (err) {
      log.warn({ err: String(err), type }, "[iep-svc] failed to subscribe to evidence event");
    }
  }
  return async () => {
    for (const unsub of unsubscribers) unsub();
  };
}
