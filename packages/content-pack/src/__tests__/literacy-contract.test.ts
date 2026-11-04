import { describe, expect, it } from "vitest";
import {
  evaluateAssignmentsByKey,
  evaluateSceneAnswer,
  type SceneSpecInput,
} from "../index.js";
import { projectSceneForClient, sceneKeyPaths } from "../scene-client.js";
import { LITERACY_GALLERY_FIXTURES } from "../pattern-gallery-fixtures.js";
import { LITERACY_SCENES } from "../scenes/index.js";
import { sceneSpecSchema, type SceneBandActivity } from "../scene-spec.js";

function scene(answer: SceneSpecInput["answer"], bandActivity?: SceneBandActivity) {
  return sceneSpecSchema.parse({
    sceneId: "literacy-contract",
    tutor: "sage",
    band: "k5",
    theme: "paper",
    skill: "ccss-writing.K.W.1",
    primitive: "order",
    prompt: "Try it.",
    bandActivity: bandActivity ?? { kind: "compose", mode: "sentence" },
    answer,
    scaffolds: [],
  });
}

describe("literacy scene answers", () => {
  it("accepts any exact authored sequence and rejects missing, extra, or reordered ids", () => {
    const target = scene({
      kind: "sequence",
      accept: [
        ["who", "did", "what"],
        ["who", "what", "did"],
      ],
    });

    expect(evaluateSceneAnswer(target, { sequence: ["who", "did", "what"] })).toBe("correct");
    expect(evaluateSceneAnswer(target, { sequence: ["who", "what", "did"] })).toBe("correct");
    expect(evaluateSceneAnswer(target, { sequence: ["who", "did"] })).toBe("incorrect");
    expect(evaluateSceneAnswer(target, { sequence: ["who", "did", "what", "extra"] })).toBe("incorrect");
    expect(evaluateSceneAnswer(target, { sequence: ["did", "who", "what"] })).toBe("incorrect");
    expect(evaluateSceneAnswer(target, {})).toBe("incorrect");
    expect(() => scene({ kind: "sequence", accept: [] })).toThrow();
    expect(() => scene({ kind: "sequence", accept: [[]] })).toThrow();
  });

  it("accepts authored values, rejects missing or extra keys unless allowed, and exposes per-key evidence", () => {
    const answer = {
      kind: "assignments" as const,
      accept: { opening: ["beginning", "start"], detail: ["fact"] },
    };
    const target = scene(answer);

    expect(evaluateSceneAnswer(target, { assignments: { opening: "start", detail: "fact" } })).toBe("correct");
    expect(evaluateSceneAnswer(target, { assignments: { opening: "beginning", detail: "fact" } })).toBe("correct");
    expect(evaluateSceneAnswer(target, { assignments: { opening: "start" } })).toBe("incorrect");
    expect(evaluateSceneAnswer(target, { assignments: { opening: "start", detail: "fact", extra: "note" } })).toBe("incorrect");
    expect(evaluateSceneAnswer(target, { assignments: { opening: "middle", detail: "fact" } })).toBe("incorrect");
    expect(evaluateSceneAnswer(target, {})).toBe("incorrect");
    expect(evaluateAssignmentsByKey(answer.accept, { opening: "start", detail: "wrong", extra: "x" })).toEqual({
      opening: true,
      detail: false,
    });
    expect(
      evaluateSceneAnswer(scene({ ...answer, allowExtra: true }), {
        assignments: { opening: "start", detail: "fact", note: "extra" },
      }),
    ).toBe("correct");
    expect(() => scene({ kind: "assignments", accept: {} })).toThrow();
    expect(() => scene({ kind: "assignments", accept: { opening: [] } })).toThrow();
  });

  it("does not treat inherited assignment keys as accepted or present", () => {
    const target = scene({
      kind: "assignments",
      accept: { opening: ["start"] },
    });
    const inherited = Object.create({ opening: "start" }) as Record<string, string>;
    expect(evaluateSceneAnswer(target, { assignments: inherited })).toBe("incorrect");

    const withConstructor = Object.fromEntries([
      ["opening", "start"],
      ["constructor", "extra"],
    ]);
    const withProto = Object.fromEntries([
      ["opening", "start"],
      ["__proto__", "extra"],
    ]);
    expect(evaluateSceneAnswer(target, { assignments: withConstructor })).toBe("incorrect");
    expect(evaluateSceneAnswer(target, { assignments: withProto })).toBe("incorrect");
  });

  it("projects assignment and sequence answers by kind without leaking accepted keys", () => {
    for (const answer of [
      { kind: "sequence" as const, accept: [["a", "b"]] },
      { kind: "assignments" as const, accept: { a: ["b"] }, allowExtra: true },
    ]) {
      const projected = projectSceneForClient(scene(answer, {
        kind: "compose",
        mode: "sentence",
        tokens: [{ id: "a", text: "A" }],
      }));
      expect(projected.answer).toEqual({ kind: answer.kind });
      expect(sceneKeyPaths(projected)).toEqual([]);
      expect(JSON.stringify(projected)).not.toContain('"accept"');
    }
  });
});

