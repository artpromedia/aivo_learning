import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { LINGUA_KINDS, LINGUA_TOPIC_MAP, generateLinguaTeachingSegment, linguaTeachingSegmentSchema, linguaStateSchema, linguaDisplay, linguaSelect, linguaChoiceSatisfies, linguaEvidenceSupported, mediationDisplay, mediationSatisfies, mediationReferencesValid, MEDIATION_RELATIONS, MEDIATION_MISCONCEPTIONS } from "../../src/teaching/domains/lingua.js";

const rows = LINGUA_TOPIC_MAP.filter(row => row.family === "lingua-10");
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));

it("finishes all ten studios and checks both renderer fixture lists against every catalogue row", () => {
  expect(rows).toHaveLength(36);
  expect(LINGUA_TOPIC_MAP).toHaveLength(228);
  expect(LINGUA_TOPIC_MAP.every(row => row.binding === "mapped" && row.spec)).toBe(true);
  expect(LINGUA_TOPIC_MAP.filter(row => row.binding === "pending_studio")).toEqual([]);
  expect(new Set(LINGUA_TOPIC_MAP.map(row => row.spec!.kind))).toEqual(new Set(LINGUA_KINDS));
  for (const directory of ["web/src/components/learner/lesson-shell/teaching/domains/lingua", "mobile/src/components/teaching/domains/lingua"]) {
    const fixture = readFileSync(new URL(`../../../../apps/${directory}/test-cases.ts`, import.meta.url), "utf8");
    const ids = JSON.parse(fixture.match(/const skillIds = (\[[\s\S]*?\]);/)![1]!) as string[];
    expect(ids).toHaveLength(228);
    expect([...ids].sort()).toEqual(LINGUA_TOPIC_MAP.map(row => row.skillId).sort());
  }
  console.info("Lingua mediation coverage: 36/36 mapped; all 10 studios; 228/228 renderer fixtures in each app");
});

it.each(rows)("generates source-pinned mediation for $skillId", row => {
  const spec = row.spec!;
  const segment = generateLinguaTeachingSegment(spec.kind, spec, { segmentId: "mediation" })!;
  expect(segment, row.skillId).not.toBeNull();
  expect(linguaTeachingSegmentSchema.safeParse(segment).success).toBe(true);
  expect(segment).toEqual(generateLinguaTeachingSegment(spec.kind, spec, { segmentId: "mediation" }));
  expect(new Set([spec.demo, spec.guided, spec.fresh].map(e => JSON.stringify(e.mediation!.cards))).size).toBe(3);
  expect(new Set([spec.demo, spec.guided, spec.fresh].map(e => e.prompt)).size).toBe(3);
  for (const example of [spec.demo, spec.guided, spec.fresh]) {
    const source = example.mediation!;
    expect(JSON.stringify(example)).toBe(JSON.stringify(example).normalize("NFC"));
    expect(source.cards.length).toBeGreaterThanOrEqual(1);
    expect(source.cards.length).toBeLessThanOrEqual(2);
    for (const card of source.cards) {
      expect(card.title).toContain("ficticia");
      expect(card.who).toMatch(/fictici[oa]/);
      expect(card.where).toContain("imaginari");
      expect(card.when).toMatch(/relato|cuento/);
      for (const span of card.spans) expect(card.text.slice(span.start, span.end)).toBe(span.text);
    }
    expect(example.options.map(o => mediationSatisfies(source, o.mediationChoice!))).toEqual([false, true]);
    expect(example.misconceptions?.[0]).toBeTruthy();
  }
  expect(segment.model.beats[0]!.state.display.mediation!.selected).toBe("");
  expect(segment.model.beats[0]!.state.display.mediation!.citations).toEqual([]);
  expect(segment.model.beats[1]!.state.display.mediation!.selected).toBe(spec.demo.mediation!.relay);
  for (const task of [segment.model.guided, segment.model.misconception.fresh]) {
    expect(task.state.display.mediation!.selected).toBe("");
    for (const [i, choice] of task.choices.entries()) {
      expect(linguaChoiceSatisfies(choice.state)).toBe(i === task.correct);
      expect(linguaEvidenceSupported(choice.state)).toBe(i === task.correct);
      expect(linguaStateSchema.safeParse(choice.state).success).toBe(true);
    }
  }
  expect(segment.model.misconception.claimHolds).toBe(false);
  expect(segment.model.misconception.reteach[0]!.why).toContain(spec.guided.options[0]!.mediationChoice!.reason);
  expect(segment.model.bridges?.every(b => !b.caption.includes(spec.demo.mediation!.relay))).toBe(true);
  expect(generateLinguaTeachingSegment(spec.kind, spec, { segmentId: "avoid", avoid: [spec.demo.mediation!.relay] })).toBeNull();
  expect(generateLinguaTeachingSegment(spec.kind, spec, { segmentId: "avoid", avoid: [spec.demo.mediation!.cards[0]!.who] })).toBeNull();
});

