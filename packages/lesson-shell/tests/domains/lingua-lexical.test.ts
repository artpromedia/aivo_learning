import { expect, it } from "vitest";
import { getTeachingDomain } from "../../src/teaching/domains/index.js";
import { getTemplateById } from "../../src/templates/index.js";
import type { Lesson } from "../../src/types.js";
import { LEXICAL_MISCONCEPTIONS, LINGUA_TOPIC_MAP, lexicalDisplay, lexicalLabel, lexicalSatisfies, generateLinguaTeachingSegment, linguaChoiceSatisfies, linguaDisplay, linguaSelect, linguaStateSchema, linguaTeachingSegmentSchema } from "../../src/teaching/domains/lingua.js";

const rows = LINGUA_TOPIC_MAP.filter(r => r.family === "lingua-04");
it("maps all sixteen lexical rows with 48 distinct authored phases and named misconceptions", () => {
  expect(rows).toHaveLength(16);
  const ids: string[] = [], tags: string[] = [], kinds: string[] = [];
  for (const row of rows) {
    expect(row.binding, row.skillId).toBe("mapped");
    const spec = row.spec!, phases = [spec.demo, spec.guided, spec.fresh];
    expect(new Set(phases.map(p => p.lexical!.word)).size, row.skillId).toBe(3);
    expect(new Set(phases.map(p => p.lexical!.context)).size, row.skillId).toBe(3);
    expect(new Set(phases.map(p => p.options[1]!.message)).size, row.skillId).toBe(3);
    for (const phase of phases) {
      const source = phase.lexical!;
      ids.push(source.id); tags.push(...Object.values(phase.misconceptions!)); kinds.push(source.evidence[0]!.kind);
      expect(JSON.stringify(source).normalize("NFC")).toBe(JSON.stringify(source));
      expect(phase.lines[0]!.text).toBe(source.context);
      expect(source.referents.every(r => !!r.glyph && !!r.description && !!r.meaning)).toBe(true);
      for (const option of phase.options) expect(option.message).toBe(lexicalLabel(source, option.lexicalChoice!));
      expect(lexicalSatisfies(source, phase.options[0]!.lexicalChoice!)).toBe(false);
      expect(lexicalSatisfies(source, phase.options[1]!.lexicalChoice!)).toBe(true);
      if (phase.misconceptions![0] === "false_cognate") expect(source.evidence[1]!.cognateStatus).toBe("false_friend");
      else if (source.evidence[0]!.kind === "cognate") expect(source.evidence[0]!.cognateStatus).toBe("true_cognate");
      for (const evidence of source.evidence.filter(e => e.relation === "supports" && ["context", "category"].includes(e.kind))) expect(source.context).toContain(evidence.span);
      for (const reference of source.requiredEvidence) expect(source.evidence[reference]!.referent).toBe(source.target);
    }
    const segment = generateLinguaTeachingSegment(spec.kind, spec, { segmentId: "lexical" })!;
    expect(segment, row.skillId).not.toBeNull();
    expect(segment).toEqual(generateLinguaTeachingSegment(spec.kind, spec, { segmentId: "lexical" }));
    expect(linguaTeachingSegmentSchema.safeParse(segment).success).toBe(true);
    const state = segment.model.guided.state;
    expect(state.display.lexical).toEqual(lexicalDisplay(state.lexical!));
    expect(state.display.lexical!.selected).toBeNull();
    expect(linguaChoiceSatisfies(state)).toBe(false);
    expect(linguaChoiceSatisfies(linguaSelect(state, 99))).toBe(false);
    expect(linguaChoiceSatisfies(linguaSelect(state, 1))).toBe(true);
    for (const token of [spec.demo.lexical!.word, spec.demo.lexical!.referents[0]!.description, spec.demo.lexical!.evidence[0]!.explanation]) {
      const collided = generateLinguaTeachingSegment(spec.kind, spec, { segmentId: "collision", avoid: [token] });
      // A spec with an authored parallel serves it; the parallel never shows
      // the avoided answer. A spec without one still fails closed.
      if (spec.parallels?.length) {
        expect(collided, row.skillId).not.toBeNull();
        expect(JSON.stringify(collided).toLocaleLowerCase("es")).not.toContain(token.toLocaleLowerCase("es"));
        expect(collided!.model.beats[0]!.state.lexical!.id).toBe(spec.parallels[0]!.demo.lexical!.id);
      } else expect(collided, row.skillId).toBeNull();
    }
    expect(generateLinguaTeachingSegment("lingua_form_builder", spec, { segmentId: "mismatch" })).toBeNull();
    expect(JSON.stringify(state)).not.toMatch(/"(?:score|mastery|correct|isCorrect|observedSpeech)"/);
    const original = segment.model.beats.map(b => b.state);
    for (const bridge of segment.model.bridges!) expect({ ...segment.model, bridges: [bridge] }.beats.map(b => b.state)).toEqual(original);
  }
  expect(new Set(ids).size).toBe(48);
  for (const tag of LEXICAL_MISCONCEPTIONS) expect(tags).toContain(tag);
  for (const kind of ["picture", "context", "morpheme", "cognate", "category", "quantity", "spelling"]) expect(kinds).toContain(kind);
  console.info("Lingua lexical coverage: 16/16 mapped");
});

