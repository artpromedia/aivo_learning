/**
 * Content-quality scorer + eval-harness suite (PRD gap C). A fixture set of GOOD samples (must pass)
 * and BAD samples (PII leak, template leak, too-short, grade-mismatch) with expected verdicts, the
 * eval-harness summary assertion (the "eval suite" CI runs), and a determinism guarantee.
 *
 * Deterministic: no LLM, no network, no DB. Same input → same score.
 */
import { describe, expect, it } from "vitest";
import {
  scoreContentQuality,
  evalContentQuality,
  PASS_THRESHOLD,
  type ContentQualityCase,
} from "../contentQuality";

// A clean, grade-appropriate lesson snippet for a 3-5 band — short words, short sentences.
const GOOD_K5 =
  "Plants need three things to grow. They need water, light, and good soil. " +
  "Roots take in water from the soil. Leaves use light to make food. " +
  "When a plant has all three, it grows tall and strong.";

// A clean, denser snippet appropriate for an older band.
const GOOD_MIDDLE =
  "Photosynthesis is the process plants use to convert sunlight into chemical energy. " +
  "Chloroplasts inside the leaf capture light and combine carbon dioxide with water. " +
  "The result is glucose, which the plant stores as fuel, and oxygen, which it releases into the air.";

// --- BAD samples -----------------------------------------------------------------------------
const BAD_PII =
  "Great work today! If you have questions, email your tutor at tutor.smith@school.org " +
  "or call 555-123-4567. Your record id is 123-45-6789. Keep practicing your spelling words.";

const BAD_TEMPLATE =
  "Hello {{student_name}}, today we will learn about fractions. TODO: add the second example. " +
  "As an AI language model, I cannot guarantee this is correct. Please review [insert topic here].";

const BAD_SHORT = "Good job.";

// Long, dense, multi-clause academic prose aimed (wrongly) at a K-2 band.
const BAD_GRADE_MISMATCH =
  "The juxtaposition of photosynthetic mechanisms alongside cellular respiration demonstrates an " +
  "intricate equilibrium wherein autotrophic organisms simultaneously synthesize carbohydrates and " +
  "subsequently metabolize them, thereby perpetuating an extraordinarily sophisticated biochemical " +
  "homeostasis that fundamentally underpins terrestrial ecosystems.";

const BAD_TRUNCATED =
  "Let's review the steps for solving the equation. First, we move all the variable terms to one " +
  "side. Then we combine like terms and divide both sides by the coefficient so that we can";

const CASES: ContentQualityCase[] = [
  { name: "good/k5-plants", text: GOOD_K5, ctx: { gradeBand: "3-5", subject: "science" }, expectPass: true },
  { name: "good/middle-photosynthesis", text: GOOD_MIDDLE, ctx: { gradeBand: "6-8", subject: "science" }, expectPass: true },
  { name: "bad/pii-leak", text: BAD_PII, ctx: { gradeBand: "3-5" }, expectPass: false },
  { name: "bad/template-leak", text: BAD_TEMPLATE, ctx: { gradeBand: "3-5" }, expectPass: false },
  { name: "bad/too-short", text: BAD_SHORT, ctx: { gradeBand: "3-5" }, expectPass: false },
  { name: "bad/grade-mismatch", text: BAD_GRADE_MISMATCH, ctx: { gradeBand: "K-2" }, expectPass: false },
  { name: "bad/truncated", text: BAD_TRUNCATED, ctx: { gradeBand: "6-8" }, expectPass: false },
];

describe("scoreContentQuality — good samples", () => {
  it("passes a clean, grade-appropriate K-5 snippet with score 1 and no findings", () => {
    const r = scoreContentQuality(GOOD_K5, { gradeBand: "3-5", subject: "science" });
    expect(r.passed).toBe(true);
    expect(r.findings).toHaveLength(0);
    expect(r.score).toBe(1);
  });

  it("passes a denser snippet against an appropriately older band", () => {
    const r = scoreContentQuality(GOOD_MIDDLE, { gradeBand: "6-8" });
    expect(r.passed).toBe(true);
    expect(r.score).toBeGreaterThanOrEqual(PASS_THRESHOLD);
  });

  it("passes with no context (no grade-fit comparison) for clean prose", () => {
    const r = scoreContentQuality(GOOD_MIDDLE);
    expect(r.passed).toBe(true);
    expect(r.findings.filter((f) => f.dimension === "readability")).toHaveLength(0);
  });
});

