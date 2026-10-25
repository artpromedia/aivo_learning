/**
 * Tests for the cloud/local OCR engine adapters (D1+). Real cloud credentials
 * and SDKs aren't available in CI, so these cover the PURE, deterministic
 * surface — env-gated availability, response parsing, the injectable recognize
 * path, the composition root, and end-to-end orchestrator failover with a
 * configured engine.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { MultiProviderOcrOrchestrator } from "../orchestrator.js";
import {
  googleVisionEngine,
  isGoogleVisionConfigured,
  parseVisionResponse,
} from "../engines/google-vision.js";
import {
  isTextractConfigured,
  parseTextractBlocks,
  textractEngine,
} from "../engines/textract.js";
import {
  isTesseractConfigured,
  parseTesseractResult,
  tesseractEngine,
} from "../engines/tesseract.js";
import { registerConfiguredEngines } from "../engines/index.js";

const ENV_KEYS = [
  "GOOGLE_VISION_API_KEY",
  "GOOGLE_VISION_ENDPOINT",
  "AWS_REGION",
  "AWS_ACCESS_KEY_ID",
  "AWS_SECRET_ACCESS_KEY",
  "OCR_TESSERACT",
  "TESSERACT_LANG",
] as const;

afterEach(() => {
  for (const k of ENV_KEYS) delete process.env[k];
  vi.restoreAllMocks();
});

describe("env gating", () => {
  it("google-vision is configured only with an API key", () => {
    expect(isGoogleVisionConfigured({})).toBe(false);
    expect(isGoogleVisionConfigured({ GOOGLE_VISION_API_KEY: "  " })).toBe(false);
    expect(isGoogleVisionConfigured({ GOOGLE_VISION_API_KEY: "k" })).toBe(true);
  });

  it("textract requires region + both AWS keys", () => {
    expect(isTextractConfigured({ AWS_REGION: "us-east-1" })).toBe(false);
    expect(
      isTextractConfigured({
        AWS_REGION: "us-east-1",
        AWS_ACCESS_KEY_ID: "AKIA",
        AWS_SECRET_ACCESS_KEY: "secret",
      }),
    ).toBe(true);
  });

  it("tesseract is opt-in via OCR_TESSERACT=on", () => {
    expect(isTesseractConfigured({})).toBe(false);
    expect(isTesseractConfigured({ OCR_TESSERACT: "off" })).toBe(false);
    expect(isTesseractConfigured({ OCR_TESSERACT: "on" })).toBe(true);
  });
});

describe("parsers", () => {
  it("parseVisionResponse extracts full text + averages page confidence", () => {
    const r = parseVisionResponse({
      responses: [
        {
          fullTextAnnotation: {
            text: "2 + 2 = 4",
            pages: [{ confidence: 0.8 }, { confidence: 0.9 }],
          },
        },
      ],
    });
    expect(r.text).toBe("2 + 2 = 4");
    expect(r.confidence).toBeCloseTo(0.85, 5);
  });

  it("parseVisionResponse throws on an API error payload", () => {
    expect(() => parseVisionResponse({ responses: [{ error: { message: "quota" } }] })).toThrow(
      /google-vision: quota/,
    );
  });

  it("parseVisionResponse returns 0 confidence for empty text", () => {
    expect(parseVisionResponse({ responses: [{}] })).toEqual({ text: "", confidence: 0 });
  });

  it("parseTextractBlocks joins LINE blocks + normalizes 0..100 confidence", () => {
    const r = parseTextractBlocks({
      Blocks: [
        { BlockType: "LINE", Text: "Solve for x", Confidence: 98 },
        { BlockType: "WORD", Text: "ignored", Confidence: 50 },
        { BlockType: "LINE", Text: "x = 5", Confidence: 96 },
      ],
    });
    expect(r.text).toBe("Solve for x\nx = 5");
    expect(r.confidence).toBeCloseTo(0.97, 5);
  });

  it("parseTesseractResult clamps + normalizes confidence", () => {
    expect(parseTesseractResult({ data: { text: "  hi  ", confidence: 72 } })).toEqual({
      text: "hi",
      confidence: 0.72,
    });
    expect(parseTesseractResult({ data: { text: "" } })).toEqual({ text: "", confidence: 0 });
  });
});

describe("googleVisionEngine.recognize (injected fetch)", () => {
  it("posts the image and returns the parsed result", async () => {
    const fetchFn = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        responses: [{ fullTextAnnotation: { text: "hello", pages: [{ confidence: 0.95 }] } }],
      }),
    })) as unknown as typeof fetch;

    const engine = googleVisionEngine({ apiKey: "test-key", fetchFn });
    expect(engine.isAvailable?.()).toBe(true);
    expect(engine.capability).toBe("handwritten");

    const out = await engine.recognize({
      mimeType: "image/png",
      learnerId: "l1",
      base64: "data:image/png;base64,QUJD",
    });
    expect(out).toEqual({ text: "hello", confidence: 0.95 });
    expect(fetchFn).toHaveBeenCalledOnce();
    const [url, init] = (fetchFn as unknown as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(String(url)).toContain("key=test-key");
    // data: prefix stripped before sending to Vision.
    expect(JSON.parse((init as RequestInit).body as string).requests[0].image.content).toBe("QUJD");
  });

  it("throws on a non-OK HTTP status so the orchestrator fails over", async () => {
    const fetchFn = vi.fn(async () => ({ ok: false, status: 503 })) as unknown as typeof fetch;
    const engine = googleVisionEngine({ apiKey: "k", fetchFn });
    await expect(
      engine.recognize({ mimeType: "image/png", learnerId: "l1", base64: "QUJD" }),
    ).rejects.toThrow(/HTTP 503/);
  });

  it("is unavailable without an API key", () => {
    expect(googleVisionEngine({ apiKey: "" }).isAvailable?.()).toBe(false);
  });
});

describe("textractEngine.recognize (injected detector)", () => {
  it("decodes base64 bytes and returns the parsed result", async () => {
    const detectFn = vi.fn(async (bytes: Uint8Array) => {
      expect(bytes.length).toBeGreaterThan(0);
      return { Blocks: [{ BlockType: "LINE", Text: "y = 2x", Confidence: 90 }] };
    });
    const engine = textractEngine({ detectFn });
    expect(engine.isAvailable?.()).toBe(true);
    const out = await engine.recognize({
      mimeType: "image/jpeg",
      learnerId: "l1",
      base64: Buffer.from("fake-image-bytes").toString("base64"),
    });
    expect(out.text).toBe("y = 2x");
    expect(out.confidence).toBeCloseTo(0.9, 5);
  });

  it("is unavailable without credentials and no injected detector", () => {
    expect(textractEngine({}).isAvailable?.()).toBe(false);
  });

  it("returns empty for an input with no image", async () => {
    const detectFn = vi.fn();
    const out = await textractEngine({ detectFn }).recognize({ mimeType: "text/plain", learnerId: "l1" });
    expect(out).toEqual({ text: "", confidence: 0 });
    expect(detectFn).not.toHaveBeenCalled();
  });

  it("never fetches a URL: a stray fileUrl on the input is ignored (G-017)", async () => {
    const detectFn = vi.fn();
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const out = await textractEngine({ detectFn }).recognize({
      mimeType: "image/png",
      learnerId: "l1",
      fileUrl: "http://169.254.169.254/latest/meta-data/",
    } as any);
    expect(out).toEqual({ text: "", confidence: 0 });
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(detectFn).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});

describe("tesseractEngine.recognize (injected recognizer)", () => {
  it("runs the recognizer with the configured language", async () => {
    const recognizeFn = vi.fn(async (_image: string, lang: string) => {
      expect(lang).toBe("eng");
      return { data: { text: "3 x 3 = 9", confidence: 65 } };
    });
    const engine = tesseractEngine({ enabled: true, recognizeFn });
    const out = await engine.recognize({
      mimeType: "image/png",
      learnerId: "l1",
      base64: "QUJD",
    });
    expect(out).toEqual({ text: "3 x 3 = 9", confidence: 0.65 });
    // Always handed a data URL, never a bare string the library could load as a path/URL.
    expect(recognizeFn.mock.calls[0][0]).toBe("data:image/png;base64,QUJD");
  });

  it("ignores a stray fileUrl (G-017)", async () => {
    const recognizeFn = vi.fn();
    const out = await tesseractEngine({ enabled: true, recognizeFn }).recognize({
      mimeType: "image/png",
      learnerId: "l1",
      fileUrl: "file:///etc/passwd",
    } as any);
    expect(out).toEqual({ text: "", confidence: 0 });
    expect(recognizeFn).not.toHaveBeenCalled();
  });

  it("is unavailable unless explicitly enabled", () => {
    expect(tesseractEngine({}).isAvailable?.()).toBe(false);
    expect(tesseractEngine({ enabled: true }).isAvailable?.()).toBe(true);
  });

  it("returns empty for an input with no image", async () => {
    const recognizeFn = vi.fn();
    const out = await tesseractEngine({ enabled: true, recognizeFn }).recognize({
      mimeType: "text/plain",
      learnerId: "l1",
    });
    expect(out).toEqual({ text: "", confidence: 0 });
    expect(recognizeFn).not.toHaveBeenCalled();
  });
});

describe("googleVisionEngine empty-input guard", () => {
  it("returns empty without calling fetch when there is no image", async () => {
    const fetchFn = vi.fn() as unknown as typeof fetch;
    const out = await googleVisionEngine({ apiKey: "k", fetchFn }).recognize({
      mimeType: "text/plain",
      learnerId: "l1",
    });
    expect(out).toEqual({ text: "", confidence: 0 });
    expect(fetchFn).not.toHaveBeenCalled();
  });
});

describe("registerConfiguredEngines (composition root)", () => {
  it("registers nothing when no engine is configured", () => {
    const orch = new MultiProviderOcrOrchestrator();
    expect(registerConfiguredEngines(orch, {})).toEqual([]);
    expect(orch.listEngines()).toEqual([]);
  });

  it("registers exactly the configured engines, vision first", () => {
    const orch = new MultiProviderOcrOrchestrator();
    const names = registerConfiguredEngines(orch, {
      GOOGLE_VISION_API_KEY: "k",
      AWS_REGION: "us-east-1",
      AWS_ACCESS_KEY_ID: "AKIA",
      AWS_SECRET_ACCESS_KEY: "secret",
      OCR_TESSERACT: "on",
    });
    expect(names).toEqual(["google-vision", "textract", "tesseract"]);
    expect(orch.listEngines()).toEqual(["google-vision", "textract", "tesseract"]);
  });

  it("is idempotent (replace-by-name) across repeated calls", () => {
    const orch = new MultiProviderOcrOrchestrator();
    registerConfiguredEngines(orch, { GOOGLE_VISION_API_KEY: "k" });
    registerConfiguredEngines(orch, { GOOGLE_VISION_API_KEY: "k" });
    expect(orch.listEngines()).toEqual(["google-vision"]);
  });
});

describe("orchestrator failover with a configured engine", () => {
  it("uses the registered Vision engine to OCR an image upload, then post-processes", async () => {
    const fetchFn = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        responses: [
          {
            fullTextAnnotation: { text: "Solve: 2 + 2 = ?", pages: [{ confidence: 0.97 }] },
          },
        ],
      }),
    })) as unknown as typeof fetch;

    const orch = new MultiProviderOcrOrchestrator();
    orch.registerOcrEngine(googleVisionEngine({ apiKey: "k", fetchFn }));

    const result = await orch.extract({
      mimeType: "image/png",
      learnerId: "l1",
      base64: "QUJD",
    });

    expect(result.text).toContain("2 + 2");
    expect(result.confidence).toBeCloseTo(0.97, 5);
    expect(result.detectedProblems.length).toBeGreaterThan(0);
  });

  it("falls back to a safe empty result when the only engine is unavailable", async () => {
    const orch = new MultiProviderOcrOrchestrator();
    orch.registerOcrEngine(googleVisionEngine({ apiKey: "" })); // unavailable
    const result = await orch.extract({ mimeType: "image/png", learnerId: "l1", base64: "QUJD" });
    expect(result).toEqual({ text: "", confidence: 0, detectedProblems: [] });
  });
});
