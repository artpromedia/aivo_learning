import { expect, it } from "vitest";
import { LINGUA_TOPIC_MAP, LINGUA_SPECS, READING_MISCONCEPTIONS, linguaSelect, linguaDisplay, linguaChoiceSatisfies, linguaEvidenceSupported, linguaStateSchema, generateLinguaTeachingSegment } from "../../src/teaching/domains/lingua.js";

it("maps 23/23 reading skills with distinct reviewed texts and answers", () => {
  const rows = LINGUA_TOPIC_MAP.filter(r => r.family === "lingua-07");
  expect(rows).toHaveLength(23);
  const titles: string[] = [];
  for (const row of rows) {
    expect(row.binding).toBe("mapped");
    const phases = [row.spec!.demo, row.spec!.guided, row.spec!.fresh];
    expect(new Set(phases.map(p => p.reading!.original)).size, row.skillId).toBe(3);
    expect(new Set(phases.map(p => p.goal.value)).size, row.skillId).toBe(3);
    for (const phase of phases) titles.push(phase.reading!.title);
    const segment = generateLinguaTeachingSegment(row.spec!.kind, row.spec!, { segmentId: "reader" })!;
    expect(segment, row.skillId).not.toBeNull();
    for (const state of [segment.model.beats[0]!.state, segment.model.guided.state, segment.model.misconception.fresh.state]) {
      expect(state.reading!.original).toBe(state.lines.map(l => l.text).join("\n"));
      expect(state.display.reading!.selectedEvidence).toEqual([]);
      expect(linguaChoiceSatisfies(state)).toBe(false);
      expect(linguaChoiceSatisfies(linguaSelect(state, 1))).toBe(true);
      expect(linguaChoiceSatisfies(linguaSelect(state, 0))).toBe(false);
      expect(JSON.stringify(state)).not.toMatch(/"(?:correct|score|mastery|supported|isCorrect)"/);
    }
  }
  expect(new Set(titles).size).toBe(69);
  console.info("Lingua reading coverage: 23/23 mapped");
});

it("checks a claim type and the entire evidence set, not a matching word", () => {
  const spec = LINGUA_SPECS["aivo.world-languages.9.interpret-infographics"]!;
  const state = generateLinguaTeachingSegment(spec.kind, spec, { segmentId: "chart" })!.model.guided.choices[1]!.state;
  expect(linguaEvidenceSupported(state)).toBe(true);
  for (const change of [
    (s: typeof state) => { s.options[1]!.claim!.spans = [1]; },
    (s: typeof state) => { s.options[1]!.claim!.spans = [0,1,1]; },
    (s: typeof state) => { s.options[1]!.claim!.kind = "stated"; },
    (s: typeof state) => { s.options[1]!.claim!.kind = "gloss"; },
  ]) {
    const altered = structuredClone(state); change(altered);
    expect(linguaEvidenceSupported(altered)).toBe(false);
    altered.display = linguaDisplay(altered);
    expect(linguaStateSchema.safeParse(altered).success).toBe(false);
  }
});

it("pins the original and rejects forged glosses, anchors, spans and engine labels", () => {
  const spec = LINGUA_SPECS["actfl.im.interp.11"]!;
  const state = generateLinguaTeachingSegment(spec.kind, spec, { segmentId: "pin" })!.model.beats[0]!.state;
  for (const change of [
    (s: typeof state) => { s.reading!.original = ""; },
    (s: typeof state) => { s.reading!.original = "A replacement English summary."; },
    (s: typeof state) => { s.reading!.spans[0]!.text = "Otro texto."; s.reading!.original = s.reading!.spans.map(p => p.text).join("\n"); },
    (s: typeof state) => { s.reading!.glosses[0]!.gloss = "genuine"; },
    (s: typeof state) => { s.reading!.anchors[0]!.value = "invented"; },
    (s: typeof state) => { s.display.reading!.support = "forged"; },
    (s: typeof state) => { s.options[0]!.claim!.spans = [99]; },
    (s: typeof state) => { delete s.reading; },
  ]) { const altered = structuredClone(state); change(altered); expect(linguaStateSchema.safeParse(altered).success).toBe(false); }
  expect(linguaStateSchema.safeParse({ ...state, reading: { ...state.reading, score: 1 } }).success).toBe(false);
});

it("authors every reading misconception, including glosses, cognates and reader opinion", () => {
  const tags = Object.values(LINGUA_SPECS).filter(s => s.kind === "lingua_text_reader").flatMap(s => [s.demo,s.guided,s.fresh].flatMap(p => Object.values(p.misconceptions!)));
  for (const tag of READING_MISCONCEPTIONS) expect(tags).toContain(tag);
});
