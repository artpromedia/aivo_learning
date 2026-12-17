import { NextResponse } from "next/server";
import { getServiceSession } from "@/lib/services/auth";
import { resolveLearnerStageConfig } from "@/server/services/learner-stage-config";

export const dynamic = "force-dynamic";
export async function GET() {
  const session = await getServiceSession();
  if (!session?.userId || session.role !== "learner" || !session.tenantId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json(await resolveLearnerStageConfig(session), { headers: { "Cache-Control": "no-store" } });
}