describe("reading and listening scene exemplars", () => {
  it("maps the H2 patterns across bands, preserves target-language metadata, and grades raw snapshots", () => {
    const h2 = LITERACY_SCENES.filter((item) => ["soundbox", "reader", "annotate", "listen"].includes(item.bandActivity?.kind ?? ""));
    expect(new Set(h2.map((item) => item.bandActivity?.kind))).toEqual(new Set(["soundbox", "reader", "annotate", "listen"]));
    expect(h2.every((item) => sceneSpecSchema.safeParse(item).success)).toBe(true);
    expect(LITERACY_SCENES.find((item) => item.sceneId === "literacy-reader-decodable-es-68")?.bandActivity).toMatchObject({ kind: "reader", mode: "decodable", lang: "es-ES" });
    expect(LITERACY_SCENES.find((item) => item.sceneId === "literacy-listen-match-es-912")?.bandActivity).toMatchObject({ kind: "listen", mode: "match", lang: "es-ES" });
    expect(LITERACY_SCENES.find((item) => item.sceneId === "literacy-reader-culture-912")?.bandActivity).toMatchObject({ kind: "reader", mode: "culture" });

    for (const target of h2) {
      const answer = target.answer;
      let response = {};
      if (answer.kind === "choice") response = { value: answer.correct };
      if (answer.kind === "sequence") response = { sequence: answer.accept[0] };
      if (answer.kind === "assignments") response = { assignments: Object.fromEntries(Object.entries(answer.accept).map(([key, values]) => [key, values[0]])) };
      expect(evaluateSceneAnswer(target, response)).not.toBe("incorrect");
    }
  });
});

describe("literacy band activity schemas", () => {
  const samples: SceneBandActivity[] = [
    { kind: "compose", mode: "sentence", tokens: [{ id: "a", text: "A" }] },
    { kind: "organizer", template: "story-map", layout: "columns", slots: [{ id: "where", label: "Where?" }], cards: [{ id: "park", text: "At the park." }] },
    { kind: "trace", glyph: "A", script: "latin", direction: "ltr", strokes: [{ id: "one", label: "First", path: [[5, 90], [50, 10]] }] },
    { kind: "soundbox", mode: "segment", boxes: 2, tiles: [{ id: "c", text: "c" }] },
    { kind: "reader", mode: "print", lines: [[{ id: "one", text: "Read" }]] },
    { kind: "annotate", mode: "main-idea", passages: [{ id: "p", sentences: [{ id: "s", text: "A sentence." }] }], tags: [{ id: "main", label: "Main idea" }] },
    { kind: "listen", mode: "pick", say: "sun", options: [{ id: "sun", label: "sun" }] },
    { kind: "rehearse", mode: "mirror", checklist: [{ id: "clear", label: "I said it clearly." }] },
    { kind: "converse", mode: "turns", partner: { name: "Mina" }, turns: [{ id: "hello", line: "Hello!", options: [{ id: "hi", text: "Hi!" }] }] },
  ];

  it.each(samples)("%s schema accepts its strict payload and rejects unknown keys", (sample) => {
    expect(scene({ kind: "none" }, sample).bandActivity).toEqual(sample);
    expect(() =>
      scene({ kind: "none" }, { ...sample, unexpected: true } as unknown as SceneBandActivity),
    ).toThrow();
  });
});

describe("writing exemplars", () => {
  it("registers valid compose, organizer, and trace scenes across all content bands", () => {
    for (const kind of ["compose", "organizer", "trace"] as const) {
      const bands = new Set(LITERACY_SCENES.filter((scene) => scene.bandActivity?.kind === kind).map((scene) => scene.band));
      expect([...bands], kind).toEqual(expect.arrayContaining(["k5", "6-8", "9-12"]));
    }
    expect(LITERACY_SCENES.some((scene) => scene.bandActivity?.kind === "trace" && scene.bandActivity.script === "cjk")).toBe(true);
    expect(LITERACY_SCENES.some((scene) => scene.bandActivity?.kind === "trace" && scene.bandActivity.script === "arabic" && scene.bandActivity.direction === "rtl")).toBe(true);
    for (const fixture of LITERACY_GALLERY_FIXTURES) {
      expect(LITERACY_SCENES.some((scene) => scene.sceneId === fixture.sceneId), fixture.cardId).toBe(true);
    }
  });
});
