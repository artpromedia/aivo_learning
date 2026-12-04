import { authorize, ok, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { listAuthorableLearners } from "@/server/services/iep/service";
import { narrowToCanonicalCaseload } from "@/server/services/iep/canonical-caseload";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/iep/authorable-learners — tenant roster + whether each learner already has an IEP (wizard step 1). On a canonical-IEP tenant, staff see only their active case-manager caseload. */
export async function GET() {
  return guard(async () => {
    const auth = await authorize("iep:write");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    return ok(await narrowToCanonicalCaseload(auth.actor, await listAuthorableLearners(db, auth.actor)));
  });
}
