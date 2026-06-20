import { authorize, ok, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { publishLesson } from "@/server/services/content/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Publish a lesson — gated on curriculum + accessibility reviewer checks. */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guard(async () => {
    const auth = await authorize("content:manage");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { id } = await params;
    return ok(await publishLesson(db, auth.actor, id));
  });
}
