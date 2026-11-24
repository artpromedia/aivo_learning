/**
 * POST /api/homework/assignments/:assignmentId/items/:itemIndex/events —
 * record one REAL per-item homework event ({ learnerId, event, hintStep? }).
 *
 * The SERVER owns the transition: the stored row's state (default "not_seen"
 * for a row that has never existed) is advanced through the shared
 * @aivo/lesson-shell `nextItemState` reducer — the API accepts events, never
 * states, so a client can never write an arbitrary state (W3 invariant 2:
 * item states describe what actually happened). `hintStep`, when the event
 * carries one (a ladder step was really shown), is stored as
 * max(stored, given) — the recorded ladder height never lowers.
 *
 * B07 acknowledgement contract: a client may send `clientEventId` (8–100
 * chars of [A-Za-z0-9._:-], unique per learner). The event is applied under a
 * row lock, the item row's `revision` increments, and the id is recorded, so:
 *   - a retry of the same id returns the recorded result with
 *     `ack.replayed: true` and is NOT applied again (`reopened` is not
 *     idempotent; a double apply used to change the state);
 *   - an id reused for a different item or event is 409 EVENT_ID_REUSED;
 *   - concurrent events on one item serialize instead of losing an update.
 * Response: { item: HomeworkItemProgress (with revision), ack: HomeworkItemEventAck }.
 * Without `clientEventId` the event is still applied once per request, but a
 * retry cannot be recognised (`ack.eventId: null`).
 *
 * C1: "done" is a self-report, never a try. The row returned carries
 * `checks`, the number of `checked` events recorded for the item in the event
 * ledger, and `reopened` returns a done row to "tried" only when that count
 * is above zero (otherwise "seen"). A `checked` event sent without a
 * `clientEventId` is ledgered under a server-generated id so it is counted
 * too; it still cannot be recognised on a retry.
 *
 * Scope: writes are learner-self ONLY — the learner works their own
 * homework. A cross-learner write 404s (F-15: existence stays hidden, as in
 * /api/learner/lesson-runs/:learnerId); a non-learner actor (adults hold
 * learn:participate too) gets an honest 403 rather than recording progress
 * the learner didn't earn.
 */
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { NextResponse } from "next/server";
import { authorize, fail, guard, ok } from "@/server/core/http";
import { appendAudit } from "@/server/core/audit";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { and, eq, sql } from "drizzle-orm";
import { webHomeworkItemEvents, webHomeworkItemProgress } from "@/server/db/schema";
import {
  HOMEWORK_HINT_STEPS,
  isHomeworkItemState,
  nextItemState,
  type HomeworkItemEvent,
  type HomeworkItemEventAck,
  type HomeworkItemProgress,
  type HomeworkItemState,
} from "@aivo/lesson-shell/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The event vocabulary — checked against the shared contract at compile time. */
const EVENT_TYPES = [
  "opened",
  "checked",
  "help_opened",
  "marked_done",
  "saved_for_later",
  "reopened",
] as const satisfies readonly HomeworkItemEvent["type"][];

const Body = z.object({
  learnerId: z.string().min(1),
  // .strict(): an event is ONLY its type — a body smuggling `state` (or any
  // other field) alongside it is rejected, not silently ignored.
  event: z.object({ type: z.enum(EVENT_TYPES) }).strict(),
  /** Highest ladder step really shown with this event (1–7); optional. */
  hintStep: z.number().int().min(0).max(HOMEWORK_HINT_STEPS).optional(),
  /** B07: client-generated event id; makes retries safe (see header). */
  clientEventId: z.string().min(8).max(100).regex(/^[A-Za-z0-9._:-]+$/).optional(),
});

