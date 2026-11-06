/**
 * K-T2 requests: what a provider is sent, and the proof it is content only.
 */
import { describe, expect, it } from "vitest";
import { extractItemUnit, extractLessonUnit, extractSkillUnit, type ItemSource, type LessonTemplateSource } from "../server/extract.js";
import {
  ContentOnlyViolation,
  MAX_FIELDS_PER_REQUEST,
  assertContentOnlyRequest,
  buildBackTranslatePrompt,
  buildBackTranslateRequest,
  buildDraftPrompt,
  buildDraftRequests,
  parseProviderJson,
  teachesUsMoney,
} from "../server/translate/index.js";
import { NOVA_LESSON, OPTIONS, SKILL, V2_MATH_ITEM } from "./fixtures.js";

const nova = extractLessonUnit(NOVA_LESSON as LessonTemplateSource, OPTIONS);
const translatable = nova.fields.filter((f) => f.role === "translatable").map((f) => f.path);

describe("buildDraftRequests", () => {
  const [request] = buildDraftRequests(nova, "es", translatable);

  it("sends each field's English, never-translate spans and context", () => {
    expect(request.kind).toBe("draft");
    expect(request.unit).toEqual({
      domain: "lessons",
      unitId: "nova.compare.v1",
      subject: "math",
      gradeBand: "3",
      title: "Comparing fractions",
      targetLanguage: null,
      teachesUsMoney: false,
    });
    const hints = request.fields.find((f) => f.path === "lesson.steps[#n2].hints[1]")!;
    expect(hints).toMatchObject({ text: "Solve for x: x + 3 = 7.", stepId: "n2", stepKind: "mcq", stage: "practice", audience: "learner", key: "hints" });
    expect(hints.keep).toEqual(expect.arrayContaining(["x + 3 = 7", "x"]));
    expect(request.fields.find((f) => f.path === "lesson.why")!.keep).toEqual(["Nova"]);
    expect(request.glossary.keep).toEqual(["Nova"]);
  });

  it("adds nearby English of the same step as read-only context when a field is drafted alone", () => {
    const [single] = buildDraftRequests(nova, "fr", ["lesson.steps[#n2].feedbackRight"]);
    expect(single.fields.map((f) => f.path)).toEqual(["lesson.steps[#n2].feedbackRight"]);
    expect(single.context.map((c) => c.path)).toEqual(expect.arrayContaining(["lesson.steps[#n2].prompt", "lesson.steps[#n2].hints[0]"]));
    expect(single.context.every((c) => c.path.startsWith("lesson.steps[#n2]"))).toBe(true);
  });

  it("chunks a large unit to stay inside the gateway caps", () => {
    const big = extractSkillUnit(SKILL, "big", OPTIONS);
    const template = big.fields.find((f) => f.role === "translatable")!;
    const many = { ...big, fields: Array.from({ length: 30 }, (_, i) => ({ ...template, path: `f${i}`, source: `Field number ${i} text.` })) };
    const requests = buildDraftRequests(many, "de", many.fields.map((f) => f.path));
    expect(requests.map((r) => r.fields.length)).toEqual([MAX_FIELDS_PER_REQUEST, 10]);
  });

  it("marks a math unit that teaches US money", () => {
    const money = extractItemUnit({ ...V2_MATH_ITEM, prompt: "A pencil costs 25 cents. How much do 2 cost?" } as ItemSource, "baseline-core", OPTIONS);
    expect(teachesUsMoney(money)).toBe(true);
    expect(teachesUsMoney(nova)).toBe(false);
    expect(buildDraftPrompt(buildDraftRequests(money, "es", ["prompt"])[0])).toMatch(/teaches US money/);
    expect(buildDraftPrompt(request)).toMatch(/the euro/);
  });
});

