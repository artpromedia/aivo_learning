import { assertLocalLessonRuntime } from "@/server/services/lesson-shell/local-runtime";
/**
 * GET /api/lesson-shell/tutors — the 14 tutor shell definitions (+ homework
 * mode). Backend-authoritative registry metadata; mirrors learning-svc's
 * /api/learning/lesson-shell/tutors.
 */
import { listTutorShells, HOMEWORK_SHELL } from "@aivo/lesson-shell";
import { authorize, ok, guard } from "@/server/core/http";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return guard(async () => {
    assertLocalLessonRuntime();
    const auth = await authorize("learn:participate");
    if (auth instanceof NextResponse) return auth;
    return ok({ tutors: listTutorShells(), homework: HOMEWORK_SHELL });
  });
}