it("covers every authored relation and its named misconception", () => {
  const examples = rows.flatMap(row => [row.spec!.demo, row.spec!.guided, row.spec!.fresh]);
  expect(examples).toHaveLength(108);
  expect(new Set(examples.flatMap(e => e.options.map(o => o.mediationChoice!.relation)))).toEqual(new Set(MEDIATION_RELATIONS));
  expect(new Set(examples.map(e => e.misconceptions![0]))).toEqual(new Set(MEDIATION_MISCONCEPTIONS));
  expect(new Set(examples.map(e => e.mediation!.id)).size).toBe(108);
  expect(new Set(examples.map(e => JSON.stringify(e.mediation!.cards))).size).toBe(108);
});

it("fails closed for empty, duplicate, missing and invalid citation spans and audience/attribution changes", () => {
  const source = rows[0]!.spec!.demo.mediation!, good = rows[0]!.spec!.demo.options[1]!.mediationChoice!;
  for (const citations of [[], [{ card: -1, span: 0 }], [{ card: 99, span: 0 }], [{ card: 0, span: 99 }], [{ card: 0.5, span: 0 }], [...good.citations, ...good.citations]]) {
    expect(mediationReferencesValid(source, citations)).toBe(false);
    expect(mediationSatisfies(source, { ...good, citations })).toBe(false);
  }
  expect(mediationSatisfies(source, { ...good, attribution: false })).toBe(false);
  expect(mediationSatisfies(source, { ...good, language: "es" })).toBe(false);
  expect(mediationSatisfies(source, { ...good, audience: "A different reader" })).toBe(false);
  for (const relation of MEDIATION_RELATIONS.filter(r => r !== "preserves")) expect(mediationSatisfies(source, { ...good, relation })).toBe(false);
  const broken = clone(source); broken.cards[0]!.spans[0]!.start = 0.5;
  expect(mediationReferencesValid(broken, good.citations)).toBe(false);
  expect(mediationSatisfies({ ...source, cards: [] }, good)).toBe(false);
  expect(mediationSatisfies({ ...source, required: [] }, good)).toBe(false);
  expect(mediationDisplay(source).selected).toBe("");
  expect(mediationDisplay(source, { ...good, citations: [{ card: 99, span: 0 }] }).citations).toEqual([]);
});

it("rejects forged source facts, context, audience, choice semantics and displayed claims even after recomputation", () => {
  const segment = generateLinguaTeachingSegment(rows[0]!.spec!.kind, rows[0]!.spec!, { segmentId: "forge" })!;
  const initial = segment.model.beats[0]!.state;
  const mutations = [
    (s: typeof initial) => { s.mediation!.id = "unknown"; },
    (s: typeof initial) => { s.mediation!.cards[0]!.text += " Texto añadido."; },
    (s: typeof initial) => { s.mediation!.cards[0]!.who = "Otra autora ficticia"; },
    (s: typeof initial) => { s.mediation!.cards[0]!.where = "Otro lugar imaginario"; },
    (s: typeof initial) => { s.mediation!.cards[0]!.when = "Otro día del relato"; },
    (s: typeof initial) => { s.mediation!.cards[0]!.spans[0]!.end--; },
    (s: typeof initial) => { s.mediation!.audience.language = "es"; },
    (s: typeof initial) => { s.mediation!.audience.purpose = "An invented purpose"; },
    (s: typeof initial) => { s.mediation!.required = []; },
    (s: typeof initial) => { s.options[0]!.mediationChoice!.relation = "preserves"; },
    (s: typeof initial) => { s.options[1]!.mediationChoice!.citations = []; },
    (s: typeof initial) => { s.options[1]!.mediationChoice!.text = "An unsupported relay"; },
    (s: typeof initial) => { s.lines[0]!.text = "A different source"; },
    (s: typeof initial) => { s.goal.value = "another goal"; },
  ];
  for (const mutate of mutations) { const next = clone(initial); mutate(next); next.display = linguaDisplay(next); expect(linguaStateSchema.safeParse(next).success).toBe(false); }
  const display = clone(initial); display.display.mediation!.cards[0]!.text += " Extra.";
  expect(linguaStateSchema.safeParse(display).success).toBe(false);
  const missing = clone(initial); delete missing.mediation; missing.display = linguaDisplay(missing);
  expect(linguaStateSchema.safeParse(missing).success).toBe(false);
  expect(linguaStateSchema.safeParse(linguaSelect(initial, 99)).success).toBe(false);
});
