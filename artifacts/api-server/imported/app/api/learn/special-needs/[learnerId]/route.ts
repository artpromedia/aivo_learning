import { z } from "zod";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { getSpecialNeeds, recordSpecialNeeds } from "@/server/services/special-needs/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("dyslexia"), correct: z.boolean() }),
  z.object({ mode: z.literal("slp") }),
  z.object({ mode: z.literal("ef"), step: z.number().int().min(1).max(20) }),
  z.object({ mode: z.literal("sel"), emotion: z.string().min(1).max(40) }),
]);

/** GET /api/learn/special-needs/:learnerId — all four intervention sessions (dys/slp/ef/sel). */
export async function GET(_req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("learn:participate");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId } = await params;
    const result = await getSpecialNeeds(db, auth.actor, learnerId);
    if (!result) return fail("FORBIDDEN", "No access to this learner", 403);
    return ok(result);
  });
}

/** POST /api/learn/special-needs/:learnerId — record a dyslexia attempt / slp trial / ef toggle / sel check-in. */
export async function POST(req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("learn:participate");
    if (auth instanceof NextResponse) return auth;
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();
    const { learnerId } = await params;
    const result = await recordSpecialNeeds(db, auth.actor, learnerId, parsed.data);
    if (!result) return fail("FORBIDDEN", "No access to this learner", 403);
    return ok(result);
  });
}
