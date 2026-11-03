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
 * Escalation path. Today the web safety owner (apps/web/src/server/services/
 * safety/service-safety-route.ts → recordChatSafetyEscalation) is reached
 * only from the web BFF, which screens tutor-svc chat and homework bodies on
 * their way through; no backend service reaches it directly, and the web
 * bus consumes only frames its own publisher wrote (event_log ids). So this
 * module shapes the transactional-outbox event (learning-svc's existing
 * durable path: adaptive_event_outbox → drain → JetStream PubAck, exactly
 * like lesson.source_served) under the platform's SAFETY_CRISIS_DETECTED
 * vocabulary on a learning-svc subject. The payload names the attempt, the
 * flagged PATHS and the policy version — never the learner's words.
 *
 * Health and SEL content stays OFF; this enables nothing.
 */
import { EVENTS } from "@aivo/events";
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

/** JetStream subject the drain publishes whole-learner safety escalations to. */
export const WHOLE_LEARNER_SAFETY_SUBJECT = "learning.safety.crisis_detected";
export const WHOLE_LEARNER_SAFETY_AUDIENCE = `jetstream:${WHOLE_LEARNER_SAFETY_SUBJECT}`;
export const WHOLE_LEARNER_SAFETY_EVENT_TYPE = EVENTS.SAFETY_CRISIS_DETECTED;
export const WHOLE_LEARNER_SAFETY_REASON = "whole_learner_safety_route";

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
    channel: "whole_learner",
    tenantId: input.tenantId,
    learnerId: input.learnerId,
    sessionId: input.sessionId,
    stepId: input.stepId,
    attemptKey: input.attemptKey,
    inputMode: input.inputMode,
    schema: input.screened.schema,
    flaggedPaths: [...input.screened.screen.flaggedPaths],
    policyVersion: input.screened.screen.version,
  };
}
