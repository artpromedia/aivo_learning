/**
 * ASR provider interface (Sprint F — completion plan; CC-07 follow-up).
 *
 * Splits the speech-eval-svc evaluate route from a specific transcription
 * backend. The route picks a provider via env at request time and reports
 * service unavailability when no provider is configured.
 *
 *   ASR_PROVIDER=ai-svc   → AiSvcTranscribeProvider — learner audio goes to
 *                            ai-svc's governed POST /api/ai/transcribe over the
 *                            shared internal-service credential (X-Internal-Auth
 *                            + X-Internal-Service + X-Tenant-Id). ai-svc applies
 *                            self-hosted-first routing policy, the per-tenant
 *                            budget ledger and a routing receipt; this service
 *                            holds NO hosted-provider key.
 *   ASR_PROVIDER unset    → NullProvider (returns `unavailable`)
 *
 * NEW-SPEECH-EVAL-DIRECT-HOSTED-ASR: the former OpenAI Whisper / Azure Speech
 * providers (OPENAI_API_KEY / AZURE_SPEECH_KEY) sent learner audio directly
 * to hosted vendors with no receipt, no budget and no self-hosted option.
 * They are REMOVED, not merely deselected: `ASR_PROVIDER=openai|azure` now
 * resolves to the NullProvider with a logged reason, so a stale deployment
 * env can never re-open the direct egress path.
 *
 * Every provider must return either an `ok` transcript or `unavailable`;
 * provider errors never throw out of `transcribe()`. The route converts an
 * unavailable result into a retryable 503 without generating assessment data.
 */
import { internalSenderSecret } from "@aivo/security/internal-service-token";

export interface AsrTranscript {
  text: string;
  language: string;
  durationMs?: number;
}

export type AsrResult =
  | {
      status: "ok";
      transcript: AsrTranscript;
      provider: string;
      /** Provider model identity when the backing service reports one. */
      model?: string;
      /** Real ASR confidence in [0, 1] when the backing service reports one
       *  (ai-svc's transcribe response currently does not — the evaluate
       *  route's not-enough-evidence guard only fires when this exists). */
      confidence?: number;
    }
  | { status: "unavailable"; provider: string; reason: string };

export interface AsrInput {
  learnerAuthorization?: string;
  sessionId?: string;
  turnId?: string;
  captureGeneration?: string;
  /** Raw audio bytes (webm / mp4 / ogg / wav). */
  audio: Buffer;
  /** Original mimetype as advertised by the multipart upload. */
  mimetype: string;
  /** Optional original filename — kept for parity with the multipart part. */
  filename?: string;
  /** BCP-47 language code. */
  language: string;
  /**
   * The verified tenant the hosted spend is attributed to: the caller's JWT
   * `tenantId` claim, or the `x-tenant-id` a peer service asserted under the
   * shared service token. Empty → the provider refuses (no egress without a
   * tenant to charge — ai-svc would refuse too).
   */
  tenantId: string;
}

export interface AsrProvider {
  readonly name: string;
  transcribe(input: AsrInput): Promise<AsrResult>;
}

/** Selector values that still name the retired direct hosted providers. */
export const RETIRED_DIRECT_PROVIDERS = ["openai", "openai-whisper", "azure", "azure-speech"] as const;
export const RETIRED_DIRECT_PROVIDER_REASON = "direct_hosted_asr_removed_use_ai_svc";

const IS_PROD = process.env.NODE_ENV === "production";

class NullProvider implements AsrProvider {
  readonly name = "null";
  constructor(private readonly reason: string = "no_provider_configured") {}
  async transcribe(): Promise<AsrResult> {
    return { status: "unavailable", provider: this.name, reason: this.reason };
  }
}

export interface AiSvcTranscribeOptions {
  /** ai-svc base URL, e.g. http://ai-svc:3004 (no trailing slash needed). */
  baseUrl: string;
  /** INTERNAL_AI_TOKEN — the X-Internal-Auth shared secret. */
  internalToken: string;
  /** Injectable for tests. */
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

interface AiSvcTranscribeResponse {
  transcript?: string;
  language?: string | null;
  model?: string;
  duration_ms?: number | null;
  /** B10: the backing ASR's own confidence in [0, 1], when it reports one. */
  confidence?: number | null;
}

/**
 * ai-svc-backed ASR: the ONLY transcription path. ai-svc owns the provider
 * decision, the tenant budget and the routing receipt; this class only
 * carries the audio to it under the internal-service credential.
 */
export class AiSvcTranscribeProvider implements AsrProvider {
  readonly name = "ai-svc-transcribe";
  private readonly baseUrl: string;
  private readonly internalToken: string;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;

