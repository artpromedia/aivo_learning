import { authorize, ok, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { getContentStudio } from "@/server/services/content/service";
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
