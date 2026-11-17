import { SPEECH_CAPTURE_MAX_BYTES, SpeechAttemptReceiptSchema, StageSpeechAttemptRequestSchema, StageSpeechAttemptResultSchema, type StageSpeechAttemptResult } from "@aivo/tutor-surface-protocol";

export type StageSpeechRefusal = "no-consent" | "service-unavailable" | "unsupported" | "too-large" | "revoked" | "upload-failed";
export interface StageSpeechActor { userId: string; role: string; tenantId?: string }
export interface StageSpeechDeps {
  captureEnabled: boolean;
  consented(tenantId: string, learnerId: string): Promise<boolean>;
  baseUrl: string | null;
  token(): Promise<string | null>;
  fetch: typeof fetch;
}
type Outcome = { status: 200; body: StageSpeechAttemptResult } | { status: number; body: { reason: StageSpeechRefusal | "unauthorized" | "invalid"; retryable: boolean } };
const refuse = (status: number, reason: StageSpeechRefusal | "unauthorized" | "invalid", retryable = false): Outcome => ({ status, body: { reason, retryable } });

/**
 * Stage-bound assessed speech (B10 §2.1). The learner is the authenticated actor, never a body field;
 * consent is re-read at upload so a revocation between Record and upload fails closed. Only the
 * versioned receipt and the recorded transcript return to the learner; the audio is not retained here.
 */
export async function submitStageSpeechAttempt(actor: StageSpeechActor | null, raw: unknown, deps: StageSpeechDeps): Promise<Outcome> {
  if (!actor || actor.role !== "learner") return refuse(401, "unauthorized");
  const parsed = StageSpeechAttemptRequestSchema.safeParse(raw);
  if (!parsed.success) return refuse(400, "invalid");
  const body = parsed.data;
  if (Math.floor(body.audioBase64.length * 3 / 4) > SPEECH_CAPTURE_MAX_BYTES) return refuse(413, "too-large");
  if (!deps.captureEnabled || !actor.tenantId || !(await deps.consented(actor.tenantId, actor.userId))) return refuse(403, "no-consent");
  if (!deps.baseUrl) return refuse(503, "service-unavailable", true);
  const token = await deps.token();
  if (!token) return refuse(401, "unauthorized");
  let response: Response;
  try {
    response = await deps.fetch(`${deps.baseUrl}/api/speech-eval/attempts`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}`, "x-aivo-user": actor.userId, "x-aivo-active-role": actor.role },
      body: JSON.stringify({ learnerId: actor.userId, sessionId: body.ref.sessionId, stepId: body.ref.problemId, targetLang: body.locale, attemptKey: body.commandId, audioBase64: body.audioBase64, mimeType: body.mimeType }),
      cache: "no-store",
    });
  } catch { return refuse(503, "service-unavailable", true); }
  if (response.status === 403) return refuse(403, "revoked");
  if (response.status === 400 || response.status === 404) return refuse(422, "unsupported");
  if (!response.ok) return refuse(503, "service-unavailable", response.status >= 500);
  const upstream = await response.json().catch(() => null) as { status?: unknown; transcript?: unknown; receipt?: unknown; binding?: { learnerId?: unknown; sessionId?: unknown; stepId?: unknown; attemptKey?: unknown } } | null;
  const receipt = SpeechAttemptReceiptSchema.safeParse(upstream?.receipt ? { version: (upstream.receipt as { version?: unknown }).version, attemptId: (upstream.receipt as { attemptId?: unknown }).attemptId, digest: (upstream.receipt as { digest?: unknown }).digest } : null);
  const binding = upstream?.binding;
  if (!receipt.success || binding?.learnerId !== actor.userId || binding.sessionId !== body.ref.sessionId || binding.stepId !== body.ref.problemId || binding.attemptKey !== body.commandId) return refuse(502, "upload-failed");
  const result = StageSpeechAttemptResultSchema.safeParse({ ref: body.ref, commandId: body.commandId, status: upstream?.status, receipt: receipt.data, transcript: typeof upstream?.transcript === "string" ? upstream.transcript.slice(0, 2000) : null });
  return result.success ? { status: 200, body: result.data } : refuse(502, "upload-failed");
}

/** `consented` is the org flag AND the learner's recorded speech_capture consent, read server-side for every client. */
export interface StageSpeechCapabilities { policyVersion: string | null; languages: string[]; consented: boolean }
/** `/capabilities` governs assessed language support: only `live` languages on a bound, non-mock provider are offered. */
export async function readStageSpeechCapabilities(actor: StageSpeechActor | null, deps: Omit<StageSpeechDeps, "consented"> & { consented(tenantId: string, learnerId: string): Promise<boolean> }): Promise<{ status: number; body: StageSpeechCapabilities | { reason: string } }> {
  if (!actor || actor.role !== "learner") return { status: 401, body: { reason: "unauthorized" } };
  const consented = deps.captureEnabled && !!actor.tenantId && await deps.consented(actor.tenantId, actor.userId);
  const none = { status: 200, body: { policyVersion: null, languages: [], consented } };
  if (!consented) return none;
  if (!deps.baseUrl) return none;
  const token = await deps.token();
  if (!token) return none;
  try {
    const response = await deps.fetch(`${deps.baseUrl}/api/speech-eval/capabilities`, { headers: { authorization: `Bearer ${token}` }, cache: "no-store" });
    if (!response.ok) return none;
    const body = await response.json() as { mode?: unknown; provider?: { bound?: unknown }; scoringMethod?: { id?: unknown; version?: unknown }; languages?: Array<{ language?: unknown; state?: unknown }> };
    if (body.mode !== "live" || body.provider?.bound !== true || typeof body.scoringMethod?.id !== "string" || typeof body.scoringMethod.version !== "string") return none;
    const languages = (body.languages ?? []).filter((entry) => entry.state === "live" && typeof entry.language === "string").map((entry) => entry.language as string).slice(0, 64);
    const policyVersion = `${body.scoringMethod.id}@${body.scoringMethod.version}`.replace(/[^A-Za-z0-9_.:-]/g, "-").slice(0, 160);
    return { status: 200, body: { policyVersion, languages, consented } };
  } catch { return none; }
}
