import { z } from "zod";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { getSurfaces, captureSurface } from "@/server/services/surfaces/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  surface: z.enum(["ink", "geometry", "math", "scratchpad"]),
  payload: z.object({
    strokes: z.number().int().min(0).max(10_000).optional(),
    vertices: z.number().int().min(0).max(100).optional(),
    area: z.number().optional(),
    tickLabel: z.string().max(20).optional(),
    expr: z.string().max(200).optional(),
    chars: z.number().int().min(0).max(100_000).optional(),
  }).default({}),
});

/** GET /api/learn/surfaces/:learnerId — surface config (math problem, ticks, input methods). */
export async function GET(_req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("learn:participate");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId } = await params;
    const result = await getSurfaces(db, auth.actor, learnerId);
    if (!result) return fail("FORBIDDEN", "No access to this learner", 403);
    return ok(result);
  });
}

/** POST /api/learn/surfaces/:learnerId — capture a surface submission (+ a11y description, correctness). */
export async function POST(req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("learn:participate");
    if (auth instanceof NextResponse) return auth;
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();
    const { learnerId } = await params;
    const result = await captureSurface(db, auth.actor, learnerId, { surface: parsed.data.surface, payload: parsed.data.payload ?? {} });
    if (!result) return fail("FORBIDDEN", "No access to this learner", 403);
    return ok(result);
  });
}
