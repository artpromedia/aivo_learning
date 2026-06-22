import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { getIngestion } from "@/server/services/iep/ingestion";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/iep/ingestion/:id — the ingestion + extracted items for the review phase. */
export async function GET(_req: Request, { params }: { params: Promise<{ ingestionId: string }> }) {
  return guard(async () => {
    const auth = await authorize("iep:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { ingestionId } = await params;
    const result = await getIngestion(db, auth.actor, ingestionId);
    if (!result) return fail("NOT_FOUND", "Ingestion not found", 404);
    return ok(result);
  });
}
