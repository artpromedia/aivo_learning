/**
 * Web → assessment-svc bridge for the parent assessment.
 *
 * The web app captures the instrument into its own `learner_assessments` store.
 * assessment-svc owns the canonical `parent_assessments` (which the insight
 * engine + baseline read). This helper pushes the web answers across so the two
 * stop drifting — closing the orphan the audit flagged.
 *
 * Best-effort and SAFE TO CALL OFTEN:
 *   - No-op when ASSESSMENT_SVC_URL is unset (PGlite mode) → web keeps working.
 *   - No-op until the three canonical communication fields are present, because
 *     assessment-svc's parent endpoint requires them (avoids a 400 + premature
 *     rows). Once present, each sync records a canonical submission (the service
 *     is append-only); the insight route reads the most recent completed row,
 *     and the submission history is intentionally preserved.
 *   - Never throws: a sync failure must not break the learner's save.
 */
import type { SessionData } from "@/lib/auth/session";
import { serviceBaseUrl } from "@/lib/services/registry";
import { mintServiceToken } from "@/lib/services/auth";

export interface SyncResult {
  synced: boolean;
  reason?: string;
}

export async function syncParentAssessmentToService(args: {
  session: SessionData;
  learnerId: string;
  answers: Record<string, unknown>;
}): Promise<SyncResult> {
  const base = serviceBaseUrl("assessment");
  if (!base) return { synced: false, reason: "service_unconfigured" };

  const a = args.answers;
  const str = (k: string): string | undefined => (typeof a[k] === "string" ? (a[k] as string) : undefined);
  const arr = (k: string): string[] | undefined =>
    Array.isArray(a[k]) ? (a[k] as unknown[]).filter((x): x is string => typeof x === "string") : undefined;

  const communicationMode = str("communicationMode.mode");
  // The web instrument offers a finer-grained option set than assessment-svc's
  // canonical enums; map the extras to their nearest canonical value so the
  // sync is never rejected by schema validation (the raw answers still travel
  // untouched in additionalResponses, so no fidelity is lost downstream).
  const DEVICE_CANONICAL: Record<string, string> = {
    with_prompts: "guided",
    hand_over_hand: "partner_assisted",
  };
  const RESPONSE_CANONICAL: Record<string, string> = {
    eye_gaze: "touch_select",
  };
  const rawDevice = str("deviceInteraction.mode");
  const rawResponse = str("responseMethod.method");
  const deviceInteraction = rawDevice ? (DEVICE_CANONICAL[rawDevice] ?? rawDevice) : rawDevice;
  const responseMethod = rawResponse ? (RESPONSE_CANONICAL[rawResponse] ?? rawResponse) : rawResponse;
  // assessment-svc requires these three; hold the sync until they exist.
  if (!communicationMode || !deviceInteraction || !responseMethod) {
    return { synced: false, reason: "incomplete" };
  }

  const token = await mintServiceToken(args.session);
  if (!token) return { synced: false, reason: "no_token" };

  try {
    const res = await fetch(`${base}/api/assessments/parent`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({
        learnerId: args.learnerId,
        communicationMode,
        deviceInteraction,
        responseMethod,
        diagnoses: arr("diagnoses.list") ?? [],
        // The full `${section}.${field}` bag — assessment-svc normalizes it into
        // the versioned canonical envelope via normalizeToCanonical.
        additionalResponses: a,
        sourcePlatform: "web",
      }),
    });
    return { synced: res.ok, reason: res.ok ? undefined : `status_${res.status}` };
  } catch {
    return { synced: false, reason: "unreachable" };
  }
}
