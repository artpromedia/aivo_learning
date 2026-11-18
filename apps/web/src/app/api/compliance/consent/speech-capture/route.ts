import { z } from "zod";
import { NextResponse } from "next/server";
import { authorize, fail, guard, ok } from "@/server/core/http";
import { assertCanReadLearner } from "@/server/core/scope";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import {
  getSpeechCaptureConsentRecord,
  hasActiveConsent,
  resolveConsentDecisionAuthority,
  setSpeechCaptureConsent,
} from "@/server/services/compliance/consent";
import { resolveWebTenantFlags } from "@/server/services/tenant-flags";
import { resolveSession } from "@/lib/auth/session";
import { mintServiceToken } from "@/lib/services/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function currentAccessToken(): Promise<string | null> {
  const { session } = await resolveSession();
  if (!session) return null;
  return session.accessToken ?? (await mintServiceToken(session));
}

const PutBody = z.object({
  learnerId: z.string().min(1),
  evidenceRef: z.string().max(200).optional(),
});

/**
 * Canonical web BFF speech-capture consent endpoint unifying local web COPPA
 * ledger, `family-svc` `/api/family/learners/:learnerId/speech-capture/consent`,
 * `data-governance-svc`, and `speech-eval-svc`.
 */
export async function GET(req: Request) {
  return guard(async () => {
    const auth = await authorize("iep:read");
    if (auth instanceof NextResponse) return auth;
    const learnerId = new URL(req.url).searchParams.get("learnerId")?.trim() ?? "";
    if (!learnerId) return fail("VALIDATION", "learnerId required", 400);
    const db = await getDb();
    if (!(await assertCanReadLearner(db, auth.actor, learnerId))) {
      return fail("FORBIDDEN", "Not permitted for this learner", 403);
    }
    const accessToken = await currentAccessToken();
    const [baseActive, flags, consent] = await Promise.all([
      hasActiveConsent(db, auth.actor.tenantId, learnerId),
      resolveWebTenantFlags(auth.actor.tenantId),
      getSpeechCaptureConsentRecord(db, auth.actor.tenantId, learnerId, { accessToken }),
    ]);
    return ok({
      learnerId,
      tenantId: auth.actor.tenantId,
      baseConsentActive: baseActive,
      stageRealSpeechCaptureEnabled: flags.stageRealSpeechCapture,
      consent,
    });
  });
}

export async function PUT(req: Request) {
  return guard(async () => {
    const auth = await authorize("iep:read");
    if (auth instanceof NextResponse) return auth;
    const parsed = await parseJson(req, PutBody);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();
    const { learnerId, evidenceRef } = parsed.data;

    const decision = await resolveConsentDecisionAuthority(db, auth.actor, learnerId);
    if (!decision || decision.authority !== "guardian") {
      return fail("CONSENT_AUTHORITY_REQUIRED", "Only a guardian may grant speech capture consent", 403);
    }
    const accessToken = await currentAccessToken();
    const [result, flags] = await Promise.all([
      setSpeechCaptureConsent(
        db,
        auth.actor,
        learnerId,
        true,
        evidenceRef ?? "settings-web:parent-privacy-consent:speech-capture",
        { accessToken },
      ),
      resolveWebTenantFlags(auth.actor.tenantId),
    ]);
    if (!result.updated) {
      return fail("BASE_CONSENT_REQUIRED", "Grant base parental consent for this learner before enabling speech capture", 409);
    }
    return ok({
      learnerId,
      tenantId: auth.actor.tenantId,
      stageRealSpeechCaptureEnabled: flags.stageRealSpeechCapture,
      consent: result.consent,
    });
  });
}

export async function DELETE(req: Request) {
  return guard(async () => {
    const auth = await authorize("iep:read");
    if (auth instanceof NextResponse) return auth;
    const url = new URL(req.url);
    const learnerId = url.searchParams.get("learnerId")?.trim() ?? "";
    if (!learnerId) return fail("VALIDATION", "learnerId required", 400);
    const db = await getDb();

    const decision = await resolveConsentDecisionAuthority(db, auth.actor, learnerId);
    if (!decision || decision.authority !== "guardian") {
      return fail("CONSENT_AUTHORITY_REQUIRED", "Only a guardian may withdraw speech capture consent", 403);
    }
    const accessToken = await currentAccessToken();
    const [result, flags] = await Promise.all([
      setSpeechCaptureConsent(
        db,
        auth.actor,
        learnerId,
        false,
        "settings-web:parent-privacy-consent:speech-capture:revoked",
        { accessToken },
      ),
      resolveWebTenantFlags(auth.actor.tenantId),
    ]);
    return ok({
      learnerId,
      tenantId: auth.actor.tenantId,
      stageRealSpeechCaptureEnabled: flags.stageRealSpeechCapture,
      revoked: result.updated,
      consent: result.consent,
    });
  });
}
