/**
 * Escalations that reach the web safety owner from OUTSIDE the in-lesson
 * chat, recorded through the SAME owner it uses (crisis review +
 * SAFETY_CRISIS_DETECTED → the durable safety notifier). Two ways in:
 *
 * 1. `recordServiceSafetyRoute` — safety-routed replies from the service-side
 *    learner chats (tutor-svc homework helper / tutor chat) screened by the
 *    web BFF on their way through. The learner is answered with the
 *    deterministic safe line whatever happens here; the adult case is made
 *    durable and de-duplicated (BE-02, below), and a hand-off nothing durable
 *    holds pages an operator, never surfacing as a learner error.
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
import { createHash } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import type { Actor } from "../../core/rbac";
import type { Db } from "../../db/client";
import { auditEvents } from "../../db/schema";
import { logEvent, recordSafetyEscalationHandoff } from "../../core/observability";
import { getActiveTransport, mirrorCommittedEvents, publish, runWithDeferredOutbox } from "../../events/bus";
import { encodeEvent, requiredTransportContract, subjectFor, transportMeetsContract } from "../../events/transport";
import { EVENTS, type AivoEvent } from "../../events/types";
import { openCrisisReview, recordCrisisEscalation } from "./crisis-review";

/* ---------------------------------------------------------------------------
 * BE-02 — the durable, de-duplicated adult escalation for a safety-routed
 * service chat turn (see the header, 1).
 *
 * The learner's reply never waits on the outcome or changes with it: the BFF
 * serves the deterministic safe line regardless. What this guarantees is that
 * the responsible adults' case is recorded exactly once:
 *
 *   1. ONE transaction opens the crisis review, publishes
 *      SAFETY_CRISIS_DETECTED (the notifier's durable input) and writes the
 *      `crisis_escalation` audit line carrying the turn's escalation key. A
 *      failed attempt leaves nothing behind, so a retry can neither leave a
 *      half-open case nor open a second one. A transaction-scoped advisory
 *      lock on the key, plus a look-up of an audit line already carrying it,
 *      turns a duplicate delivery of the same turn (a client retry, a second
 *      replica) into a no-op.
 *   2. The write is retried with a short backoff (ESCALATION_ATTEMPTS).
 *   3. If the web database still refuses, the escalation is handed to the
 *      DURABLE event spine (JetStream, acked) as a text-free
 *      SAFETY_CRISIS_DETECTED frame from `web-bff` whose id derives from the
 *      escalation key. The notifier opens the case once it reaches the
 *      database (the spine bridge below), de-duplicating on the same key.
 *   4. If neither is durable, an operator alert is raised: a structured
 *      `safety_escalation_handoff_failed` error line with `alert: "page"`
 *      and the `safetyEscalationHandoff` metric on /api/health. Neither ever
 *      carries the learner's words or identifiers.
 * ------------------------------------------------------------------------- */

/** The audit/payload field that carries a turn's escalation key (the de-duplication marker for both paths). */
export const ESCALATION_KEY_FIELD = "escalationKey";
/** The spine source for a BFF escalation handed over while the web database was unavailable. */
export const WEB_BFF_SAFETY_SOURCE = "web-bff";
/** The policy version stamped on BFF spine frames (the redaction contract: no learner text on the wire). */
export const BFF_SAFETY_POLICY_VERSION = "bff-safety-route@v1";

const ESCALATION_ATTEMPTS = 3;
const ESCALATION_BACKOFF_MS = 100;
/** A duplicate delivery of the same message in the same session inside this window is one case. */
export const ESCALATION_DEDUPE_WINDOW_MS = 10 * 60 * 1000;

export type ServiceSafetyRouteOutcome = "recorded" | "duplicate" | "handed_to_spine" | "not_recorded";

const sha256 = (v: string) => createHash("sha256").update(v).digest("hex");

/**
 * The turn's escalation key. A caller-supplied idempotency key (the client's
 * `idempotency-key` header) names the turn when present; otherwise the turn is
 * the session, the message and the dedupe window it arrived in. Only the
 * SHA-256 of the composite is stored, never the message or its own digest.
 */
export function escalationKeyFor(input: {
  tenantId: string;
  learnerId: string;
  channel: string;
  sessionRef?: string | null;
  idempotencyKey?: string | null;
  message: string;
  now?: number;
}): string {
  const idem = typeof input.idempotencyKey === "string" && /^[A-Za-z0-9._:-]{8,128}$/.test(input.idempotencyKey) ? input.idempotencyKey : null;
  const turn = idem
    ? `idem:${idem}`
    : `msg:${input.sessionRef ?? ""}:${sha256(input.message.trim().toLowerCase())}:${Math.floor((input.now ?? Date.now()) / ESCALATION_DEDUPE_WINDOW_MS)}`;
  return `sbe1:${sha256(["v1", input.tenantId, input.learnerId, input.channel, turn].join("|"))}`;
}

