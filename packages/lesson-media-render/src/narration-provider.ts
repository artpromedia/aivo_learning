/**
 * Narration provider abstraction for @aivo/lesson-media-render (WS7 §2).
 *
 * Replaces the English-only libflite hardcoding with a clean `NarrationProvider`
 * contract supporting:
 *   - `OwnedTtsNarrationProvider`: calls the WS3 owned TTS route via ai-svc
 *     (`POST /api/ai/v1/speech/synthesize`) covering all supported platform
 *     languages.
 *   - `LibfliteLocalFallbackProvider`: local-dev English-only fallback via
 *     FFmpeg's libflite filter.
 *   - `EspeakNgLocalFallbackProvider`: local fallback for Spanish and the
 *     other platform languages via `espeak-ng`.
 *   - `LocalFallbackNarrationProvider`: the local default, English through
 *     libflite and every other platform language through espeak-ng.
 *
 * Every provider must produce valid RIFF/WAVE audio bytes (fail-closed) and
 * declare the exact language it synthesized so captions and transcripts never
 * relabel English audio as another language.
 */
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { runProcess } from "./process.js";

/** ISO-639-1 → ISO-639-2/B codes used by MP4/AAC/mov_text stream metadata. */
const ISO_639_2_MAP = {
  en: "eng",
  es: "spa",
  fr: "fra",
  ar: "ara",
  zh: "zho",
  pt: "por",
  de: "deu",
  hi: "hin",
  vi: "vie",
  ko: "kor",
} as const;

export type PlatformNarrationLanguage = keyof typeof ISO_639_2_MAP;

/** Platform languages supported by the owned TTS route (WS3). */
export const PLATFORM_NARRATION_LANGUAGES: readonly PlatformNarrationLanguage[] = Object.freeze(
  Object.keys(ISO_639_2_MAP) as PlatformNarrationLanguage[],
);

export function normalizeLanguageCode(locale: string): string {
  return String(locale || "en").trim().toLowerCase().split(/[-_]/)[0] || "en";
}

export function iso639_2Language(locale: string): string {
  const code = normalizeLanguageCode(locale);
  return (ISO_639_2_MAP as Record<string, string>)[code] ?? "und";
}

export interface NarrationEngineDescriptor {
  engine: string;
  voice: string;
  language: string;
  provider: "owned_tts" | "libflite" | "custom";
}

export interface NarrationSynthesisRequest {
  text: string;
  locale: string;
  outWavPath: string;
  voice?: string;
  slowTalk?: boolean;
  signal?: AbortSignal;
  timeoutMs?: number;
}

export interface NarrationSynthesisResult {
  wavPath: string;
  /** Measured or known duration in ms (optional; renderer probes WAV when absent). */
  durationMs?: number;
  engine: NarrationEngineDescriptor;
}

export interface NarrationProvider {
  readonly id: string;
  readonly supportedLanguages: readonly string[];
  supportsLanguage(locale: string): boolean;
  describeEngine(locale: string): NarrationEngineDescriptor;
  synthesizeToWav(req: NarrationSynthesisRequest): Promise<NarrationSynthesisResult>;
}

/** Validate a buffer carries a RIFF/WAVE header. */
export function isValidWavBuffer(buf: Buffer): boolean {
  return buf.length >= 44 && buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WAVE";
}

/**
 * Pure PCM WAV duration reader (fallback when ffprobe is unavailable or for
 * fast verification). Reads `byteRate` and `data` chunk length from the WAV.
 */
export function parseWavDurationMs(buf: Buffer): number | null {
  if (!isValidWavBuffer(buf)) return null;
  let byteRate = 0;
  let dataBytes = 0;
  let offset = 12;
  while (offset + 8 <= buf.length) {
    const chunkId = buf.subarray(offset, offset + 4).toString("ascii");
    const chunkSize = buf.readUInt32LE(offset + 4);
    const bodyStart = offset + 8;
    if (chunkId === "fmt " && bodyStart + 12 <= buf.length) {
      byteRate = buf.readUInt32LE(bodyStart + 8);
    } else if (chunkId === "data") {
      dataBytes = Math.min(chunkSize, buf.length - bodyStart);
      break;
    }
    offset = bodyStart + chunkSize + (chunkSize % 2);
  }
  if (byteRate <= 0 || dataBytes <= 0) return null;
  return Math.round((dataBytes / byteRate) * 1000);
}

