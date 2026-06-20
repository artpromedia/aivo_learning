import { z } from "zod";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { createIngestion } from "@/server/services/iep/ingestion";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({ learnerId: z.string().min(1), fileName: z.string().min(1).max(200), text: z.string().min(1).max(200_000) });

/** POST /api/iep/ingestion — upload an IEP document's text → extract candidates → review-ready. */
export async function POST(req: Request) {
  return guard(async () => {
    const auth = await authorize("iep:write");
    if (auth instanceof NextResponse) return auth;
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();
    const result = await createIngestion(db, auth.actor, parsed.data);
    if (!result) return fail("FORBIDDEN", "No access to this learner", 403);
    return ok(result);
  });
}
