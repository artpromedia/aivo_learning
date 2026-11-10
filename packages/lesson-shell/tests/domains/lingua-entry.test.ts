import { expect, it } from "vitest";
import { ENTRY_MISCONCEPTIONS, LINGUA_TOPIC_MAP, entryDisplay, entrySatisfies, generateLinguaTeachingSegment, linguaChoiceSatisfies, linguaDisplay, linguaSelect, linguaStateSchema, linguaTeachingSegmentSchema } from "../../src/teaching/domains/lingua.js";

const rows = LINGUA_TOPIC_MAP.filter(r => r.family === "lingua-01");
it("maps all three entry objectives with nine distinct authored examples", () => {
  expect(rows).toHaveLength(3);
  const ids: string[] = [], cards: string[] = [], tags: string[] = [];
  for (const row of rows) {
    expect(row.binding).toBe("mapped");
    const spec = row.spec!;
    const segment = generateLinguaTeachingSegment(spec.kind, spec, { segmentId: "entry" })!;
    expect(segment, row.skillId).not.toBeNull();
    expect(linguaTeachingSegmentSchema.safeParse(segment).success).toBe(true);
    expect(segment).toEqual(generateLinguaTeachingSegment(spec.kind, spec, { segmentId: "entry" }));
    for (const phase of [spec.demo, spec.guided, spec.fresh]) {
      ids.push(phase.entry!.id); cards.push(phase.entry!.cards[0]!.text); tags.push(...Object.values(phase.misconceptions!));
      expect(phase.entry!.target).toBe("Spanish"); expect(phase.entry!.instruction).toBe("English");
      expect(phase.entry!.practice.count).toBeGreaterThan(0);
      expect(entrySatisfies(phase.entry!, phase.options[0]!.entryMove!)).toBe(false);
      expect(entrySatisfies(phase.entry!, phase.options[1]!.entryMove!)).toBe(true);
      expect(JSON.stringify(phase.entry)).toBe(JSON.stringify(phase.entry).normalize("NFC"));
    }
    const state = segment.model.guided.state;
    expect(state.display.entry).toEqual(entryDisplay(state.entry!));
    expect(linguaChoiceSatisfies(state)).toBe(false);
    expect(linguaChoiceSatisfies(linguaSelect(state, 1))).toBe(true);
    expect(linguaChoiceSatisfies(linguaSelect(state, 99))).toBe(false);
    expect(JSON.stringify(state)).not.toMatch(/"(?:score|mastery|proficiencyLevel|observedSpeech)"/);
    expect(generateLinguaTeachingSegment(spec.kind, spec, { segmentId: "avoid", avoid: [spec.demo.entry!.cards[1]!.text] })).toBeNull();
  }
  expect(new Set(ids).size).toBe(9); expect(new Set(cards).size).toBe(9);
  for (const tag of ENTRY_MISCONCEPTIONS) expect(tags).toContain(tag);
  console.info("Lingua entry coverage: 3/3 mapped");
});

it.each(rows)("rejects forged and empty entry facts for $skillId even with refreshed display", row => {
  const spec = row.spec!;
  const state = generateLinguaTeachingSegment(spec.kind, spec, { segmentId: "pin" })!.model.guided.choices[1]!.state;
  for (const change of [
    (s: typeof state) => { s.entry!.cards = []; },
    (s: typeof state) => { s.entry!.cards[0]!.text = "Invented replacement"; },
    (s: typeof state) => { s.entry!.comparison = "All languages are identical."; },
    (s: typeof state) => { s.entry!.practice.count = 0; },
    (s: typeof state) => { s.entry!.practice.when = ""; },
    (s: typeof state) => { s.options[1]!.entryMove!.card = 99; },
    (s: typeof state) => { s.options[1]!.entryMove!.goal = "global_level"; },
    (s: typeof state) => { delete s.entry; },
  ]) {
    const altered = structuredClone(state); change(altered); altered.display = linguaDisplay(altered);
    expect(linguaStateSchema.safeParse(altered).success).toBe(false);
  }
  const forged = structuredClone(state); forged.display.entry!.home = "Your locale proves your level.";
  expect(linguaStateSchema.safeParse(forged).success).toBe(false);
  expect(linguaStateSchema.safeParse({ ...state, entry: { ...state.entry, proficiencyLevel: "advanced" } }).success).toBe(false);
  const empty = { ...state.entry!, cards: [] };
  expect(entrySatisfies(empty, state.options[1]!.entryMove!)).toBe(false);
});
