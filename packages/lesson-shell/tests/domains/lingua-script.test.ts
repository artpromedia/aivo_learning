import { expect, it } from "vitest";
import { SCRIPT_MISCONCEPTIONS, LINGUA_TOPIC_MAP, scriptBoundaries, scriptUnitRange, scriptSampleValid, scriptDictionaryOrder, scriptSatisfies, scriptDisplay, generateLinguaTeachingSegment, linguaDisplay, linguaSelect, linguaChoiceSatisfies, linguaStateSchema, linguaTeachingSegmentSchema } from "../../src/teaching/domains/lingua.js";

const rows = LINGUA_TOPIC_MAP.filter(row => row.family === "lingua-02");
it("maps all 23 script objectives with 69 distinct phases and intact Spanish forms", () => {
  expect(rows).toHaveLength(23);
  const ids: string[] = [], tags: string[] = [];
  for (const row of rows) {
    expect(row.binding, row.skillId).toBe("mapped");
    const spec = row.spec!, phases = [spec.demo, spec.guided, spec.fresh];
    expect(new Set(phases.map(p => p.script!.text)).size, row.skillId).toBe(3);
    const segment = generateLinguaTeachingSegment(spec.kind, spec, { segmentId: "script" })!;
    expect(segment, row.skillId).not.toBeNull();
    expect(segment).toEqual(generateLinguaTeachingSegment(spec.kind, spec, { segmentId: "script" }));
    expect(linguaTeachingSegmentSchema.safeParse(segment).success).toBe(true);
    expect(JSON.stringify(segment).normalize("NFC")).toBe(JSON.stringify(segment));
    for (const phase of phases) {
      const source = phase.script!;
      ids.push(source.id); tags.push(...Object.values(phase.misconceptions!));
      expect(scriptSatisfies(source, phase.options[0]!.scriptChoice!)).toBe(false);
      expect(scriptSatisfies(source, phase.options[1]!.scriptChoice!)).toBe(true);
      for (const option of phase.options) expect(option.message).toBe(option.scriptChoice!.text);
      for (const sample of source.samples) {
        expect(scriptSampleValid(sample), source.id).toBe(true);
        expect(source.text).toContain(sample.word);
        const range = scriptUnitRange(sample.word, sample.unit)!;
        const clusters = [...new Intl.Segmenter("es", { granularity: "grapheme" }).segment(sample.word)];
        expect([0, ...clusters.map(c => c.index + c.segment.length)]).toContain(range[0]);
        expect([0, ...clusters.map(c => c.index + c.segment.length)]).toContain(range[1]);
      }
      const display = scriptDisplay(source);
      expect(display.direction).toBe("ltr"); expect(display.selected).toBe("");
      expect(display.notice).toContain("Handwriting is not assessed");
      for (const sample of display.samples) {
        expect(sample.parts.map(p => p.text).join("")).toBe(sample.word);
        expect(sample.parts.filter(p => p.highlighted).map(p => p.text).join("")).toBe(sample.unit);
        if (sample.syllables.length) expect(sample.syllables.join("")).toBe(sample.word);
      }
      expect(source.dictionary).toEqual(scriptDictionaryOrder(source.dictionary));
    }
    const state = segment.model.guided.state;
    expect(state.display.script).toEqual(scriptDisplay(state.script!));
    expect(linguaChoiceSatisfies(state)).toBe(false);
    expect(linguaChoiceSatisfies(linguaSelect(state, 99))).toBe(false);
    expect(linguaChoiceSatisfies(linguaSelect(state, 1))).toBe(true);
    for (const token of [spec.demo.script!.text, spec.demo.script!.samples[0]!.unit, spec.demo.script!.convention]) expect(generateLinguaTeachingSegment(spec.kind, spec, { segmentId: "collision", avoid: [token] })).toBeNull();
    expect(generateLinguaTeachingSegment(spec.kind, spec, { segmentId: "empty", avoid: ["", " "] })).not.toBeNull();
    expect(generateLinguaTeachingSegment("lingua_lexical_map", spec, { segmentId: "different-kind" })).toBeNull();
    expect(JSON.stringify(state)).not.toMatch(/"(?:score|mastery|observedSpeech|correct|isCorrect)"/);
    for (const bridge of segment.model.bridges!) expect({ ...segment.model, bridges: [bridge] }.beats.map(b => b.state)).toEqual(segment.model.beats.map(b => b.state));
  }
  expect(new Set(ids).size).toBe(69);
  for (const tag of SCRIPT_MISCONCEPTIONS) expect(tags).toContain(tag);
  console.info("Lingua script coverage: 23/23 mapped");
});

