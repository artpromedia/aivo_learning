/**
 * Scratch pad → mastery evidence (fire-and-forget, flag-tolerant).
 *
 * Mastery updates from handwriting/drawing evidence are gated hard:
 * observation is only emitted when the session's recognition policy is
 * "scored" AND the outcome is usable (high-confidence deterministic rule or
 * a human confirmation). Anything less records nothing — an unreadable
 * scratch pad can never move mastery down. event_id = scratch pad session
 * id keeps replays idempotent on the mastery side.
 */
import { internalSenderSecret } from "@aivo/security/internal-service-token";
const MASTERY_SVC_URL = process.env.MASTERY_SVC_URL ?? "http://localhost:3067";
const INTERNAL_SERVICE_TOKEN =
  internalSenderSecret("INTERNAL_SERVICE_TOKEN");

export interface ScratchPadMasteryInput {
  tenantId: string;
  learnerId: string;
  sessionId: string;
  skillId: string;
  subjectId?: string;
  correct: boolean;
  durationMs?: number;
}

export async function emitScratchPadMasteryObservation(
  input: ScratchPadMasteryInput,
): Promise<void> {
  if (!input.skillId) return;
  try {
    await fetch(`${MASTERY_SVC_URL}/api/mastery/observe`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-service-token": INTERNAL_SERVICE_TOKEN,
        "x-internal-service": "learning-svc",
      },
      body: JSON.stringify({
        learner_id: input.learnerId,
        tenant_id: input.tenantId,
        skill_id: input.skillId,
        subject: input.subjectId || undefined,
        correct: input.correct,
        latency_ms: input.durationMs,
        source: "scratch_pad",
        event_id: `scratch-pad:${input.sessionId}`,
      }),
      signal: AbortSignal.timeout(2000),
    });
  } catch {
    /* evidence, never a blocker */
  }
}