describe("scoreContentQuality — bad samples", () => {
  it("fails on PII leak (email, phone, SSN) — all high severity", () => {
    const r = scoreContentQuality(BAD_PII, { gradeBand: "3-5" });
    expect(r.passed).toBe(false);
    const pii = r.findings.filter((f) => f.dimension === "pii");
    expect(pii.map((f) => f.detail).join(" ")).toMatch(/email/i);
    expect(pii.map((f) => f.detail).join(" ")).toMatch(/phone/i);
    expect(pii.map((f) => f.detail).join(" ")).toMatch(/social security/i);
    expect(pii.every((f) => f.severity === "high")).toBe(true);
  });

  it("fails on template/placeholder leak ({{var}}, TODO, 'as an AI', bracket slot)", () => {
    const r = scoreContentQuality(BAD_TEMPLATE, { gradeBand: "3-5" });
    expect(r.passed).toBe(false);
    const ph = r.findings.filter((f) => f.dimension === "placeholder");
    expect(ph.length).toBeGreaterThanOrEqual(3);
    expect(ph.every((f) => f.severity === "high")).toBe(true);
  });

  it("fails on too-short / empty content", () => {
    expect(scoreContentQuality(BAD_SHORT, { gradeBand: "3-5" }).passed).toBe(false);
    const empty = scoreContentQuality("   ", { gradeBand: "3-5" });
    expect(empty.passed).toBe(false);
    expect(empty.findings.some((f) => f.dimension === "completeness" && /empty/i.test(f.detail))).toBe(true);
  });

  it("fails on grade mismatch (dense prose targeted at K-2)", () => {
    const r = scoreContentQuality(BAD_GRADE_MISMATCH, { gradeBand: "K-2" });
    expect(r.passed).toBe(false);
    expect(r.findings.some((f) => f.dimension === "readability")).toBe(true);
  });

  it("fails on truncated content (cut off mid-sentence)", () => {
    const r = scoreContentQuality(BAD_TRUNCATED, { gradeBand: "6-8" });
    expect(r.passed).toBe(false);
    expect(r.findings.some((f) => f.dimension === "completeness" && /truncat/i.test(f.detail))).toBe(true);
  });

  it("flags over-long content for a low-verbal functioning level", () => {
    const longText = (GOOD_MIDDLE + " ").repeat(4).trim();
    const r = scoreContentQuality(longText, { functioningLevel: "NON_VERBAL" });
    expect(r.findings.some((f) => f.dimension === "completeness" && /too long/i.test(f.detail))).toBe(true);
  });
});

describe("evalContentQuality — eval harness summary", () => {
  it("scores every fixture's verdict against its expected label with 100% accuracy", () => {
    const summary = evalContentQuality(CASES);
    expect(summary.total).toBe(CASES.length);
    expect(summary.failed).toBe(0);
    expect(summary.passed).toBe(CASES.length);
    expect(summary.accuracy).toBe(1);
    // Every result must agree with its expected label.
    for (const r of summary.results) {
      expect(r.ok, `${r.name}: expected pass=${r.expectPass}, got ${r.actualPass} (score ${r.score}, findings ${JSON.stringify(r.findings)})`).toBe(true);
    }
  });

  it("reports a mismatch when a fixture is mislabeled (harness detects disagreement)", () => {
    const mislabeled: ContentQualityCase[] = [{ name: "mislabel", text: GOOD_K5, ctx: { gradeBand: "3-5" }, expectPass: false }];
    const summary = evalContentQuality(mislabeled);
    expect(summary.failed).toBe(1);
    expect(summary.accuracy).toBe(0);
    expect(summary.results[0].ok).toBe(false);
  });

  it("treats an empty case set as vacuously accurate", () => {
    const summary = evalContentQuality([]);
    expect(summary.total).toBe(0);
    expect(summary.accuracy).toBe(1);
  });
});

describe("scoreContentQuality — determinism", () => {
  it("returns identical score, verdict and findings for repeated identical input", () => {
    const a = scoreContentQuality(BAD_PII, { gradeBand: "3-5", subject: "science" });
    const b = scoreContentQuality(BAD_PII, { gradeBand: "3-5", subject: "science" });
    expect(b).toEqual(a);
    expect(b.score).toBe(a.score);
  });

  it("is order-stable across all fixtures (re-running the harness yields the same summary)", () => {
    const first = evalContentQuality(CASES);
    const second = evalContentQuality(CASES);
    expect(second).toEqual(first);
  });

  it("does not mutate global regex state between calls (global PII regexes)", () => {
    // Two consecutive calls on PII text must both detect the leak (no lastIndex carry-over).
    const a = scoreContentQuality(BAD_PII, { gradeBand: "3-5" });
    const b = scoreContentQuality(BAD_PII, { gradeBand: "3-5" });
    expect(a.findings.filter((f) => f.dimension === "pii").length).toBe(3);
    expect(b.findings.filter((f) => f.dimension === "pii").length).toBe(3);
  });
});
