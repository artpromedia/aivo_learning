import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { submitLessonForReview, publishLesson } from "@/server/services/content/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string; op: string }> }) {
  return guard(async () => {
    const auth = await authorize("content:manage");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { id, op } = await params;
    if (op === "submit") return ok(await submitLessonForReview(db, auth.actor, id));
    if (op === "publish") return ok(await publishLesson(db, auth.actor, id));
    return fail("BAD_REQUEST", `Unknown op: ${op}`, 400);
  });
}
