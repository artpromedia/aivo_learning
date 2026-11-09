import { authorize, guard } from "@/server/core/http";
import { fileResponse } from "@/server/core/export";
import { getDb } from "@/server/db/client";
import { exportTrace } from "@/server/services/progress/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(_req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("progress:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId } = await params;
    // Stream the real decision-trace JSON bytes as an attachment.
    return fileResponse(await exportTrace(db, auth.actor, learnerId));
  });
}
