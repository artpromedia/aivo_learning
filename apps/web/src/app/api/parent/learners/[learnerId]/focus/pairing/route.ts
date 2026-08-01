import { NextResponse } from "next/server";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { mintPairingCode, listPairings } from "@/server/services/focus/pairing";
import { scopeGuardianLearner } from "../shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/parent/learners/:learnerId/focus/pairing — the learner's pairing
 * codes/states (lazy expiry applied). Guardian-scoped.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("brain:read");
    if (auth instanceof NextResponse) return auth;
    const { learnerId } = await params;
    const db = await getDb();
    if (!(await scopeGuardianLearner(db, auth.actor, learnerId))) return fail("NOT_FOUND", "Learner not found", 404);
    return ok(await listPairings(db, auth.actor.tenantId, learnerId));
  });
}

/**
 * POST /api/parent/learners/:learnerId/focus/pairing — mint a single-use,
 * 10-minute pairing code (QR carries the same value). Guardian-scoped; the
 * raw code is returned exactly once (sha256-at-rest).
 */
export async function POST(_req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("brain:write");
    if (auth instanceof NextResponse) return auth;
    const { learnerId } = await params;
    const db = await getDb();
    if (!(await scopeGuardianLearner(db, auth.actor, learnerId))) return fail("NOT_FOUND", "Learner not found", 404);
    return ok(await mintPairingCode(db, auth.actor, learnerId));
  });
}
