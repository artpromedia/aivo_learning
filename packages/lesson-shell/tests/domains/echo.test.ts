import { describe, expect, it } from "vitest";
import { getTeachingDomain } from "../../src/teaching/domains/index.js";
import { aacBoardModelSchema, ECHO_MODEL_KINDS, aacMessage, aacFunction, echoChoiceSatisfies, echoClaimHolds, generateEchoTeachingSegment, ECHO_TOPIC_MAP, resolveEchoTopic } from "../../src/teaching/domains/echo.js";
import { isRenderableTeachingSegment, teachingSegmentSchema } from "../../src/teaching-segment.js";
import { getTemplateById } from "../../src/index.js";

const row = ECHO_TOPIC_MAP.find(r => r.skillId === "aivo.speech.k.two-symbol-messages")!;
const generate = () => {
  const segment = generateEchoTeachingSegment("aac_board", row.spec!, { segmentId: "echo-test" })!;
  if (segment.model.kind !== "aac_board") throw new Error("Expected AAC model");
  return { ...segment, model: segment.model };
};

describe("echo teaching domain", () => {
  it("is registered", () => {
    expect(getTeachingDomain("echo")?.tutor).toBe("echo");
    expect(getTeachingDomain("echo")?.modelSchemas).toHaveLength(10);
    expect(ECHO_MODEL_KINDS).toHaveLength(10);
  });
  it("generates deterministic schema-valid, renderable unscored teaching", () => {
    const segment = generate();
    expect(segment).toEqual(generate());
    expect(teachingSegmentSchema.safeParse(segment).success).toBe(true);
    expect(isRenderableTeachingSegment(segment, ECHO_MODEL_KINDS)).toBe(true);
    expect(JSON.stringify(segment)).not.toMatch(/"(?:score|mastery|accuracy)"/);
    const m = segment.model;
    expect(aacMessage(m.beats[1]!.state)).toBe("want ball");
    expect(aacFunction(m.beats[1]!.state)).toBe("request");
    expect(echoChoiceSatisfies(m.kind, m.guided.state, m.guided.choices[m.guided.correct]!)).toBe(true);
    expect(echoClaimHolds(m.kind, m.misconception.state)).toBe(false);
    expect(m.guided.choices[m.guided.correct]!.label).not.toBe(m.misconception.fresh.choices[m.misconception.fresh.correct]!.label);
  });
  it.each(["index", "claim", "distractor", "marker", "unknown", "speech-only", "fresh", "why", "board"])("rejects %s tampering", mutation => {
    const model = structuredClone(generate().model);
    if (mutation === "index") model.guided.correct = 0;
    if (mutation === "claim") model.misconception.claimHolds = true;
    if (mutation === "distractor") delete model.guided.choices[0]!.misconception;
    if (mutation === "marker") model.guided.choices[1]!.label = "✓ correct";
    if (mutation === "unknown") Object.assign(model, { score: 100 });
    if (mutation === "speech-only") model.practice!.modes = ["spoken"];
    if (mutation === "fresh") model.misconception.fresh = model.guided;
    if (mutation === "why") model.beats.forEach(b => delete b.why);
    if (mutation === "board") model.beats[0]!.state.selected = ["missing"];
    expect(aacBoardModelSchema.safeParse(model).success).toBe(false);
  });
  it("fails closed for mismatched kinds and avoided demo tokens", () => {
    expect(generateEchoTeachingSegment("sound_contrast", row.spec!, { segmentId: "pending" })).toBeNull();
    expect(generateEchoTeachingSegment("aac_board", row.spec!, { segmentId: "avoid", avoid: ["BALL"] })).toBeNull();
    expect(resolveEchoTopic([])).toBeNull();
    expect(resolveEchoTopic(["invented"])).toBeNull();
    expect(resolveEchoTopic(row.universeRefs)?.skillId).toBe(row.skillId);
  });
  it("attaches only to the first eligible Echo teaching step", () => {
    const lesson = structuredClone(getTemplateById("nova.comparing-fractions.v1")!.lesson);
    const first = lesson.steps.find(s => s.kind === "teach" && s.stage === "learn")!;
    delete first.teaching;
    const attach = getTeachingDomain("echo")!.attach!;
    expect(attach(lesson, { tutorSlug: "nova", templateId: "test", skillCode: row.skillId })).toBe(lesson);
    expect(attach(lesson, { tutorSlug: "echo", templateId: "test", skillCode: "missing" })).toBe(lesson);
    const attached = attach(lesson, { tutorSlug: "echo", templateId: "test", skillCode: row.skillId })!;
    expect(attached.steps.find(s => s.id === first.id)!.teaching?.model.kind).toBe("aac_board");
    expect(lesson.steps.find(s => s.id === first.id)!.teaching).toBeUndefined();
  });
});
