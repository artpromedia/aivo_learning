/**
 * ASR provider interface (Sprint F — completion plan).
 *
 * Splits the speech-eval-svc evaluate route from a specific transcription
 * backend. The route picks a provider via env at request time and reports
 * service unavailability when no provider is configured.
 *
 *   ASR_PROVIDER=openai   → OpenAiWhisperProvider (uses OPENAI_API_KEY)
 *   ASR_PROVIDER=azure    → AzureSpeechProvider   (uses AZURE_SPEECH_KEY +
 *                                                   AZURE_SPEECH_REGION)
 *   ASR_PROVIDER unset    → NullProvider (returns `unavailable`)
 *
 * Every provider must return either an `ok` transcript or `unavailable`;
 * provider errors never throw out of `transcribe()`. The route converts an
 * unavailable result into a retryable 503 without generating assessment data.
 */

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
      /** Model identity when the provider has one (e.g. "whisper-1"). */
      model?: string;
      /**
       * A real (never fabricated) confidence estimate in [0, 1] derived from
       * provider-native signals — OpenAI Whisper's per-segment avg_logprob /
       * no_speech_prob, Azure's NBest confidence. `undefined` when the
       * provider response carried no such signal (the route then cannot
       * apply the not-enough-evidence guard and scores the transcript as-is).
       */
      confidence?: number;
    }
  | { status: "unavailable"; provider: string; reason: string };

export interface AsrInput {
  /** Raw audio bytes (webm / mp4 / ogg / wav). */
  audio: Buffer;
  /** Original mimetype as advertised by the multipart upload. */
  mimetype: string;
  /** Optional original filename — Whisper uses the extension as a hint. */
  filename?: string;
  /** BCP-47 language code. */
  language: string;
}

export interface AsrProvider {
  readonly name: string;
  transcribe(input: AsrInput): Promise<AsrResult>;
}

class NullProvider implements AsrProvider {
  readonly name = "null";
  async transcribe(): Promise<AsrResult> {
    return { status: "unavailable", provider: this.name, reason: "no_provider_configured" };
  }
}

interface WhisperVerboseResponse {
  text?: string;
  duration?: number;
  segments?: Array<{ avg_logprob?: number; no_speech_prob?: number }>;
}

/**
 * Derives a real confidence estimate in [0, 1] from Whisper's verbose_json
 * segments — never a fabricated number. `avg_logprob` is a per-token log
 * probability (<= 0); exponentiating it yields an actual per-token
 * probability estimate. `no_speech_prob` is the model's own estimate that a
 * segment contains no speech at all; `1 - no_speech_prob` is a real speech-
 * presence confidence. The lower of the two is used so either signal can
 * trigger the not-enough-evidence guard. Returns `undefined` (never a guess)
 * when the response carried no segments to derive anything from.
 */
export function deriveWhisperConfidence(
  segments: WhisperVerboseResponse["segments"],
): number | undefined {
  if (!segments || segments.length === 0) return undefined;
  let logProbSum = 0;
  let logProbCount = 0;
  let noSpeechSum = 0;
  let noSpeechCount = 0;
  for (const seg of segments) {
    if (typeof seg.avg_logprob === "number") {
      logProbSum += seg.avg_logprob;
      logProbCount += 1;
    }
    if (typeof seg.no_speech_prob === "number") {
      noSpeechSum += seg.no_speech_prob;
      noSpeechCount += 1;
    }
  }
  if (logProbCount === 0) return undefined;
  const logProbConfidence = Math.min(1, Math.max(0, Math.exp(logProbSum / logProbCount)));
  if (noSpeechCount === 0) return logProbConfidence;
  const speechPresenceConfidence = Math.min(1, Math.max(0, 1 - noSpeechSum / noSpeechCount));
  return Math.min(logProbConfidence, speechPresenceConfidence);
}

class OpenAiWhisperProvider implements AsrProvider {
  readonly name = "openai-whisper";
  private readonly baseUrl: string;
  private readonly model: string;
  constructor(
    private readonly apiKey: string,
    opts: { baseUrl?: string; model?: string } = {},
  ) {
    this.baseUrl = opts.baseUrl ?? "https://api.openai.com/v1";
    this.model = opts.model ?? "whisper-1";
  }

