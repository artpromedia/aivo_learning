import { z } from "zod";
import { authorize, ok, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { evaluateAccess } from "@/server/services/residency/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({ ip: z.string().min(3).max(64) });

/** POST /api/residency/evaluate — evaluate a request origin (IP→country→region) against the policy. */
export async function POST(req: Request) {
  return guard(async () => {
    const auth = await authorize("trust:manage");
    if (auth instanceof NextResponse) return auth;
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();
    return ok(await evaluateAccess(db, auth.actor, parsed.data.ip));
  });
}
