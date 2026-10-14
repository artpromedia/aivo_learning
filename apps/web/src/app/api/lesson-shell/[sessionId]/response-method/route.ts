import { assertLocalLessonRuntime } from "@/server/services/lesson-shell/local-runtime";
/**
 * POST /api/lesson-shell/:sessionId/response-method sets how the learner answers
 * this session (D1). The in-process mirror of learning-svc's
 * POST /api/learning/lesson-shell/:sessionId/response-method.
 *
 * How the learner answers is THEIR choice, for this session: adding or
 * switching a method is always allowed and NOTHING about the lesson, the
 * objective or the scoring changes with it. The value is durable shell state
 * (LessonShellState.responseMethod) so a resumed session comes back the way
 * they left it, and the change is logged like every other support event.
 *
 * The method vocabulary is RESPONSE_METHODS from @aivo/lesson-shell, the
 * same closed enum both runtimes import, so a value one backend accepts can
 * never be one the other rejects.
 */
import { NextResponse } from "next/server";
import {
  ATTEMPT_KEY_INVALID_MESSAGE,
  RESPONSE_METHODS,
  isValidAttemptKey,
  tickClock,
  type LessonShellState,
  type ResponseMethod,
} from "@aivo/lesson-shell";
import { authorize, fail, guard, ok } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { assertCanReadLearner } from "@/server/core/scope";
import {
  getShellSession,
  logShellEvent,
  saveShell,
  shellOf,
  withLockedShell,
} from "@/server/services/lesson-shell/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isResponseMethod(value: unknown): value is ResponseMethod {
  return typeof value === "string" && (RESPONSE_METHODS as readonly string[]).includes(value);
}

export async function POST(req: Request, { params }: { params: Promise<{ sessionId: string }> }) {
  return guard(async () => {
    assertLocalLessonRuntime();
    const auth = await authorize("learn:participate");
    if (auth instanceof NextResponse) return auth;

    let raw: unknown;
    try {
      raw = await req.json();
    } catch {
      return fail("BAD_JSON", "Request body must be valid JSON", 400);
    }
    const body = (raw ?? {}) as { method?: unknown; clientEventId?: unknown };
    if (!isResponseMethod(body.method)) {
      return fail(
        "invalid_response_method",
        `method must be one of: ${RESPONSE_METHODS.join(", ")}`,
        400,
      );
    }
    const next: ResponseMethod = body.method;
    // C04: this client key lands in the SAME (session, client_event_id)
    // namespace as every answer receipt row, so the attempt-key rule the
    // answer and event routes enforce applies here too — `:` is reserved
    // for the runtime's `<attemptKey>:verdict|scaffold|stage|adjust` rows.
    // Refused before anything is read or written.
    if (body.clientEventId != null && !isValidAttemptKey(body.clientEventId)) {
      return fail("invalid_event", ATTEMPT_KEY_INVALID_MESSAGE, 400);
    }

    const db = await getDb();
    const { sessionId } = await params;
    const row = await getShellSession(db, sessionId);
    if (!row) return fail("NOT_FOUND", "Session not found", 404);
    if (!(await assertCanReadLearner(db, auth.actor, row.learnerId))) {
      return fail("FORBIDDEN", "No access to this learner", 403);
    }
    if (!shellOf(row)) return fail("not_a_lesson_shell_session", "Not a lesson-shell session", 409);

    // C04: computed from the locked row, written in the same transaction
    // (withLockedShell) — never a stale copy over a concurrent answer.
    const changed = await withLockedShell(db, sessionId, async (tx, locked) => {
      const shellData = locked ? shellOf(locked) : null;
      if (!locked || !shellData) return null;
      const now = new Date();
      const from = shellData.state.responseMethod ?? null;
      const state: LessonShellState = { ...tickClock(shellData.state, now), responseMethod: next };
      await saveShell(tx, sessionId, { ...shellData, state });
      return { from };
    });
    if (!changed) return fail("not_a_lesson_shell_session", "Not a lesson-shell session", 409);
    await logShellEvent(db, {
      sessionId,
      tenantId: row.tenantId,
      learnerId: row.learnerId,
      tutorSlug: row.tutorSlug,
      eventType: "response_method_changed",
      clientEventId: typeof body.clientEventId === "string" ? body.clientEventId : null,
      payload: { from: changed.from, to: next },
    });

    return ok({ accepted: true, method: next });
  });
}
