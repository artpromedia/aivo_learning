import { assertLocalLessonRuntime } from "@/server/services/lesson-shell/local-runtime";
/**
 * POST /api/lesson-shell/:sessionId/explainer/events — idempotent explainer
 * engagement events on the web-local runtime (ADR 0017). Mirrors
 * learning-svc: strict payload allowlist (explainerEventRequestSchema), the
 * event must reference the asset actually assigned to the session (409
 * otherwise), duplicates by clientEventId store one row and report
 * duplicate:true, and the cross-device ledger advances through the SAME
 * pure transitions the service uses. NEVER learning evidence — the durable
 * shell state is untouched.
 */
import { and, eq } from "drizzle-orm";
import { explainerEventRequestSchema } from "@aivo/lesson-media";
import { ATTEMPT_KEY_INVALID_MESSAGE, isValidAttemptKey } from "@aivo/lesson-shell";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { assertCanReadLearner } from "@/server/core/scope";
import { getShellSession, logShellEvent, saveShell, shellOf, withLockedShell } from "@/server/services/lesson-shell/store";
import { applyLocalExplainerEvent } from "@/server/services/lesson-shell/explainer";
import * as s from "@/server/db/schema";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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
    const parsed = explainerEventRequestSchema.safeParse(raw);
    if (!parsed.success) {
      const msg = parsed.error.issues.map((i) => `${i.path.join(".") || "(body)"}: ${i.message}`).join("; ");
      return fail("invalid_explainer_event", msg, 400);
    }
    const body = parsed.data;
    // C04: on the web-local runtime this client key lands in the SAME
    // (session, client_event_id) namespace of `web_lesson_shell_events` as
    // every answer receipt row (learning-svc keeps its explainer events in
    // their own table, so only this runtime shares the space). The attempt-
    // key rule the answer / event / response-method routes enforce applies
    // here too — `:` is reserved for the runtime's
    // `<attemptKey>:verdict|scaffold|stage|adjust` rows, so a key such as
    // `K:adjust` could otherwise pre-empt attempt K's continuation slot and
    // turn its lost-response retry into a 409 (a second independent attempt
    // once the hook rebinds). Refused BEFORE anything is read or written.
    if (!isValidAttemptKey(body.clientEventId)) {
      return fail("invalid_explainer_event", ATTEMPT_KEY_INVALID_MESSAGE, 400);
    }

    const db = await getDb();
    const { sessionId } = await params;
    const row = await getShellSession(db, sessionId);
    if (!row) return fail("NOT_FOUND", "Session not found", 404);
    if (!(await assertCanReadLearner(db, auth.actor, row.learnerId))) {
      return fail("FORBIDDEN", "No access to this learner", 403);
    }
    const preRead = shellOf(row);
    if (!preRead?.explainer) return fail("explainer_not_assigned", "No explainer assigned to this session", 409);
    if (preRead.explainer.assetId !== body.explainerId) {
      return fail("explainer_not_assigned", "Event references an asset not assigned to this session", 409);
    }

    // C04: the ledger transition is computed from the row RE-READ UNDER THE
    // LOCK and written in the same transaction, so an explainer event can
    // never carry a stale copy of `session_data` (its shell state included)
    // over an answer or support event that committed meanwhile.
    const applied = await withLockedShell(db, sessionId, async (tx, locked) => {
      const shellData = locked ? shellOf(locked) : null;
      if (!locked || !shellData?.explainer || shellData.explainer.assetId !== body.explainerId) return null;

      // Idempotency: the local event log is the ledger of record — a replayed
      // clientEventId stores nothing and reports duplicate:true.
      const [existing] = await tx
        .select({ id: s.webLessonShellEvents.id })
        .from(s.webLessonShellEvents)
        .where(
          and(
            eq(s.webLessonShellEvents.sessionId, sessionId),
            eq(s.webLessonShellEvents.clientEventId, body.clientEventId),
          ),
        )
        .limit(1);
      const duplicate = Boolean(existing);

      let explainer = shellData.explainer;
      if (!duplicate) {
        const payload = body.payload as Record<string, unknown>;
        const positionBucket = typeof payload.positionBucket === "number" ? payload.positionBucket : null;
        explainer = applyLocalExplainerEvent(
          shellData.explainer,
          body.eventType,
          positionBucket != null ? positionBucket * 1000 : null,
          new Date(),
        );
        if (explainer !== shellData.explainer) {
          await saveShell(tx, sessionId, { ...shellData, explainer });
        }
      }
      return { duplicate, explainer };
    });
    if (!applied) return fail("explainer_not_assigned", "No explainer assigned to this session", 409);
    const { duplicate, explainer } = applied;

    if (!duplicate) {
      await logShellEvent(db, {
        sessionId,
        tenantId: row.tenantId,
        learnerId: row.learnerId,
        tutorSlug: row.tutorSlug,
        eventType: body.eventType,
        stepId: null,
        clientEventId: body.clientEventId,
        payload: body.payload,
      });
    }

    return ok({ accepted: true, duplicate, playback: explainer.ledger });
  });
}
