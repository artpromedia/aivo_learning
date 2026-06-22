import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { finalizeDraft } from "@/server/services/iep/ingestion";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST /api/iep/ingestion/:id/finalize — promote accepted items into a DRAFT IEP (never active). */
export async function POST(_req: Request, { params }: { params: Promise<{ ingestionId: string }> }) {
  return guard(async () => {
    const auth = await authorize("iep:write");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { ingestionId } = await params;
    try {
      const result = await finalizeDraft(db, auth.actor, ingestionId);
      if (!result) return fail("NOT_FOUND", "Ingestion not found", 404);
      return ok(result);
    } catch (err) {
      if (err instanceof Error && err.message === "no_accepted_items") {
        return fail("NO_ACCEPTED_ITEMS", "Accept at least one item before creating the draft", 400);
      }
      throw err;
    }
  });
}