/**
 * Deterministic 16-bit mono PCM WAV generator (audible sine wave).
 * Used in unit tests and self-checks so narration synthesis, WAV validation,
 * caption timing, and transcript emission can be verified without external
 * network calls or libflite.
 */
export function createWavBuffer(durationMs: number, frequencyHz = 440, sampleRate = 16_000): Buffer {
  const safeDurationMs = Math.max(100, Math.round(durationMs));
  const numSamples = Math.max(1, Math.round((safeDurationMs / 1000) * sampleRate));
  const dataBytes = numSamples * 2;
  const buf = Buffer.alloc(44 + dataBytes);
  buf.write("RIFF", 0, "ascii");
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write("WAVE", 8, "ascii");
  buf.write("fmt ", 12, "ascii");
  buf.writeUInt32LE(16, 16); // PCM chunk size
  buf.writeUInt16LE(1, 20); // PCM format
  buf.writeUInt16LE(1, 22); // mono
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28); // byteRate
  buf.writeUInt16LE(2, 32); // blockAlign
  buf.writeUInt16LE(16, 34); // bitsPerSample
  buf.write("data", 36, "ascii");
  buf.writeUInt32LE(dataBytes, 40);
  const amplitude = frequencyHz > 0 ? 12_000 : 0;
  for (let i = 0; i < numSamples; i++) {
    const sample = amplitude > 0 ? Math.round(amplitude * Math.sin((2 * Math.PI * frequencyHz * i) / sampleRate)) : 0;
    buf.writeInt16LE(sample, 44 + i * 2);
  }
  return buf;
}

export interface OwnedTtsProviderOptions {
  /** Base URL for the ai-svc owned speech gateway (e.g. http://ai-svc:8000) or full synthesize URL. */
  baseUrl: string;
  /** Path appended when baseUrl does not already include `/synthesize` or `/speech`. */
  endpointPath?: string;
  /** Optional runtime/bearer auth token header value. */
  authToken?: string;
  /** Auth header name (defaults to `x-aivo-runtime-token` for internal service hops). */
  authHeaderName?: string;
  /** Default owned TTS voice id (matches WS3 owned_media speech voices). */
  defaultVoice?: string;
  /** Supported languages override (defaults to PLATFORM_NARRATION_LANGUAGES). */
  supportedLanguages?: readonly string[];
  /** Tenant context header for owned gateway accounting. */
  tenantId?: string;
  /** Injectable fetch for tests. */
  fetchImpl?: typeof fetch;
}

export type NarrationFallbackReason =
  | "owned_tts_unavailable"
  | "owned_media_model_unconfigured"
  | "owned_tts_http_503";

class OwnedTtsUnavailable extends Error {
  constructor(readonly reason: NarrationFallbackReason) {
    super(reason);
  }
}

async function ownedTtsHttpError(response: Response): Promise<Error> {
  const body = (await response.json().catch(() => null)) as {
    code?: string;
    detail?: string | { code?: string; reason?: string };
  } | null;
  const detail = typeof body?.detail === "string" ? { code: body.detail } : body?.detail;
  const codes = [detail?.reason, detail?.code, body?.code];
  // ai-svc wraps both an unavailable model and a child-safety refusal in 503.
  if (codes.includes("owned_media_safety_denied_or_unknown")) {
    return new Error("owned_media_safety_denied_or_unknown");
  }
  if (codes.includes("owned_media_model_unconfigured")) {
    return new OwnedTtsUnavailable("owned_media_model_unconfigured");
  }
  if (codes.includes("owned_tts_unavailable")) {
    return new OwnedTtsUnavailable("owned_tts_unavailable");
  }
  return response.status === 503
    ? new OwnedTtsUnavailable("owned_tts_http_503")
    : new Error(`owned_tts_http_${response.status}`);
}

/**
 * Owned TTS narration provider calling the WS3 self-hosted `aivo-tts` route
 * through `ai-svc` (`POST /api/ai/v1/speech/synthesize`). Fail-closed: rejects
 * non-200 responses, invalid base64, or non-RIFF/WAVE audio payloads.
 */
export class OwnedTtsNarrationProvider implements NarrationProvider {
  readonly id = "aivo-owned-tts";
  readonly supportedLanguages: readonly string[];
  private readonly invokeUrl: string;
  private readonly authToken?: string;
  private readonly authHeaderName: string;
  private readonly defaultVoice: string;
  private readonly tenantId?: string;
  private readonly fetchImpl: typeof fetch;

