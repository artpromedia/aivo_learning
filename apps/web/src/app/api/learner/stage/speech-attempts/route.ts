import { NextResponse } from "next/server";
import { killSwitchEnvVar, readBooleanFromSource } from "@aivo/feature-flags";
import { STAGE_CAPTURE_CLIENT_BUILD } from "@aivo/stage-runtime";
import { resolveSession } from "@/lib/auth/session";
import { isImpersonationSessionData } from "@/lib/auth/impersonation-policy";
import { mintServiceToken, verifyServiceToken } from "@/lib/services/auth";
import { getDb } from "@/server/db/client";
import { hasSpeechCaptureConsent } from "@/server/services/compliance/consent";
import { isWebTenantFlagEnabled, resolveWebTenantFlags } from "@/server/services/tenant-flags";
import {
  isApprovedWebCaptureBuild,
  readStageSpeechCapabilities,
  submitStageSpeechAttempt,
  type StageSpeechActor,
  type StageSpeechDeps,
} from "@/server/services/stage-speech";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isSpeechCaptureKilled(): boolean {
  return readBooleanFromSource(
    process.env as Record<string, string | undefined>,
    killSwitchEnvVar("stageRealSpeechCapture"),
    false,
  );
}

async function context(
  request: Request,
): Promise<{ actor: StageSpeechActor | null; impersonating: boolean; deps: StageSpeechDeps }> {
  const resolution = await resolveSession();
  let session = resolution.session;
  if (!session) {
    const presented = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
    const claims = presented ? await verifyServiceToken(presented) : null;
    if (claims) session = { userId: claims.userId, role: claims.role, tenantId: claims.tenantId, accessToken: presented };
  }
  const flags = await resolveWebTenantFlags(session?.tenantId);
  const headerBuild = request.headers.get("x-aivo-capture-build");
  const captureBuild = headerBuild !== null ? headerBuild : STAGE_CAPTURE_CLIENT_BUILD;
  const resolveToken = async () => (session ? session.accessToken ?? (await mintServiceToken(session)) : null);

  return {
    actor: session ? { userId: session.userId, role: session.role, tenantId: session.tenantId } : null,
    impersonating: !!session && isImpersonationSessionData(session),
    deps: {
      captureEnabled: flags.stageRealSpeechCapture && !isSpeechCaptureKilled(),
      isCaptureEnabled: async () =>
        !isSpeechCaptureKilled() && (await isWebTenantFlagEnabled(session?.tenantId, "stageRealSpeechCapture")),
      consented: async (tenantId, learnerId) =>
        hasSpeechCaptureConsent(await getDb(), tenantId, learnerId, {
          accessToken: await resolveToken(),
        }),
      baseUrl: (process.env.SPEECH_EVAL_SVC_URL ?? "").trim().replace(/\/+$/, "") || null,
      token: resolveToken,
      fetch,
      captureBuild,
      approvedCaptureBuild: isApprovedWebCaptureBuild(captureBuild),
      signal: request.signal,
      degradedTranscriptSafe: true,
      includeAcousticEvidence: true,
    },
  };
}

export async function GET(request: Request) {
  const { actor, impersonating, deps } = await context(request);
  const outcome = await readStageSpeechCapabilities(impersonating ? null : actor, deps);
  return NextResponse.json(outcome.body, { status: outcome.status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const { actor, impersonating, deps } = await context(request);
  if (impersonating) return NextResponse.json({ reason: "unauthorized", retryable: false }, { status: 403 });
  const outcome = await submitStageSpeechAttempt(actor, await request.json().catch(() => null), deps);
  return NextResponse.json(outcome.body, { status: outcome.status, headers: { "Cache-Control": "no-store" } });
}
