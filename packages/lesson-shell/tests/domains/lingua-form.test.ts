import { expect, it } from "vitest";
import { FORM_MISCONCEPTIONS, LINGUA_TOPIC_MAP, formDisplay, formSatisfies, generateLinguaTeachingSegment, linguaChoiceSatisfies, linguaDisplay, linguaSelect, linguaStateSchema, linguaTeachingSegmentSchema } from "../../src/teaching/domains/lingua.js";

const rows = LINGUA_TOPIC_MAP.filter(r => r.family === "lingua-05");
it("maps nine form objectives with distinct worked, guided and fresh content", () => {
  expect(rows).toHaveLength(9);
  const ids: string[] = [], sentences: string[] = [], tags: string[] = [];
  for (const row of rows) {
    expect(row.binding, row.skillId).toBe("mapped");
    const spec = row.spec!;
    const segment = generateLinguaTeachingSegment(spec.kind, spec, { segmentId: "forms" })!;
    expect(segment, row.skillId).not.toBeNull();
    expect(segment).toEqual(generateLinguaTeachingSegment(spec.kind, spec, { segmentId: "forms" }));
    expect(linguaTeachingSegmentSchema.safeParse(segment).success).toBe(true);
    const phases = [spec.demo, spec.guided, spec.fresh];
    expect(new Set(phases.map(p => p.form!.context)).size).toBe(3);
    for (const phase of phases) {
      ids.push(phase.form!.id); sentences.push(phase.options[1]!.message); tags.push(...Object.values(phase.misconceptions!));
      expect(formSatisfies(phase.form!, phase.options[0]!.formCandidate!)).toBe(false);
      expect(formSatisfies(phase.form!, phase.options[1]!.formCandidate!)).toBe(true);
      for (const option of phase.options) {
        expect(option.message).toBe(option.formCandidate!.sentence);
        expect(option.message).toContain(option.formCandidate!.focus);
        expect(option.message.normalize("NFC")).toBe(option.message);
      }
    }
    const state = segment.model.guided.state;
    expect(state.display.form).toEqual(formDisplay(state.form!));
    expect(state.display.form!.sentence).toBe(""); expect(state.display.form!.focus).toBe("");
    expect(linguaChoiceSatisfies(state)).toBe(false);
    expect(linguaChoiceSatisfies(linguaSelect(state, 99))).toBe(false);
    expect(linguaChoiceSatisfies(linguaSelect(state, 1))).toBe(true);
    expect(generateLinguaTeachingSegment(spec.kind, spec, { segmentId: "avoid", avoid: [spec.demo.form!.cue] })).toBeNull();
    expect(generateLinguaTeachingSegment(spec.kind, spec, { segmentId: "avoid-reason", avoid: [spec.demo.form!.reason] })).toBeNull();
    expect(JSON.stringify(state)).not.toMatch(/"(?:score|mastery|observedSpeech|correct|isCorrect)"/);
    const plain = structuredClone(segment); delete plain.model.bridges;
    for (const bridge of segment.model.bridges!) {
      const bridged = { ...plain, model: { ...plain.model, bridges: [bridge] } };
      expect(bridged.model.beats.map(b => b.state)).toEqual(plain.model.beats.map(b => b.state));
    }
  }
  expect(new Set(ids).size).toBe(27); expect(new Set(sentences).size).toBe(27);
  for (const tag of FORM_MISCONCEPTIONS) expect(tags).toContain(tag);
  console.info("Lingua form coverage: 9/9 mapped");
});

it.each(rows)("pins every cue, conjugation, feature and display field for $skillId", row => {
  const spec = row.spec!;
  const state = generateLinguaTeachingSegment(spec.kind, spec, { segmentId: "pin" })!.model.guided.choices[1]!.state;
  for (const change of [
    (s: typeof state) => { s.form!.cue = ""; },
    (s: typeof state) => { s.form!.context = "Invented context"; },
    (s: typeof state) => { s.form!.required.time = "future"; s.form!.required.meaning = "forged meaning"; },
    (s: typeof state) => { s.options[1]!.formCandidate!.sentence = "invented"; s.options[1]!.message = "invented"; },
    (s: typeof state) => { s.options[1]!.formCandidate!.focus = ""; },
    (s: typeof state) => { s.options[1]!.formCandidate!.features.number = s.options[1]!.formCandidate!.features.number === "singular" ? "plural" : "singular"; },
    (s: typeof state) => { delete s.form; },
  ]) {
    const altered = structuredClone(state); change(altered); altered.display = linguaDisplay(altered);
    expect(linguaStateSchema.safeParse(altered).success).toBe(false);
  }
  const forged = structuredClone(state); forged.display.form!.link = "A label that ignores the engine";
  expect(linguaStateSchema.safeParse(forged).success).toBe(false);
  expect(linguaStateSchema.safeParse({ ...state, form: { ...state.form, score: 1 } }).success).toBe(false);
  const candidate = state.options[1]!.formCandidate!;
  for (const [field, value] of Object.entries({ number: candidate.features.number === "plural" ? "singular" : "plural", person: candidate.features.person === "first" ? "third" : "first", address: candidate.features.address === "none" ? "group" : "none", time: candidate.features.time === "present" ? "imperfect" : "present", meaning: "a different action" })) {
    const changed = { ...candidate, features: { ...candidate.features, [field]: value } };
    expect(formSatisfies(state.form!, changed)).toBe(false);
  }
});

it("retains reviewed conjugation and accent pairs across every phase", () => {
  const pairs = rows.flatMap(r => [r.spec!.demo, r.spec!.guided, r.spec!.fresh].map(p => p.options.map(o => o.formCandidate!.focus)));
  expect(pairs).toEqual([
    ["La amiga es", "Las amigas son"], ["Ustedes tienen", "Tú tienes"], ["Tú lees", "Ustedes leen"],
    ["Tú preparas", "Usted prepara"], ["Ustedes escriben", "Vosotros escribís"], ["Vosotros recibís", "Ustedes reciben"],
    ["Dibujo", "Dibujé"], ["Como", "Comía"], ["Visité", "Voy a visitar"],
    ["Llovió", "Llovía"], ["Llegaba", "Llegué"], ["Encontraré", "Encontré"],
    ["Leía", "Leo"], ["Elijo", "Elegí"], ["Visité", "Visitaré"],
    ["Tomaremos", "Tomamos"], ["Voy a mirar", "Miré"], ["Compramos", "Comprábamos"],
    ["Leí", "Leía"], ["Caminaba", "Camino"], ["Termino", "Terminaré"],
    ["Compré", "Voy a comprar"], ["Cierro", "Cerré"], ["Practicaré", "Practico"],
    ["Cociné", "Voy a cocinar"], ["Exploré", "Exploraremos"], ["Voy a escribir", "Voy a hacer"],
  ]);
});
