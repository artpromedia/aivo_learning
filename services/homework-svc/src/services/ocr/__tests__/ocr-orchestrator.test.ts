import { describe, expect, it } from "vitest";
import type { OcrExtractInput } from "../../homework-ocr.js";
import {
  MultiProviderOcrOrchestrator,
  type OcrCapability,
  type OcrEngine,
  type OcrEngineResult,
} from "../orchestrator.js";
import {
  containsMath,
  extractMathExpressions,
  normalizeMath,
  toLatex,
} from "../latex.js";
import { detectSubject } from "../subject-detect.js";

// ─────────────────────────────────────────────────────────────────────────────
// In-memory fake engines (no network, fully deterministic).
// ─────────────────────────────────────────────────────────────────────────────

interface FakeOpts {
  name: string;
  capability: OcrCapability;
  result?: OcrEngineResult;
  throws?: boolean;
  available?: boolean;
}

function fakeEngine(opts: FakeOpts): OcrEngine & { calls: number } {
  const engine = {
    name: opts.name,
    capability: opts.capability,
    calls: 0,
    isAvailable: () => opts.available ?? true,
    async recognize(_input: OcrExtractInput): Promise<OcrEngineResult> {
      this.calls++;
      if (opts.throws) throw new Error(`${opts.name} boom`);
      return opts.result ?? { text: "", confidence: 0 };
    },
  };
  return engine;
}

const imageInput = (mimeType = "image/png"): OcrExtractInput => ({
  mimeType,
  learnerId: "learner-1",
});

// ─────────────────────────────────────────────────────────────────────────────
// Orchestrator: failover behavior
// ─────────────────────────────────────────────────────────────────────────────