/** Raised inside the transaction when a concurrent request recorded the same event id first. */
class EventIdRace extends Error {}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ assignmentId: string; itemIndex: string }> },
) {
  return guard(async () => {
    const auth = await authorize("learn:participate");
    if (auth instanceof NextResponse) return auth;
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const body = parsed.data;

    // Learner-self only: nobody records homework progress FOR a learner.
    if (auth.actor.role !== "learner") {
      return fail("FORBIDDEN", "Homework item progress is recorded by the learner", 403);
    }
    // F-15: a cross-learner write 404s — existence stays hidden.
    if (auth.actor.id !== body.learnerId) return fail("NOT_FOUND", "Learner not found", 404);

    const { assignmentId, itemIndex: rawItemIndex } = await params;
    const itemIndex = Number(rawItemIndex);
    if (!Number.isInteger(itemIndex) || itemIndex < 0) {
      return fail("VALIDATION", "itemIndex must be a non-negative integer", 400);
    }

    const db = await getDb();
    const tenantId = auth.actor.tenantId;
    const keyWhere = and(
      eq(webHomeworkItemProgress.tenantId, tenantId),
      eq(webHomeworkItemProgress.learnerId, body.learnerId),
      eq(webHomeworkItemProgress.assignmentId, assignmentId),
      eq(webHomeworkItemProgress.itemIndex, itemIndex),
    );
    const clientEventId = body.clientEventId ?? null;

    const toItem = (row: typeof webHomeworkItemProgress.$inferSelect, checks: number): HomeworkItemProgress => ({
      itemIndex: row.itemIndex,
      state: isHomeworkItemState(row.state) ? row.state : "not_seen",
      hintStep: row.hintStep,
      updatedAt: row.updatedAt.toISOString(),
      revision: row.revision,
      checks,
    });

    /** C1: `checked` events on record for this item in the event ledger. */
    const recordedChecks = async (handle: Pick<typeof db, "select">): Promise<number> => {
      const [counted] = await handle
        .select({ n: sql<number>`count(*)::int` })
        .from(webHomeworkItemEvents)
        .where(
          and(
            eq(webHomeworkItemEvents.tenantId, tenantId),
            eq(webHomeworkItemEvents.learnerId, body.learnerId),
            eq(webHomeworkItemEvents.assignmentId, assignmentId),
            eq(webHomeworkItemEvents.itemIndex, itemIndex),
            eq(webHomeworkItemEvents.eventType, "checked"),
          ),
        );
      return Number(counted?.n ?? 0);
    };

    /** Answer a retried id from the ledger, never by applying it again. */
    const replay = async (): Promise<NextResponse | null> => {
      if (!clientEventId) return null;
      const [prior] = await db
        .select()
        .from(webHomeworkItemEvents)
        .where(
          and(
            eq(webHomeworkItemEvents.tenantId, tenantId),
            eq(webHomeworkItemEvents.learnerId, body.learnerId),
            eq(webHomeworkItemEvents.clientEventId, clientEventId),
          ),
        );
      if (!prior) return null;
      if (prior.assignmentId !== assignmentId || prior.itemIndex !== itemIndex || prior.eventType !== body.event.type) {
        return fail("EVENT_ID_REUSED", "This event id was already used for a different homework event", 409);
      }
      const [current] = await db.select().from(webHomeworkItemProgress).where(keyWhere);
      if (!current) return null;
      const ack: HomeworkItemEventAck = {
        eventId: clientEventId,
        revision: prior.resultingRevision,
        state: (isHomeworkItemState(prior.resultingState) ? prior.resultingState : "not_seen") as HomeworkItemState,
        replayed: true,
      };
      return ok({ item: toItem(current, await recordedChecks(db)), ack });
    };

    const replayed = await replay();
    if (replayed) return replayed;

    let applied: { row: typeof webHomeworkItemProgress.$inferSelect; state: HomeworkItemState; hintStep: number; checks: number };
    try {
      applied = await db.transaction(async (tx) => {
        // Materialize-then-lock: the row is created only by this real event.
        await tx
          .insert(webHomeworkItemProgress)
          .values({ tenantId, learnerId: body.learnerId, assignmentId, itemIndex, state: "not_seen", hintStep: 0, revision: 0 })
          .onConflictDoNothing();
        const [stored] = await tx.select().from(webHomeworkItemProgress).where(keyWhere).for("update");

        // Server-authoritative transition over the locked row.
        const current = isHomeworkItemState(stored.state) ? stored.state : "not_seen";
        // C1: whether a check is on record decides where "reopened" lands.
        const priorChecks = await recordedChecks(tx);
        const state = nextItemState(current, body.event, { hasCheck: priorChecks > 0 || current === "tried" });
        // Monotonic ladder height: a lower (or absent) report never lowers it.
        const hintStep = Math.max(stored.hintStep ?? 0, body.hintStep ?? 0);
        const revision = stored.revision + 1;

        if (clientEventId) {
          const [recorded] = await tx
            .insert(webHomeworkItemEvents)
            .values({
              tenantId,
              learnerId: body.learnerId,
              assignmentId,
              itemIndex,
              clientEventId,
              eventType: body.event.type,
              hintStep: body.hintStep ?? null,
              resultingState: state,
              resultingRevision: revision,
            })
            .onConflictDoNothing()
            .returning({ id: webHomeworkItemEvents.id });
          // Another request recorded this id first: roll back, answer as a replay.
          if (!recorded) throw new EventIdRace();
        } else if (body.event.type === "checked") {
          // C1: keep the check on record even when the client sent no id.
          await tx.insert(webHomeworkItemEvents).values({
            tenantId,
            learnerId: body.learnerId,
            assignmentId,
            itemIndex,
            clientEventId: `server:${randomUUID()}`,
            eventType: body.event.type,
            hintStep: body.hintStep ?? null,
            resultingState: state,
            resultingRevision: revision,
          });
        }

        const [row] = await tx
          .update(webHomeworkItemProgress)
          .set({ state, hintStep, revision, updatedAt: new Date() })
          .where(eq(webHomeworkItemProgress.id, stored.id))
          .returning();
        const checks = priorChecks + (body.event.type === "checked" ? 1 : 0);
        return { row, state, hintStep, checks };
      });
    } catch (err) {
      if (err instanceof EventIdRace) {
        const raced = await replay();
        if (raced) return raced;
      }
      throw err;
    }

    // FERPA: every child-record mutation is audited (same convention as the
    // homework mastery write-back). The event type and resulting state are
    // the facts; hintStep records how much help was really shown.
    await appendAudit(db, {
      tenantId,
      actorId: auth.actor.id,
      actorRole: auth.actor.role,
      action: "homework_item_event",
      resource: `homework/assignment/${assignmentId}/item/${itemIndex}`,
      subjectId: body.learnerId,
      outcome: "OK",
      details: { event: body.event.type, state: applied.state, hintStep: applied.hintStep, revision: applied.row.revision, clientEventId },
    });

    const item = toItem(applied.row, applied.checks);
    const ack: HomeworkItemEventAck = { eventId: clientEventId, revision: applied.row.revision, state: item.state, replayed: false };
    return ok({ item, ack });
  });
}
