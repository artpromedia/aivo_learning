import { authorize, ok, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { appendAudit } from "@/server/core/audit";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Client-reported audit entry (every sensitive child-record read/write is logged, Phase E). */
export async function POST(req: Request, _ctx: unknown) {
  return guard(async () => {
    const auth = await authorize("audit:write");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const body = (await req.json().catch(() => ({}))) as { action?: string; subjectId?: string; resource?: string };
    await appendAudit(db, {
      tenantId: auth.actor.tenantId, actorId: auth.actor.id, actorRole: auth.actor.role,
      action: body.action ?? "unknown", resource: body.resource ?? "", subjectId: body.subjectId ?? "",
    });
    return ok({ logged: true });
  });
}
