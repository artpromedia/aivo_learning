import { z } from "zod";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { assertCanReadLearner } from "@/server/core/scope";
import { getDb } from "@/server/db/client";
import {
  ConsentValidationError,
  hasActiveConsent,
  hasThirdPartyAiConsent,
  recordConsent,
  resolveConsentDecisionAuthority,
  revokeConsent,
  setThirdPartyAiConsent,
} from "@/server/services/compliance/consent";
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

/**
 * Grant or withdraw a learner's consent, or set the third-party-AI opt-in.
 *
 * DECISION AUTHORITY, not read scope. `iep:read` + "can read this learner" used
 * to be the whole gate, which let a teacher, therapist, caregiver or any admin
 * role grant consent (naming any guardian) or withdraw a guardian's. The
 * caller must now hold authority over THIS learner's consent
 * (`resolveConsentDecisionAuthority`):
 *
 *   guardian  a parent on the learner's record. The guardian of record is the
 *             signed-in actor; a `guardianId` naming anyone else is refused.
 *             Grants by a verifiable parental method (default
 *             in_app_attestation), sets the AI opt-in, and withdraws —
 *             ending every active decision for the learner.
 *   district  a district / school admin of the learner's tenant: the
 *             ORGANISATION's permission, method district_authority only. May
 *             name a guardian only if they are one of the learner's. Withdraws
 *             the organisation's own permission, never a guardian's consent.
 *
 * Anyone else: 403 CONSENT_AUTHORITY_REQUIRED. Scope and method are validated
 * against what the authority may decide (422), and a grant returns a stable
 * receipt — the decision id, authority, method, scope and policy version.
 */
export async function POST(req: Request) {
  return guard(async () => {
    const auth = await authorize("iep:read"); // session + role floor; the decision authority is resolved below
    if (auth instanceof NextResponse) return auth;
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();
    const { learnerId } = parsed.data;

    const decision = await resolveConsentDecisionAuthority(db, auth.actor, learnerId);
    if (!decision) return fail("CONSENT_AUTHORITY_REQUIRED", "Not permitted to decide consent for this learner", 403);
    const { authority, guardianIds } = decision;

    if (parsed.data.action === "revoke") {
      return ok(await revokeConsent(db, auth.actor, learnerId, { decisionAuthority: authority }));
    }
    if (parsed.data.action === "set_ai_processing") {
      if (typeof parsed.data.allowed !== "boolean") return fail("VALIDATION", "allowed required for set_ai_processing", 400);
      // The third-party-AI opt-in is a guardian's decision; the organisation's
      // permission cannot carry it.
      if (authority !== "guardian") return fail("CONSENT_AUTHORITY_REQUIRED", "Only a guardian sets the third-party AI permission", 403);
      return ok(await setThirdPartyAiConsent(db, auth.actor, learnerId, parsed.data.allowed, parsed.data.evidenceRef));
    }

    // WHO the decision is recorded for. A guardian decides as themself — a
    // client-supplied id naming someone else is refused, never trusted. The
    // organisation may name a guardian only when they really are one.
    let guardianId: string;
    if (authority === "guardian") {
      if (parsed.data.guardianId && parsed.data.guardianId !== auth.actor.id) {
        return fail("GUARDIAN_MISMATCH", "A guardian records consent as themself", 403);
      }
      guardianId = auth.actor.id;
    } else {
      if (parsed.data.guardianId && !guardianIds.includes(parsed.data.guardianId)) {
        return fail("GUARDIAN_MISMATCH", "guardianId is not a guardian of this learner", 422);
      }
      // The organisation decides; the acting admin is the party of record when
      // no guardian is named.
      guardianId = parsed.data.guardianId ?? auth.actor.id;
    }
    const method = parsed.data.method ?? (authority === "guardian" ? "in_app_attestation" : "district_authority");
    try {
      return ok(
        await recordConsent(db, auth.actor, {
          learnerId,
          guardianId,
          method,
          scope: parsed.data.scope,
          evidenceRef: parsed.data.evidenceRef,
          decisionAuthority: authority,
        }),
      );
    } catch (err) {
      if (err instanceof ConsentValidationError) return fail(err.code, err.message, 422);
      throw err;
    }
  });
}
