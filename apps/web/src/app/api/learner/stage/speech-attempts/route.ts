import { NextResponse } from "next/server";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { resolveSession } from "@/lib/auth/session";
import { isImpersonationSessionData } from "@/lib/auth/impersonation-policy";
import { mintServiceToken, verifyServiceToken } from "@/lib/services/auth";
import { getDb } from "@/server/db/client";
import { hasSpeechCaptureConsent } from "@/server/services/compliance/consent";
import { readStageSpeechCapabilities, submitStageSpeechAttempt, type StageSpeechActor, type StageSpeechDeps } from "@/server/services/stage-speech";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function context(request: Request): Promise<{ actor: StageSpeechActor | null; impersonating: boolean; deps: StageSpeechDeps }> {
  const resolution = await resolveSession();
  let session = resolution.session;
  if (!session) {
    const presented = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
    const claims = presented ? await verifyServiceToken(presented) : null;
    if (claims) session = { userId: claims.userId, role: claims.role, tenantId: claims.tenantId, accessToken: presented };
  }
  const flags = resolveEnterpriseFlags(process.env as Record<string, string | undefined>);
  return {
    actor: session ? { userId: session.userId, role: session.role, tenantId: session.tenantId } : null,
    impersonating: !!session && isImpersonationSessionData(session),
    deps: {
      captureEnabled: flags.stageRealSpeechCapture,
      consented: async (tenantId, learnerId) => hasSpeechCaptureConsent(await getDb(), tenantId, learnerId),
      baseUrl: (process.env.SPEECH_EVAL_SVC_URL ?? "").trim().replace(/\/+$/, "") || null,
      token: async () => session ? session.accessToken ?? await mintServiceToken(session) : null,
      fetch,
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
