import { authorize, ok, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { listAuthorableLearners } from "@/server/services/iep/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/iep/authorable-learners — tenant roster + whether each learner already has an IEP (wizard step 1). */
export async function GET() {
  return guard(async () => {
    const auth = await authorize("iep:write");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    return ok(await listAuthorableLearners(db, auth.actor));
  });
}
