import { scopeActorToLearner } from "@/server/core/scope";
import { authorize, ok, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { agreeProposal } from "@/server/services/iep/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(_req: Request, { params }: { params: Promise<{ learnerId: string; proposalId: string }> }) {
  return guard(async () => {
    const auth = await authorize("iep:write");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId, proposalId } = await params;
    const actor = await scopeActorToLearner(db, auth.actor, learnerId);
    return ok(await agreeProposal(db, actor, learnerId, proposalId));
  });
}
