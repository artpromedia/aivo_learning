import { z } from "zod";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { getSurfaces, captureSurface, SurfaceTaskChangedError } from "@/server/services/surfaces/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  surface: z.enum(["ink", "geometry", "math", "scratchpad"]),
  payload: z.object({
    strokes: z.number().int().min(0).max(10_000).optional(),
    vertices: z.number().int().min(0).max(100).optional(),
    area: z.number().optional(),
    // Interactive geometry capture (additive — legacy vertices/area still accepted): the real
    // constructed polygon in canvas px plus its live measurements, persisted as submitted.
    points: z.array(z.object({ x: z.number().min(-10_000).max(10_000), y: z.number().min(-10_000).max(10_000) })).max(100).optional(),
    areaPx2: z.number().min(0).optional(),
    perimeterPx: z.number().min(0).optional(),
    angles: z.array(z.number().min(0).max(360)).max(100).optional(),
    tickLabel: z.string().max(20).optional(),
    expr: z.string().max(200).optional(),
    chars: z.number().int().min(0).max(100_000).optional(),
    taskId: z.string().max(80).optional(),
    taskVersion: z.number().int().min(1).optional(),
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
    let result;
    try {
      result = await captureSurface(db, auth.actor, learnerId, { surface: parsed.data.surface, payload: parsed.data.payload ?? {} });
    } catch (e) {
      if (e instanceof SurfaceTaskChangedError) return fail("SURFACE_TASK_CHANGED", "This task changed. Reload to get the current task.", 409);
      throw e;
    }
    if (!result) return fail("FORBIDDEN", "No access to this learner", 403);
    return ok(result);
  });
}
