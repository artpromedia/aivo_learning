import { scopeActorToLearner } from "@/server/core/scope";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { createIep, type CreateIepInput } from "@/server/services/iep/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST /api/iep/create — author a brand-new DRAFT IEP from scratch (creation wizard / draft save). */
export async function POST(req: Request) {
  return guard(async () => {
    const auth = await authorize("iep:write");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const body = (await req.json().catch(() => ({}))) as Partial<CreateIepInput>;
    if (!body.learnerId?.trim()) return fail("BAD_REQUEST", "learnerId required", 400);
    const actor = await scopeActorToLearner(db, auth.actor, body.learnerId);
    if (!body.eligibilityPrimary?.trim()) return fail("BAD_REQUEST", "eligibilityPrimary required", 400);
    return ok(await createIep(db, actor, body as CreateIepInput));
  });
}
