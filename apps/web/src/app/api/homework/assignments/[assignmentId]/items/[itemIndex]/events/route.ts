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
 * Scope: writes are learner-self ONLY — the learner works their own
 * homework. A cross-learner write 404s (F-15: existence stays hidden, as in
 * /api/learner/lesson-runs/:learnerId); a non-learner actor (adults hold
 * learn:participate too) gets an honest 403 rather than recording progress
 * the learner didn't earn.
 */
import { z } from "zod";
import { NextResponse } from "next/server";
import { authorize, fail, guard, ok } from "@/server/core/http";
import { appendAudit } from "@/server/core/audit";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { and, eq } from "drizzle-orm";
import { webHomeworkItemProgress } from "@/server/db/schema";
import {
  HOMEWORK_HINT_STEPS,
  isHomeworkItemState,
  nextItemState,
  type HomeworkItemEvent,
  type HomeworkItemProgress,
} from "@aivo/lesson-shell";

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
});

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
    const keyWhere = and(
      eq(webHomeworkItemProgress.tenantId, auth.actor.tenantId),
      eq(webHomeworkItemProgress.learnerId, body.learnerId),
      eq(webHomeworkItemProgress.assignmentId, assignmentId),
      eq(webHomeworkItemProgress.itemIndex, itemIndex),
    );
    const [stored] = await db.select().from(webHomeworkItemProgress).where(keyWhere);

    // Server-authoritative transition over the stored row (absent row = "not_seen").
    const current = stored && isHomeworkItemState(stored.state) ? stored.state : "not_seen";
    const state = nextItemState(current, body.event);
    // Monotonic ladder height: a lower (or absent) report never lowers it.
    const hintStep = Math.max(stored?.hintStep ?? 0, body.hintStep ?? 0);
    const now = new Date();

    const [row] = await db
      .insert(webHomeworkItemProgress)
      .values({
        tenantId: auth.actor.tenantId,
        learnerId: body.learnerId,
        assignmentId,
        itemIndex,
        state,
        hintStep,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [
          webHomeworkItemProgress.tenantId,
          webHomeworkItemProgress.learnerId,
          webHomeworkItemProgress.assignmentId,
          webHomeworkItemProgress.itemIndex,
        ],
        set: { state, hintStep, updatedAt: now },
      })
      .returning();

    // FERPA: every child-record mutation is audited (same convention as the
    // homework mastery write-back). The event type and resulting state are
    // the facts; hintStep records how much help was really shown.
    await appendAudit(db, {
      tenantId: auth.actor.tenantId,
      actorId: auth.actor.id,
      actorRole: auth.actor.role,
      action: "homework_item_event",
      resource: `homework/assignment/${assignmentId}/item/${itemIndex}`,
      subjectId: body.learnerId,
      outcome: "OK",
      details: { event: body.event.type, state, hintStep },
    });

    const item: HomeworkItemProgress = {
      itemIndex: row.itemIndex,
      state: isHomeworkItemState(row.state) ? row.state : "not_seen",
      hintStep: row.hintStep,
      updatedAt: row.updatedAt.toISOString(),
    };
    return ok({ item });
  });
}
