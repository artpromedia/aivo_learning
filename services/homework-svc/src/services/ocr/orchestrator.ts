/**
 * Multi-provider OCR orchestrator.
 *
 * Ports the failover + post-processing design from aivo-platform's
 * homework-helper-svc OCR orchestrator and ADAPTS it to this repo's
 * `HomeworkOcrProvider` contract (extract(input) -> { text, confidence,
 * detectedProblems }).
 *
 * Responsibilities:
 *   1. Hold a registry of named image-OCR engines (`OcrEngine`), each declaring
 *      a capability hint ("printed" | "handwritten").
 *   2. Select an ordered engine list for a given input and fail over across it
 *      when an engine throws, returns empty text, or returns low confidence.
 *   3. Run deterministic, network-free post-processing on the winning text:
 *      math normalization, LaTeX/equation extraction, and subject detection.
 *   4. Return an `OcrExtractResult` whose `detectedProblems` carry the detected
 *      subject and any visual (math) elements.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * REGISTERING A REAL CLOUD ENGINE
 * ─────────────────────────────────────────────────────────────────────────────
 * Real engines (Google Vision, AWS Textract, Tesseract) implement `OcrEngine`
 * and are registered via `registerOcrEngine` / passed to the constructor. They
 * read their own credentials from the environment — this module never hardcodes
 * keys and `isAvailable()` should return false when config is missing so the
 * orchestrator transparently falls through to the next engine.
 *
 * Env vars consumed by the reference cloud engines (engine code lives outside
 * this file; wire it in via the seam below):
 *   Google Vision   : GOOGLE_VISION_API_KEY, GOOGLE_CLOUD_PROJECT_ID
 *   AWS Textract    : AWS_REGION, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY
 *   Tesseract (local): TESSERACT_LANG (default "eng"), TESSDATA_PREFIX
 *
 * Example wiring (in a composition root, NOT in this file):
 *
 *   import { MultiProviderOcrOrchestrator } from "./services/ocr/orchestrator.js";
 *   import { googleVisionEngine } from "./services/ocr/engines/google-vision.js";
 *   import { tesseractEngine } from "./services/ocr/engines/tesseract.js";
 *
 *   const orchestrator = new MultiProviderOcrOrchestrator();
 *   orchestrator.registerOcrEngine(googleVisionEngine());  // capability: "handwritten"
 *   orchestrator.registerOcrEngine(tesseractEngine());     // capability: "printed"
 *   registerUploadRoutes(app, orchestrator, db);
 */

import {
  type DetectedProblem,
  type HomeworkOcrProvider,
  type OcrExtractInput,
  type OcrExtractResult,
} from "../homework-ocr.js";
import { extractMathExpressions, normalizeMath } from "./latex.js";
import { detectSubject } from "./subject-detect.js";

/** Whether an engine is tuned for printed text or handwriting. */
export type OcrCapability = "printed" | "handwritten";

/** Result returned by a single image-OCR engine. */
export interface OcrEngineResult {
  text: string;
  /** 0..1 confidence. */
  confidence: number;
}

/**
 * Contract for a pluggable image-OCR engine (Google Vision, Textract,
 * Tesseract, or an in-memory fake in tests).
 */
export interface OcrEngine {
  /** Unique, stable engine name (used for ordering and diagnostics). */
  readonly name: string;
  /** Whether this engine is best at printed or handwritten content. */
  readonly capability: OcrCapability;
  /**
   * Whether the engine is configured and ready (e.g. has credentials). The
   * orchestrator skips unavailable engines. Defaults to true when omitted.
   */
  isAvailable?(): boolean | Promise<boolean>;
  /** Run OCR on the input. May throw; the orchestrator will fail over. */
  recognize(input: OcrExtractInput): Promise<OcrEngineResult>;
}

export interface OrchestratorOptions {
  /**
   * Minimum confidence for an engine's result to be accepted without trying the
   * next engine. Below this (or empty text), the orchestrator keeps failing
   * over and ultimately returns the best result it saw. Default 0.5.
   */
  minConfidence?: number;
  /** Engines registered at construction time. */
  engines?: OcrEngine[];
}

interface AttemptOutcome {
  engine: string;
  result?: OcrEngineResult;
  error?: Error;
}

function splitIntoProblems(text: string): Array<{ id: string; prompt: string }> {
  const trimmed = text.trim();
  if (!trimmed) return [];
  const blocks = trimmed.split(/\n\s*\n+/).map((b) => b.trim()).filter(Boolean);
  if (blocks.length > 1) {
    return blocks.map((prompt, i) => ({ id: `prob-${i + 1}`, prompt }));
  }
  const numbered = trimmed
    .split(/(?:^|\n)\s*(?:\d+[.)]|problem\s+\d+:?)\s*/i)
    .map((s) => s.trim())
    .filter(Boolean);
  if (numbered.length > 1) {
    return numbered.map((prompt, i) => ({ id: `prob-${i + 1}`, prompt }));
  }
  return [{ id: "prob-1", prompt: trimmed }];
}

export class MultiProviderOcrOrchestrator implements HomeworkOcrProvider {
  private readonly engines: OcrEngine[] = [];
  private readonly minConfidence: number;

  constructor(options: OrchestratorOptions = {}) {
    this.minConfidence = options.minConfidence ?? 0.5;
    for (const engine of options.engines ?? []) {
      this.registerOcrEngine(engine);
    }
  }

