/**
 * GET /api/__test__/lesson-shell/:sessionId/keys — staging-only answer keys
 * for one lesson-shell session (audit A06 / C04).
 *
 * The lesson a learner client receives carries no answer key any more
 * (`projectLessonForClient`), so the API journey specs that used to derive
 * a correct response from `choices[].correct` / `step.answer` on the wire
 * read it from here instead: `{ sessionId, steps: { [stepId]: RawAnswer } }`,
 * built by the canonical `correctAnswerFor` over the STORED (keyed) session.
 * Read-only; the keys are returned to the caller and never logged.
 *
 * Triple-gated (WEB_TEST_MODE=1 + AIVO_DEPLOY_ENV!=production +
 * x-fixture-auth) — 404 on any gate failure, indistinguishable from an
 * absent route, exactly like the mutating fixture siblings.
 */
import { NextResponse } from "next/server";
import { correctAnswerFor, type RawAnswer } from "@aivo/lesson-shell/server";
import { getDb } from "@/server/db/client";
import { fixtureRequestAllowed } from "@/server/core/fixture-gate";
import { getShellSession, shellOf } from "@/server/services/lesson-shell/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ sessionId: string }> }) {
  if (!fixtureRequestAllowed(req)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const { sessionId } = await params;
  const db = await getDb();
  const row = await getShellSession(db, sessionId);
  const shell = row ? shellOf(row) : null;
  if (!row || !shell) {
    // Past the gate, so a distinguishable answer is fine: the caller's
    // session id is wrong, not the deployment's fixture posture.
    return NextResponse.json(
      { error: "unprocessable_fixture", detail: "lesson_shell_session_not_found" },
      { status: 422 },
    );
  }

  const steps: Record<string, RawAnswer> = {};
  for (const step of shell.lesson.steps) steps[step.id] = correctAnswerFor(step);
  return NextResponse.json({ sessionId: row.id, steps });
}
