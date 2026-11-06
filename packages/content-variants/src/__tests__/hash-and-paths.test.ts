import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { canonicalSourceText, sourceHash, unitSourceHash, SOURCE_HASH_PATTERN } from "../server/hash.js";
import { fieldPathPattern, formatFieldPath, isCanonicalFieldPath, parseFieldPath } from "../field-path.js";

describe("source hash", () => {
  it("is sha256 of the UTF-8 canonical text, prefixed", () => {
    const expected = createHash("sha256").update("Count the apples.", "utf8").digest("hex");
    expect(sourceHash("Count the apples.")).toBe(`sha256:${expected}`);
    expect(sourceHash("x")).toMatch(SOURCE_HASH_PATTERN);
  });

  it("ignores whitespace-only edits: runs of spaces and tabs, line-end spaces, CRLF, outer whitespace", () => {
    const base = sourceHash("Count the apples.\nHow many?");
    expect(sourceHash("  Count  the\tapples.   \r\nHow many?  ")).toBe(base);
    expect(sourceHash("Count the apples.\rHow many?")).toBe(base);
  });

  it("keeps line breaks, case and punctuation significant", () => {
    const base = sourceHash("Count the apples. How many?");
    expect(sourceHash("Count the apples.\nHow many?")).not.toBe(base);
    expect(sourceHash("count the apples. How many?")).not.toBe(base);
    expect(sourceHash("Count the apples! How many?")).not.toBe(base);
  });

  it("normalizes to NFC but not NFKC (x² stays distinct from x2)", () => {
    expect(sourceHash("café")).toBe(sourceHash("café"));
    expect(canonicalSourceText("x²")).toBe("x²");
    expect(sourceHash("x²")).not.toBe(sourceHash("x2"));
  });

  it("unit hash is order-independent over fields and changes with any field", () => {
    const a = { path: "title", sourceHash: sourceHash("A") };
    const b = { path: "description", sourceHash: sourceHash("B") };
    expect(unitSourceHash([a, b])).toBe(unitSourceHash([b, a]));
    expect(unitSourceHash([a, { ...b, sourceHash: sourceHash("C") }])).not.toBe(unitSourceHash([a, b]));
  });
});

describe("field paths", () => {
  const cases = [
    "prompt",
    "hints[1]",
    "choices[#b].label",
    "lesson.steps[#l3].choices[0].t",
    "activities[#math-k-inst-01].adaptations.variants.LOW_VERBAL.prompt",
    'answer.accepted["link:0"][0]',
    "bandActivity.lines[0][1].text",
    "steps[#a\\]b].prompt",
  ];

  it.each(cases)("round-trips %s", (path) => {
    expect(formatFieldPath(parseFieldPath(path))).toBe(path);
    expect(isCanonicalFieldPath(path)).toBe(true);
  });

  it("parses id selectors with escapes", () => {
    expect(parseFieldPath("steps[#a\\]b].prompt")).toEqual([
      { type: "key", name: "steps" },
      { type: "id", id: "a]b" },
      { type: "key", name: "prompt" },
    ]);
  });

  it("rejects malformed and non-canonical paths", () => {
    for (const bad of ["", "[0]", "a..b", "a[01]", "a[#]", "a[", "a.b-c", "a[x]"]) {
      expect(isCanonicalFieldPath(bad), bad).toBe(false);
    }
    // A quoted key that is a plain name is not the canonical spelling.
    expect(isCanonicalFieldPath('a["b"]')).toBe(false);
  });

  it("reduces array selectors to [] in the rule pattern", () => {
    expect(fieldPathPattern(parseFieldPath("lesson.steps[#l3].choices[0].t"))).toBe("lesson.steps[].choices[].t");
  });
});
