import { z } from "zod";
import { authorize, ok, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { runSync } from "@/server/services/integrations/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  csv: z.string().max(5_000_000).optional(),
  cleverUsers: z.array(z.record(z.unknown())).max(50_000).optional(),
  oneRosterUsers: z.array(z.record(z.unknown())).max(50_000).optional(),
});

/** Run a roster sync (optionally mapping a OneRoster CSV / Clever / OneRoster user payload). */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guard(async () => {
    const auth = await authorize("integrations:manage");
    if (auth instanceof NextResponse) return auth;
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();
    const { id } = await params;
    return ok(await runSync(db, auth.actor, id, parsed.data));
  });
}
