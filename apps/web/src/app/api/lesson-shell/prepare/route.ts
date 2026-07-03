/**
 * POST /api/lesson-shell/prepare — prepare (or resume) a structured adaptive
 * lesson for a tutor. Runs the full server-side gate chain (learner access →
 * entitlement → weekly usage → brain → baseline → resume → curriculum) and
 * returns the PrepareLessonResponse contract from @aivo/lesson-shell —
 * explicit shell states, never a bare chat prompt. Mirrors learning-svc's
 * /api/learning/lesson-shell/prepare against the web-local stores.
 */
import { z } from "zod";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { assertCanReadLearner } from "@/server/core/scope";
import { isTutorKey, prepareShellSession } from "@/server/services/lesson-shell/store";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  learnerId: z.string().min(1),
  tutorSlug: z.string().min(1),
  mode: z.enum(["lesson", "homework"]).optional(),
  resumeSessionId: z.string().optional(),
  startFresh: z.boolean().optional(),
});

export async function POST(req: Request) {
  return guard(async () => {
    const auth = await authorize("learn:participate");
    if (auth instanceof NextResponse) return auth;
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const body = parsed.data;

    if (!isTutorKey(body.tutorSlug)) {
      return fail("UNKNOWN_TUTOR", `Unknown tutor: ${body.tutorSlug}`, 404);
    }
    const db = await getDb();
    if (!(await assertCanReadLearner(db, auth.actor, body.learnerId))) {
      return fail("FORBIDDEN", "No access to this learner", 403);
    }

    const response = await prepareShellSession(db, auth.actor, {
      learnerId: body.learnerId,
      tutorSlug: body.tutorSlug,
      mode: body.mode === "homework" ? "homework" : "lesson",
      resumeSessionId: body.resumeSessionId,
      startFresh: body.startFresh,
    });
    return ok(response);
  });
}
