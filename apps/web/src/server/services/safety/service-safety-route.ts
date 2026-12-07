/**
 * Escalations that reach the web safety owner from OUTSIDE the in-lesson
 * chat, recorded through the SAME owner it uses (crisis review +
 * SAFETY_CRISIS_DETECTED → the durable safety notifier). Two ways in:
 *
 * 1. `recordServiceSafetyRoute` — safety-routed replies from the service-side
 *    learner chats (tutor-svc homework helper / tutor chat) screened by the
 *    web BFF on their way through. Best-effort with one retry: the learner
 *    has already been answered with the deterministic safe line; a failure
 *    is logged loudly for operators, never surfaced as a learner error.
 *
 * 2. `recordServiceSafetyEvent` — the SPINE BRIDGE. A backend service that
 *    screens learner text itself (learning-svc's P8 whole-learner free-text
 *    route, services/learning-svc/src/services/whole-learner-safety.ts)
 *    cannot call this module; it publishes the canonical
 *    SAFETY_CRISIS_DETECTED on the event spine instead, through its
 *    transactional outbox (adaptive_event_outbox → drain → JetStream PubAck):
 *
 *      subject  aivo.events.safety.crisis.detected   (@aivo/events subjectFor —
 *               the subject the web's durable consumer already binds;
 *               captured by the web's AIVO_EVENTS stream)
 *      frame    the web envelope (events/transport.ts decodeEvent):
 *               id = the producer's outbox row id (stable across every
 *               redelivery — the claim key), type, tenantId,
 *               subjectId = learnerId, source = "learning-svc", payload,
 *               occurredAt
 *      payload  SafetyCrisisDetectedPayload (learnerId, reason, kind) plus
 *               the attempt's identity, the flagged PATHS and the policy
 *               version — the learner's words never leave the service,
 *               and only the allow-listed fields below are ever copied into
 *               a web row.
 *
 *    Such a frame names NO web review (the service has no web database), so
 *    the notifier (notify.ts registerSafetyNotifier), recognising the source
 *    (`isServiceSafetyEvent`), opens the crisis case here BEFORE it enqueues
 *    — inside its durable claim transaction, so the review, the per-recipient
 *    intents and the audit commit together and a redelivery of the same
 *    event id (JetStream nak/redeliver, a restart, an operator replay) is
 *    `skipped_processed` and reopens nothing. The outcome is then the one a
 *    tutor-chat escalation produces: an open crisis review the operator queue
 *    and the recipient notice page join on, one delivery intent per CURRENT
 *    responsible adult keyed on that review, the honest `crisis_escalation`
 *    audit line and the tenant's safety counters. No second notification path
 *    exists: the notifier is the only writer of intents on this route too.
 */
import type { LearnerSafetyCategory } from "@aivo/aivo-intelligence-contracts";
import type { Actor } from "../../core/rbac";
import type { Db } from "../../db/client";
import { logEvent } from "../../core/observability";
import type { AivoEvent } from "../../events/types";
import { parseSafetyCategory } from "./authority";
import { openCrisisReview, recordCrisisEscalation } from "./crisis-review";

export async function recordServiceSafetyRoute(args: {
  actor: Actor;
  learnerId: string | null;
  message: string;
  channel: "homework_helper" | "tutor_chat";
  safetyCategory?: LearnerSafetyCategory;
  lexiconEntryId?: string;
}): Promise<"recorded" | "not_recorded"> {
  // A learner acting on themselves is the learner; an adult's own id is not.
  const learnerId = args.learnerId ?? (args.actor.role === "learner" ? args.actor.id : null);
  if (!learnerId) {
    logEvent({ level: "error", msg: "service_safety_route_unresolved_learner", channel: args.channel });
    return "not_recorded";
  }
  // Loaded on demand (like the db client): the notifier imports this module
  // for the spine bridge and must not drag the tutor turn driver's graph in.
  const [{ getDb }, { recordChatSafetyEscalation }] = await Promise.all([import("../../db/client"), import("../brain/turn")]);
  const db = await getDb();
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await recordChatSafetyEscalation(db, args.actor, learnerId, args.message, {
        ...(args.safetyCategory ? { category: args.safetyCategory } : {}),
        ...(args.lexiconEntryId ? { lexiconEntryId: args.lexiconEntryId } : {}),
        channel: args.channel,
      });
      return "recorded";
    } catch (err) {
      logEvent({ level: "error", msg: "service_safety_route_escalation_failed", attempt: attempt + 1, channel: args.channel, err: String(err) });
    }
  }
  return "not_recorded";
}

/* ---------------------------------------------------------------------------
 * The spine bridge (see the header, 2).
 * ------------------------------------------------------------------------- */

/**
 * Backend services whose SAFETY_CRISIS_DETECTED frames the web owner opens
 * the case for. A frame from any other source is the web's own (it carries
 * its review id) or is left to the notifier's no-review fallback unchanged.
 */
