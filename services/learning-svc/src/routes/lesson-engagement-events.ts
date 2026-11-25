/**
 * P3 (D03 handoff) — `lesson-engagement-events.v1`:
 * `POST /api/learning/lesson-shell/:sessionId/engagement-events`.
 *
 * A batched write of MINIMIZED lifecycle facts (foreground/visibility/pause
 * boundaries and interaction markers) for one lesson-shell session run. The
 * client never sends durations, active minutes, affect, response content or
 * answers — an event carrying any unknown field is rejected per-event, and
 * any server-derived active time must come from event pairs under a
 * server-owned idle cap, never from a client figure.
 *
 * Storage follows the D02 contract decisions: engagement lifecycle rows are
 * APPENDED to the existing lesson-shell event system (`lesson_shell_events`,
 * eventType prefixed `engagement.`), never a second ledger. Per-event
 * idempotency rides the table's (session, client_event_id) unique index with
 * the run-scoped id `engagement:<runId>:<clientEventId>`; batch idempotency
 * (`Idempotency-Key: <batchId>`) stores the result list on a batch row, so a
 * replay returns the SAME results and a reused key with a different body is
 * a typed 409.
 *
 * Denials are typed: 401 unauthenticated; 403 for service/operator
 * principals (a learner-scope write, not an operator surface); 404 unknown
 * session/learner; 409 `not_a_lesson_shell_session` / `session_closed` /
 * `idempotency_conflict`; 422 for a malformed batch envelope. Individual
 * invalid events are per-event `rejected` results — they never fail the
 * batch.
 */
import { createHash } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import { lessonSessions, lessonShellEvents } from "@aivo/db";
import { emitLessonAudit } from "../lib/audit.js";
import { extractAuth, requireLearnerAccess } from "../lib/tenant.js";
import { holdUntilDiscoveryReleased } from "../services/discovery-release.js";
import { shellOf } from "./lesson-shell.js";

export const ENGAGEMENT_EVENTS_CONTRACT = "lesson-engagement-events.v1" as const;
export const ENGAGEMENT_EVENT_PREFIX = "engagement." as const;

const EVENT_TYPES = new Set([
  "app_backgrounded",
  "app_foregrounded",
  "visibility_hidden",
  "visibility_visible",
  "meaningful_interaction",
  "response_opportunity_presented",
  "engagement_paused",
  "engagement_resumed",
]);
const PAUSE_RESUME = new Set(["engagement_paused", "engagement_resumed"]);
const REASONS = new Set(["background", "hidden", "idle", "break", "exit"]);
const INTERACTIONS = new Set(["answer_submitted", "support_used", "stage_input", "navigation"]);
const EVENT_FIELDS = new Set([
  "clientEventId",
  "seq",
  "type",
  "occurredAt",
  "stepId",
  "planVersion",
  "contentVersion",
  "reason",
  "interaction",
]);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_EVENTS = 50;
const LOOSE = { type: "object", additionalProperties: true } as const;

type EventResult = { clientEventId: string; status: "recorded" | "duplicate" | "rejected"; code?: string };

interface ValidEvent {
  clientEventId: string;
  seq: number;
  type: string;
  occurredAt: string;
  stepId: string | null;
  planVersion: string | null;
  contentVersion: string | null;
  reason: string | null;
  interaction: string | null;
}

function optionalBounded(value: unknown, max: number): { ok: boolean; value: string | null } {
  if (value === undefined || value === null) return { ok: true, value: null };
  if (typeof value !== "string" || value.length === 0 || value.length > max) return { ok: false, value: null };
  return { ok: true, value };
}

/** Per-event validation: a bad event is a `rejected` RESULT, never a 4xx. */
function validateEvent(raw: unknown): { event?: ValidEvent; result: EventResult } {
  const ev = (raw ?? {}) as Record<string, unknown>;
  const clientEventId =
    typeof ev.clientEventId === "string" && ev.clientEventId.length > 0 && ev.clientEventId.length <= 200
      ? ev.clientEventId
      : null;
  const rejected = (code: string): { result: EventResult } => ({
    result: { clientEventId: clientEventId ?? "", status: "rejected", code },
  });
  if (!clientEventId) return rejected("invalid_client_event_id");
  // Fail closed on anything beyond the minimized vocabulary: durations,
  // active minutes, affect, answers or any other payload never lands here.
  for (const key of Object.keys(ev)) {
    if (!EVENT_FIELDS.has(key)) return rejected("unknown_field");
  }
  if (typeof ev.seq !== "number" || !Number.isInteger(ev.seq) || ev.seq < 0) return rejected("invalid_seq");
  if (typeof ev.type !== "string" || !EVENT_TYPES.has(ev.type)) return rejected("invalid_type");
  if (typeof ev.occurredAt !== "string" || !Number.isFinite(Date.parse(ev.occurredAt))) {
    return rejected("invalid_occurred_at");
  }
  if (ev.reason !== undefined && ev.reason !== null) {
    if (!PAUSE_RESUME.has(ev.type)) return rejected("reason_not_allowed");
    if (typeof ev.reason !== "string" || !REASONS.has(ev.reason)) return rejected("invalid_reason");
  }
  if (ev.interaction !== undefined && ev.interaction !== null) {
    if (ev.type !== "meaningful_interaction") return rejected("interaction_not_allowed");
    if (typeof ev.interaction !== "string" || !INTERACTIONS.has(ev.interaction)) {
      return rejected("invalid_interaction");
    }
  }
  const stepId = optionalBounded(ev.stepId, 200);
  const planVersion = optionalBounded(ev.planVersion, 200);
  const contentVersion = optionalBounded(ev.contentVersion, 200);
  if (!stepId.ok || !planVersion.ok || !contentVersion.ok) return rejected("invalid_scope_field");
  return {
    event: {
      clientEventId,
      seq: ev.seq,
      type: ev.type,
      occurredAt: new Date(Date.parse(ev.occurredAt as string)).toISOString(),
      stepId: stepId.value,
      planVersion: planVersion.value,
      contentVersion: contentVersion.value,
      reason: (ev.reason as string | undefined) ?? null,
      interaction: (ev.interaction as string | undefined) ?? null,
    },
    result: { clientEventId, status: "recorded" },
  };
}