  constructor(opts: OwnedTtsProviderOptions) {
    const trimmed = opts.baseUrl.replace(/\/+$/, "");
    const defaultPath = opts.endpointPath ?? "/api/ai/v1/speech/synthesize";
    this.invokeUrl = /\/(synthesize|speech)$/.test(trimmed) ? trimmed : `${trimmed}${defaultPath.startsWith("/") ? defaultPath : `/${defaultPath}`}`;
    this.authToken = opts.authToken;
    this.authHeaderName = opts.authHeaderName ?? "x-aivo-runtime-token";
    this.defaultVoice = opts.defaultVoice ?? "buddy-warm";
    this.supportedLanguages = opts.supportedLanguages ?? PLATFORM_NARRATION_LANGUAGES;
    this.tenantId = opts.tenantId;
    this.fetchImpl = opts.fetchImpl ?? ((...args) => fetch(...args));
  }

  supportsLanguage(locale: string): boolean {
    const lang = normalizeLanguageCode(locale);
    return this.supportedLanguages.includes(lang);
  }

  describeEngine(locale: string): NarrationEngineDescriptor {
    return {
      engine: "aivo-tts",
      voice: this.defaultVoice,
      language: normalizeLanguageCode(locale),
      provider: "owned_tts",
    };
  }

  async synthesizeToWav(req: NarrationSynthesisRequest): Promise<NarrationSynthesisResult> {
    req.signal?.throwIfAborted();
    const lang = normalizeLanguageCode(req.locale);
    if (!this.supportsLanguage(lang)) {
      throw new Error(`OwnedTtsNarrationProvider does not support language: ${req.locale}`);
    }
    const headers: Record<string, string> = {
      "content-type": "application/json",
      accept: "application/json, audio/wav",
    };
    if (this.authToken) {
      headers[this.authHeaderName] = this.authToken;
      // D-10: ai-svc `/api/ai/v1/speech/synthesize` authenticates via `X-Internal-Auth`.
      if (this.authHeaderName.toLowerCase() !== "x-internal-auth") {
        headers["x-internal-auth"] = this.authToken;
      }
    }
    if (this.tenantId) {
      headers["x-tenant-id"] = this.tenantId;
    }

    const timeoutController = new AbortController();
    const onParentAbort = () => timeoutController.abort(req.signal?.reason);
    req.signal?.addEventListener("abort", onParentAbort, { once: true });
    const timer = setTimeout(() => timeoutController.abort(new Error("owned_tts_timeout")), req.timeoutMs ?? 30_000);

    try {
      const voice = req.voice ?? this.defaultVoice;
      const response = await this.fetchImpl(this.invokeUrl, {
        method: "POST",
        headers,
        body: JSON.stringify({
          task: "speech",
          locale: req.locale,
          language: lang,
          text: req.text,
          prompt: req.text,
          voice,
          slowTalk: Boolean(req.slowTalk),
          trafficDataClass: "real_learner",
        }),
        signal: timeoutController.signal,
      });

      if (!response.ok) {
        throw await ownedTtsHttpError(response);
      }

      const contentType = response.headers.get("content-type") ?? "";
      let wavBuffer: Buffer;
      if (contentType.includes("audio/wav") || contentType.includes("audio/wave")) {
        wavBuffer = Buffer.from(await response.arrayBuffer());
      } else {
        const body = (await response.json()) as {
          audioBase64?: string;
          mimeType?: string;
          language?: string;
          output?: { audioBase64?: string };
        };
        const encoded = body?.output?.audioBase64 ?? body?.audioBase64;
        if (typeof encoded !== "string" || !encoded.trim()) {
          throw new Error("owned_tts_missing_audio_base64");
        }
        if (typeof body.mimeType === "string" && !/^audio\/(wav|wave|x-wav)\b/.test(body.mimeType)) {
          throw new Error("owned_tts_unexpected_mime_type");
        }
        // S9: audio labelled for another language is never relabelled as the requested one.
        if (typeof body.language === "string" && normalizeLanguageCode(body.language) !== lang) {
          throw new Error(`owned_tts_language_mismatch: requested ${lang}, synthesized ${normalizeLanguageCode(body.language)}`);
        }
        wavBuffer = Buffer.from(encoded, "base64");
      }

      if (!isValidWavBuffer(wavBuffer)) {
        throw new Error("owned_tts_invalid_wav_format");
      }
      await writeFile(req.outWavPath, wavBuffer);
      return {
        wavPath: req.outWavPath,
        durationMs: parseWavDurationMs(wavBuffer) ?? undefined,
        engine: {
          engine: "aivo-tts",
          voice,
          language: lang,
          provider: "owned_tts",
        },
      };
    } finally {
      clearTimeout(timer);
      req.signal?.removeEventListener("abort", onParentAbort);
    }
  }
}

