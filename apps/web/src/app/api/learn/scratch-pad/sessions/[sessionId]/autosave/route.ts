import { z } from "zod";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { autosaveScratchPad } from "@/server/services/scratch-pad/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ObjectPoint = z.object({
  x: z.number().min(-100_000).max(100_000),
  y: z.number().min(-100_000).max(100_000),
  t: z.number().min(0),
  pressure: z.number().min(0).max(1).optional(),
  tiltX: z.number().optional(),
  tiltY: z.number().optional(),
  pointerType: z.enum(["touch", "pen", "mouse"]),
});

const TuplePoint = z.union([
  z.tuple([z.number().min(-100_000).max(100_000), z.number().min(-100_000).max(100_000)]),
  z.tuple([
    z.number().min(-100_000).max(100_000),
    z.number().min(-100_000).max(100_000),
    z.number().min(0),
  ]),
  z.tuple([
    z.number().min(-100_000).max(100_000),
    z.number().min(-100_000).max(100_000),
    z.number().min(0),
    z.number().min(0).max(1),
  ]),
]);

const Point = z.union([ObjectPoint, TuplePoint]);

const Stroke = z.object({
  id: z.string().min(1).max(64),
  tool: z.enum(["pen", "pencil", "marker", "eraser", "highlighter"]),
  color: z.string().regex(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/),
  width: z.number().min(1).max(64),
  points: z.array(Point).min(1).max(4000),
  createdAt: z.string().max(40),
});

const CanvasObject = z.object({
  id: z.string().min(1).max(64),
  kind: z.enum([
    "text_label",
    "placed_label",
    "shape",
    "sticker",
    "sequence_card",
    "typed_text_block",
  ]),
  x: z.number(),
  y: z.number(),
  width: z.number().optional(),
  height: z.number().optional(),
  value: z.string().max(4000),
  color: z.string().max(16).optional(),
  rotation: z.number().optional(),
  targetId: z.string().max(128).optional(),
  createdAt: z.string().max(40),
});

const Body = z.object({
  sessionId: z.string().min(1).max(128),
  pageId: z.string().min(1).max(128),
  seq: z.number().int().min(1).max(1_000_000),
  strokes: z.array(Stroke).max(500),
  objects: z.array(CanvasObject).max(500),
  removedStrokeIds: z.array(z.string().max(64)).max(2000),
  removedObjectIds: z.array(z.string().max(64)).max(500),
  clientClock: z.string().max(40),
  schemaVersion: z.literal(1),
});

/** POST /api/learn/scratch-pad/sessions/:sessionId/autosave — idempotent delta apply. */
export async function POST(req: Request, { params }: { params: Promise<{ sessionId: string }> }) {
  return guard(async () => {
    const auth = await authorize("learn:participate");
    if (auth instanceof NextResponse) return auth;
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();
    const { sessionId } = await params;
    const result = await autosaveScratchPad(db, auth.actor, sessionId, parsed.data as never);
    if (!result) return fail("FORBIDDEN", "No access to this learner", 403);
    if ("notFound" in result) return fail("NOT_FOUND", "Session not found", 404);
    if ("error" in result && typeof result.error === "string") {
      const status = "status" in result && typeof result.status === "number" ? result.status : 400;
      return fail("INVALID", result.error, status);
    }
    return ok(result);
  });
}
