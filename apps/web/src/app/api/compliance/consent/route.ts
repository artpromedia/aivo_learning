import { z } from "zod";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { assertCanReadLearner } from "@/server/core/scope";
import { getDb } from "@/server/db/client";
import { recordConsent, revokeConsent } from "@/server/services/compliance/consent";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  action: z.enum(["grant", "revoke"]),
  learnerId: z.string().min(1),
  guardianId: z.string().min(1).optional(),
  method: z.enum(["signed_form", "credit_card", "gov_id", "district_authority"]).optional(),
  scope: z.string().max(200).optional(),
  evidenceRef: z.string().max(200).optional(),
});

/** Grant or revoke a learner's COPPA consent. Scoped: a parent may only act on their own learner. */
export async function POST(req: Request) {
  return guard(async () => {
    const auth = await authorize("iep:read"); // staff + guardians; scope enforced below
    if (auth instanceof NextResponse) return auth;
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();
    if (!(await assertCanReadLearner(db, auth.actor, parsed.data.learnerId))) return fail("FORBIDDEN", "Not permitted for this learner", 403);

    if (parsed.data.action === "revoke") return ok(await revokeConsent(db, auth.actor, parsed.data.learnerId));
    // A guardian granting consent for their OWN learner is the guardian of record — default the
    // guardianId to the signed-in actor so onboarding doesn't have to surface the parent's own id.
    // Staff/admin acting on a learner's behalf must name the guardian explicitly.
    const guardianId = parsed.data.guardianId
      ?? (auth.actor.role === "parent" || auth.actor.role === "caregiver" ? auth.actor.id : undefined);
    if (!guardianId) return fail("VALIDATION", "guardianId required to grant", 400);
    return ok(await recordConsent(db, auth.actor, { learnerId: parsed.data.learnerId, guardianId, method: parsed.data.method ?? "district_authority", scope: parsed.data.scope, evidenceRef: parsed.data.evidenceRef }));
  });
}