/**
 * Local-development English-only fallback provider backed by FFmpeg's libflite.
 * Refuses any non-English locale so UI locale never masquerades as narration.
 */
export class LibfliteLocalFallbackProvider implements NarrationProvider {
  readonly id = "libflite-local-en";
  readonly supportedLanguages = ["en"] as const;
  private readonly ffmpegPath: string;
  private readonly voice: string;

  constructor(opts: { ffmpegPath?: string; voice?: string } = {}) {
    this.ffmpegPath = opts.ffmpegPath ?? "ffmpeg";
    this.voice = opts.voice ?? "slt";
  }

  supportsLanguage(locale: string): boolean {
    return normalizeLanguageCode(locale) === "en";
  }

  describeEngine(_locale: string): NarrationEngineDescriptor {
    return {
      engine: "libflite",
      voice: this.voice,
      language: "en",
      provider: "libflite",
    };
  }

  async synthesizeToWav(req: NarrationSynthesisRequest): Promise<NarrationSynthesisResult> {
    if (!this.supportsLanguage(req.locale)) {
      throw new Error(`LibfliteLocalFallbackProvider only supports English (requested: ${req.locale})`);
    }
    const textFile = path.join(path.dirname(req.outWavPath), `${path.basename(req.outWavPath, ".wav")}.txt`);
    await writeFile(textFile, req.text, "utf8");
    await runProcess(
      this.ffmpegPath,
      [
        "-hide_banner",
        "-loglevel",
        "error",
        "-y",
        "-f",
        "lavfi",
        "-i",
        `flite=textfile=${textFile}:voice=${this.voice}`,
        ...(req.slowTalk ? ["-af", "atempo=0.85"] : []),
        "-ar",
        "16000",
        "-ac",
        "1",
        "-c:a",
        "pcm_s16le",
        req.outWavPath,
      ],
      { timeoutMs: req.timeoutMs ?? 60_000, signal: req.signal },
    );
    return {
      wavPath: req.outWavPath,
      engine: this.describeEngine("en"),
    };
  }
}

/** espeak-ng voice per platform language (`es-419` for a Latin American Spanish locale). */
const ESPEAK_VOICES: Record<string, string> = {
  en: "en-us",
  es: "es",
  fr: "fr",
  pt: "pt-br",
  de: "de",
  hi: "hi",
  vi: "vi",
  ko: "ko",
  zh: "cmn",
  ar: "ar",
};
const LATIN_AMERICAN_SPANISH = /^es[-_](419|mx|us|co|ar|cl|pe|ve|gt|cu|do|ec|bo|sv|hn|ni|cr|pa|py|uy|pr)$/i;

function espeakVoiceFor(locale: string): string | null {
  const lang = normalizeLanguageCode(locale);
  if (lang === "es" && LATIN_AMERICAN_SPANISH.test(String(locale).trim())) return "es-419";
  return ESPEAK_VOICES[lang] ?? null;
}

/**
 * Local fallback for Spanish (and the other platform languages) via the
 * `espeak-ng` binary. Fails visibly when the binary is missing or the
 * language has no voice; it never speaks English for another locale.
 */
class EspeakNgLocalFallbackProvider implements NarrationProvider {
  readonly id = "espeak-ng-local";
  readonly supportedLanguages: readonly string[] = Object.freeze(Object.keys(ESPEAK_VOICES));
  private readonly espeakPath: string;

  constructor(opts: { espeakPath?: string } = {}) {
    this.espeakPath = opts.espeakPath ?? "espeak-ng";
  }

  supportsLanguage(locale: string): boolean {
    return espeakVoiceFor(locale) !== null;
  }

  describeEngine(locale: string): NarrationEngineDescriptor {
    return { engine: "espeak-ng", voice: espeakVoiceFor(locale) ?? "none", language: normalizeLanguageCode(locale), provider: "custom" };
  }

