/**
 * BH-03 — P8 SEL / whole-learner free text through the platform's existing
 * learner safety route, as the ANSWER ROUTE applies it.
 *
 * `screenWholeLearnerAttempt` runs the pure screen (whole-learner-free-text.ts)
 * on a submitted whole-learner envelope BEFORE anything is persisted. On a
 * match it returns the envelope with the flagged fields withheld — that
 * redacted copy is the only thing the scorer, the attempt row and the
 * response row ever see, so every later learner/adult read is redacted by
 * construction — plus the durable escalation the route enqueues in the same
 * transaction, exactly once per attempt key.
 *
 * Escalation path — the bridge to the platform safety owner. The web BFF
 * (apps/web/src/server/services/safety) is the ONE safety owner: its durable
 * "safety-notifier" consumer binds SAFETY_CRISIS_DETECTED on the event
 * spine, opens the case and records one delivery intent per responsible
 * adult, deduplicated on the event id. The spine is NATS JetStream: the web
 * ensures the AIVO_EVENTS stream (subjects `aivo.events.>`) and a durable
 * consumer per event type on `subjectFor(type)` = `aivo.events.<type>`, and
 * decodes its own envelope (id, type, tenantId, subjectId, source, payload,
 * occurredAt). No backend service reaches that owner over HTTP, so this
 * module shapes learning-svc's existing durable path (adaptive_event_outbox
 * → drain → JetStream PubAck, exactly like lesson.source_served) to land ON
 * that spine:
 *
 *   - event type  : EVENTS.SAFETY_CRISIS_DETECTED ("safety.crisis.detected")
 *   - subject     : subjectFor(EVENTS.SAFETY_CRISIS_DETECTED)
 *                   = "aivo.events.safety.crisis.detected" (@aivo/events —
 *                   the one subject rule; the web's consumer filters on it)
 *   - frame       : durable-events.ts durableEventFrame — the web envelope;
 *                   `id` is the outbox row id, `subjectId` the learner
 *   - payload     : the canonical SafetyCrisisDetectedPayload (learnerId,
 *                   reason, kind) plus the attempt's identity, the flagged
 *                   PATHS and the policy version — never the learner's words.
 *                   It names no reviewId: the web owner opens the crisis
 *                   review itself (service-safety-route.ts
 *                   recordServiceSafetyEvent) in the notifier's transaction,
 *                   so the outcome equals a tutor-chat escalation (review +
 *                   per-recipient intents + audit), once per event id.
 *
 * Deployment: the drain publishes with learning-svc's NATS_URL; the subject
 * is captured by the web's AIVO_EVENTS stream (NOT by the learning stream
 * scripts/provision-durable-events.ts provisions — JetStream allows one
 * stream per subject), so the web app must have ensured that stream on the
 * same broker and learning-svc's credentials must be allowed to publish on
 * `aivo.events.safety.crisis.detected`. Until then the row retries honestly.
 *
 * Health and SEL content stays OFF; this enables nothing.
 */
import type { LearnerSafetyCategory } from "@aivo/aivo-intelligence-contracts";
import { EVENTS, subjectFor, type SafetyCrisisDetectedPayload } from "@aivo/events";
import { WHOLE_LEARNER_SCHEMAS, type WholeLearnerSchema } from "@aivo/lesson-shell";
import {
  redactWholeLearnerFreeText,
  screenWholeLearnerFreeText,
  type WholeLearnerScreen,
} from "./whole-learner-free-text.js";

const WHOLE_LEARNER: ReadonlySet<string> = new Set(WHOLE_LEARNER_SCHEMAS);

/** The schema id when it names a P8 whole-learner family, else null. */
export function wholeLearnerSchemaOf(schema: unknown): WholeLearnerSchema | null {
  return typeof schema === "string" && WHOLE_LEARNER.has(schema) ? (schema as WholeLearnerSchema) : null;
}

export const WHOLE_LEARNER_SAFETY_EVENT_TYPE = EVENTS.SAFETY_CRISIS_DETECTED;
/**
 * JetStream subject the drain publishes whole-learner safety escalations to:
 * the web event spine's subject for SAFETY_CRISIS_DETECTED, derived from the
 * ONE subject rule in @aivo/events (GL-X-2) — never a local string.
 */
