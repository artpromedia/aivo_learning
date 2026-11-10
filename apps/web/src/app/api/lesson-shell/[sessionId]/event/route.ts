/**
 * POST /api/lesson-shell/:sessionId/event — retry-safe support-tool logging
 * (hint / break / read-aloud / chat / voice fallback). break_started and
 * break_ended mutate the pause-aware session clock; hint_requested walks the
 * I'm-stuck ladder (nextStuckSupport + recordHint). Duplicate clientEventIds
 * are absorbed by the event log's unique index. Mirrors learning-svc.
 *
 * teaching-runtime/v1: teaching events (cursor, picture choice, help history,
 * speak model reveal) are validated, written in the same transaction, and
 * move the session's teaching ledger only when their row is new, so an
 * outbox replay never double-counts. A revealed speak example puts the step
 * on the exposure ledger (modelled practice, never independent).
 */
import {
  adaptiveLedgerOf,
  applyTeachingEvent,
  isTeachingShellEventType,
  teachingLedgerOf,
  teachingWireOf,
  validateTeachingEvent,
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
import * as schema from "@/server/db/schema";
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
    let teachingPayload: Record<string, unknown> | null = null;
    if (isTeachingShellEventType(body.eventType)) {
      const checked = validateTeachingEvent(body.eventType, body.stepId ?? null, body.payload);
      if (!checked.ok) return fail("invalid_teaching_payload", checked.issues.join("; "), 400);
      teachingPayload = checked.payload;
    }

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

      if (teachingPayload && isTeachingShellEventType(body.eventType)) {
        const stepId = body.stepId ?? null;
        const step = stepId ? shellData.lesson.steps.find((st) => st.id === stepId) : null;
        if (stepId && !step) return { refused: "unknown_step" as const };
        if (body.eventType === "speak_model_revealed" && step?.kind !== "speak") return { refused: "not_a_speak_step" as const };
        const inserted = await tx
          .insert(schema.webLessonShellEvents)
          .values({
            tenantId: row.tenantId, sessionId, learnerId: row.learnerId, tutorSlug: row.tutorSlug,
            eventType: body.eventType, stepId, payload: teachingPayload, clientEventId: body.clientEventId,
          })
          .onConflictDoNothing()
          .returning({ id: schema.webLessonShellEvents.id });
        if (inserted.length === 0) return { state, supportText, supportKind, replayed: true as const };
        state = { ...state, teaching: applyTeachingEvent(teachingLedgerOf(state), body.eventType, stepId, teachingPayload, now.toISOString()) };
        if (body.eventType === "speak_model_revealed" && step) {
          const ledger = adaptiveLedgerOf(state);
          state = { ...state, adaptive: { ...ledger, exposedItemIds: [...new Set([...ledger.exposedItemIds, step.id])] } };
        }
        state = tickClock(state, now);
        await saveShell(tx, sessionId, { ...shellData, state });
        return { state, supportText, supportKind, teachingLogged: true as const };
      }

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
    if ("refused" in applied) {
      return applied.refused === "unknown_step"
        ? fail("unknown_step", "stepId is not a step of this lesson", 409)
        : fail("not_a_speak_step", "speak_model_revealed is only valid on a speak step", 409);
    }
    const { state, supportText, supportKind } = applied;
    if ("replayed" in applied || "teachingLogged" in applied) {
      return ok({ accepted: true, ...("replayed" in applied ? { replayed: true } : {}), support: null, shellState: pickShellState(state), ...teachingWireOf(state) });
    }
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
