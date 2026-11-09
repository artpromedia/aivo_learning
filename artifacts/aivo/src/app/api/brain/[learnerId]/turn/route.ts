import { z } from "zod";
import { getActor, ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { takeTurn } from "@/server/services/brain/turn";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  signal: z.enum(["correct", "incorrect", "unsure", "explain", "retry", "stuck"]),
  subject: z.string().min(1).max(40).optional(),
  tutorId: z.string().min(1).max(40).optional(),
  locale: z.string().min(1).max(60).optional(),
  // Chat context from the lesson-shell ChatDrawer. Undeclared fields are
  // silently stripped by zod — leaving this out meant the learner's actual
  // question never reached the tutor turn, and every "reply" was a generic
  // encouragement line.
  context: z
    .object({
      // Live lesson-shell session: lets the turn derive a REAL observation
      // (attempts, hints, miss streak, time-on-step) from durable state
      // instead of the per-signal deterministic mapping.
      sessionId: z.string().max(80).nullish(),
      stepId: z.string().max(80).nullish(),
      prompt: z.string().max(400).nullish(),
      message: z.string().max(600).nullish(),
      // Deterministic chat routes (homework guardrail): the shell mode and the
      // current step's first hint. Durable session state wins when a sessionId
      // is present — these are the no-session fallback (mobile / Pad).
      mode: z.enum(["lesson", "homework"]).nullish(),
      hint: z.string().max(300).nullish(),
    })
    .optional(),
});

/**
 * Drive one agentic tutor turn for a learner — delivered in the learner's chosen
 * language. A learner may act on themselves; guardians/staff are learner-scoped
 * (enforced in the service). The teach gate / COPPA consent gate return 409.
 */
export async function POST(req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const actor = await getActor();
    if (!actor) return fail("UNAUTHENTICATED", "Sign in required", 401);
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();
    const { learnerId } = await params;
    try {
      return ok(await takeTurn(db, actor, learnerId, parsed.data));
    } catch (e) {
      const msg = e instanceof Error ? e.message : "error";
      if (msg === "forbidden") return fail("FORBIDDEN", "Not permitted for this learner", 403);
      if (msg.startsWith("teach_gate") || msg.startsWith("coppa")) return fail("CONFLICT", msg, 409);
      throw e;
    }
  });
}
