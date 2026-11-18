import {
  SPEECH_CAPTURE_MAX_BYTES,
  SpeechAttemptReceiptSchema,
  StageSpeechAttemptRequestSchema,
  StageSpeechAttemptResultSchema,
  type StageSpeechAttemptResult,
} from "@aivo/tutor-surface-protocol";
import { STAGE_CAPTURE_CLIENT_BUILD } from "@aivo/stage-runtime";

export const DEFAULT_APPROVED_WEB_CAPTURE_BUILDS = [
  "web-stage@1",
  "web-homework@1",
  "mobile-stage@1",
] as const;

export function isApprovedWebCaptureBuild(
  captureBuild: unknown,
  env: Record<string, string | undefined> = process.env as Record<string, string | undefined>,
): boolean {
  if (typeof captureBuild !== "string") return false;
  const trimmed = captureBuild.trim();
  if (!trimmed || trimmed.length > 128) return false;
  const raw = (env.SPEECH_CAPTURE_APPROVED_BUILDS ?? "").trim();
  const approved = raw
    ? raw
        .split(",")
        .map((entry) => entry.trim())
        .filter(Boolean)
    : [...DEFAULT_APPROVED_WEB_CAPTURE_BUILDS];
  return approved.includes(trimmed);
}

export type StageSpeechRefusal =
  | "no-consent"
  | "service-unavailable"
  | "unsupported"
  | "too-large"
  | "revoked"
  | "upload-failed";
export interface StageSpeechActor {
  userId: string;
  role: string;
  tenantId?: string;
}
export interface StageSpeechDeps {
  captureEnabled: boolean;
  isCaptureEnabled?: () => Promise<boolean> | boolean;
  consented(tenantId: string, learnerId: string): Promise<boolean>;
  baseUrl: string | null;
  token(): Promise<string | null>;
  fetch: typeof fetch;
  captureBuild?: string | null;
  approvedCaptureBuild?: boolean;
  signal?: AbortSignal;
  degradedTranscriptSafe?: boolean;
  includeAcousticEvidence?: boolean;
}
type Outcome =
  | { status: 200; body: StageSpeechAttemptResult }
  | { status: number; body: { reason: StageSpeechRefusal | "unauthorized" | "invalid"; retryable: boolean } };
const refuse = (
  status: number,
  reason: StageSpeechRefusal | "unauthorized" | "invalid",
  retryable = false,
): Outcome => ({ status, body: { reason, retryable } });

/**
 * Stage-bound assessed speech (B10 §2.1 & Workstream 4).
 * Enforces all 4 server gates (tenant flag + kill switch, active (tenantId, learnerId)
 * guardian speech_capture consent, supported locale + bound provider, and approved
 * capture client build), holds audio strictly in an ephemeral zeroed memory buffer,
 * and re-verifies flag + consent after evaluation so mid-capture revocation fails closed.
 */
