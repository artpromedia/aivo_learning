/**
 * B05 (frontend audit F05): the speech/audio consent gate for recorded
 * learner speech. The canonical record is the data-governance `consents`
 * table with consentType "speech_capture" (the same record family-svc's
 * capture policy reads): the LATEST row for the learner (by learners.id or
 * their users.id) must be granted, not revoked, and inside its effective
 * window. No record — or an unreadable one — fails CLOSED: the attempts
 * route refuses with `consent_required`, never a silent capture.
 */
import { and, desc, eq, inArray } from "drizzle-orm";
import { consents, learners } from "@aivo/db";

export const SPEECH_CAPTURE_CONSENT_TYPE = "speech_capture";

export async function hasSpeechCaptureConsent(
  db: any,
  learnerId: string,
  now: Date = new Date(),
): Promise<boolean> {
  const [learner] = await db
    .select({ id: learners.id, userId: learners.userId, tenantId: learners.tenantId })
    .from(learners)
    .where(eq(learners.id, learnerId))
    .limit(1);
  if (!learner) return false;
  const subjectIds = [learner.id, learner.userId].filter(Boolean) as string[];
  const rows = await db
    .select()
    .from(consents)
    .where(and(
      inArray(consents.subjectId, subjectIds),
      eq(consents.consentType, SPEECH_CAPTURE_CONSENT_TYPE),
    ))
    .orderBy(desc(consents.createdAt))
    .limit(1);
  const latest = rows[0];
  if (!latest || !latest.granted || latest.revokedAt) return false;
  if (latest.effectiveFrom && new Date(latest.effectiveFrom) > now) return false;
  if (latest.effectiveUntil && new Date(latest.effectiveUntil) < now) return false;
  return true;
}
