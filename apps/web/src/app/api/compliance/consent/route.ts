import { z } from "zod";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { assertCanReadLearner } from "@/server/core/scope";
import { getDb } from "@/server/db/client";
import {
  ConsentValidationError,
  getSpeechCaptureConsentRecord,
  getThirdPartyAiDecisionFacts,
  hasActiveConsent,
  hasSpeechCaptureConsent,
  hasThirdPartyAiConsent,
  recordConsent,
  resolveConsentDecisionAuthority,
  revokeConsent,
  setSpeechCaptureConsent,
  setThirdPartyAiConsent,
} from "@/server/services/compliance/consent";
import { resolveWebTenantFlags } from "@/server/services/tenant-flags";
import { resolveSession } from "@/lib/auth/session";
import { mintServiceToken } from "@/lib/services/auth";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function currentAccessToken(): Promise<string | null> {
  const { session } = await resolveSession();
  if (!session) return null;
  return session.accessToken ?? (await mintServiceToken(session));
}

/**
 * Current consent state for ONE learner, so the parent-facing control can render
 * the third-party-AI and speech-capture permissions as they actually are (never
 * pre-checked from a guess). Scoped exactly like POST: a parent sees only their
 * own learner.
 *
 * `include=third_party_ai_decision` adds `guardianActive` and
 * `thirdPartyAiEverGranted`: what the parent's one-time third-party-AI question
 * reads (lib/consent/enrollment-ai-consent.ts). The default shape is unchanged.
 */
export async function GET(req: Request) {
  return guard(async () => {
    const auth = await authorize("iep:read");
    if (auth instanceof NextResponse) return auth;
    const url = new URL(req.url);
    const learnerId = url.searchParams.get("learnerId")?.trim() ?? "";
    const include = url.searchParams.get("include");
    const includeSpeech = include === "speech_capture";
    if (!learnerId) return fail("VALIDATION", "learnerId required", 400);
    const db = await getDb();
    if (!(await assertCanReadLearner(db, auth.actor, learnerId))) return fail("FORBIDDEN", "Not permitted for this learner", 403);
    const [active, thirdPartyAi] = await Promise.all([
      hasActiveConsent(db, auth.actor.tenantId, learnerId),
      hasThirdPartyAiConsent(db, auth.actor.tenantId, learnerId),
    ]);
    if (include === "third_party_ai_decision") {
      const decisionFacts = await getThirdPartyAiDecisionFacts(db, auth.actor.tenantId, learnerId);
      return ok({ learnerId, active, thirdPartyAi, ...decisionFacts });
    }
    if (!includeSpeech) {
      return ok({ learnerId, active, thirdPartyAi });
    }
    const accessToken = await currentAccessToken();
    const [flags, consent, speechCapture] = await Promise.all([
      resolveWebTenantFlags(auth.actor.tenantId),
      getSpeechCaptureConsentRecord(db, auth.actor.tenantId, learnerId, { accessToken }),
      hasSpeechCaptureConsent(db, auth.actor.tenantId, learnerId, { accessToken }),
    ]);
    return ok({
      learnerId,
      tenantId: auth.actor.tenantId,
      active,
      thirdPartyAi,
      speechCapture,
      stageRealSpeechCaptureEnabled: flags.stageRealSpeechCapture,
      consent,
    });
  });
}

const Body = z.object({
  // set_ai_processing and set_speech_capture narrow/extend ONLY their specific
  // guardian scope token, without touching the base COPPA grant.
  action: z.enum(["grant", "revoke", "set_ai_processing", "set_speech_capture"]),
  learnerId: z.string().min(1),
  guardianId: z.string().min(1).optional(),
  method: z.enum(["signed_form", "credit_card", "gov_id", "district_authority", "in_app_attestation"]).optional(),
  scope: z.string().max(200).optional(),
  evidenceRef: z.string().max(200).optional(),
  /** set_ai_processing / set_speech_capture: the new permission state. */
  allowed: z.boolean().optional(),
});

/**
 * Grant or withdraw a learner's consent, or set the third-party-AI / speech-capture opt-in.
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
      if (authority !== "guardian") return fail("CONSENT_AUTHORITY_REQUIRED", "Only a guardian sets the third-party AI permission", 403);
      return ok(await setThirdPartyAiConsent(db, auth.actor, learnerId, parsed.data.allowed, parsed.data.evidenceRef));
    }
    if (parsed.data.action === "set_speech_capture") {
      if (typeof parsed.data.allowed !== "boolean") return fail("VALIDATION", "allowed required for set_speech_capture", 400);
      if (authority !== "guardian") return fail("CONSENT_AUTHORITY_REQUIRED", "Only a guardian sets the speech capture permission", 403);
      const accessToken = await currentAccessToken();
      const [result, flags] = await Promise.all([
        setSpeechCaptureConsent(db, auth.actor, learnerId, parsed.data.allowed, parsed.data.evidenceRef, { accessToken }),
        resolveWebTenantFlags(auth.actor.tenantId),
      ]);
      return ok({
        ...result,
        learnerId,
        tenantId: auth.actor.tenantId,
        stageRealSpeechCaptureEnabled: flags.stageRealSpeechCapture,
      });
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