export async function submitStageSpeechAttempt(
  actor: StageSpeechActor | null,
  raw: unknown,
  deps: StageSpeechDeps,
): Promise<Outcome> {
  if (!actor || actor.role !== "learner") return refuse(401, "unauthorized");
  if (deps.signal?.aborted) return refuse(403, "revoked");
  if (deps.approvedCaptureBuild === false) return refuse(422, "unsupported");
  const resolvedBuild = deps.captureBuild === undefined ? STAGE_CAPTURE_CLIENT_BUILD : deps.captureBuild;
  if (!isApprovedWebCaptureBuild(resolvedBuild)) return refuse(422, "unsupported");

  const parsed = StageSpeechAttemptRequestSchema.safeParse(raw);
  if (!parsed.success) return refuse(400, "invalid");
  const body = parsed.data;

  let ephemeralAudio: Buffer = Buffer.alloc(0);
  try {
    if (Math.floor((body.audioBase64.length * 3) / 4) > SPEECH_CAPTURE_MAX_BYTES) {
      return refuse(413, "too-large");
    }
    ephemeralAudio = Buffer.from(body.audioBase64, "base64");
    if (ephemeralAudio.byteLength > SPEECH_CAPTURE_MAX_BYTES) {
      return refuse(413, "too-large");
    }

    const enabledBefore =
      deps.captureEnabled && (deps.isCaptureEnabled ? await deps.isCaptureEnabled() : true);
    if (!enabledBefore || !actor.tenantId || !(await deps.consented(actor.tenantId, actor.userId))) {
      return refuse(403, "no-consent");
    }
    if (!deps.baseUrl) return refuse(503, "service-unavailable", true);
    const token = await deps.token();
    if (!token) return refuse(401, "unauthorized");
    if (deps.signal?.aborted) return refuse(403, "revoked");

    const outboundAudioBase64 = ephemeralAudio.toString("base64");
    // Immediately scrub decoded PCM/Opus bytes in web BFF memory once serialized for transit.
    ephemeralAudio.fill(0);

    let response: Response;
    try {
      response = await deps.fetch(`${deps.baseUrl}/api/speech-eval/attempts`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${token}`,
          "x-aivo-user": actor.userId,
          "x-aivo-active-role": actor.role,
          "x-aivo-capture-build": resolvedBuild!,
        },
        body: JSON.stringify({
          learnerId: actor.userId,
          sessionId: body.ref.sessionId,
          stepId: body.ref.problemId,
          targetLang: body.locale,
          attemptKey: body.commandId,
          audioBase64: outboundAudioBase64,
          mimeType: body.mimeType,
          captureBuild: resolvedBuild,
        }),
        cache: "no-store",
        ...(deps.signal ? { signal: deps.signal } : {}),
      });
    } catch {
      if (deps.signal?.aborted) return refuse(403, "revoked");
      return refuse(503, "service-unavailable", true);
    }

    if (deps.signal?.aborted || response.status === 499) return refuse(403, "revoked");
    if (response.status === 403) return refuse(403, "revoked");
    if (response.status === 400 || response.status === 404 || response.status === 422) {
      return refuse(422, "unsupported");
    }
    if (!response.ok) return refuse(503, "service-unavailable", response.status >= 500);

    // Re-verify tenant flag + active guardian speech_capture consent after upstream evaluation
    // so mid-flight revocation or kill switch never surfaces an accepted receipt to the client.
    const enabledAfter =
      deps.captureEnabled && (deps.isCaptureEnabled ? await deps.isCaptureEnabled() : true);
    if (!enabledAfter || !(await deps.consented(actor.tenantId, actor.userId))) {
      return refuse(403, "revoked");
    }

    const upstream = (await response.json().catch(() => null)) as {
      status?: unknown;
      transcript?: unknown;
      receipt?: unknown;
      binding?: { learnerId?: unknown; sessionId?: unknown; stepId?: unknown; attemptKey?: unknown };
    } | null;
    const receipt = SpeechAttemptReceiptSchema.safeParse(
      upstream?.receipt
        ? {
            version: (upstream.receipt as { version?: unknown }).version,
            attemptId: (upstream.receipt as { attemptId?: unknown }).attemptId,
            digest: (upstream.receipt as { digest?: unknown }).digest,
          }
        : null,
    );
    const binding = upstream?.binding;
    if (
      !receipt.success ||
      binding?.learnerId !== actor.userId ||
      binding.sessionId !== body.ref.sessionId ||
      binding.stepId !== body.ref.problemId ||
      binding.attemptKey !== body.commandId
    ) {
      return refuse(502, "upload-failed");
    }
    const result = StageSpeechAttemptResultSchema.safeParse({
      ref: body.ref,
      commandId: body.commandId,
      status: upstream?.status,
      receipt: receipt.data,
      transcript: typeof upstream?.transcript === "string" ? upstream.transcript.slice(0, 2000) : null,
    });
    return result.success ? { status: 200, body: result.data } : refuse(502, "upload-failed");
  } finally {
    if (ephemeralAudio.length > 0) ephemeralAudio.fill(0);
  }
}

/** `consented` is the org flag AND the learner's recorded speech_capture consent, read server-side for every client. */
export interface StageSpeechCapabilities {
  policyVersion: string | null;
  languages: string[];
  consented: boolean;
  acousticEvidence?: boolean;
}

/**
 * `/capabilities` governs assessed language support on a bound, non-mock provider.
 * Allows `state === "live" || state === "degraded"` when the degraded scorer is
 * explicitly transcript/non-acoustic safe (`scoringMethod.grade === "degraded"` or
 * `deps.degradedTranscriptSafe === true`), while keeping `acousticEvidence: false`
 * whenever real speech capture is off or degraded.
 */
export async function readStageSpeechCapabilities(
  actor: StageSpeechActor | null,
  deps: Omit<StageSpeechDeps, "consented"> & {
    consented(tenantId: string, learnerId: string): Promise<boolean>;
  },
): Promise<{ status: number; body: StageSpeechCapabilities | { reason: string } }> {
  if (!actor || actor.role !== "learner") return { status: 401, body: { reason: "unauthorized" } };
  const buildOk =
    deps.approvedCaptureBuild !== false &&
    isApprovedWebCaptureBuild(deps.captureBuild === undefined ? STAGE_CAPTURE_CLIENT_BUILD : deps.captureBuild);
  const consented =
    deps.captureEnabled && buildOk && !!actor.tenantId && (await deps.consented(actor.tenantId, actor.userId));
  const withAcoustic = (payload: {
    policyVersion: string | null;
    languages: string[];
    consented: boolean;
    acoustic: boolean;
  }): StageSpeechCapabilities =>
    deps.includeAcousticEvidence
      ? {
          policyVersion: payload.policyVersion,
          languages: payload.languages,
          consented: payload.consented,
          acousticEvidence: payload.acoustic,
        }
      : {
          policyVersion: payload.policyVersion,
          languages: payload.languages,
          consented: payload.consented,
        };

  const none = {
    status: 200,
    body: withAcoustic({ policyVersion: null, languages: [], consented, acoustic: false }),
  };
  if (!consented) return none;
  if (!deps.baseUrl) return none;
  const token = await deps.token();
  if (!token) return none;
  const resolvedBuild = (deps.captureBuild ?? STAGE_CAPTURE_CLIENT_BUILD) as string;
  try {
    const response = await deps.fetch(`${deps.baseUrl}/api/speech-eval/capabilities`, {
      headers: {
        authorization: `Bearer ${token}`,
        "x-aivo-capture-build": resolvedBuild,
      },
      cache: "no-store",
    });
    if (!response.ok) return none;
    const body = (await response.json()) as {
      mode?: unknown;
      provider?: { bound?: unknown };
      scoringMethod?: { id?: unknown; version?: unknown; grade?: unknown };
      languages?: Array<{ language?: unknown; state?: unknown }>;
    };
    if (
      body.mode !== "live" ||
      body.provider?.bound !== true ||
      typeof body.scoringMethod?.id !== "string" ||
      typeof body.scoringMethod.version !== "string"
    ) {
      return none;
    }
    const scorerIsDegradedSafe =
      body.scoringMethod.grade === "degraded" || deps.degradedTranscriptSafe === true;
    const eligibleEntries = (body.languages ?? []).filter(
      (entry) =>
        typeof entry.language === "string" &&
        (entry.state === "live" || (scorerIsDegradedSafe && entry.state === "degraded")),
    );
    const languages = eligibleEntries.map((entry) => entry.language as string).slice(0, 64);
    const allLiveAcoustic =
      languages.length > 0 &&
      body.scoringMethod.grade !== "degraded" &&
      eligibleEntries.every((entry) => entry.state === "live");
    const policyVersion = `${body.scoringMethod.id}@${body.scoringMethod.version}`
      .replace(/[^A-Za-z0-9_.:-]/g, "-")
      .slice(0, 160);
    return {
      status: 200,
      body: withAcoustic({
        policyVersion: languages.length > 0 ? policyVersion : null,
        languages,
        consented,
        acoustic: allLiveAcoustic,
      }),
    };
  } catch {
    return none;
  }
}
