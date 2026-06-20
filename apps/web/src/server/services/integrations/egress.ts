/**
 * Analytics egress (PROMPT 3) — Caliper 1.2 + xAPI emitters off the event spine (the genuinely
 * missing piece in legacy). Subscribes to learning-evidence events and writes spec-shaped
 * envelopes to analytics_egress for downstream warehouses/LRS.
 */
import type { Db } from "../../db/client";
import { analyticsEgress } from "../../db/schema";
import { subscribe, publish } from "../../events/bus";
import { EVENTS, type AivoEvent } from "../../events/types";

const ISO = (d: Date) => d.toISOString();

/** Caliper 1.2 Event envelope (IMS Global). */
function toCaliper(event: AivoEvent): Record<string, unknown> {
  return {
    "@context": "http://purl.imsglobal.org/ctx/caliper/v1p2",
    id: `urn:uuid:${event.id}`,
    type: "Event",
    action: event.type,
    eventTime: ISO(event.occurredAt),
    actor: { id: `urn:aivo:learner:${event.subjectId}`, type: "Person" },
    object: { id: `urn:aivo:event:${event.id}`, type: "Entity", extensions: event.payload },
    edApp: { id: "urn:aivo:app", type: "SoftwareApplication" },
  };
}

/** xAPI (Tin Can) statement. */
function toXapi(event: AivoEvent): Record<string, unknown> {
  return {
    id: event.id,
    actor: { account: { homePage: "https://aivolearning.com", name: event.subjectId } },
    verb: { id: `https://aivolearning.com/xapi/verbs/${event.type}`, display: { "en-US": event.type } },
    object: { id: `https://aivolearning.com/xapi/activities/${event.id}`, definition: { extensions: { "https://aivolearning.com/xapi/ext/payload": event.payload } } },
    timestamp: ISO(event.occurredAt),
  };
}

async function emit(db: Db, event: AivoEvent): Promise<void> {
  await db.insert(analyticsEgress).values([
    { tenantId: event.tenantId, format: "caliper", sourceEventId: event.id, envelope: toCaliper(event) },
    { tenantId: event.tenantId, format: "xapi", sourceEventId: event.id, envelope: toXapi(event) },
  ]);
  await publish(db, { type: EVENTS.ANALYTICS_EMITTED, tenantId: event.tenantId, subjectId: event.subjectId, source: "egress", payload: { sourceEventId: event.id, formats: ["caliper", "xapi"] } });
}

export function registerAnalyticsEgress(): void {
  subscribe(EVENTS.MASTERY_UPDATED, emit);
  subscribe(EVENTS.LESSON_SESSION_COMPLETED, emit);
  subscribe(EVENTS.DECISION_TRACED, emit);
}

export { toCaliper, toXapi };
