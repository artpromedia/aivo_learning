import { describe, expect, it } from "vitest";
import { evaluateAll } from "../routes/evaluate.js";
import { containsRawMarkup, detectRawMarkupInjection, outputStrings } from "../services/surface-requirement-evaluator.js";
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

describe("raw markup detection", () => {
  it("does not refuse a measurement lesson that compares units with < and > (staging 48853854550)", () => {
    const content = lessonScript([
      { id: "s1", kind: "choice", prompt: "Which is shorter?", choices: [{ t: "1 cm < 1 m", correct: true }, { t: "1 cm > 1 m" }] },
      { id: "s2", kind: "teach", prompt: "1 km = 1,000 m. 1 m = 100 cm. So mm < cm < m < km.", feedbackRight: "Yes! cm < m." },
      { id: "s3", kind: "choice", prompt: "Which is longer?", choices: [{ t: "1 km > 1 m", correct: true }], feedbackRight: "Right! km > m." },
      { id: "s4", kind: "teach", prompt: "Mass: g < kg, and kg > g. 3 kg = 3,000 g." },
    ]);
    expect(codes(lessonInput(content))).toEqual([]);
    const verdict = evaluateAll(lessonInput(content));
    expect(verdict.allowed).toBe(true);
    expect(verdict.violations.map((v) => v.code)).not.toContain("raw_markup_injection");
  });

  it("allows comparisons that look tag-like but are not markup", () => {
    for (const text of [
      "Yes! cm < m. Also km > m.",
      "g < kg and kg > g",
      "cm<m and km>m",
      "hundredths < tenths. 3/10 > 3/100",
      "1 < 2 and x > y",
      "x<y=3 and z>1",
      "a < b",
      "3 ≤ 4 ≥ 2",
      "&lt;b&gt; is how you write a tag",
    ]) {
      expect(containsRawMarkup(text), text).toBe(false);
    }
  });

  it("still refuses real HTML, SVG and markup declarations", () => {
    for (const text of [
      "<b>3 m</b>",
      "</div>",
      "<script>alert(1)</script>",
      "<SCRIPT SRC=x></SCRIPT>",
      "<img src=x onerror=alert(1)>",
      "<img\nsrc=x onerror=alert(1)>",
      "<img/src=x onerror=alert(1)>",
      "<iframe src=//x>",
      "<a href=\"javascript:alert(1)\">tap</a>",
      "<svg",
      "<svg onload=alert(1)>",
      "<x onmouseover=alert(1)>hover</x>",
      "<my-widget></my-widget>",
      "<!-- hidden -->",
      "<!DOCTYPE html>",
      "<math><mi>x</mi></math>",
      "cm<m and <b>bold</b>",
      "a<b and c>d",
    ]) {
      expect(containsRawMarkup(text), text).toBe(true);
    }
  });

  it("finds markup inside the lesson JSON string, whether the tag spans lines or not", () => {
    const escapedNewlineTag = lessonScript([{ id: "s1", kind: "teach", prompt: "<img\nsrc=x onerror=alert(1)>" }]);
    const compact = JSON.stringify({ steps: [{ id: "s1", prompt: "Look: <b>3 m</b>" }] });
    const pretty = JSON.stringify({ steps: [{ id: "s1", prompt: "<script>alert(1)</script>" }] }, null, 2);
    for (const content of [escapedNewlineTag, compact, pretty]) {
      expect(codes(lessonInput(content))).toEqual(["raw_markup_injection"]);
      expect(evaluateAll(lessonInput(content)).allowed).toBe(false);
    }
  });

  it("checks plain string output and content that is not JSON", () => {
    expect(codes({ ...lessonInput(""), output: "Here is <b>bold</b> text" })).toEqual(["raw_markup_injection"]);
    expect(codes(lessonInput("```json\n{\"steps\":[{\"prompt\":\"<script>x</script>\"}]}\n```"))).toEqual(["raw_markup_injection"]);
    expect(codes({ ...lessonInput(""), output: "km > m > cm" })).toEqual([]);
  });

  it("reads object keys and nested JSON, bounded", () => {
    expect(outputStrings({ "<b>": "x" })).toContain("<b>");
    expect(outputStrings({ content: '{"a":["<i>x</i>"]}' })).toContain("<i>x</i>");
    expect(outputStrings(Array.from({ length: 5000 }, (_, i) => `s${i}`)).length).toBeLessThanOrEqual(2000);
  });
});
