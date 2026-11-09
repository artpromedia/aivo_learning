import { z } from "zod";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { assertCanReadLearner } from "@/server/core/scope";
import { getDb } from "@/server/db/client";
import { hasActiveConsent, hasThirdPartyAiConsent, recordConsent, revokeConsent, setThirdPartyAiConsent } from "@/server/services/compliance/consent";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Current consent state for ONE learner, so the parent-facing control can render
 * the third-party-AI permission as it actually is (never pre-checked from a
 * guess). Scoped exactly like POST: a parent sees only their own learner.
 */
export async function GET(req: Request) {
  return guard(async () => {
    const auth = await authorize("iep:read");
    if (auth instanceof NextResponse) return auth;
    const learnerId = new URL(req.url).searchParams.get("learnerId")?.trim() ?? "";
    if (!learnerId) return fail("VALIDATION", "learnerId required", 400);
    const db = await getDb();
    if (!(await assertCanReadLearner(db, auth.actor, learnerId))) return fail("FORBIDDEN", "Not permitted for this learner", 403);
    const [active, thirdPartyAi] = await Promise.all([
      hasActiveConsent(db, auth.actor.tenantId, learnerId),
      hasThirdPartyAiConsent(db, auth.actor.tenantId, learnerId),
    ]);
    return ok({ learnerId, active, thirdPartyAi });
  });
}

const Body = z.object({
  // set_ai_processing narrows/extends ONLY the third-party-AI scope token,
  // without touching the base COPPA grant (activation-v2 Settings revocation).
  action: z.enum(["grant", "revoke", "set_ai_processing"]),
  learnerId: z.string().min(1),
  guardianId: z.string().min(1).optional(),
  method: z.enum(["signed_form", "credit_card", "gov_id", "district_authority", "in_app_attestation"]).optional(),
  scope: z.string().max(200).optional(),
  evidenceRef: z.string().max(200).optional(),
  /** set_ai_processing only: the new third-party-AI permission state. */
  allowed: z.boolean().optional(),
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
    if (parsed.data.action === "set_ai_processing") {
      if (typeof parsed.data.allowed !== "boolean") return fail("VALIDATION", "allowed required for set_ai_processing", 400);
      return ok(await setThirdPartyAiConsent(db, auth.actor, parsed.data.learnerId, parsed.data.allowed, parsed.data.evidenceRef));
    }
    // A guardian granting consent for their OWN learner is the guardian of record — default the
    // guardianId to the signed-in actor so onboarding doesn't have to surface the parent's own id.
    // Staff/admin acting on a learner's behalf must name the guardian explicitly.
    const guardianId = parsed.data.guardianId
      ?? (auth.actor.role === "parent" || auth.actor.role === "caregiver" ? auth.actor.id : undefined);
    if (!guardianId) return fail("VALIDATION", "guardianId required to grant", 400);
    return ok(await recordConsent(db, auth.actor, { learnerId: parsed.data.learnerId, guardianId, method: parsed.data.method ?? "district_authority", scope: parsed.data.scope, evidenceRef: parsed.data.evidenceRef }));
  });
}
