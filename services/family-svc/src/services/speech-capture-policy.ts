import { and, desc, eq, inArray } from "drizzle-orm";
import { consents, learners, lessonSessions } from "@aivo/db";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";

/** Rechecked at upload, using the current persisted turn, purpose consent and response language. */
export async function readSpeechCapturePolicy(
  db: any,
  learnerId: string,
  input: { sessionId?: string; turnId?: string; legacy?: string },
) {
  const [learner] = await db
    .select()
    .from(learners)
    .where(eq(learners.id, learnerId));
  const denied = (reason: string) => ({
    version: "speech-capture/v1",
    allowed: false,
    reason,
    learnerId,
    tenantId: learner?.tenantId ?? null,
    responseLanguage: null,
  });
  if (
    !learner?.tenantId ||
    !resolveEnterpriseFlags(process.env).stageRealSpeechCapture
  )
    return denied("organization_disabled");
  const subjects = [learner.id, learner.userId].filter(Boolean);
  const [consent] = await db
    .select()
    .from(consents)
    .where(
      and(
        inArray(consents.subjectId, subjects),
        eq(consents.tenantId, learner.tenantId),
        eq(consents.consentType, "speech_capture"),
      ),
    )
    .orderBy(desc(consents.createdAt))
    .limit(1);
  const now = new Date();
  if (
    !consent?.granted ||
    consent.revokedAt ||
    (consent.effectiveFrom && consent.effectiveFrom > now) ||
    (consent.effectiveUntil && consent.effectiveUntil <= now)
  )
    return denied("purpose_consent_required");
  if (
    input.legacy === "true" &&
    !input.sessionId &&
    !input.turnId &&
    (process.env.AIVO_LEGACY_SPEECH_UPLOADS ?? "on").toLowerCase() === "on"
  ) {
    // Compatibility for the shipped hook: current organization/purpose consent
    // is still authoritative, but this shape cannot attest a capture generation.
    return {
      version: "speech-capture/legacy-v1",
      allowed: true,
      reason: "legacy_client_compatibility",
      learnerId,
      tenantId: learner.tenantId,
      responseLanguage: null,
    };
  }
  if (
    !input.sessionId ||
    !/^[0-9a-f-]{36}$/i.test(input.sessionId) ||
    !input.turnId
  )
    return denied("session_context_required");
  const [session] = await db
    .select()
    .from(lessonSessions)
    .where(
      and(
        eq(lessonSessions.id, input.sessionId),
        eq(lessonSessions.learnerId, learnerId),
        eq(lessonSessions.tenantId, learner.tenantId),
      ),
    );
  const shell = session?.sessionData?.lessonShell;
  const step = shell?.lesson?.steps?.[shell?.state?.stepIndex];
  if (
    session?.status !== "IN_PROGRESS" ||
    shell?.state?.paused ||
    step?.id !== input.turnId
  )
    return denied("capture_turn_inactive");
  const method = shell?.state?.responseMethod ?? step?.responseMethod;
  if (step?.kind !== "speak" && method !== "voice")
    return denied("response_method_not_permitted");
  const responseLanguage =
    shell?.lesson?.languages?.responseLanguage ??
    session?.qualityGateResult?.languageContext?.responseLanguage ??
    null;
  if (typeof responseLanguage !== "string" || !responseLanguage.trim())
    return denied("response_language_unavailable");
  return {
    version: "speech-capture/v1",
    allowed: true,
    reason: "permitted",
    learnerId,
    tenantId: learner.tenantId,
    sessionId: session.id,
    turnId: step.id,
    responseLanguage,
  };
}
