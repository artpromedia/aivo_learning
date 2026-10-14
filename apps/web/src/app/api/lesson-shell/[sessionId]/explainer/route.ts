import { assertLocalLessonRuntime } from "@/server/services/lesson-shell/local-runtime";
/**
 * GET /api/lesson-shell/:sessionId/explainer — the session's pre-lesson
 * explainer descriptor from the web-local runtime (ADR 0017). Mirrors
 * learning-svc's GET /api/learning/lesson-shell/:sessionId/explainer:
 * absent (null) = feature off or never composed; the server-owned playback
 * ledger rides inside for cross-device/resume decisions.
 */
import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { assertCanReadLearner } from "@/server/core/scope";
import { getShellSession, shellOf } from "@/server/services/lesson-shell/store";
import { localExplainerDescriptor, localExplainersEnabled } from "@/server/services/lesson-shell/explainer";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ sessionId: string }> }) {
  return guard(async () => {
    assertLocalLessonRuntime();
    const auth = await authorize("learn:participate");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { sessionId } = await params;
    const row = await getShellSession(db, sessionId);
    if (!row) return fail("NOT_FOUND", "Session not found", 404);
    if (!(await assertCanReadLearner(db, auth.actor, row.learnerId))) {
      return fail("FORBIDDEN", "No access to this learner", 403);
    }
    const shellData = shellOf(row);
    if (!shellData) return fail("not_a_lesson_shell_session", "Not a lesson-shell session", 409);
    if (!localExplainersEnabled() || !shellData.explainer) return ok({ explainer: null });
    return ok({ explainer: localExplainerDescriptor(shellData.explainer) });
  });
}