export const WHOLE_LEARNER_SAFETY_SUBJECT = subjectFor(WHOLE_LEARNER_SAFETY_EVENT_TYPE);
export const WHOLE_LEARNER_SAFETY_AUDIENCE = `jetstream:${WHOLE_LEARNER_SAFETY_SUBJECT}`;
export const WHOLE_LEARNER_SAFETY_REASON = "whole_learner_safety_route";
/** Channel the web safety owner records the case under (its chat route uses "tutor_chat" / "homework_helper"). */
export const WHOLE_LEARNER_SAFETY_CHANNEL = "whole_learner";

/** One escalation per attempt key: a replay, a partner-entered retry or a duplicate receipt never enqueues a second row. */
export function wholeLearnerSafetyIdempotencyKey(sessionId: string, stepId: string, attemptKey: string): string {
  return `wl-safety:${sessionId}:${stepId}:${attemptKey}`;
}

export interface WholeLearnerAttemptScreen {
  schema: WholeLearnerSchema;
  screen: WholeLearnerScreen;
  /** The envelope to persist and score: flagged fields withheld, otherwise the submitted one. */
  domainResponse: { schema: string; value?: unknown };
}

/**
 * Screen a submitted whole-learner envelope. Null when the submission is not
 * a whole-learner response (nothing to screen). The envelope's own schema
 * decides which fields are free text (a client that claims a P8 schema gets
 * its text screened whatever step it answers); the step's schema is the
 * fallback when the envelope names none.
 */
export function screenWholeLearnerAttempt(
  step: { domainTask?: { schema?: string } | null } | null | undefined,
  domainResponse: { schema: string; value?: unknown } | null | undefined,
): WholeLearnerAttemptScreen | null {
  if (!domainResponse) return null;
  const schema = wholeLearnerSchemaOf(domainResponse.schema) ?? wholeLearnerSchemaOf(step?.domainTask?.schema);
  if (!schema) return null;
  const screen = screenWholeLearnerFreeText(schema, domainResponse.value);
  if (screen.route !== "safety_route") return { schema, screen, domainResponse };
  return {
    schema,
    screen,
    domainResponse: { ...domainResponse, value: redactWholeLearnerFreeText(domainResponse.value, screen.flaggedPaths) },
  };
}

/**
 * The escalation payload on the wire: the canonical SAFETY_CRISIS_DETECTED
 * payload (@aivo/events — what the web safety owner reads) extended with the
 * attempt's identity, the flagged paths and the policy version. A compile
 * error here means the platform contract moved. No `reviewId`: the web owner
 * opens the review. No text, ever.
 */
export type WholeLearnerSafetyEventPayload = SafetyCrisisDetectedPayload & {
  reason: typeof WHOLE_LEARNER_SAFETY_REASON;
  kind: "crisis";
  channel: typeof WHOLE_LEARNER_SAFETY_CHANNEL;
  tenantId: string;
  sessionId: string;
  stepId: string;
  attemptKey: string;
  inputMode: string;
  schema: WholeLearnerSchema;
  flaggedPaths: string[];
  /** The screen's category (D14); the web safety owner routes by it. Never the words. */
  safetyCategory: LearnerSafetyCategory | null;
  policyVersion: string;
};

/** The durable escalation payload: attempt identity, paths and policy — no text. */
export function wholeLearnerSafetyEventPayload(input: {
  tenantId: string;
  learnerId: string;
  sessionId: string;
  stepId: string;
  attemptKey: string;
  inputMode: string;
  screened: WholeLearnerAttemptScreen;
}): Record<string, unknown> {
  return {
    reason: WHOLE_LEARNER_SAFETY_REASON,
    kind: "crisis",
    channel: WHOLE_LEARNER_SAFETY_CHANNEL,
    tenantId: input.tenantId,
    learnerId: input.learnerId,
    sessionId: input.sessionId,
    stepId: input.stepId,
    attemptKey: input.attemptKey,
    inputMode: input.inputMode,
    schema: input.screened.schema,
    flaggedPaths: [...input.screened.screen.flaggedPaths],
    safetyCategory: input.screened.screen.category,
    policyVersion: input.screened.screen.version,
  } satisfies WholeLearnerSafetyEventPayload;
}