  constructor(opts: AiSvcTranscribeOptions) {
    this.baseUrl = opts.baseUrl.replace(/\/+$/, "");
    this.internalToken = opts.internalToken;
    this.fetchImpl = opts.fetchImpl ?? ((...args: Parameters<typeof fetch>) => fetch(...args));
    this.timeoutMs = opts.timeoutMs ?? 15_000;
  }

  async transcribe(input: AsrInput): Promise<AsrResult> {
    const tenantId = (input.tenantId ?? "").trim();
    if (!tenantId) {
      // No tenant → no hosted egress. ai-svc would answer 400/403 for the
      // same reason; refusing here keeps the bytes in-process.
      return { status: "unavailable", provider: this.name, reason: "tenant_required" };
    }
    if (input.audio.length === 0) {
      return { status: "unavailable", provider: this.name, reason: "empty_audio" };
    }
    if (!input.sessionId || !input.turnId || !input.captureGeneration || !input.language || !input.learnerAuthorization?.startsWith("Bearer ")) return { status: "unavailable", provider: this.name, reason: "capture_context_required" };
    try {
      const res = await this.fetchImpl(`${this.baseUrl}/api/ai/transcribe`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-internal-auth": this.internalToken,
          "x-internal-service": "speech-eval-svc",
          "x-tenant-id": tenantId,
          ...(input.learnerAuthorization ? { "x-aivo-learner-authorization": input.learnerAuthorization } : {}),
        },
        body: JSON.stringify({
          audio_base64: input.audio.toString("base64"),
          session_id: input.sessionId,
          turn_id: input.turnId,
          capture_generation: input.captureGeneration,
          mime_type: input.mimetype || "audio/webm",
          locale: input.language || null,
        }),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      if (!res.ok) {
        return { status: "unavailable", provider: this.name, reason: `http_${res.status}` };
      }
      const json = (await res.json()) as AiSvcTranscribeResponse;
      const text = (json.transcript ?? "").trim();
      if (!text) {
        return { status: "unavailable", provider: this.name, reason: "empty_transcript" };
      }
      return {
        status: "ok",
        provider: this.name,
        transcript: {
          text,
          language: input.language,
          durationMs: typeof json.duration_ms === "number" ? json.duration_ms : undefined,
        },
        // Only a REAL reported confidence is forwarded (the attempts route
        // maps a low one to `uncertain`); absent stays absent — never invented.
        ...(typeof json.confidence === "number" && Number.isFinite(json.confidence) && json.confidence >= 0 && json.confidence <= 1
          ? { confidence: json.confidence }
          : {}),
      };
    } catch (err) {
      return {
        status: "unavailable",
        provider: this.name,
        reason: err instanceof Error ? err.message : String(err),
      };
    }
  }
}

let _instance: AsrProvider | null = null;

function resolveInternalAiToken(): string {
  const configured = (process.env.INTERNAL_AI_TOKEN ?? "").trim();
  if (configured) return configured;
  // The public dev token in local development only, never production or staging (X9).
  return internalSenderSecret("INTERNAL_AI_TOKEN", { NODE_ENV: process.env.NODE_ENV, ENV: process.env.ENV });
}

function resolveAiSvcUrl(): string {
  const configured = (process.env.AI_SVC_URL ?? "").trim();
  if (configured) return configured;
  return IS_PROD ? "" : "http://localhost:3004";
}

export function getAsrProvider(): AsrProvider {
  if (_instance) return _instance;
  const provider = (process.env.ASR_PROVIDER ?? "").trim().toLowerCase();
  if ((RETIRED_DIRECT_PROVIDERS as readonly string[]).includes(provider)) {
    console.warn(
      `[speech-eval-svc] ASR_PROVIDER=${provider} names a retired direct hosted provider ` +
        "(CC-07: learner audio must route through ai-svc). Set ASR_PROVIDER=ai-svc.",
    );
    _instance = new NullProvider(RETIRED_DIRECT_PROVIDER_REASON);
    return _instance;
  }
  switch (provider) {
    case "ai-svc":
    case "aivo": {
      const baseUrl = resolveAiSvcUrl();
      const internalToken = resolveInternalAiToken();
      if (!baseUrl || !internalToken) {
        _instance = new NullProvider("ai_svc_not_configured");
        return _instance;
      }
      _instance = new AiSvcTranscribeProvider({ baseUrl, internalToken });
      return _instance;
    }
    default:
      _instance = new NullProvider();
      return _instance;
  }
}

/** Test seam — reset cached singleton. */
export function __resetAsrProvider(): void {
  _instance = null;
}