  async synthesizeToWav(req: NarrationSynthesisRequest): Promise<NarrationSynthesisResult> {
    const voice = espeakVoiceFor(req.locale);
    if (!voice) throw new Error(`EspeakNgLocalFallbackProvider has no voice for language: ${req.locale}`);
    const textFile = path.join(path.dirname(req.outWavPath), `${path.basename(req.outWavPath, ".wav")}.txt`);
    await writeFile(textFile, req.text, "utf8");
    try {
      await runProcess(
        this.espeakPath,
        ["-v", voice, "-s", req.slowTalk ? "120" : "160", "-w", req.outWavPath, "-f", textFile],
        { timeoutMs: req.timeoutMs ?? 60_000, signal: req.signal },
      );
    } catch (err) {
      throw new Error(`espeak_ng_unavailable: ${err instanceof Error ? err.message : String(err)}`);
    }
    const wav = await readFile(req.outWavPath);
    if (!isValidWavBuffer(wav)) throw new Error("espeak_ng_invalid_wav_format");
    return { wavPath: req.outWavPath, durationMs: parseWavDurationMs(wav) ?? undefined, engine: this.describeEngine(req.locale) };
  }
}

/** The local default: English through libflite, every other platform language through espeak-ng. */
class LocalFallbackNarrationProvider implements NarrationProvider {
  readonly id = "local-fallback";
  readonly supportedLanguages: readonly string[];
  private readonly english: LibfliteLocalFallbackProvider;
  private readonly other: EspeakNgLocalFallbackProvider;

  constructor(opts: { ffmpegPath?: string; espeakPath?: string } = {}) {
    this.english = new LibfliteLocalFallbackProvider({ ffmpegPath: opts.ffmpegPath });
    this.other = new EspeakNgLocalFallbackProvider({ espeakPath: opts.espeakPath });
    this.supportedLanguages = this.other.supportedLanguages;
  }

  private route(locale: string): NarrationProvider {
    return normalizeLanguageCode(locale) === "en" ? this.english : this.other;
  }

  supportsLanguage(locale: string): boolean {
    return this.route(locale).supportsLanguage(locale);
  }

  describeEngine(locale: string): NarrationEngineDescriptor {
    return this.route(locale).describeEngine(locale);
  }

  synthesizeToWav(req: NarrationSynthesisRequest): Promise<NarrationSynthesisResult> {
    return this.route(req.locale).synthesizeToWav(req);
  }
}

/** Restart narration from the first cue so all cues use the same voice. */
export async function withNarrationFallback<T>(
  provider: NarrationProvider,
  opts: { ffmpegPath?: string; espeakPath?: string; signal?: AbortSignal },
  render: (provider: NarrationProvider, reason?: NarrationFallbackReason) => Promise<T>,
): Promise<T> {
  try {
    return await render(provider);
  } catch (error) {
    if (opts.signal?.aborted || !(error instanceof OwnedTtsUnavailable)) throw error;
    return render(new LocalFallbackNarrationProvider(opts), error.reason);
  }
}

/**
 * Resolve the default narration provider from environment variables:
 *   1. `AIVO_OWNED_TTS_URL` (explicit owned TTS invoke or gateway base URL)
 *   2. `AIVO_MODEL_GATEWAY_URL` when `AIVO_OWNED_TTS_ENABLED=true`
 *   3. Local fallback: `LocalFallbackNarrationProvider` (libflite for `en`,
 *      espeak-ng for `es` and the other platform languages)
 */
export function resolveDefaultNarrationProvider(
  env: Record<string, string | undefined> = process.env,
  opts: { ffmpegPath?: string; espeakPath?: string; fetchImpl?: typeof fetch } = {},
): NarrationProvider {
  const ownedUrl =
    env.AIVO_OWNED_TTS_URL?.trim() ||
    (env.AIVO_OWNED_TTS_ENABLED === "true"
      ? env.AIVO_MODEL_GATEWAY_URL?.trim() || env.AI_SVC_URL?.trim()
      : "");
  if (ownedUrl) {
    return new OwnedTtsNarrationProvider({
      baseUrl: ownedUrl,
      authToken: env.AIVO_OWNED_TTS_AUTH_TOKEN ?? env.AIVO_MEDIA_RUNTIME_TOKEN,
      defaultVoice: env.AIVO_OWNED_TTS_VOICE ?? "buddy-warm",
      fetchImpl: opts.fetchImpl,
    });
  }
  return new LocalFallbackNarrationProvider({ ffmpegPath: opts.ffmpegPath, espeakPath: opts.espeakPath ?? env.AIVO_ESPEAK_NG_PATH });
}