it.each(rows)("rejects forged source, highlights, syllables, drafts and every display string for $skillId", row => {
  const segment = generateLinguaTeachingSegment(row.spec!.kind, row.spec!, { segmentId: "pin" })!;
  const state = segment.model.guided.choices[1]!.state;
  for (const change of [
    (s: typeof state) => { s.script!.id = "unknown"; },
    (s: typeof state) => { s.script!.text = ""; },
    (s: typeof state) => { s.script!.text = "invented model"; },
    (s: typeof state) => { s.script!.samples[0]!.word = "invented"; },
    (s: typeof state) => { s.script!.samples[0]!.unit = ""; },
    (s: typeof state) => { s.script!.samples[0]!.unit = "not in word"; },
    (s: typeof state) => { s.script!.samples[0]!.syllables = ["wrong", "division"]; },
    (s: typeof state) => { s.script!.convention = "invented rule"; },
    (s: typeof state) => { s.script!.transcript = "invented transcript"; },
    (s: typeof state) => { s.script!.dictionary = ["ñandú", "nube"]; },
    (s: typeof state) => { s.options[1]!.scriptChoice!.text = "changed draft"; s.options[1]!.message = "changed draft"; },
    (s: typeof state) => { delete s.script; },
  ]) {
    const changed = structuredClone(state); change(changed); changed.display = linguaDisplay(changed);
    expect(linguaStateSchema.safeParse(changed).success).toBe(false);
  }
  function paths(value: unknown, prefix: string[] = []): string[][] {
    return typeof value === "string" || typeof value === "boolean" ? [prefix] : value && typeof value === "object" ? Object.entries(value).flatMap(([key, child]) => paths(child, [...prefix, key])) : [];
  }
  for (const path of paths(state.display.script)) {
    const forged = structuredClone(state);
    let target = forged.display.script as unknown as Record<string, unknown>;
    for (const part of path.slice(0, -1)) target = target[part] as Record<string, unknown>;
    const last = path.at(-1)!;
    target[last] = typeof target[last] === "boolean" ? !target[last] : "forged displayed fact";
    expect(linguaStateSchema.safeParse(forged).success, path.join(".")).toBe(false);
  }
  expect(linguaStateSchema.safeParse({ ...state, script: { ...state.script, score: 1 } }).success).toBe(false);
  const nonNfc = structuredClone(segment); nonNfc.model.beats[0]!.caption = "e\u0301";
  expect(linguaTeachingSegmentSchema.safeParse(nonNfc).success).toBe(false);
});

it("uses Intl.Segmenter boundaries, rejects decomposed marks and never splits Spanish digraphs", () => {
  for (const [word, unit] of [["año", "ñ"], ["papá", "á"], ["pingüino", "ü"], ["cigüeña", "güe"], ["chico", "ch"], ["llave", "ll"], ["carro", "rr"], ["CHICO", "CH"], ["calle", "ll"], ["queso", "qu"]]) expect(scriptUnitRange(word!, unit!)).not.toBeNull();
  for (const [word, unit] of [["churro", "c"], ["chico", "h"], ["llave", "l"], ["carro", "r"], ["año", "n"], ["año", "\u0303"], ["papá", "\u0301"], ["pingüino", "\u0308"], ["papá", "a\u0301"], ["an\u0303o", "n\u0303"], ["", ""], ["año", ""]]) expect(scriptUnitRange(word!, unit!)).toBeNull();
  expect(scriptUnitRange("chico", "c")).toEqual([3, 4]);
  expect(scriptBoundaries("chico")).not.toContain(1);
  expect(scriptSampleValid({ word: "carro", unit: "rr", syllables: ["car", "ro"] })).toBe(false);
  expect(scriptSampleValid({ word: "calle", unit: "ll", syllables: ["cal", "le"] })).toBe(false);
  expect(scriptSampleValid({ word: "chico", unit: "ch", syllables: ["c", "hico"] })).toBe(false);
  const source = rows[0]!.spec!.demo.script!;
  expect(scriptSatisfies(source, { text: "" })).toBe(false);
  expect(scriptSatisfies({ ...source, samples: [] }, { text: source.text })).toBe(false);
  expect(scriptSatisfies({ ...source, text: "" }, { text: "" })).toBe(false);
  expect(scriptDisplay({ ...source, samples: [{ word: "chico", unit: "h", syllables: [] }] }).samples[0]!.parts).toEqual([{ text: "chico", highlighted: false }]);
});

it("pins modern alphabetical order rather than historical separate-letter digraph sorting", () => {
  expect(scriptDictionaryOrder(["ola", "ñandú", "nube", "nido"])).toEqual(["nido", "nube", "ñandú", "ola"]);
  expect(scriptDictionaryOrder(["coco", "cielo", "chico", "casa"])).toEqual(["casa", "chico", "cielo", "coco"]);
  expect(scriptDictionaryOrder(["lobo", "llama", "lima", "lago"])).toEqual(["lago", "lima", "llama", "lobo"]);
});

it("retains provided transcripts and explicitly informal shorthand without requiring audio or motor input", () => {
  for (const suffix of ["transcribe-spoken-passages", "realtime-note-taking", "interpret-digital-shorthand"]) {
    const spec = rows.find(r => r.skillId.endsWith(suffix))!.spec!;
    for (const phase of [spec.demo, spec.guided, spec.fresh]) {
      expect(phase.script!.transcript).toBeTruthy();
      expect(phase.lines[0]!.text).toBe(phase.script!.transcript);
      expect(JSON.stringify(phase)).not.toMatch(/"(?:audio|video|recording|microphone|motorScore|speedScore)"/);
      if (suffix === "interpret-digital-shorthand") expect(phase.script!.transcript).toContain("informal");
    }
  }
  const text = JSON.stringify(rows.map(r => r.spec));
  for (const form of ["ñ", "á", "é", "í", "ó", "ú", "ü", "ch", "ll", "rr", "¿", "¡", "«", "»", "—", "´ then a", "long-press", "2010", "1994", "handwriting"]) expect(text).toContain(form);
});
