export interface SpeechCapturePolicy {
  allowed: boolean;
  reason: string | null;
  responseLanguage: string | null;
}

export type SpeechCaptureContext =
  | { kind: "lesson"; sessionId: string; turnId: string }
  | { kind: "homework"; homeworkSessionId: string; problemIndex: number }
  | { kind: "homework_intake" };

export async function getSpeechCapturePolicyForContext(
  context: SpeechCaptureContext,
  signal?: AbortSignal,
): Promise<SpeechCapturePolicy | null> {
  const query = new URLSearchParams();
  if (context.kind === "lesson") {
    query.set("sessionId", context.sessionId);
    query.set("turnId", context.turnId);
  } else if (context.kind === "homework") {
    query.set("context", "homework");
    query.set("homeworkSessionId", context.homeworkSessionId);
    query.set("problemIndex", String(context.problemIndex));
  } else {
    query.set("context", "homework_intake");
  }

  try {
    const response = await fetch(
      `/api/bff/family/api/family/learner/capture-policy?${query.toString()}`,
      { credentials: "same-origin", cache: "no-store", signal },
    );
    if (!response.ok) return null;
    const payload = (await response.json()) as Partial<SpeechCapturePolicy>;
    if (typeof payload.allowed !== "boolean") return null;
    return {
      allowed: payload.allowed,
      reason: typeof payload.reason === "string" ? payload.reason : null,
      responseLanguage:
        typeof payload.responseLanguage === "string" ? payload.responseLanguage : null,
    };
  } catch {
    return null;
  }
}

export function getSpeechCapturePolicy(
  sessionId: string,
  turnId: string,
  signal?: AbortSignal,
): Promise<SpeechCapturePolicy | null> {
  return getSpeechCapturePolicyForContext(
    { kind: "lesson", sessionId, turnId },
    signal,
  );
}
