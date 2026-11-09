/**
 * POST /api/lesson-shell/homework/intake — deterministic v1 homework subject
 * detection: route to the subject tutor's shell in homework mode. Mirrors
 * learning-svc's /api/learning/lesson-shell/homework/intake response shape.
 */
import { z } from "zod";
import { detectHomeworkTutor, getTutorShell } from "@aivo/lesson-shell/server";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { assertCanReadLearner } from "@/server/core/scope";
import { logShellEvent } from "@/server/services/lesson-shell/store";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  learnerId: z.string().min(1),
  subject: z.string().max(100).optional(),
  text: z.string().max(4000).optional(),
});

export async function POST(req: Request) {
  return guard(async () => {
    const auth = await authorize("learn:participate");
    if (auth instanceof NextResponse) return auth;
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();
    const { learnerId, subject, text } = parsed.data;
    if (!(await assertCanReadLearner(db, auth.actor, learnerId))) {
      return fail("FORBIDDEN", "No access to this learner", 403);
    }
    const detection = detectHomeworkTutor({ subject: subject ?? null, text: text ?? null });
    const shell = getTutorShell(detection.tutorSlug)!;
    await logShellEvent(db, {
      // No session yet — the intake event anchors on the zero session id, like learning-svc.
      sessionId: "00000000-0000-0000-0000-000000000000",
      tenantId: auth.actor.tenantId,
      learnerId,
      tutorSlug: detection.tutorSlug,
      eventType: "chat_message",
      payload: { kind: "homework_intake", detectedSubject: detection.detectedSubject, confidence: detection.confidence },
    });
    const taskText = typeof text === "string"
      ? text.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ").trim().slice(0, 4000) || null
      : null;
    return ok({
      tutorSlug: detection.tutorSlug,
      detectedSubject: detection.detectedSubject,
      confidence: detection.confidence,
      taskText,
      // No "Found it:" prefix — the client's localized template adds it.
      banner: `${detection.detectedSubject} · matches ${shell.name}'s shelf`,
    });
  });
}
