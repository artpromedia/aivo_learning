import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { exportLoraDataset, loraReadiness } from "@/server/services/brain/personalization";
import { assertCanReadLearner } from "@/server/core/scope";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/brain/personalization/:learnerId/lora-export — the per-student SFT dataset (chat-format
 * JSONL) for inspection before the LoRA switch. Admin-gated; the data is curated to delivered,
 * positive-reward examples.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("brain:manage");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId } = await params;
    if (!(await assertCanReadLearner(db, auth.actor, learnerId))) return fail("FORBIDDEN", "No access to this learner", 403);
    const readiness = await loraReadiness(db, auth.actor.tenantId, learnerId);
    const dataset = await exportLoraDataset(db, auth.actor.tenantId, learnerId);
    return ok({ readiness, count: dataset.count, jsonl: dataset.jsonl });
  });
}