  /**
   * Register an image-OCR engine. Later registrations are appended; selection
   * order is determined per-request by capability preference, then registration
   * order. Re-registering a name replaces the prior engine.
   */
  registerOcrEngine(engine: OcrEngine): void {
    const existing = this.engines.findIndex((e) => e.name === engine.name);
    if (existing >= 0) {
      this.engines[existing] = engine;
    } else {
      this.engines.push(engine);
    }
  }

  /** Names of registered engines, in registration order. */
  listEngines(): string[] {
    return this.engines.map((e) => e.name);
  }

  async extract(input: OcrExtractInput): Promise<OcrExtractResult> {
    // Plain-text uploads never need an image engine.
    if (input.text && input.text.trim().length > 0) {
      return this.postProcess(input.text, 1);
    }

    const order = this.selectEngineOrder(input);
    if (order.length === 0) {
      // No image engine registered/available — safe empty result, no throw.
      return { text: "", confidence: 0, detectedProblems: [] };
    }

    const outcomes: AttemptOutcome[] = [];
    let best: OcrEngineResult | undefined;

    for (const engine of order) {
      let outcome: AttemptOutcome;
      try {
        const result = await engine.recognize(input);
        outcome = { engine: engine.name, result };
        // Track the highest-confidence non-empty result seen so far.
        if (
          result.text.trim().length > 0 &&
          (!best || result.confidence > best.confidence)
        ) {
          best = result;
        }
        // Accept immediately when this engine is confident enough.
        if (
          result.text.trim().length > 0 &&
          result.confidence >= this.minConfidence
        ) {
          outcomes.push(outcome);
          return this.postProcess(result.text, result.confidence);
        }
      } catch (err) {
        outcome = { engine: engine.name, error: err as Error };
      }
      outcomes.push(outcome);
      // else: empty or low-confidence -> continue failover.
    }

    // No engine cleared the threshold. Return the best partial result, or empty.
    if (best) {
      return this.postProcess(best.text, best.confidence);
    }
    return { text: "", confidence: 0, detectedProblems: [] };
  }

  /**
   * Order the available engines for this input. When the input hints
   * handwriting (mimeType marker or `input` flag absent), prefer
   * handwriting-capable engines first; otherwise prefer printed-capable
   * engines. Registration order breaks ties within a capability group.
   *
   * Mirrors the donor's `buildProviderPriority` (handwritten -> cloud first)
   * but driven by the engine's own declared capability rather than a hardcoded
   * provider list.
   */
  private selectEngineOrder(input: OcrExtractInput): OcrEngine[] {
    const available = this.engines.filter((e) => this.engineUsable(e));
    const prefersHandwriting = this.inputPrefersHandwriting(input);
    const preferred: OcrCapability = prefersHandwriting ? "handwritten" : "printed";

    return [...available].sort((a, b) => {
      const aPref = a.capability === preferred ? 0 : 1;
      const bPref = b.capability === preferred ? 0 : 1;
      if (aPref !== bPref) return aPref - bPref;
      // Stable within a group: keep registration order.
      return this.engines.indexOf(a) - this.engines.indexOf(b);
    });
  }

  private engineUsable(engine: OcrEngine): boolean {
    if (typeof engine.isAvailable !== "function") return true;
    const v = engine.isAvailable();
    // Treat a Promise as "let the call decide" — we cannot await in sort, so
    // only synchronous false excludes the engine here. Async-unavailable
    // engines simply throw/return empty at recognize() time and fail over.
    return typeof v === "boolean" ? v : true;
  }

  private inputPrefersHandwriting(input: OcrExtractInput): boolean {
    const mime = (input.mimeType || "").toLowerCase();
    // Convention: a "+handwritten" suffix or a "handwritten" token in the
    // mimeType signals handwriting. Real callers can also pre-classify.
    return mime.includes("handwritten");
  }

  /**
   * Deterministic post-processing shared by every code path. Pure given the
   * input text: normalizes math, extracts LaTeX expressions, detects the
   * subject, and attaches both to the detected problems.
   */
  private postProcess(rawText: string, confidence: number): OcrExtractResult {
    const { normalized } = normalizeMath(rawText);
    const expressions = extractMathExpressions(normalized);
    const subjectResult = detectSubject(normalized);
    const visualElements = expressions.map((e) => e.latex);

    const problems = splitIntoProblems(normalized);
    const detectedProblems: DetectedProblem[] = problems.map((p) => {
      // Attach only the math expressions that actually appear in this problem.
      const inProblem = expressions.filter((e) => p.prompt.includes(e.raw));
      const problem: DetectedProblem = {
        id: p.id,
        prompt: p.prompt,
      };
      if (subjectResult.subject) problem.subject = subjectResult.subject;
      const elems = (inProblem.length > 0 ? inProblem : expressions).map(
        (e) => e.latex,
      );
      if (elems.length > 0) problem.visualElements = elems;
      return problem;
    });

    return {
      text: normalized,
      confidence,
      detectedProblems:
        detectedProblems.length > 0
          ? detectedProblems
          : visualElements.length > 0
            ? [
                {
                  id: "prob-1",
                  prompt: normalized.trim(),
                  ...(subjectResult.subject ? { subject: subjectResult.subject } : {}),
                  visualElements,
                },
              ]
            : [],
    };
  }
}

/**
 * Default orchestrator instance used as the route-layer default provider.
 *
 * Ships with NO image engines registered, so it is behaviorally safe out of the
 * box: text uploads get full deterministic post-processing (math/LaTeX/subject)
 * and image uploads return a safe empty result until a real cloud engine is
 * registered via `defaultOcrOrchestrator.registerOcrEngine(...)`. See the file
 * header for the env vars + wiring needed to enable a real provider.
 */
export const defaultOcrOrchestrator = new MultiProviderOcrOrchestrator();