it.each(rows)("rejects forged source, interpretation, evidence and display for $skillId", row => {
  const state = generateLinguaTeachingSegment(row.spec!.kind, row.spec!, { segmentId: "pin" })!.model.guided.choices[1]!.state;
  for (const change of [
    (s: typeof state) => { s.lexical!.id = "unknown"; },
    (s: typeof state) => { s.lexical!.word = ""; },
    (s: typeof state) => { s.lexical!.context = "Changed scene"; },
    (s: typeof state) => { s.lexical!.referents[0]!.meaning = "forged meaning"; },
    (s: typeof state) => { s.lexical!.referents[0]!.glyph = "forged picture"; s.lexical!.referents[0]!.description = "forged description"; },
    (s: typeof state) => { s.lexical!.referents[0]!.quantity = 99; s.lexical!.referents[0]!.category = "forged category"; },
    (s: typeof state) => { s.lexical!.evidence[0]!.explanation = "forged reasoning"; },
    (s: typeof state) => { s.lexical!.evidence[0]!.span = "forged clue"; },
    (s: typeof state) => { s.lexical!.evidence[0]!.relation = "lookalike_only"; },
    (s: typeof state) => { s.lexical!.evidence[0]!.cognateStatus = "false_friend"; },
    (s: typeof state) => { s.lexical!.family = [{ word: "forged", meaning: "forged family" }]; },
    (s: typeof state) => { s.lexical!.target = "alternative"; },
    (s: typeof state) => { s.options[1]!.lexicalChoice!.referent = "alternative"; },
    (s: typeof state) => { s.options[1]!.lexicalChoice!.evidence = [999]; },
    (s: typeof state) => { s.options[1]!.lexicalChoice!.evidence = []; },
    (s: typeof state) => { s.options[1]!.lexicalChoice!.evidence = [0, 0]; },
    (s: typeof state) => { s.options[1]!.message = "Invented interpretation"; },
    (s: typeof state) => { delete s.lexical; },
  ]) {
    const changed = structuredClone(state); change(changed); changed.display = linguaDisplay(changed);
    expect(linguaStateSchema.safeParse(changed).success).toBe(false);
  }
  function paths(value: unknown, prefix: string[] = []): string[][] {
    return typeof value === "string" ? [prefix] : value && typeof value === "object" ? Object.entries(value).flatMap(([key, child]) => paths(child, [...prefix, key])) : [];
  }
  for (const path of paths(state.display.lexical)) {
    const forged = structuredClone(state);
    let label = forged.display.lexical as unknown as Record<string, unknown>;
    for (const part of path.slice(0, -1)) label = label[part] as Record<string, unknown>;
    label[path.at(-1)!] = "forged displayed fact";
    expect(linguaStateSchema.safeParse(forged).success, path.join(".")).toBe(false);
  }
  expect(linguaStateSchema.safeParse({ ...state, lexical: { ...state.lexical, score: 1 } }).success).toBe(false);
  const source = state.lexical!, choice = state.options[1]!.lexicalChoice!;
  for (const changed of [{ ...choice, referent: "missing" }, { ...choice, evidence: [] }, { ...choice, evidence: [99] }, { ...choice, evidence: [0, 0] }, { ...choice, evidence: [1] }]) expect(lexicalSatisfies(source, changed)).toBe(false);
  expect(lexicalSatisfies({ ...source, requiredEvidence: [] }, choice)).toBe(false);
  expect(lexicalDisplay(source).selected).toBeNull();
  expect(lexicalLabel(source, { ...choice, referent: "missing" })).toBe("No referent found.");
});

