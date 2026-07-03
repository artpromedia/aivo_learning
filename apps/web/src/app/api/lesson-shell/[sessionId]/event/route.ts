/**
 * POST /api/lesson-shell/:sessionId/event — retry-safe support-tool logging
 * (hint / break / read-aloud / chat / voice fallback). break_started and
 * break_ended mutate the pause-aware session clock; hint_requested walks the
 * I'm-stuck ladder (nextStuckSupport + recordHint). Duplicate clientEventIds
 * are absorbed by the event log's unique index. Mirrors learning-svc.
 */
import {
  endBreak,
  nextStuckSupport,
  recordHint,
  shellEventRequestSchema,
  startBreak,
  tickClock,
} from "@aivo/lesson-shell";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { assertCanReadLearner } from "@/server/core/scope";
import {
  getShellSession,
  logShellEvent,
  pickShellState,
  saveShell,
  shellOf,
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
    const shellData = shellOf(row);
    if (!shellData) return fail("not_a_lesson_shell_session", "Not a lesson-shell session", 409);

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
        }
        break;
      }
      case "read_aloud_requested":
      case "explain_again_requested":
      case "another_way_requested":
      case "voice_fallback_used":
      case "chat_message":
        state = tickClock(state, now);
        break;
      default:
        state = tickClock(state, now);
    }

    await saveShell(db, sessionId, { ...shellData, state });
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
