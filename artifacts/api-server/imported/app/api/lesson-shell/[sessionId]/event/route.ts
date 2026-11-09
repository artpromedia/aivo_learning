/**
 * POST /api/lesson-shell/:sessionId/event — retry-safe support-tool logging
 * (hint / break / read-aloud / chat / voice fallback). break_started and
 * break_ended mutate the pause-aware session clock; hint_requested walks the
 * I'm-stuck ladder (nextStuckSupport + recordHint). Duplicate clientEventIds
 * are absorbed by the event log's unique index. Mirrors learning-svc.
 */
import {
  adaptiveLedgerOf,
  endBreak,
  effectiveScaffolds,
  nextStuckSupport,
  recordHint,
  shellEventRequestSchema,
  startBreak,
  tickClock,
} from "@aivo/lesson-shell/server";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { assertCanReadLearner } from "@/server/core/scope";
import {
  getShellSession,
  logShellEvent,
  pickShellState,
  saveShell,
  shellOf,
  withLockedShell,
} from "@/server/services/lesson-shell/store";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: Promise<{ sessionId: string }> }) {
  return guard(async () => {
    const auth = await authorize("learn:participate");
    if (auth instanceof NextResponse) return auth;

    let raw: unknown;
    try {
      raw = await req.json();
    } catch {
      return fail("BAD_JSON", "Request body must be valid JSON", 400);
    }
    const parsed = shellEventRequestSchema.safeParse(raw);
    if (!parsed.success) {
      const msg = parsed.error.issues.map((i) => `${i.path.join(".") || "(body)"}: ${i.message}`).join("; ");
      return fail("invalid_event", msg, 400);
    }
    const body = parsed.data;

    const db = await getDb();
    const { sessionId } = await params;
    const row = await getShellSession(db, sessionId);
    if (!row) return fail("NOT_FOUND", "Session not found", 404);
    if (!(await assertCanReadLearner(db, auth.actor, row.learnerId))) {
      return fail("FORBIDDEN", "No access to this learner", 403);
    }
    if (!shellOf(row)) return fail("not_a_lesson_shell_session", "Not a lesson-shell session", 409);

    // C04: the transition is computed from the row RE-READ UNDER THE LOCK and
    // written in the same transaction (withLockedShell), so an event the
    // client's outbox flushes while an answer commits can never carry a
    // pre-answer copy of the state over that committed attempt. The
    // engagement row itself stays best-effort, after the commit.
    const applied = await withLockedShell(db, sessionId, async (tx, locked) => {
      const shellData = locked ? shellOf(locked) : null;
      if (!locked || !shellData) return null;
      const now = new Date();
      let state = shellData.state;
      let supportText: string | null = null;
      let supportKind: string | null = null;

      switch (body.eventType) {
        case "break_started":
          state = startBreak(state, now);
          break;
        case "break_ended":
          state = endBreak(state, now);
          break;
        case "hint_requested": {
          const step = shellData.lesson.steps[state.stepIndex];
          if (step) {
            const support = nextStuckSupport(step, state.hintLevel);
            supportText = support.text;
            supportKind = support.kind;
            if (support.nextHintLevel > state.hintLevel) state = recordHint(state, now, support.nextHintLevel);
            else state = tickClock(state, now);
            // BX07: show-me models THIS item's answer — record it in the
            // durable exposure ledger so the next correct tap is credited as
            // supported, never independent. Mirrors learning-svc.
            if (support.kind === "show_me") {
              const ledger = adaptiveLedgerOf(state);
              state = { ...state, adaptive: { ...ledger, exposedItemIds: [...new Set([...ledger.exposedItemIds, step.id])] } };
            }
          }
          break;
        }
        case "another_way_requested": {
          // C03 fix-3: the alternate representation is SERVED from the stored
          // step (the wire step carries `hasAnotherWay` only) and charged as
          // one support rung — same rule as the stuck ladder's another-way
          // rung — so credit rests on server-recorded hint levels. Mirrors
          // learning-svc.
          const step = shellData.lesson.steps[state.stepIndex];
          const anotherWay = step ? effectiveScaffolds(step).anotherWay : undefined;
          if (anotherWay) {
            supportText = anotherWay;
            supportKind = "another_way";
            state = recordHint(state, now, state.hintLevel + 1);
          } else {
            state = tickClock(state, now);
          }
          break;
        }
        case "read_aloud_requested":
        case "explain_again_requested":
        case "voice_fallback_used":
        case "chat_message":
          state = tickClock(state, now);
          break;
        default:
          state = tickClock(state, now);
      }

      await saveShell(tx, sessionId, { ...shellData, state });
      return { state, supportText, supportKind };
    });
    if (!applied) return fail("not_a_lesson_shell_session", "Not a lesson-shell session", 409);
    const { state, supportText, supportKind } = applied;
    await logShellEvent(db, {
      sessionId,
      tenantId: row.tenantId,
      learnerId: row.learnerId,
      tutorSlug: row.tutorSlug,
      eventType: body.eventType,
      stepId: body.stepId ?? null,
      clientEventId: body.clientEventId,
      payload: body.payload,
    });

    return ok({
      accepted: true,
      support: supportText ? { kind: supportKind, text: supportText } : null,
      shellState: pickShellState(state),
    });
  });
}