it("keeps the video/listening row fully textual, including all pictured action information", () => {
  const spec = rows.find(r => r.skillId.endsWith("infer-video-words"))!.spec!;
  for (const phase of [spec.demo, spec.guided, spec.fresh]) {
    expect(phase.lexical!.medium).toBe("transcript");
    expect(phase.lexical!.context).toMatch(/^Narrador(?:a)?:/);
    expect(phase.lexical!.referents[0]!.description.length).toBeGreaterThan(40);
    expect(JSON.stringify(phase)).not.toMatch(/"(?:audio|video|url|recording|microphone)"/);
  }
});

it("retains reviewed cognates, false friends, family members and adapted spelling", () => {
  const words = rows.flatMap(r => [r.spec!.demo, r.spec!.guided, r.spec!.fresh].map(p => p.lexical!.word));
  for (const word of ["la sopa", "la librería", "embarazada", "la panadería", "el frutero", "la zapatería", "el fútbol", "el béisbol", "el sándwich", "el wifi", "el escáner", "el líder", "Inés", "el árbol", "un triángulo verde"]) expect(words).toContain(word);
});

it("serves the authored no-cat parallel for the real cat template, and fails closed when that collides too", () => {
  const template = getTemplateById("lingua.cat-drinks-milk.v1")!;
  expect(template.graphSkillIds).toContain("actfl.world-languages.2.communication");
  const lesson = structuredClone(template.lesson) as unknown as Lesson;
  const ctx = { tutorSlug: "lingua", templateId: template.id, graphSkillIds: template.graphSkillIds };
  const attach = getTeachingDomain("lingua")!.attach!;
  const unscored = { ...lesson, steps: lesson.steps.filter(s => s.stage === "learn") };
  expect(attach(unscored, ctx).steps.some(s => !!s.teaching)).toBe(true);
  expect(lesson.steps.some(s => s.choices?.some(c => c.correct && c.t === "The cat"))).toBe(true);
  // The primary set demonstrates "el gato → the cat", which this lesson
  // scores. The parallel teaches the same matching with other animals.
  const served = attach(lesson, ctx)!.steps.find(s => !!s.teaching)!.teaching!;
  // The model only: the segment id carries the template's own name.
  const text = JSON.stringify(served.model).toLocaleLowerCase("es");
  for (const scored of ["the cat", "el gato", "drinks"]) expect(text, scored).not.toContain(scored);
  expect(text).toContain("el pez");
  // A lesson that also scores the parallel's own answer gets no studio.
  const both = { ...lesson, steps: lesson.steps.map(s => (s.choices?.some(c => c.correct && c.t === "The cat") ? { ...s, choices: [...s.choices!, { t: "the fish", correct: true }] } : s)) };
  expect(attach(both, ctx)).toBe(both);
});
