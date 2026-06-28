/**
 * AWS Textract OCR engine (printed-document specialist).
 *
 * Implements the orchestrator's `OcrEngine` seam against Textract's
 * `DetectDocumentText` API. The AWS SDK is an OPTIONAL dependency, loaded via a
 * bundler-invisible dynamic import only when the engine actually runs — so the
 * service builds and tests with zero new dependencies (mirrors the `nats`
 * pattern in the web app's events/transport.ts). Credentials are read from the
 * standard AWS environment; `isAvailable()` is false when they're missing so the
 * orchestrator fails over.
 *
 * Env:
 *   AWS_REGION             (required)
 *   AWS_ACCESS_KEY_ID      (required)
 *   AWS_SECRET_ACCESS_KEY  (required)
 *   AWS_SESSION_TOKEN      (optional, for temporary creds)
 *
 * The Textract call is injectable (`detectFn`) and the block parser is a pure
 * exported function, so gating + parsing are unit-tested without the SDK or
 * real AWS credentials.
 */
import type { OcrExtractInput } from "../../homework-ocr.js";
import type { OcrEngine, OcrEngineResult } from "../orchestrator.js";

/** A Textract block (subset we consume). Textract returns LINE/WORD/PAGE blocks. */
export interface TextractBlock {
  BlockType?: string;
  Text?: string;
  /** 0..100 per the Textract API. */
  Confidence?: number;
}

export interface TextractResponse {
  Blocks?: TextractBlock[];
}

/** A function that runs DetectDocumentText on raw image bytes. */
export type TextractDetectFn = (bytes: Uint8Array) => Promise<TextractResponse>;

export interface TextractDeps {
  region?: string;
  accessKeyId?: string;
  secretAccessKey?: string;
  /** Inject a detector (tests / custom transport). Defaults to the AWS SDK loaded on demand. */
  detectFn?: TextractDetectFn;
}

/** True when AWS credentials + region are configured. */
export function isTextractConfigured(env: Record<string, string | undefined> = process.env): boolean {
  return (
    !!env.AWS_REGION?.trim() &&
    !!env.AWS_ACCESS_KEY_ID?.trim() &&
    !!env.AWS_SECRET_ACCESS_KEY?.trim()
  );
}

/** Pure parser: Textract response → engine result. Joins LINE blocks, averages their confidence. */
export function parseTextractBlocks(res: TextractResponse): OcrEngineResult {
  const lines = (res.Blocks ?? []).filter((b) => b.BlockType === "LINE" && typeof b.Text === "string");
  const text = lines.map((b) => b.Text).join("\n");
  const confidences = lines
    .map((b) => b.Confidence)
    .filter((c): c is number => typeof c === "number");
  // Textract confidence is 0..100; normalize to 0..1.
  const confidence =
    confidences.length > 0
      ? confidences.reduce((a, b) => a + b, 0) / confidences.length / 100
      : text.trim().length > 0
        ? 0.85
        : 0;
  return { text, confidence };
}

const optionalImport = new Function("specifier", "return import(specifier);") as (
  specifier: string,
) => Promise<unknown>;

/** Decode the engine input into the raw image bytes Textract expects. */
async function inputToBytes(input: OcrExtractInput): Promise<Uint8Array | null> {
  if (input.base64) {
    const comma = input.base64.indexOf(",");
    const b64 = input.base64.startsWith("data:") && comma >= 0 ? input.base64.slice(comma + 1) : input.base64;
    return Uint8Array.from(Buffer.from(b64, "base64"));
  }
  if (input.fileUrl && typeof globalThis.fetch === "function") {
    const res = await globalThis.fetch(input.fileUrl);
    if (!res.ok) throw new Error(`textract: fetch image HTTP ${res.status}`);
    return new Uint8Array(await res.arrayBuffer());
  }
  return null;
}

/** Build the default detector, which loads the AWS SDK on demand. */
function defaultDetectFn(deps: TextractDeps): TextractDetectFn {
  return async (bytes: Uint8Array): Promise<TextractResponse> => {
    const sdk = (await optionalImport("@aws-sdk/client-textract")) as {
      TextractClient: new (cfg: unknown) => { send(cmd: unknown): Promise<TextractResponse> };
      DetectDocumentTextCommand: new (input: unknown) => unknown;
    };
    const client = new sdk.TextractClient({
      region: deps.region ?? process.env.AWS_REGION,
      credentials:
        deps.accessKeyId && deps.secretAccessKey
          ? { accessKeyId: deps.accessKeyId, secretAccessKey: deps.secretAccessKey }
          : undefined,
    });
    return client.send(new sdk.DetectDocumentTextCommand({ Document: { Bytes: bytes } }));
  };
}

/** Construct an AWS Textract OCR engine. */
export function textractEngine(deps: TextractDeps = {}): OcrEngine {
  const detect = deps.detectFn ?? defaultDetectFn(deps);
  const configured =
    !!deps.detectFn ||
    (!!(deps.region ?? process.env.AWS_REGION) &&
      !!(deps.accessKeyId ?? process.env.AWS_ACCESS_KEY_ID) &&
      !!(deps.secretAccessKey ?? process.env.AWS_SECRET_ACCESS_KEY));

  return {
    name: "textract",
    capability: "printed",
    isAvailable() {
      return configured;
    },
    async recognize(input: OcrExtractInput): Promise<OcrEngineResult> {
      const bytes = await inputToBytes(input);
      if (!bytes) return { text: "", confidence: 0 };
      const res = await detect(bytes);
      return parseTextractBlocks(res);
    },
  };
}
