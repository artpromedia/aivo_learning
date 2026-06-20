import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { flagDecision, overrideDecision } from "@/server/services/progress/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(_req: Request, { params }: { params: Promise<{ subjectId: string; decisionId: string; op: string }> }) {
  return guard(async () => {
    const auth = await authorize("progress:write");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { subjectId, decisionId, op } = await params;
    if (op === "flag") return ok(await flagDecision(db, auth.actor, subjectId, decisionId));
    if (op === "override") return ok(await overrideDecision(db, auth.actor, subjectId, decisionId));
    return fail("BAD_REQUEST", `Unknown op: ${op}`, 400);
  });
}
