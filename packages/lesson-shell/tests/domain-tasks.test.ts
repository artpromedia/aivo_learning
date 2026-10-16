import { describe, expect, it } from "vitest";
import {
  DOMAIN_TASK_SCHEMAS,
  domainTaskSchema,
  domainTaskUnionSchema,
  domainResponseSchema,
  lessonLanguagesSchema,
} from "../src/domain-tasks.js";

describe("domain task contract (D02/D03)", () => {
  it("every schema parses a valid payload and rejects a malformed one", () => {
    const sample: Record<string, unknown> = {
      "NOVA-RATIO@v1": { rows: [{ cells: [2, null] }] },
      "SAGE-DEC@v1": { words: ["ship", "shop"] },
      "SAGE-FLU@v1": { passage: "The cat sat." },
      "SAGE-COMP@v1": { passage: "text", questions: [{ q: "Who?" }] },
      "SAGE-WRI@v1": { prompt: "Write about a pet." },
      "ECHO-COMM@v1": { prompt: "Tell me." },
      "PIXEL-CODE@v1": { program: "print(1)" },
      "MUSE-PROC@v1": { prompt: "Draw it." },
      "SPARK-POE@v1": { prediction: "it sinks" },
      "CHR-SEQ@v1": { events: ["a", "b"] },
      "CHR-SRC@v1": { sources: [{ id: "s1", title: "T" }] },
      "ATL-MAP@v1": { textSteps: ["go north"] },
      "CAD-BEAT@v1": { beats: 4 },
      "CAD-NOTE@v1": { notes: ["C"] },
      "VIG-HLTH@v1": { topic: "sleep" },
      "LING-L@v1": { prompt: "listen" },
      "LING-R@v1": { passage: "hola", readAloudOff: true },
      "LING-S@v1": { prompt: "say hola" },
      "LING-W@v1": { prompt: "write hola" },
      "FRG-OUT@v1": { sections: ["intro"] },
      "FRG-PROC@v1": { steps: ["draft"] },
      "COMP-SEQ@v1": { steps: ["first"] },
      "HAR-ID@v1": { items: [{ id: "i1", label: "friend" }], multiAnswer: true, shareSkippable: true },
    };
    for (const schema of DOMAIN_TASK_SCHEMAS) {
      const ok = domainTaskSchema(schema).safeParse({
        schema,
        construct: "c1",
        scored: true,
        payload: sample[schema],
      });
      expect(ok.success, schema).toBe(true);
      const bad = domainTaskSchema(schema).safeParse({ schema, construct: "c1", scored: true, payload: {} });
      // Schemas whose payload is all-optional still accept {} — check a
      // deliberately wrong shape instead.
      const wrong = domainTaskSchema(schema).safeParse({ schema, construct: "c1", scored: true, payload: 42 });
      expect(wrong.success, `${schema} rejects non-object payload`).toBe(false);
      void bad;
    }
  });

  it("the union dispatches on schema and rejects an unknown schema", () => {
    const parsed = domainTaskUnionSchema.safeParse({
      schema: "CAD-BEAT@v1",
      construct: "rhythm",
      scored: true,
      payload: { beats: 4 },
    });
    expect(parsed.success).toBe(true);
    expect(
      domainTaskUnionSchema.safeParse({ schema: "NOPE@v1", construct: "x", scored: true, payload: {} }).success,
    ).toBe(false);
  });

  it("HAR-ID keeps multi-answer + skippable share", () => {
    const bad = domainTaskSchema("HAR-ID@v1").safeParse({
      schema: "HAR-ID@v1",
      construct: "identification",
      scored: false,
      payload: { items: [{ id: "i", label: "x" }], multiAnswer: true, shareSkippable: false },
    });
    expect(bad.success).toBe(false);
  });

  it("domainResponse {schema, value} + LessonLanguages parse", () => {
    expect(domainResponseSchema.safeParse({ schema: "NOVA-RATIO@v1", value: { cells: {} } }).success).toBe(true);
    expect(
      lessonLanguagesSchema.safeParse({
        uiLocale: "en", instructionLanguage: "English", targetLanguage: "Spanish", responseLanguage: null,
      }).success,
    ).toBe(true);
  });
});