  async transcribe(input: AsrInput): Promise<AsrResult> {
    try {
      const form = new FormData();
      const filename = input.filename ?? guessFilename(input.mimetype);
      // node's Blob requires a Uint8Array (not a Node Buffer) typing-wise.
      const blob = new Blob([new Uint8Array(input.audio)], { type: input.mimetype });
      form.append("file", blob, filename);
      form.append("model", this.model);
      form.append("language", normalizeLanguage(input.language));
      // verbose_json (not json) so the response carries per-segment
      // avg_logprob / no_speech_prob — the real signal the not-enough-
      // evidence guard needs. Never fabricate a confidence when this is
      // unavailable; deriveWhisperConfidence returns undefined instead.
      form.append("response_format", "verbose_json");

      const res = await fetch(`${this.baseUrl}/audio/transcriptions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${this.apiKey}` },
        body: form,
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) {
        return {
          status: "unavailable",
          provider: this.name,
          reason: `http_${res.status}`,
        };
      }
      const json = (await res.json()) as WhisperVerboseResponse;
      const text = (json.text ?? "").trim();
      if (!text) {
        return { status: "unavailable", provider: this.name, reason: "empty_transcript" };
      }
      return {
        status: "ok",
        provider: this.name,
        model: this.model,
        confidence: deriveWhisperConfidence(json.segments),
        transcript: {
          text,
          language: input.language,
          durationMs:
            typeof json.duration === "number" ? Math.round(json.duration * 1000) : undefined,
        },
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

class AzureSpeechProvider implements AsrProvider {
  readonly name = "azure-speech";
  constructor(
    private readonly apiKey: string,
    private readonly region: string,
  ) {}

  async transcribe(input: AsrInput): Promise<AsrResult> {
    try {
      const url = `https://${this.region}.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language=${encodeURIComponent(
        normalizeLanguage(input.language),
      )}&format=detailed`;
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Ocp-Apim-Subscription-Key": this.apiKey,
          "Content-Type": input.mimetype,
          Accept: "application/json",
        },
        body: new Uint8Array(input.audio),
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) {
        return {
          status: "unavailable",
          provider: this.name,
          reason: `http_${res.status}`,
        };
      }
      const json = (await res.json()) as {
        DisplayText?: string;
        Duration?: number;
        NBest?: Array<{ Confidence?: number }>;
      };
      const text = (json.DisplayText ?? "").trim();
      if (!text) {
        return { status: "unavailable", provider: this.name, reason: "empty_transcript" };
      }
      // Azure's own per-result confidence (format=detailed, requested above)
      // — real provider signal, never fabricated. Absent (rather than 0)
      // when the response carries no NBest entry.
      const confidence =
        typeof json.NBest?.[0]?.Confidence === "number" ? json.NBest[0].Confidence : undefined;
      return {
        status: "ok",
        provider: this.name,
        model: "azure-stt",
        confidence,
        transcript: {
          text,
          language: input.language,
          // Azure reports Duration in 100-nanosecond ticks.
          durationMs:
            typeof json.Duration === "number" ? Math.round(json.Duration / 10_000) : undefined,
        },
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

function normalizeLanguage(lang: string): string {
  // Whisper wants ISO-639-1 only ("en"), Azure wants BCP-47 ("en-US").
  // Pass BCP-47 through unchanged; the providers map internally.
  return lang || "en-US";
}

function guessFilename(mime: string): string {
  if (mime.includes("webm")) return "audio.webm";
  if (mime.includes("ogg")) return "audio.ogg";
  if (mime.includes("mp4") || mime.includes("m4a")) return "audio.m4a";
  if (mime.includes("wav")) return "audio.wav";
  return "audio.bin";
}

let _instance: AsrProvider | null = null;

export function getAsrProvider(): AsrProvider {
  if (_instance) return _instance;
  const provider = (process.env.ASR_PROVIDER ?? "").trim().toLowerCase();
  switch (provider) {
    case "openai":
    case "openai-whisper": {
      const key = process.env.OPENAI_API_KEY;
      if (!key) {
        _instance = new NullProvider();
        return _instance;
      }
      _instance = new OpenAiWhisperProvider(key, {
        baseUrl: process.env.OPENAI_API_BASE_URL,
        model: process.env.WHISPER_MODEL,
      });
      return _instance;
    }
    case "azure":
    case "azure-speech": {
      const key = process.env.AZURE_SPEECH_KEY;
      const region = process.env.AZURE_SPEECH_REGION;
      if (!key || !region) {
        _instance = new NullProvider();
        return _instance;
      }
      _instance = new AzureSpeechProvider(key, region);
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
