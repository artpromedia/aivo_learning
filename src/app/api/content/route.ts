import { authorize, ok, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { getContentStudio, createLesson } from "@/server/services/content/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return guard(async () => {
    const auth = await authorize("content:manage");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    return ok(await getContentStudio(db, auth.actor));
  });
}

/** Create a new draft lesson. */
export async function POST(req: Request) {
  return guard(async () => {
    const auth = await authorize("content:manage");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const body = (await req.json().catch(() => ({}))) as { title?: string; objective?: string; tutorId?: string; subject?: string; standardCode?: string; surface?: string; activeLevels?: number[] };
    return ok(await createLesson(db, auth.actor, { title: body.title ?? "Untitled lesson", ...body }));
  });
}