describe("MultiProviderOcrOrchestrator failover", () => {
  it("fails over past a throwing engine to a healthy one", async () => {
    const bad = fakeEngine({ name: "bad", capability: "printed", throws: true });
    const good = fakeEngine({
      name: "good",
      capability: "printed",
      result: { text: "Hello world", confidence: 0.95 },
    });
    const orch = new MultiProviderOcrOrchestrator({ engines: [bad, good] });

    const res = await orch.extract(imageInput());

    expect(bad.calls).toBe(1);
    expect(good.calls).toBe(1);
    expect(res.text).toBe("Hello world");
    expect(res.confidence).toBe(0.95);
  });

  it("fails over on empty text", async () => {
    const empty = fakeEngine({
      name: "empty",
      capability: "printed",
      result: { text: "   ", confidence: 0.99 },
    });
    const good = fakeEngine({
      name: "good",
      capability: "printed",
      result: { text: "Recovered", confidence: 0.9 },
    });
    const orch = new MultiProviderOcrOrchestrator({ engines: [empty, good] });

    const res = await orch.extract(imageInput());

    expect(empty.calls).toBe(1);
    expect(good.calls).toBe(1);
    expect(res.text).toBe("Recovered");
  });

  it("fails over on low confidence and accepts the first engine over threshold", async () => {
    const low = fakeEngine({
      name: "low",
      capability: "printed",
      result: { text: "blurry guess", confidence: 0.2 },
    });
    const high = fakeEngine({
      name: "high",
      capability: "printed",
      result: { text: "clean read", confidence: 0.8 },
    });
    const orch = new MultiProviderOcrOrchestrator({
      engines: [low, high],
      minConfidence: 0.5,
    });

    const res = await orch.extract(imageInput());

    expect(low.calls).toBe(1);
    expect(high.calls).toBe(1);
    expect(res.text).toBe("clean read");
    expect(res.confidence).toBe(0.8);
  });

  it("returns the best below-threshold result when no engine clears the bar", async () => {
    const a = fakeEngine({
      name: "a",
      capability: "printed",
      result: { text: "guess A", confidence: 0.3 },
    });
    const b = fakeEngine({
      name: "b",
      capability: "printed",
      result: { text: "guess B", confidence: 0.45 },
    });
    const orch = new MultiProviderOcrOrchestrator({
      engines: [a, b],
      minConfidence: 0.7,
    });

    const res = await orch.extract(imageInput());

    expect(a.calls).toBe(1);
    expect(b.calls).toBe(1);
    // Best (highest-confidence) non-empty result is returned.
    expect(res.text).toBe("guess B");
    expect(res.confidence).toBe(0.45);
  });

  it("stops early once an engine clears the threshold (no needless calls)", async () => {
    const first = fakeEngine({
      name: "first",
      capability: "printed",
      result: { text: "done", confidence: 0.9 },
    });
    const second = fakeEngine({
      name: "second",
      capability: "printed",
      result: { text: "unused", confidence: 0.99 },
    });
    const orch = new MultiProviderOcrOrchestrator({ engines: [first, second] });

    const res = await orch.extract(imageInput());

    expect(first.calls).toBe(1);
    expect(second.calls).toBe(0);
    expect(res.text).toBe("done");
  });

  it("returns a safe empty result when no engines are registered", async () => {
    const orch = new MultiProviderOcrOrchestrator();
    const res = await orch.extract(imageInput());
    expect(res).toEqual({ text: "", confidence: 0, detectedProblems: [] });
  });

  it("skips synchronously-unavailable engines", async () => {
    const off = fakeEngine({
      name: "off",
      capability: "printed",
      available: false,
      result: { text: "should not run", confidence: 1 },
    });
    const on = fakeEngine({
      name: "on",
      capability: "printed",
      result: { text: "ran", confidence: 0.9 },
    });
    const orch = new MultiProviderOcrOrchestrator({ engines: [off, on] });

    const res = await orch.extract(imageInput());

    expect(off.calls).toBe(0);
    expect(on.calls).toBe(1);
    expect(res.text).toBe("ran");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Orchestrator: capability-hint selection (printed vs handwritten)
// ─────────────────────────────────────────────────────────────────────────────

describe("MultiProviderOcrOrchestrator engine selection", () => {
  it("prefers the printed engine for a printed input", async () => {
    const printed = fakeEngine({
      name: "printed",
      capability: "printed",
      result: { text: "from-printed", confidence: 0.9 },
    });
    const handwritten = fakeEngine({
      name: "handwritten",
      capability: "handwritten",
      result: { text: "from-handwritten", confidence: 0.95 },
    });
    // Register handwritten first to prove ordering is by capability, not order.
    const orch = new MultiProviderOcrOrchestrator({
      engines: [handwritten, printed],
    });

    const res = await orch.extract(imageInput("image/png"));

    expect(printed.calls).toBe(1);
    expect(handwritten.calls).toBe(0);
    expect(res.text).toBe("from-printed");
  });

  it("prefers the handwritten engine when the input hints handwriting", async () => {
    const printed = fakeEngine({
      name: "printed",
      capability: "printed",
      result: { text: "from-printed", confidence: 0.9 },
    });
    const handwritten = fakeEngine({
      name: "handwritten",
      capability: "handwritten",
      result: { text: "from-handwritten", confidence: 0.95 },
    });
    const orch = new MultiProviderOcrOrchestrator({
      engines: [printed, handwritten],
    });

    const res = await orch.extract(imageInput("image/png+handwritten"));

    expect(handwritten.calls).toBe(1);
    expect(printed.calls).toBe(0);
    expect(res.text).toBe("from-handwritten");
  });

  it("still falls over to the non-preferred engine if the preferred one fails", async () => {
    const printed = fakeEngine({
      name: "printed",
      capability: "printed",
      throws: true,
    });
    const handwritten = fakeEngine({
      name: "handwritten",
      capability: "handwritten",
      result: { text: "rescued", confidence: 0.9 },
    });
    const orch = new MultiProviderOcrOrchestrator({
      engines: [printed, handwritten],
    });

    const res = await orch.extract(imageInput("image/png"));

    expect(printed.calls).toBe(1);
    expect(handwritten.calls).toBe(1);
    expect(res.text).toBe("rescued");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Orchestrator: post-processing (subject + visual elements on problems)
// ─────────────────────────────────────────────────────────────────────────────

describe("MultiProviderOcrOrchestrator post-processing", () => {
  it("passes plain text uploads straight through post-processing", async () => {
    const orch = new MultiProviderOcrOrchestrator();
    const res = await orch.extract({
      mimeType: "text/plain",
      learnerId: "l1",
      text: "Solve the equation 2 + 3 = 5",
    });
    expect(res.confidence).toBe(1);
    expect(res.detectedProblems).toHaveLength(1);
    expect(res.detectedProblems[0].subject).toBe("math");
  });

  it("attaches detected subject and LaTeX visual elements to problems", async () => {
    const engine = fakeEngine({
      name: "vision",
      capability: "printed",
      result: {
        text: "Solve the equation: 2 + 3 = 5",
        confidence: 0.92,
      },
    });
    const orch = new MultiProviderOcrOrchestrator({ engines: [engine] });

    const res = await orch.extract(imageInput());

    expect(res.detectedProblems).toHaveLength(1);
    const p = res.detectedProblems[0];
    expect(p.subject).toBe("math");
    expect(p.visualElements).toBeDefined();
    expect(p.visualElements).toContain("2 + 3 = 5");
  });

  it("splits multiple problems and tags each with the subject", async () => {
    const engine = fakeEngine({
      name: "vision",
      capability: "printed",
      result: {
        text: "1. Simplify 4/8\n2. Solve x^2 = 9",
        confidence: 0.9,
      },
    });
    const orch = new MultiProviderOcrOrchestrator({ engines: [engine] });

    const res = await orch.extract(imageInput());

    expect(res.detectedProblems.length).toBe(2);
    for (const p of res.detectedProblems) {
      expect(p.subject).toBe("math");
    }
    // Fraction LaTeX should land on the first problem.
    const first = res.detectedProblems[0];
    expect(first.visualElements?.some((v) => v.includes("\\frac"))).toBe(true);
  });

  it("normalizes math symbols in the returned text", async () => {
    const engine = fakeEngine({
      name: "vision",
      capability: "printed",
      result: { text: "area = pi * r ** 2", confidence: 0.9 },
    });
    const orch = new MultiProviderOcrOrchestrator({ engines: [engine] });

    const res = await orch.extract(imageInput());

    expect(res.text).toContain("π");
    expect(res.text).toContain("^");
    expect(res.text).not.toContain("**");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// LaTeX / math extraction (pure)
// ─────────────────────────────────────────────────────────────────────────────

describe("normalizeMath", () => {
  it("converts word-form greek + sqrt", () => {
    const { normalized, substitutions } = normalizeMath("pi and sqrt and theta");
    expect(normalized).toBe("π and √ and θ");
    expect(substitutions.map((s) => s.type)).toContain("greek");
    expect(substitutions.map((s) => s.type)).toContain("function");
  });

  it("converts ** to ^ and digit-x-digit to ×", () => {
    expect(normalizeMath("2 ** 3").normalized).toBe("2 ^ 3");
    expect(normalizeMath("3 x 4").normalized).toBe("3 × 4");
  });

  it("fixes letter/digit confusion next to operators", () => {
    expect(normalizeMath("l + 2").normalized).toBe("1 + 2");
    expect(normalizeMath("5 = O").normalized).toBe("5 = 0");
  });

  it("is a no-op on non-math prose", () => {
    const text = "The cat sat on the mat.";
    expect(normalizeMath(text).normalized).toBe(text);
  });
});

describe("extractMathExpressions / toLatex", () => {
  it("extracts an equation and renders LaTeX", () => {
    const exprs = extractMathExpressions("2 + 3 = 5");
    expect(exprs).toHaveLength(1);
    expect(exprs[0].type).toBe("equation");
    expect(exprs[0].raw).toBe("2 + 3 = 5");
  });

  it("classifies and renders a fraction as \\frac", () => {
    expect(toLatex("3/4", "fraction")).toBe("\\frac{3}{4}");
    const exprs = extractMathExpressions("Compute 3/4 of the pizza");
    expect(exprs.some((e) => e.type === "fraction" && e.latex === "\\frac{3}{4}")).toBe(
      true,
    );
  });

  it("renders exponents and radicals", () => {
    expect(toLatex("x^2", "exponent")).toBe("x^{2}");
    expect(toLatex("√9", "radical")).toBe("\\sqrt{9}");
  });

  it("renders inequalities and functions", () => {
    const ineq = extractMathExpressions("x ≤ 10").find((e) => e.type === "inequality");
    expect(ineq?.latex).toContain("\\leq");
    const fn = extractMathExpressions("sin(x) + 1").find((e) => e.type === "function");
    expect(fn?.raw).toBe("sin(x)");
  });

  it("de-duplicates overlapping matches into one expression", () => {
    // "2 + 3 = 5" matches both the equals-equation and arithmetic patterns;
    // it must surface once.
    const exprs = extractMathExpressions("2 + 3 = 5");
    expect(exprs).toHaveLength(1);
  });

  it("containsMath is false for prose, true for equations", () => {
    expect(containsMath("Write a short story about your summer.")).toBe(false);
    expect(containsMath("y = mx + b")).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Subject detection (pure)
// ─────────────────────────────────────────────────────────────────────────────

describe("detectSubject", () => {
  it("detects math from keywords and symbols", () => {
    const d = detectSubject("Solve the equation and simplify the fraction: 2 + 3 = 5");
    expect(d.subject).toBe("math");
    expect(d.confidence).toBeGreaterThan(0);
  });

  it("detects science", () => {
    const d = detectSubject(
      "State your hypothesis and describe the experiment on photosynthesis in the cell.",
    );
    expect(d.subject).toBe("science");
  });

  it("detects language-arts", () => {
    const d = detectSubject(
      "Identify the metaphor and the protagonist, then write a paragraph about the theme.",
    );
    expect(d.subject).toBe("language-arts");
  });

  it("detects history", () => {
    const d = detectSubject(
      "Explain the causes of the revolution and how the constitution shaped the new republic.",
    );
    expect(d.subject).toBe("history");
  });

  it("returns undefined subject with zero confidence on neutral text", () => {
    const d = detectSubject("hello there friend");
    expect(d.subject).toBeUndefined();
    expect(d.confidence).toBe(0);
  });

  it("ranks math above science for symbol-heavy ambiguous text", () => {
    const d = detectSubject("energy = mass × c^2");
    expect(d.scores[0].subject).toBe("math");
  });
});
