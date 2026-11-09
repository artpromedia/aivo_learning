import { z } from "zod";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { createScratchPadSession } from "@/server/services/scratch-pad/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  learnerId: z.string().min(1).max(128),
  mode: z.string().min(1).max(64),
  template: z.string().max(64).optional(),
  prompt: z.string().max(2000).optional(),
  lessonId: z.string().max(128).optional(),
  beatId: z.string().max(128).optional(),
  surfaceId: z.string().max(128).optional(),
  subjectId: z.string().max(64).optional(),
  tutorKey: z.string().max(32).optional(),
  skillId: z.string().max(128).optional(),
  targetStandard: z.string().max(128).optional(),
  expectedEvidence: z.array(z.string().max(200)).max(20).optional(),
  recognitionPolicy: z.enum(["none", "assistive", "scored", "human_review"]).optional(),
  supportLevel: z.enum(["high", "moderate", "light", "independent"]).optional(),
  gradeBand: z.string().max(8).optional(),
  profile: z.record(z.unknown()).optional(),
});

/** POST /api/learn/scratch-pad/sessions — open a scratch pad work session. */
export async function POST(req: Request) {
  return guard(async () => {
    const auth = await authorize("learn:participate");
    if (auth instanceof NextResponse) return auth;
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();
    const { learnerId, profile, ...input } = parsed.data;
    const result = await createScratchPadSession(db, auth.actor, learnerId, {
      ...input,
      profile: profile as never,
    });
    if (!result) return fail("FORBIDDEN", "No access to this learner", 403);
    if ("error" in result) return fail("INVALID", result.error, 400);
    return ok(result);
  });
}