describe("assertContentOnlyRequest", () => {
  const [request] = buildDraftRequests(nova, "es", translatable);

  it("accepts a request built from the unit", () => {
    expect(() => assertContentOnlyRequest(request, nova)).not.toThrow();
  });

  it("rejects an extra key anywhere, such as a learner id", () => {
    expect(() => assertContentOnlyRequest({ ...request, learnerId: "learner-1" }, nova)).toThrow(/unexpected key\(s\) learnerId/);
    const fields = [{ ...request.fields[0], learnerName: "Sam" }, ...request.fields.slice(1)];
    expect(() => assertContentOnlyRequest({ ...request, fields }, nova)).toThrow(ContentOnlyViolation);
    expect(() => assertContentOnlyRequest({ ...request, unit: { ...request.unit, tenantId: "t1" } }, nova)).toThrow(/unexpected key/);
  });

  it("rejects a string that is not the unit's own content", () => {
    const edited = [{ ...request.fields[0], text: `${request.fields[0].text} Sam is 7 and lives at 1 Main St.` }, ...request.fields.slice(1)];
    expect(() => assertContentOnlyRequest({ ...request, fields: edited }, nova)).toThrow(/is not the unit's content/);
    expect(() => assertContentOnlyRequest({ ...request, context: [{ path: "lesson.title", text: "Sam's progress report" }] }, nova)).toThrow(/context/);
    expect(() => assertContentOnlyRequest({ ...request, unit: { ...request.unit, subject: "reading" } }, nova)).toThrow(/unit.subject/);
    expect(() => assertContentOnlyRequest({ ...request, glossary: { keep: ["Sam"], renderings: [] } }, nova)).toThrow(/glossary.keep/);
    expect(() => assertContentOnlyRequest({ ...request, glossary: { keep: [], renderings: [{ term: "x", text: "y" }] } }, nova)).toThrow(/rendering/);
    const keep = [{ ...request.fields[0], keep: ["Sam"] }, ...request.fields.slice(1)];
    expect(() => assertContentOnlyRequest({ ...request, fields: keep }, nova)).toThrow(/keep/);
  });

  it("lets a back-translation carry only the drafts just produced", () => {
    const drafts = new Map([["lesson.title", "Comparar fracciones"]]);
    const back = buildBackTranslateRequest(nova, "es", drafts);
    expect(() => assertContentOnlyRequest(back, nova, { drafts })).not.toThrow();
    expect(() => assertContentOnlyRequest(back, nova, { drafts: new Map([["lesson.title", "otro"]]) })).toThrow(/not the draft/);
    expect(() => assertContentOnlyRequest({ ...back, fields: [{ path: "lesson.steps[#n2].micSeed", text: "x" }] }, nova, { drafts })).toThrow(/not a translatable field/);
  });
});

describe("prompts", () => {
  const [request] = buildDraftRequests(nova, "de", translatable);
  const prompt = buildDraftPrompt(request);

  it("asks for plain child-appropriate language, the glossary, locale formats and neutral examples", () => {
    expect(prompt).toMatch(/into German \(Deutsch\)/);
    expect(prompt).toMatch(/child-appropriate, plain German at the same reading level/);
    expect(prompt).toMatch(/1\.234,5/);
    expect(prompt).toMatch(/14\.3\.2026/);
    expect(prompt).toMatch(/culturally neutral/);
    expect(prompt).toMatch(/never change the names of real people, places or events/);
    expect(prompt).toMatch(/Return ONLY a JSON object/);
  });

  it("carries nothing but fixed instructions and the request's own content", () => {
    const payload = JSON.parse(prompt.slice(prompt.lastIndexOf("\n") + 1));
    expect(Object.keys(payload)).toEqual(["unit", "keepEverywhere", "context", "fields"]);
    expect(payload.fields).toEqual(request.fields);
    expect(payload.unit).toEqual(request.unit);
  });

  it("asks for a literal back-translation", () => {
    const back = buildBackTranslatePrompt(buildBackTranslateRequest(nova, "ja", new Map([["lesson.title", "分数をくらべよう"]])));
    expect(back).toMatch(/from Japanese \(日本語\) back into plain English, literally/);
  });
});

describe("parseProviderJson", () => {
  it("reads a JSON object, tolerating code fences and prose, keeping only the asked paths", () => {
    expect(parseProviderJson('```json\n{"a": "uno", "b": " dos ", "z": "x"}\n```', ["a", "b"])).toEqual({ a: "uno", b: "dos" });
    expect(parseProviderJson('Here you go: {"a": "uno"} Thanks!', ["a"])).toEqual({ a: "uno" });
  });

  it("returns nothing for an answer that is not JSON, or blank and non-string values", () => {
    expect(parseProviderJson("I cannot help with that.", ["a"])).toEqual({});
    expect(parseProviderJson('{"a": "", "b": 3}', ["a", "b"])).toEqual({});
  });
});
