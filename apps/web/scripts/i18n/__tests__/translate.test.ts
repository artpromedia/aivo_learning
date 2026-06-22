import { describe, it, expect } from "vitest";
import { buildSystemPrompt, buildUserPayload, parseModelJson } from "../translate";

describe("translate — prompt building", () => {
  it("names the target language and lists do-not-translate terms", () => {
    const sys = buildSystemPrompt("ja");
    expect(sys).toContain("Japanese");
    expect(sys).toContain("日本語");
    expect(sys).toContain("AIVO Learning");
    expect(sys).toContain("IEP");
  });

  it("serializes the entries as a keyed JSON payload", () => {
    const payload = buildUserPayload([
      { key: "learner.stage.takeBreak", source: "Take a break" },
      { key: "common.actions.save", source: "Save" },
    ]);
    expect(payload).toContain('"learner.stage.takeBreak": "Take a break"');
    expect(payload).toContain('"common.actions.save": "Save"');
  });
});

describe("translate — response parsing", () => {
  it("parses a plain JSON object", () => {
    expect(parseModelJson('{"a":"x","b":"y"}')).toEqual({ a: "x", b: "y" });
  });

  it("strips code fences", () => {
    expect(parseModelJson('```json\n{"a":"x"}\n```')).toEqual({ a: "x" });
  });

  it("recovers an object embedded in prose", () => {
    expect(parseModelJson('Here you go:\n{"a":"x"}\nHope that helps!')).toEqual({ a: "x" });
  });

  it("drops non-string values", () => {
    expect(parseModelJson('{"a":"x","n":3,"o":{}}')).toEqual({ a: "x" });
  });

  it("throws when there is no JSON object", () => {
    expect(() => parseModelJson("sorry, no idea")).toThrow();
  });
});
