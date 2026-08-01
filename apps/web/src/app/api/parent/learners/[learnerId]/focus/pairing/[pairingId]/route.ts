import { z } from "zod";
import { NextResponse } from "next/server";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { confirmPairing, resolvePairing } from "@/server/services/focus/pairing";
import { scopeGuardianLearner } from "../../shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  action: z.enum(["confirm", "decline", "revoke"]),
  /** Required when confirming would REASSIGN the device from another learner. */
  confirmReassign: z.boolean().optional(),
});

/**
 * POST /api/parent/learners/:learnerId/focus/pairing/:pairingId — the parent
 * confirmation gate (board 1d: NOTHING links without it), plus decline and
 * revoke. Confirm creates the learner-device link, runs the entitlement
 * check, and safely ends sessions first on a reassignment. Guardian-scoped;
 * audited.
 */
export async function POST(req: Request, { params }: { params: Promise<{ learnerId: string; pairingId: string }> }) {
  return guard(async () => {
    const auth = await authorize("brain:write");
    if (auth instanceof NextResponse) return auth;
    const { learnerId, pairingId } = await params;
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();
    if (!(await scopeGuardianLearner(db, auth.actor, learnerId))) return fail("NOT_FOUND", "Learner not found", 404);

    if (parsed.data.action === "confirm") {
      const result = await confirmPairing(db, auth.actor, {
        learnerId,
        pairingId,
        confirmReassign: parsed.data.confirmReassign,
      });
      if ("error" in result) {
        if (result.error === "NOT_FOUND") return fail("NOT_FOUND", "Pairing not found", 404);
        if (result.error === "REASSIGN_CONFIRMATION_REQUIRED") {
          return fail("REASSIGN_CONFIRMATION_REQUIRED", "This device is linked to another learner — confirm the reassignment explicitly", 409);
        }
        return fail("NOT_CONNECTED", "No device is waiting on this code", 409);
      }
      return ok(result);
    }

    const view = await resolvePairing(db, auth.actor, { learnerId, pairingId, action: parsed.data.action });
    if (!view) return fail("NOT_FOUND", "Pairing not found", 404);
    return ok(view);
  });
}