export function registerLessonEngagementEventRoutes(app: FastifyInstance, db: any): void {
  app.post(
    "/api/learning/lesson-shell/:sessionId/engagement-events",
    {
      schema: {
        tags: ["LessonShell"],
        operationId: "recordLessonEngagementEvents",
        summary:
          "Record a batch of minimized engagement lifecycle events for a lesson-shell session (lesson-engagement-events.v1)",
        body: LOOSE,
        response: { 200: LOOSE, 401: LOOSE, 403: LOOSE, 404: LOOSE, 409: LOOSE, 422: LOOSE },
      },
    },
    async (request, reply) => {
      const { sessionId } = request.params as { sessionId: string };
      const body = (request.body ?? {}) as Record<string, unknown>;

      // ── Batch envelope (422: the whole request is unprocessable). ────────
      if (body.contractVersion !== ENGAGEMENT_EVENTS_CONTRACT) {
        return reply.code(422).send({
          error: `contractVersion must be "${ENGAGEMENT_EVENTS_CONTRACT}"`,
          code: "unsupported_contract_version",
        });
      }
      if (typeof body.runId !== "string" || !UUID_RE.test(body.runId)) {
        return reply.code(422).send({ error: "runId must be the persisted run UUID", code: "invalid_run_id" });
      }
      const runId = body.runId;
      if (!Array.isArray(body.events) || body.events.length === 0 || body.events.length > MAX_EVENTS) {
        return reply.code(422).send({
          error: `events must be a non-empty array of at most ${MAX_EVENTS}`,
          code: "invalid_events",
        });
      }
      const keyHeader = request.headers["idempotency-key"];
      const batchKey =
        typeof keyHeader === "string" && keyHeader.trim().length > 0 && keyHeader.trim().length <= 200
          ? keyHeader.trim()
          : null;
      if (!batchKey) {
        return reply.code(422).send({ error: "Idempotency-Key header is required", code: "missing_idempotency_key" });
      }

      // ── Session + caller scope. ──────────────────────────────────────────
      const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
      if (!row) return reply.code(404).send({ error: "Session not found", code: "session_not_found" });
      // An impersonation token would resolve as "self" through the
      // relationship check (sub = the subject learner), so its markers are
      // refused EXPLICITLY and FIRST — a support operator reading as a
      // guardian/learner must never author lifecycle facts, whatever
      // relationship the resolver would find.
      const claims = (request as { auth?: Record<string, unknown> }).auth ?? (await extractAuth(request));
      if (
        claims &&
        ((claims as { imp?: unknown }).imp === true ||
          typeof (claims as { impersonatedBy?: unknown }).impersonatedBy === "string")
      ) {
        return reply
          .code(403)
          .send({ error: "impersonation sessions cannot record engagement events", code: "operator_write_refused" });
      }
      const access = await requireLearnerAccess(request, reply, db, row.learnerId, "write");
      if (!access) return;
      // Discovery release: no lesson engagement recorded before discovery is complete.
      if (await holdUntilDiscoveryReleased(db, reply, access.tenantId, row.learnerId)) return;
      // A learner-scope lifecycle write: service and operator principals are
      // refused outright (requireLearnerAccess already keeps writes to the
      // learner's own circle; "service" is the one write-capable principal
      // left to exclude here).
      if (access.relationship === "service") {
        return reply.code(403).send({ error: "engagement events are a learner-scope write", code: "operator_write_refused" });
      }
      const shell = shellOf(row);
      if (!shell) return reply.code(409).send({ error: "not_a_lesson_shell_session", code: "not_a_lesson_shell_session" });

      // ── Batch replay (same key + same body → the SAME results). ─────────
      const bodyHash = createHash("sha256").update(JSON.stringify(body)).digest("hex");
      const batchClientEventId = `engagement-batch:${batchKey}`;
      const readBatch = async () => {
        const [batch] = await db
          .select()
          .from(lessonShellEvents)
          .where(
            and(
              eq(lessonShellEvents.lessonSessionId, sessionId),
              eq(lessonShellEvents.clientEventId, batchClientEventId),
            ),
          )
          .limit(1);
        return batch as { payload?: { bodyHash?: string; results?: EventResult[] } } | undefined;
      };
      const replayOrConflict = (batch: NonNullable<Awaited<ReturnType<typeof readBatch>>>) => {
        if (batch.payload?.bodyHash === bodyHash && Array.isArray(batch.payload?.results)) {
          return reply.send({ contractVersion: ENGAGEMENT_EVENTS_CONTRACT, results: batch.payload.results });
        }
        return reply.code(409).send({
          error: "this Idempotency-Key was already used with a different body",
          code: "idempotency_conflict",
        });
      };
      // A batch first accepted while the session was open must stay
      // replayable after close (a lost response is not a new write), so the
      // replay lookup runs BEFORE the closed check; only a NEW key against a
      // closed session is refused.
      const existingBatch = await readBatch();
      if (existingBatch) return replayOrConflict(existingBatch);
      if (row.status === "COMPLETED" || row.status === "ABANDONED") {
        return reply.code(409).send({ error: "this session is closed", code: "session_closed" });
      }

      // ── Per-event validation (rejected results, never a batch failure).
      // `slots` keeps request order: a rejected event fills its slot now, a
      // valid one leaves a null the persist step fills with its outcome. ────
      const slots: Array<EventResult | null> = [];
      const toPersist: Array<{ event: ValidEvent; index: number }> = [];
      const seenInBatch = new Set<string>();
      for (const raw of body.events as unknown[]) {
        const { event, result } = validateEvent(raw);
        if (!event) {
          slots.push(result);
          continue;
        }
        if (seenInBatch.has(event.clientEventId)) {
          slots.push({ clientEventId: event.clientEventId, status: "rejected", code: "duplicate_in_batch" });
          continue;
        }
        seenInBatch.add(event.clientEventId);
        slots.push(null);
        toPersist.push({ event, index: slots.length - 1 });
      }

      // ── Persist: events + the batch row in ONE transaction. ─────────────
      const persist = async (tx: any): Promise<EventResult[]> => {
        for (const { event, index } of toPersist) {
          const [inserted] = await tx
            .insert(lessonShellEvents)
            .values({
              lessonSessionId: sessionId,
              tenantId: access.tenantId,
              learnerId: row.learnerId,
              tutorSlug: shell.tutorSlug,
              eventType: `${ENGAGEMENT_EVENT_PREFIX}${event.type}`,
              stepId: event.stepId,
              clientEventId: `engagement:${runId}:${event.clientEventId}`,
              payload: {
                runId,
                seq: event.seq,
                occurredAt: event.occurredAt,
                ...(event.reason ? { reason: event.reason } : {}),
                ...(event.interaction ? { interaction: event.interaction } : {}),
                ...(event.planVersion ? { planVersion: event.planVersion } : {}),
                ...(event.contentVersion ? { contentVersion: event.contentVersion } : {}),
              },
            })
            .onConflictDoNothing()
            .returning({ id: lessonShellEvents.id });
          slots[index] = { clientEventId: event.clientEventId, status: inserted ? "recorded" : "duplicate" };
        }
        const ordered = slots as EventResult[];
        await tx.insert(lessonShellEvents).values({
          lessonSessionId: sessionId,
          tenantId: access.tenantId,
          learnerId: row.learnerId,
          tutorSlug: shell.tutorSlug,
          eventType: "engagement.batch_recorded",
          stepId: null,
          clientEventId: batchClientEventId,
          payload: { bodyHash, runId, results: ordered, eventCount: toPersist.length },
        });
        return ordered;
      };

      try {
        const ordered: EventResult[] =
          typeof db.transaction === "function" ? await db.transaction(persist) : await persist(db);
        // Hash-chained audit row: who recorded a lifecycle batch for which
        // learner/session — attribution and counts only, never event content.
        await emitLessonAudit({
          db,
          request,
          eventType: "LESSON_ENGAGEMENT_EVENTS_RECORDED",
          tenantId: access.tenantId,
          learnerId: row.learnerId,
          sessionId,
          details: {
            runId,
            batchKey,
            recorded: ordered.filter((r) => r.status === "recorded").length,
            duplicate: ordered.filter((r) => r.status === "duplicate").length,
            rejected: ordered.filter((r) => r.status === "rejected").length,
          },
        });
        return reply.send({ contractVersion: ENGAGEMENT_EVENTS_CONTRACT, results: ordered });
      } catch (err: any) {
        if (err?.code === "23505" || err?.cause?.code === "23505") {
          // Concurrent duplicate batch: the winner's stored results stand.
          const batch = await readBatch();
          if (batch) return replayOrConflict(batch);
        }
        throw err;
      }
    },
  );
}