export const SERVICE_SAFETY_SOURCES: ReadonlySet<string> = new Set(["learning-svc"]);

/** The only payload fields the bridge ever copies into a web row — ids, paths, category and versions. */
export interface ServiceSafetyPayload {
  reason?: string;
  channel?: string;
  sessionId?: string;
  stepId?: string;
  attemptKey?: string;
  inputMode?: string;
  schema?: string;
  flaggedPaths?: string[];
  policyVersion?: string;
  safetyCategory?: LearnerSafetyCategory;
  lexiconEntryId?: string;
}

const str = (v: unknown): string | undefined => (typeof v === "string" && v.length > 0 ? v : undefined);

/** The allow-listed, type-checked view of a service frame's payload. */
export function serviceSafetyPayloadOf(event: AivoEvent): ServiceSafetyPayload {
  const p = (event.payload ?? {}) as Record<string, unknown>;
  const flaggedPaths = Array.isArray(p.flaggedPaths) ? p.flaggedPaths.filter((x): x is string => typeof x === "string") : undefined;
  const safetyCategory = parseSafetyCategory(p.safetyCategory ?? p.category);
  const lexiconEntryId = str(p.lexiconEntryId);
  return {
    reason: str(p.reason),
    channel: str(p.channel),
    sessionId: str(p.sessionId),
    stepId: str(p.stepId),
    attemptKey: str(p.attemptKey),
    inputMode: str(p.inputMode),
    schema: str(p.schema),
    ...(flaggedPaths ? { flaggedPaths } : {}),
    policyVersion: str(p.policyVersion),
    ...(safetyCategory ? { safetyCategory } : {}),
    ...(lexiconEntryId ? { lexiconEntryId } : {}),
  };
}

/**
 * True for a SAFETY_CRISIS_DETECTED frame a backend service published with
 * no web review for a known learner: the case must be opened here.
 */
export function isServiceSafetyEvent(event: AivoEvent): boolean {
  if (!SERVICE_SAFETY_SOURCES.has(event.source)) return false;
  if (!event.subjectId) return false;
  const p = (event.payload ?? {}) as { reviewId?: unknown };
  return !str(p.reviewId);
}

export interface ServiceSafetyCase {
  reviewId: string;
  guardrailEventId: string;
  payload: ServiceSafetyPayload;
}

/**
 * Open the crisis case for a service frame (guardrail event + open review +
 * GUARDRAIL_TRIGGERED). The excerpt is a text-free descriptor of what the
 * service withheld — the words never arrived. Runs on the notifier's
 * transaction; the caller enqueues the intents on the returned review and
 * then records the escalation (`recordServiceSafetyEscalation`).
 */
export async function recordServiceSafetyEvent(db: Db, event: AivoEvent): Promise<ServiceSafetyCase> {
  const payload = serviceSafetyPayloadOf(event);
  const channel = payload.channel ?? "service";
  const paths = payload.flaggedPaths ?? [];
  const reason = `Safety language in ${channel.replace(/_/g, " ")} free text — fields withheld at the source (${event.source})`;
  const excerptRedacted = `[withheld at source: ${paths.length} field(s)${paths.length ? ` ${paths.join(", ")}` : ""}; policy ${payload.policyVersion ?? "unknown"}]`;
  const { eventId, reviewId } = await openCrisisReview(db, {
    tenantId: event.tenantId,
    learnerId: event.subjectId,
    reason,
    excerptRedacted,
  });
  return { reviewId, guardrailEventId: eventId, payload };
}

/**
 * The honest audit line + counters for a bridged escalation: what was
 * recorded (a review opened, N delivery intents recorded), never that an
 * adult was contacted. Ids, paths and versions only.
 */
export async function recordServiceSafetyEscalation(
  db: Db,
  event: AivoEvent,
  opened: ServiceSafetyCase,
  intents: { recorded: number },
): Promise<void> {
  const p = opened.payload;
  await recordCrisisEscalation(db, {
    tenantId: event.tenantId,
    learnerId: event.subjectId,
    actorId: "safety-monitor",
    actorRole: "system",
    resource: `${event.source}/safety-route`,
    note: `Fields withheld at the source; crisis review opened, ${intents.recorded} adult notification intents recorded`,
    details: {
      reviewId: opened.reviewId,
      guardrailEventId: opened.guardrailEventId,
      sourceEventId: event.id,
      sourceService: event.source,
      reason: p.reason ?? "",
      channel: p.channel ?? "",
      sessionId: p.sessionId ?? "",
      stepId: p.stepId ?? "",
      attemptKey: p.attemptKey ?? "",
      inputMode: p.inputMode ?? "",
      schema: p.schema ?? "",
      flaggedPaths: p.flaggedPaths ?? [],
      policyVersion: p.policyVersion ?? "",
      ...(p.safetyCategory ? { safetyCategory: p.safetyCategory } : {}),
      ...(p.lexiconEntryId ? { lexiconEntryId: p.lexiconEntryId } : {}),
    },
  });
}
