export interface SpeechCapturePolicy {
  allowed: boolean;
  reason: string | null;
  responseLanguage: string | null;
}

export async function getSpeechCapturePolicy(
  sessionId: string,
  turnId: string,
  signal?: AbortSignal,
): Promise<SpeechCapturePolicy | null> {
  const query = new URLSearchParams({ sessionId, turnId });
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
