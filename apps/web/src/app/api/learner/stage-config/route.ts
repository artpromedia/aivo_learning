import { NextResponse } from "next/server";
import { getActor } from "@/server/core/http";
import { getSession } from "@/lib/auth/session";
import { learnerStageEnabled } from "@/server/services/learner-stage-config";

export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const session = await getActor();
  if (!session || session.role !== "learner") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const cookieSession = await getSession();
  const accessToken = cookieSession?.accessToken ?? request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  return NextResponse.json({ learnerStageV1: await learnerStageEnabled({ ...session, accessToken }) }, { headers: { "Cache-Control": "no-store" } });
}
