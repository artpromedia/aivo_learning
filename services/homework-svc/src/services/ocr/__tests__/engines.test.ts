/**
 * Tests for the local OCR engine adapter and the composition root.
 *
 * HW-1 / owner decision HW-D1: the Google Vision and AWS Textract engines are
 * DELETED (their tests went with them); the composition root is now tested to
 * register NO hosted engine whatever credentials the environment carries.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { MultiProviderOcrOrchestrator, type OcrEngine } from "../orchestrator.js";
import {
  isTesseractConfigured,
  parseTesseractResult,
  tesseractEngine,
} from "../engines/tesseract.js";
import { REMOVED_HOSTED_ENGINES, registerConfiguredEngines } from "../engines/index.js";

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
  it("tesseract is opt-in via OCR_TESSERACT=on", () => {
    expect(isTesseractConfigured({})).toBe(false);
    expect(isTesseractConfigured({ OCR_TESSERACT: "off" })).toBe(false);
    expect(isTesseractConfigured({ OCR_TESSERACT: "on" })).toBe(true);
  });
});

describe("parsers", () => {
  it("parseTesseractResult clamps + normalizes confidence", () => {
    expect(parseTesseractResult({ data: { text: "  hi  ", confidence: 72 } })).toEqual({
      text: "hi",
      confidence: 0.72,
    });
    expect(parseTesseractResult({ data: { text: "" } })).toEqual({ text: "", confidence: 0 });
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

describe("registerConfiguredEngines (composition root)", () => {
  it("registers nothing when no engine is configured", () => {
    const orch = new MultiProviderOcrOrchestrator();
    expect(registerConfiguredEngines(orch, {})).toEqual([]);
    expect(orch.listEngines()).toEqual([]);
  });

  it("HW-D1: hosted-vendor credentials in the env register NO engine", () => {
    const orch = new MultiProviderOcrOrchestrator();
    const names = registerConfiguredEngines(orch, {
      GOOGLE_VISION_API_KEY: "k",
      GOOGLE_VISION_ENDPOINT: "https://vision.example.invalid",
      AWS_REGION: "us-east-1",
      AWS_ACCESS_KEY_ID: "AKIA",
      AWS_SECRET_ACCESS_KEY: "secret",
    });
    expect(names).toEqual([]);
    expect(orch.listEngines()).toEqual([]);
  });

  it("registers only local tesseract, never a removed hosted engine", () => {
    const orch = new MultiProviderOcrOrchestrator();
    const names = registerConfiguredEngines(orch, {
      GOOGLE_VISION_API_KEY: "k",
      AWS_REGION: "us-east-1",
      AWS_ACCESS_KEY_ID: "AKIA",
      AWS_SECRET_ACCESS_KEY: "secret",
      OCR_TESSERACT: "on",
    });
    expect(names).toEqual(["tesseract"]);
    for (const removed of REMOVED_HOSTED_ENGINES) {
      expect(orch.listEngines()).not.toContain(removed);
    }
  });

  it("is idempotent (replace-by-name) across repeated calls", () => {
    const orch = new MultiProviderOcrOrchestrator();
    registerConfiguredEngines(orch, { OCR_TESSERACT: "on" });
    registerConfiguredEngines(orch, { OCR_TESSERACT: "on" });
    expect(orch.listEngines()).toEqual(["tesseract"]);
  });
});

describe("orchestrator failover with a configured engine", () => {
  it("uses a registered engine to OCR an image upload, then post-processes", async () => {
    const engine: OcrEngine = {
      name: "fake-local",
      capability: "printed",
      recognize: async () => ({ text: "Solve: 2 + 2 = ?", confidence: 0.97 }),
    };
    const orch = new MultiProviderOcrOrchestrator();
    orch.registerOcrEngine(engine);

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
    orch.registerOcrEngine(tesseractEngine({})); // unavailable
    const result = await orch.extract({ mimeType: "image/png", learnerId: "l1", base64: "QUJD" });
    expect(result).toEqual({ text: "", confidence: 0, detectedProblems: [] });
  });
});
