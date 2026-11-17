import { StageSpeechAttemptResultSchema, type StageSpeechAttemptRequest, type StageSpeechAttemptResult } from "@aivo/tutor-surface-protocol";
import type { CaptureFailure } from "@aivo/stage-runtime/learner";
import { apiUrl, authHeaders } from "./wire/base";

export type StageSpeechUpload = { ok: true; result: StageSpeechAttemptResult } | { ok: false; reason: CaptureFailure; retryable: boolean };
const REASONS: Record<string, CaptureFailure> = { "no-consent": "no-consent", revoked: "revoked", "too-large": "too-large", unsupported: "unsupported", "service-unavailable": "service-unavailable" };

/** Shared by web and the Expo alias: the authenticated first-party route binds the learner; retries reuse the same `commandId`. */
export async function uploadStageSpeechAttempt(body: StageSpeechAttemptRequest, signal?: AbortSignal): Promise<StageSpeechUpload> {
  let response: Response;
  try {
    response = await fetch(apiUrl("/api/learner/stage/speech-attempts"), { method: "POST", headers: { "content-type": "application/json", ...authHeaders() }, body: JSON.stringify(body), cache: "no-store", credentials: "same-origin", signal });
  } catch { return { ok: false, reason: "offline", retryable: true }; }
  const json = await response.json().catch(() => null) as { reason?: string; retryable?: boolean } | null;
  if (!response.ok) return { ok: false, reason: REASONS[json?.reason ?? ""] ?? "upload-failed", retryable: json?.retryable === true };
  const parsed = StageSpeechAttemptResultSchema.safeParse(json);
  if (!parsed.success || parsed.data.commandId !== body.commandId || parsed.data.ref.sessionId !== body.ref.sessionId || parsed.data.ref.problemId !== body.ref.problemId || parsed.data.ref.revision !== body.ref.revision) return { ok: false, reason: "upload-failed", retryable: false };
  return { ok: true, result: parsed.data };
}

export interface StageSpeechCapabilities { policyVersion: string | null; languages: string[]; consented: boolean }
/** Assessed capture is offered only for `live` languages reported by `/capabilities`; any failure reads as unavailable. */
export async function getStageSpeechCapabilities(signal?: AbortSignal): Promise<StageSpeechCapabilities> {
  try {
    const response = await fetch(apiUrl("/api/learner/stage/speech-attempts"), { headers: authHeaders(), cache: "no-store", credentials: "same-origin", signal });
    if (!response.ok) return { policyVersion: null, languages: [], consented: false };
    const body = await response.json() as Partial<StageSpeechCapabilities>;
    return { policyVersion: typeof body.policyVersion === "string" ? body.policyVersion : null, languages: Array.isArray(body.languages) ? body.languages.filter((value): value is string => typeof value === "string").slice(0, 64) : [], consented: body.consented === true };
  } catch { return { policyVersion: null, languages: [], consented: false }; }
}
