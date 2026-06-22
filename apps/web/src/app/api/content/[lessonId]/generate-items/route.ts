import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { generateItems } from "@/server/services/content/generate";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST /api/content/:lessonId/generate-items — generate draft QTI items for SME review (never auto-published). */
export async function POST(_req: Request, { params }: { params: Promise<{ lessonId: string }> }) {
  return guard(async () => {
    const auth = await authorize("content:manage");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { lessonId } = await params;
    const result = await generateItems(db, auth.actor, lessonId);
    if (!result) return fail("NOT_FOUND", "Lesson not found", 404);
    return ok(result);
  });
}
