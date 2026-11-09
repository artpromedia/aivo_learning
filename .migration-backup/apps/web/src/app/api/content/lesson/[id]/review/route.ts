import { authorize, ok, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { submitLessonForReview, setReviewCheck } from "@/server/services/content/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Submit a lesson for review, or (with {reviewer, ok}) record a reviewer sign-off. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guard(async () => {
    const auth = await authorize("content:manage");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { id } = await params;
    const body = (await req.json().catch(() => ({}))) as { reviewer?: string; ok?: boolean };
    if (body.reviewer) return ok(await setReviewCheck(db, auth.actor, id, body.reviewer, body.ok !== false));
    return ok(await submitLessonForReview(db, auth.actor, id));
  });
}
