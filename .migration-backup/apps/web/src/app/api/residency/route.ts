import { z } from "zod";
import { authorize, ok, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { getResidency, setResidency } from "@/server/services/residency/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/residency — this tenant's data-residency policy (trust:manage). */
export async function GET() {
  return guard(async () => {
    const auth = await authorize("trust:manage");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    return ok(await getResidency(db, auth.actor));
  });
}

const Region = z.enum(["us", "eu", "in", "africa"]);
const Body = z.object({
  homeRegion: Region.optional(),
  allowedRegions: z.array(Region).max(4).optional(),
  enforce: z.boolean().optional(),
});

/**
 * PUT /api/residency — update the policy (trust:manage). The service keeps the home
 * region in the allowed set and audits the change (`set_residency`).
 */
export async function PUT(req: Request) {
  return guard(async () => {
    const auth = await authorize("trust:manage");
    if (auth instanceof NextResponse) return auth;
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();
    return ok(await setResidency(db, auth.actor, parsed.data));
  });
}