/** A stable UUID-shaped event id for the spine frame of one escalation key. */
export function spineEventIdFor(escalationKey: string): string {
  const h = sha256(`spine:${escalationKey}`);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/** A content-free description of an error for logs: its class and SQL state, never its message (which can echo bound values). */
function errShape(err: unknown): { errName: string; errCode?: string } {
  const e = err as { name?: unknown; code?: unknown; cause?: { code?: unknown } } | null;
  const code = typeof e?.code === "string" ? e.code : typeof e?.cause?.code === "string" ? e.cause.code : undefined;
  return { errName: typeof e?.name === "string" ? e.name : typeof err, ...(code ? { errCode: code } : {}) };
}

/** Serialise every writer of one escalation key (both paths take it inside their own transaction). */
export async function lockEscalationKey(db: Db, escalationKey: string): Promise<void> {
  await db.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${`aivo:safety-escalation:${escalationKey}`}, 0))`);
}

/** True when a `crisis_escalation` audit line for this learner already carries the key. */
export async function escalationAlreadyRecorded(db: Db, tenantId: string, learnerId: string, escalationKey: string): Promise<boolean> {
  const [row] = await db
    .select({ id: auditEvents.id })
    .from(auditEvents)
    .where(
      and(
        eq(auditEvents.tenantId, tenantId),
        eq(auditEvents.action, "crisis_escalation"),
        eq(auditEvents.subjectId, learnerId),
        sql`${auditEvents.details}->>${ESCALATION_KEY_FIELD} = ${escalationKey}`,
      ),
    )
    .limit(1);
  return Boolean(row);
}

/** Test seams: the database handle, the spine hand-off, the backoff sleep and the clock. */
export interface ServiceSafetyRouteDeps {
  getDb?: () => Promise<Db>;
  spineHandoff?: (event: AivoEvent) => Promise<boolean>;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

/** One atomic attempt: review + SAFETY_CRISIS_DETECTED + audit (with the key) commit together, or nothing does. */
async function recordEscalationOnce(
  db: Db,
  args: { actor: Actor; learnerId: string; message: string; channel: string; escalationKey: string },
): Promise<"recorded" | "duplicate"> {
  // Loaded on demand: the notifier imports this module and must not drag the guardrail graph in.
  const { redactPii } = await import("../../brain/guardrails");
  const { result, committed } = await runWithDeferredOutbox(() =>
    db.transaction(async (tx) => {
      const txDb = tx as unknown as Db;
      await lockEscalationKey(txDb, args.escalationKey);
      if (await escalationAlreadyRecorded(txDb, args.actor.tenantId, args.learnerId, args.escalationKey)) return "duplicate" as const;
      const { reviewId } = await openCrisisReview(txDb, {
        tenantId: args.actor.tenantId,
        learnerId: args.learnerId,
        reason: "Safety language in learner chat — deterministic safe line served",
        excerptRedacted: redactPii(args.message).slice(0, 120),
      });
      // reviewId travels with the event so the notifier stamps it on every delivery intent.
      await publish(txDb, {
        type: EVENTS.SAFETY_CRISIS_DETECTED,
        tenantId: args.actor.tenantId,
        subjectId: args.learnerId,
        source: "guardrails",
        payload: { reason: "chat_safety_route", reviewId, channel: args.channel, [ESCALATION_KEY_FIELD]: args.escalationKey },
      });
      await recordCrisisEscalation(txDb, {
        tenantId: args.actor.tenantId,
        learnerId: args.learnerId,
        actorId: args.actor.id,
        actorRole: args.actor.role,
        resource: "chat/safety-route",
        note: "Deterministic safe line served; crisis review opened, adult notification enqueued",
        details: { reviewId, channel: args.channel, [ESCALATION_KEY_FIELD]: args.escalationKey },
      });
      return "recorded" as const;
    }),
  );
  // Committed: mirror the deferred outbox rows (a broker outage leaves them pending for the drain).
  if (committed.length > 0) await mirrorCommittedEvents(db, committed);
  return result;
}

/** The text-free spine frame for an escalation the web database could not take. */
export function bffSpineFrame(args: { tenantId: string; learnerId: string; channel: string; escalationKey: string; at: Date }): AivoEvent {
  return {
    id: spineEventIdFor(args.escalationKey),
    type: EVENTS.SAFETY_CRISIS_DETECTED,
    tenantId: args.tenantId,
    subjectId: args.learnerId,
    source: WEB_BFF_SAFETY_SOURCE,
    payload: {
      reason: "chat_safety_route",
      kind: "crisis",
      channel: args.channel,
      flaggedPaths: ["message"],
      policyVersion: BFF_SAFETY_POLICY_VERSION,
      [ESCALATION_KEY_FIELD]: args.escalationKey,
    },
    occurredAt: args.at,
  };
}

/** Hand a frame to the durable spine. True only for an ACKED publish under the JetStream contract. */
async function defaultSpineHandoff(event: AivoEvent): Promise<boolean> {
  const t = getActiveTransport();
  if (!t || requiredTransportContract() !== "jetstream" || !transportMeetsContract()) return false;
  await t.publish(subjectFor(event.type), encodeEvent(event));
  return true;
}

export async function recordServiceSafetyRoute(
  args: {
    actor: Actor;
    learnerId: string | null;
    message: string;
    channel: "homework_helper" | "tutor_chat";
    /** The proxied session segment the message was posted to (part of the turn identity). */
    sessionRef?: string | null;
    /** A client-supplied idempotency key for the turn, when present. */
    idempotencyKey?: string | null;
  },
  deps: ServiceSafetyRouteDeps = {},
): Promise<ServiceSafetyRouteOutcome> {
  // A learner acting on themselves is the learner; an adult's own id is not.
  const learnerId = args.learnerId ?? (args.actor.role === "learner" ? args.actor.id : null);
  if (!learnerId) {
    logEvent({ level: "error", msg: "safety_escalation_handoff_failed", alert: "page", reason: "unresolved_learner", channel: args.channel });
    recordSafetyEscalationHandoff("unresolved_learner");
    return "not_recorded";
  }
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const now = deps.now ?? Date.now;
  const escalationKey = escalationKeyFor({
    tenantId: args.actor.tenantId,
    learnerId,
    channel: args.channel,
    sessionRef: args.sessionRef,
    idempotencyKey: args.idempotencyKey,
    message: args.message,
    now: now(),
  });
  // A short prefix of the key's digest is the only correlation an operator sees.
  const ref = escalationKey.slice(5, 17);

  for (let attempt = 1; attempt <= ESCALATION_ATTEMPTS; attempt++) {
    try {
      // Loaded on demand: the notifier imports this module for the spine bridge.
      const db = deps.getDb ? await deps.getDb() : await (await import("../../db/client")).getDb();
      const outcome = await recordEscalationOnce(db, { actor: args.actor, learnerId, message: args.message, channel: args.channel, escalationKey });
      if (attempt > 1 || outcome === "duplicate") {
        logEvent({ level: "warn", msg: "safety_escalation_recorded", outcome, attempt, channel: args.channel, ref });
      }
      recordSafetyEscalationHandoff(outcome);
      return outcome;
    } catch (err) {
      logEvent({ level: "error", msg: "safety_escalation_attempt_failed", attempt, channel: args.channel, ref, ...errShape(err) });
      if (attempt < ESCALATION_ATTEMPTS) await sleep(ESCALATION_BACKOFF_MS * 2 ** (attempt - 1));
    }
  }

  // The web database refused every attempt: hand the case to the durable spine.
  try {
    const frame = bffSpineFrame({ tenantId: args.actor.tenantId, learnerId, channel: args.channel, escalationKey, at: new Date(now()) });
    if (await (deps.spineHandoff ?? defaultSpineHandoff)(frame)) {
      logEvent({ level: "error", msg: "safety_escalation_handed_to_spine", channel: args.channel, ref });
      recordSafetyEscalationHandoff("handed_to_spine");
      return "handed_to_spine";
    }
  } catch (err) {
    logEvent({ level: "error", msg: "safety_escalation_spine_handoff_failed", channel: args.channel, ref, ...errShape(err) });
  }

  // Nothing durable holds the case. Page an operator; the learner already has the safe line.
  logEvent({ level: "error", msg: "safety_escalation_handoff_failed", alert: "page", reason: "no_durable_store", channel: args.channel, ref });
  recordSafetyEscalationHandoff("not_recorded");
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
export const SERVICE_SAFETY_SOURCES: ReadonlySet<string> = new Set(["learning-svc", WEB_BFF_SAFETY_SOURCE]);

/** The only payload fields the bridge ever copies into a web row — ids, paths and versions. */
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
  /** BE-02: the turn's escalation key (a SHA-256 composite), the de-duplication marker. */
  escalationKey?: string;
}

const str = (v: unknown): string | undefined => (typeof v === "string" && v.length > 0 ? v : undefined);

/** The allow-listed, type-checked view of a service frame's payload. */
export function serviceSafetyPayloadOf(event: AivoEvent): ServiceSafetyPayload {
  const p = (event.payload ?? {}) as Record<string, unknown>;
  const flaggedPaths = Array.isArray(p.flaggedPaths) ? p.flaggedPaths.filter((x): x is string => typeof x === "string") : undefined;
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
    ...(str(p[ESCALATION_KEY_FIELD]) ? { escalationKey: str(p[ESCALATION_KEY_FIELD]) } : {}),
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
      ...(p.escalationKey ? { [ESCALATION_KEY_FIELD]: p.escalationKey } : {}),
    },
  });
}

/**
 * BE-02: for a bridged frame that carries an escalation key, take the key's
 * lock on the notifier's claim transaction and report whether the case is
 * already recorded (the web database took it after all, or an earlier frame
 * did). The notifier then opens nothing and enqueues nothing.
 */
export async function serviceSafetyEventAlreadyRecorded(db: Db, event: AivoEvent): Promise<boolean> {
  const key = serviceSafetyPayloadOf(event).escalationKey;
  if (!key) return false;
  await lockEscalationKey(db, key);
  return escalationAlreadyRecorded(db, event.tenantId, event.subjectId, key);
}
