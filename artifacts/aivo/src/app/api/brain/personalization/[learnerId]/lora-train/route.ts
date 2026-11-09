import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { triggerLoraTraining } from "@/server/services/brain/personalization";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/brain/personalization/:learnerId/lora-train — the "switch to per-student LoRA" trigger.
 * Gated on readiness; submits the dataset to LORA_TRAINER_URL when configured, otherwise returns an
 * honest "deferred" with the ready dataset size. Audited. No GPU/dependency lives behind this route.
 */
export async function POST(_req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("brain:manage");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId } = await params;
    const result = await triggerLoraTraining(db, auth.actor, learnerId);
    if (!result) return fail("FORBIDDEN", "No access to this learner", 403);
    return ok(result);
  });
}
