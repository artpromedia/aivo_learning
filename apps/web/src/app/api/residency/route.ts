import { z } from "zod";
import { authorize, ok, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { getResidency, setResidency } from "@/server/services/residency/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Region = z.enum(["us", "eu", "in", "africa"]);

/** GET /api/residency — the tenant's data-residency policy (creates the default on first read). */
export async function GET() {
  return guard(async () => {
    const auth = await authorize("trust:manage");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    return ok(await getResidency(db, auth.actor));
  });
}

const Body = z.object({ homeRegion: Region.optional(), allowedRegions: z.array(Region).optional(), enforce: z.boolean().optional() });

/** PUT /api/residency — set the home region, allowed regions, and enforcement (trust:manage). */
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
