import { describe, expect, it } from "vitest";
import { evaluateAll } from "../routes/evaluate.js";
import { containsRawMarkup, detectRawMarkupInjection } from "../services/surface-requirement-evaluator.js";
import type { EvaluateInput } from "../services/types.js";

const lessonInput = (content: string): EvaluateInput => ({
  learnerId: "l1",
  contextType: "lesson",
  inputSummary: "Math / Measurement",
  output: { content, subject: "Math", topic: "Measurement" },
  policyMode: "block",
  learnerProfileSummary: { functioningLevel: "STANDARD" },
});

// The LESSON_SHELL script shape ai-svc sends: header keys, then one step object per line.
const lessonScript = (steps: Array<Record<string, unknown>>) =>
  [
    "{",
    '"title":"Units of length","objective":"Compare km, m and cm","skillCode":"ccss-math.4.MD.A.1",',
    '"steps":[',
    steps.map((s) => JSON.stringify(s)).join(",\n"),
    "]}",
  ].join("\n");

const codes = (input: EvaluateInput) => detectRawMarkupInjection(input).map((v) => v.code);
// The rule before this change, kept here so the tests can show the new one never flags less.
const OLD_PATTERN = /<\s*[a-z!][^>]*>/i;
const oldFlags = (output: unknown) =>
  /<\s*svg\b/i.test(typeof output === "string" ? output : JSON.stringify(output)) ||
  OLD_PATTERN.test(typeof output === "string" ? output : JSON.stringify(output));

const MUST_FLAG = [
  "<b>3 m</b>",
  "</div>",
  "<script>alert(1)</script>",
  "<SCRIPT SRC=x></SCRIPT>",
  "<img src=x onerror=alert(1)>",
  "<img\nsrc=x onerror=alert(1)>",
  "<img/src=x onerror=alert(1)>",
  "<svg",
  "<svg/onload=alert(1)>",
  "<iframe src=//x>",
  '<a href="javascript:alert(1)">tap</a>',
  "<x onmouseover=alert(1)>hover</x>",
  "<my-widget></my-widget>",
  "<!-- hidden -->",
  "<!DOCTYPE html>",
  "<math><mi>x</mi></math>",
  "<acronym>x</acronym>",
  "<mstyle>x</mstyle>",
  // Bypasses a review found in a narrower rewrite of this rule.
  '<img alt="<" src=x onerror=alert(1)>',
  '<input autofocus onfocus=alert(1) value="cm<m">',
  '<iframe src="javascript:alert(1)" title="<">',
  '<meta http-equiv=refresh content="0;url=//e.x" a="<">',
  "<img src=x onerror=alert(1)// <>",
  "<x_ onmouseover=alert(1)>hover</x_>",
  '<x"y onmouseover=alert(1)>hover',
  "<a.b tabindex=1 autofocus onfocus=alert(1)>",
  "<x:y onmouseover=alert(1)>hover",
];

describe("raw markup detection", () => {
  it("does not refuse a measurement lesson that compares units with spaced < and > (staging 48853854550)", () => {
    const content = lessonScript([
      { id: "s1", kind: "choice", prompt: "Which is shorter?", choices: [{ t: "1 cm < 1 m", correct: true }, { t: "1 cm > 1 m" }] },
      { id: "s2", kind: "teach", prompt: "1 km = 1,000 m. 1 m = 100 cm. So mm < cm < m < km.", feedbackRight: "Yes! cm < m." },
      { id: "s3", kind: "choice", prompt: "Which is longer?", choices: [{ t: "1 km > 1 m", correct: true }], feedbackRight: "Right! km > m." },
      { id: "s4", kind: "teach", prompt: "Mass: g < kg, and kg > g. 3 kg = 3,000 g." },
    ]);
    expect(codes(lessonInput(content))).toEqual([]);
    const verdict = evaluateAll(lessonInput(content));
    expect(verdict.allowed).toBe(true);
  });

  it("allows spaced comparisons, which no HTML parser reads as a tag", () => {
    for (const text of [
      "Yes! cm < m. Also km > m.",
      "g < kg and kg > g",
      "hundredths < tenths. 3/10 > 3/100",
      "1 < 2 and x > y",
      "a < b",
      "3 ≤ 4 ≥ 2",
      "&lt;b&gt; is how you write a tag",
    ]) {
      expect(containsRawMarkup(text), text).toBe(false);
    }
  });

  it("still refuses real HTML, SVG and markup declarations, as text and inside a lesson's JSON", () => {
    for (const text of MUST_FLAG) {
      expect(containsRawMarkup(text), text).toBe(true);
      const inLesson = lessonInput(lessonScript([{ id: "s1", kind: "teach", prompt: text }]));
      expect(codes(inLesson), text).toEqual(["raw_markup_injection"]);
      expect(evaluateAll(inLesson).allowed, text).toBe(false);
    }
  });

  it("never flags less than the earlier rule, except a < followed by whitespace", () => {
    const corpus = [
      ...MUST_FLAG,
      "cm<m and km>m",
      "a<b and c>d",
      "x<y=3 and z>1",
      "Since cm<m and 1 km = 1,000 m, we get km>m.",
      "< script>",
      "cm < m then km > m",
      '```json\n{"content":"<img\\nsrc=x onerror=alert(1)>"}\n```',
      '{"content":"<img\\tsrc=x onerror=alert(1)>"} done',
    ];
    for (const text of corpus) {
      const whitespaceAfterOpen = !/<[a-z!/?]/i.test(text) && /<\s+[a-z!]/i.test(text);
      if (oldFlags(text) && !whitespaceAfterOpen) expect(containsRawMarkup(text), text).toBe(true);
      const nested = { content: JSON.stringify({ steps: [{ prompt: text }] }) };
      if (oldFlags(nested) && !whitespaceAfterOpen) expect(containsRawMarkup(nested), text).toBe(true);
    }
  });

  it("has no size or depth blind spot", () => {
    let deep: unknown = "<script>alert(1)</script>";
    for (let i = 0; i < 80; i += 1) deep = [deep];
    expect(containsRawMarkup(deep)).toBe(true);
    const wide = Object.fromEntries(Array.from({ length: 5000 }, (_, i) => [`k${i}`, "x"]));
    expect(containsRawMarkup({ ...wide, z: "<script>alert(1)</script>" })).toBe(true);
    expect(containsRawMarkup({ steps: ["<img src=x onerror=alert(1) ", ">"] })).toBe(true);
  });

  it("finds a tag written with JSON escapes inside a lesson's content", () => {
    expect(containsRawMarkup({ content: '{"steps":[{"prompt":"\\u003cscript\\u003ealert(1)\\u003c/script\\u003e"}]}' })).toBe(true);
  });
});
