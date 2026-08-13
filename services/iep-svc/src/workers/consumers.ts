/**
 * Wave-1 durable consumers: ASSESSMENT_CANONICAL_COMPLETED / MASTERY_UPDATED
 * -> evidence ingestion. Two entry points feed the SAME core
 * (`lib/evidence-ingestion.ts`):
 *
 *   1. `POST /api/iep/internal/events` — the HTTP outbox-delivery target a
 *      producer service's transactional outbox configures (mirrors
 *      assessment-svc's `services/outbox-delivery.ts` receiver contract:
 *      `{eventType, tenantId, learnerId, idempotencyKey, payload}`,
 *      authenticated with `x-service-token`).
 *   2. `subscribeExternalEvidenceEvents` — a best-effort bus subscription
 *      (started in src/index.ts) for producers that publish onto the
 *      canonical `@aivo/events` subject directly instead of routing through
 *      a per-audience outbox row.
 *
 * Every event is deduped on `(consumer, event_id)` via `sped_event_consumers`
 * BEFORE any side effect, so redelivery from either path is a no-op.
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
import type { Database } from "@aivo/db";
import { claimEvent } from "../lib/consumers.js";
import { ingestEvidence } from "../lib/evidence-ingestion.js";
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
  reason?: "duplicate" | "unsupported_event_type" | "missing_tenant_or_learner";
  ingestion?: Awaited<ReturnType<typeof ingestEvidence>>;
}

/**
 * Process one inbound evidence event: dedupe, then (only for the two
 * supported types) resolve + ingest via the shared evidence-ingestion core.
 */
export async function processIncomingEvidenceEvent(
  db: Database,
  event: IncomingEvidenceEvent,
): Promise<ProcessResult> {
  const isNew = await claimEvent(db, CONSUMER_NAME, event.idempotencyKey);
  if (!isNew) return { processed: false, reason: "duplicate" };

  if (!SUPPORTED_EVENT_TYPES.has(event.eventType)) {
    return { processed: false, reason: "unsupported_event_type" };
  }
  if (!event.tenantId || !event.learnerId) {
    return { processed: false, reason: "missing_tenant_or_learner" };
  }

  const payload = event.payload ?? {};
  const ingestion = await ingestEvidence(db, {
    tenantId: event.tenantId,
    learnerId: event.learnerId,
    goalId: pickGoalId(payload),
    objectiveId: pickString(payload, "objectiveId", "explicitObjectiveId"),
    skillRefs: pickSkillRefs(payload),
    sourceKind: event.eventType === EVENTS.MASTERY_UPDATED ? "mastery_evidence" : "external_assessment",
    instrument: pickString(payload, "canonicalSourceType", "instrument") ?? event.eventType,
    observerRole: "system",
    setting: "external",
    channel: "independent",
    value: { raw: typeof payload.newScore === "number" ? payload.newScore : 0 },
    quality: "medium",
    observedAt: new Date().toISOString(),
    evidenceArtifact: pickString(payload, "canonicalSourceId")
      ? { evidenceId: pickString(payload, "canonicalSourceId")!, kind: "assessment" as const }
      : undefined,
    sourceEventId: event.idempotencyKey,
    actorId: "system:consumer",
    recordSource: "integration_sync",
  });

  return { processed: true, ingestion };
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
        const envelope = raw as { id?: string; tenantId?: string; learnerId?: string; payload?: Record<string, unknown> };
        if (!envelope?.id) return;
        processIncomingEvidenceEvent(db, {
          eventType: type,
          tenantId: envelope.tenantId,
          learnerId: envelope.learnerId,
          idempotencyKey: envelope.id,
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
