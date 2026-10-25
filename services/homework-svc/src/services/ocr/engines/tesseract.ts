/**
 * Tesseract OCR engine (local, no cloud — printed-text fallback).
 *
 * Implements the orchestrator's `OcrEngine` seam against `tesseract.js`, loaded
 * via a bundler-invisible dynamic import only when the engine runs, so the
 * service builds with zero new dependencies. Because it runs locally with no
 * credentials, it is gated by an explicit opt-in env flag (so it isn't selected
 * in environments that haven't installed `tesseract.js` / the language data).
 *
 * Env:
 *   OCR_TESSERACT          ("on" to enable this engine)
 *   TESSERACT_LANG         (optional, default "eng")
 *   TESSDATA_PREFIX        (optional, path to language data for native builds)
 *
 * The recognizer is injectable (`recognizeFn`) and the result parser is a pure
 * exported function, so gating + parsing are unit-tested without the library.
 */
import type { OcrExtractInput } from "../../homework-ocr.js";
import type { OcrEngine, OcrEngineResult } from "../orchestrator.js";

/** Subset of a tesseract.js recognize() result we consume. */
export interface TesseractResult {
  data?: {
    text?: string;
    /** 0..100 per tesseract.js. */
    confidence?: number;
  };
}

/** A function that runs OCR on an image data URL in a given language. */
export type TesseractRecognizeFn = (image: string, lang: string) => Promise<TesseractResult>;

export interface TesseractDeps {
  enabled?: boolean;
  lang?: string;
  /** Inject a recognizer (tests / custom build). Defaults to tesseract.js loaded on demand. */
  recognizeFn?: TesseractRecognizeFn;
}

/** True when the operator has explicitly enabled the local Tesseract engine. */
export function isTesseractConfigured(env: Record<string, string | undefined> = process.env): boolean {
  return (env.OCR_TESSERACT ?? "").toLowerCase() === "on";
}

/** Pure parser: tesseract.js result → engine result. Normalizes confidence to 0..1. */
export function parseTesseractResult(res: TesseractResult): OcrEngineResult {
  const text = res.data?.text ?? "";
  const raw = res.data?.confidence;
  const confidence =
    typeof raw === "number" ? Math.max(0, Math.min(1, raw / 100)) : text.trim().length > 0 ? 0.6 : 0;
  return { text: text.trim(), confidence };
}

const optionalImport = new Function("specifier", "return import(specifier);") as (
  specifier: string,
) => Promise<unknown>;

/** Build the default recognizer, which loads tesseract.js on demand. */
function defaultRecognizeFn(): TesseractRecognizeFn {
  return async (image: string, lang: string): Promise<TesseractResult> => {
    const t = (await optionalImport("tesseract.js")) as {
      recognize(image: string, lang: string): Promise<TesseractResult>;
    };
    return t.recognize(image, lang);
  };
}

/** Construct a local Tesseract OCR engine. */
export function tesseractEngine(deps: TesseractDeps = {}): OcrEngine {
  const enabled = deps.enabled ?? isTesseractConfigured();
  const lang = deps.lang ?? process.env.TESSERACT_LANG ?? "eng";
  const recognize = deps.recognizeFn ?? defaultRecognizeFn();

  return {
    name: "tesseract",
    capability: "printed",
    isAvailable() {
      return enabled;
    },
    async recognize(input: OcrExtractInput): Promise<OcrEngineResult> {
      if (!input.base64) return { text: "", confidence: 0 };
      // Always a data URL: tesseract.js treats a bare string as a path or
      // URL to load, which must never be caller-controlled.
      const image = input.base64.startsWith("data:")
        ? input.base64
        : `data:${input.mimeType || "application/octet-stream"};base64,${input.base64}`;
      const res = await recognize(image, lang);
      return parseTesseractResult(res);
    },
  };
}
