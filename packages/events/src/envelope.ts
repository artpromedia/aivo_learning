/**
 * The VERSIONED event envelope (GL-X-1/2/4) — one wire shape for every
 * producer, finally carrying a schema version, correlation/causation ids,
 * and the JetStream subject rule that until now lived only inside the web
 * BFF's transport (each service re-declared it as a string literal).
 *
 * Zero-dependency by package rule: the runtime guard is hand-rolled
 * structural validation, not a schema library. Existing envelopes
 * (`AivoEvent` here, the web BFF's variant, `LearningEventBase`) remain
 * valid producers during migration; new code emits THIS shape and consumers
 * accept both via `isAivoEventEnvelope`.
 */

import type { EventName } from "./index.js";

/** Bumped only when the ENVELOPE shape changes (payload schemas are the
 *  producers' own contracts). */
export const ENVELOPE_VERSION = 1 as const;

export interface AivoEventEnvelope<T = unknown> {
  envelopeVersion: typeof ENVELOPE_VERSION;
  /** Producer-generated unique id — the idempotency anchor. */
  id: string;
  type: EventName;
  /** RFC3339 string (never a Date — JSON round-trips must be lossless). */
  occurredAt: string;
  /** Producing service, e.g. "learning-svc". */
  source: string;
  tenantId?: string;
  learnerId?: string;
  /** Trace correlation across a request chain. */
  correlationId?: string;
  /** The event id that caused this one (outbox rows already store this;
   *  no TS envelope carried it until now). */
  causationId?: string;
  payload: T;
}

const RFC3339 = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

export function isAivoEventEnvelope(value: unknown): value is AivoEventEnvelope {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    v.envelopeVersion === ENVELOPE_VERSION &&
    typeof v.id === "string" &&
    v.id.length > 0 &&
    typeof v.type === "string" &&
    typeof v.source === "string" &&
    typeof v.occurredAt === "string" &&
    RFC3339.test(v.occurredAt) &&
    "payload" in v
  );
}

/** Issue-list validator (house convention: audits see every problem). */
export function validateEnvelope(value: unknown): string[] {
  const issues: string[] = [];
  if (typeof value !== "object" || value === null) return ["not-an-object"];
  const v = value as Record<string, unknown>;
  if (v.envelopeVersion !== ENVELOPE_VERSION) issues.push("envelope-version");
  if (typeof v.id !== "string" || v.id.length === 0) issues.push("missing:id");
  if (typeof v.type !== "string" || v.type.length === 0) issues.push("missing:type");
  if (typeof v.source !== "string" || v.source.length === 0) issues.push("missing:source");
  if (typeof v.occurredAt !== "string" || !RFC3339.test(v.occurredAt)) {
    issues.push("occurred-at-format");
  }
  if (!("payload" in v)) issues.push("missing:payload");
  return issues;
}

export function makeEnvelope<T>(args: {
  id: string;
  type: EventName;
  source: string;
  occurredAt: string;
  payload: T;
  tenantId?: string;
  learnerId?: string;
  correlationId?: string;
  causationId?: string;
}): AivoEventEnvelope<T> {
  const envelope: AivoEventEnvelope<T> = {
    envelopeVersion: ENVELOPE_VERSION,
    id: args.id,
    type: args.type,
    source: args.source,
    occurredAt: args.occurredAt,
    payload: args.payload,
    ...(args.tenantId !== undefined ? { tenantId: args.tenantId } : {}),
    ...(args.learnerId !== undefined ? { learnerId: args.learnerId } : {}),
    ...(args.correlationId !== undefined ? { correlationId: args.correlationId } : {}),
    ...(args.causationId !== undefined ? { causationId: args.causationId } : {}),
  };
  const issues = validateEnvelope(envelope);
  if (issues.length > 0) {
    throw new Error(`invalid event envelope: ${issues.join(", ")}`);
  }
  return envelope;
}

/**
 * JetStream subject rule — the ONE definition (GL-X-2: it lived only in the
 * web BFF's transport; services re-declared the string by hand).
 */
export function subjectFor(type: EventName): string {
  return `aivo.events.${type}`;
}
