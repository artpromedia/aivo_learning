import { expect, it } from "vitest";
import { COMPOSER_EFFECTS, COMPOSER_MISCONCEPTIONS, LINGUA_TOPIC_MAP, composerSpan, composerRevise, composerSatisfies, composerLabel, composerDisplay, composerMisconception, composerPlanning, generateLinguaTeachingSegment, linguaChoiceSatisfies, linguaDisplay, linguaSelect, linguaStateSchema, linguaTeachingSegmentSchema } from "../../src/teaching/domains/lingua.js";

const rows = LINGUA_TOPIC_MAP.filter(row => row.family === "lingua-08");
it("maps 21 composer objectives with 63 authored model drafts, plans and separate meaning/form steps", () => {
  expect(rows).toHaveLength(21);
  const ids: string[] = [], tags: string[] = [], effects: string[] = [];
  for (const row of rows) {
    expect(row.binding, row.skillId).toBe("mapped");
    const spec = row.spec!, phases = [spec.demo, spec.guided, spec.fresh];
    expect(new Set(phases.map(p => p.composer!.draft)).size).toBe(3);
    expect(new Set(phases.map(p => p.options[1]!.message)).size).toBe(3);
    for (const phase of phases) {
      const source = phase.composer!, correct = phase.options[1]!.composerChoice!;
      ids.push(source.id); tags.push(...Object.values(phase.misconceptions!));
      expect(phase.lines[0]!.text).toBe(source.draft);
      expect(JSON.stringify(phase).normalize("NFC")).toBe(JSON.stringify(phase));
      expect(source.plan.goal).toBe(correct.goal);
      const revised = composerRevise(source.draft, correct.span, correct.replacement)!;
      expect(revised).not.toBe(source.draft);
      expect(revised).toBe(source.draft.slice(0, correct.span.start) + correct.replacement + source.draft.slice(correct.span.end));
      expect(source.draft.slice(correct.span.start, correct.span.end)).toBe(correct.span.text);
      expect(revised).toContain(source.form.before);
      const final = composerRevise(revised, composerSpan(revised, source.form.before), source.form.after)!;
      expect(final).not.toBe(revised);
      expect(final).toContain(correct.replacement);
      expect(final).toContain(source.form.after);
      expect(source.form.reason).toBeTruthy();
      for (const [i, option] of phase.options.entries()) {
        const choice = option.composerChoice!; effects.push(choice.effect);
        expect(option.message).toBe(composerLabel(choice));
        expect(composerSatisfies(source, choice)).toBe(i === 1);
        expect(composerRevise(source.draft, choice.span, choice.replacement)).not.toBeNull();
        if (i !== 1) expect(phase.misconceptions![i]).toBe(composerMisconception(choice.effect));
      }
      const formOnly = phase.options.find(o => o.composerChoice!.effect === "form_only")!.composerChoice!;
      expect(composerSatisfies(source, formOnly)).toBe(false);
      expect(composerRevise(source.draft, formOnly.span, formOnly.replacement)).toContain(source.meaning.span.text);
      const initial = composerDisplay(source);
      expect(initial.meaningDraft).toBe(""); expect(initial.finalDraft).toBe(""); expect(initial.to).toBe(""); expect(initial.selection).toBe("");
      expect(initial.notice).toContain("Fictional authored model draft"); expect(initial.notice).toContain("Form errors are intentional");
      expect(composerDisplay(source, correct, "meaning").finalDraft).toBe("");
      expect(composerDisplay(source, correct, "form").finalDraft).toBe(final);
      expect(composerDisplay(source, formOnly, "form").finalDraft).toBe("");
      for (const fictional of source.sources) expect(fictional.label).toContain("fictici");
    }
    const segment = generateLinguaTeachingSegment(spec.kind, spec, { segmentId: "composer" })!;
    expect(segment, row.skillId).not.toBeNull();
    expect(segment).toEqual(generateLinguaTeachingSegment(spec.kind, spec, { segmentId: "composer" }));
    expect(linguaTeachingSegmentSchema.safeParse(segment).success).toBe(true);
    expect(segment.model.beats.map(b => b.state.composerStage)).toEqual(["plan", "meaning", "form"]);
    expect(segment.model.beats[0]!.caption).toBe(composerPlanning(spec.demo.composer!));
    expect(segment.model.beats[1]!.why).toContain(spec.demo.composer!.meaning.reason);
    expect(segment.model.beats[2]!.why).toBe(spec.demo.composer!.form.reason);
    expect(segment.model.misconception.feedbackYes).toContain(spec.guided.options[0]!.composerChoice!.reason);
    expect(segment.model.misconception.feedbackNo).toContain(spec.guided.composer!.meaning.reason);
    expect(segment.model.misconception.reteach[0]!.why).toContain(spec.guided.options[0]!.composerChoice!.reason);
    const state = segment.model.guided.state;
    expect(linguaChoiceSatisfies(state)).toBe(false);
    expect(linguaChoiceSatisfies(linguaSelect(state, 99))).toBe(false);
    expect(linguaChoiceSatisfies(linguaSelect(state, 1))).toBe(true);
    expect(linguaSelect(linguaSelect(state, 1), null)).toEqual(state);
    for (const avoid of [spec.demo.composer!.plan.goal, spec.demo.composer!.meaning.replacement, spec.demo.composer!.form.after, segment.model.beats[1]!.state.display.composer!.meaningDraft, segment.model.beats[2]!.state.display.composer!.finalDraft]) expect(generateLinguaTeachingSegment(spec.kind, spec, { segmentId: "collision", avoid: [avoid] })).toBeNull();
    expect(generateLinguaTeachingSegment(spec.kind, spec, { segmentId: "empty-avoid", avoid: ["", " "] })).not.toBeNull();
    expect(generateLinguaTeachingSegment("lingua_script_board", spec, { segmentId: "wrong-kind" })).toBeNull();
    expect(JSON.stringify(state)).not.toMatch(/"(?:score|mastery|correct|isCorrect|learnerDraft|myDraft|observedSpeech)"/);
    for (const bridge of segment.model.bridges!) expect({ ...segment.model, bridges: [bridge] }.beats.map(b => b.state)).toEqual(segment.model.beats.map(b => b.state));
  }
  expect(new Set(ids).size).toBe(63);
  for (const tag of COMPOSER_MISCONCEPTIONS) expect(tags).toContain(tag);
  for (const effect of COMPOSER_EFFECTS) expect(effects).toContain(effect);
  console.info("Lingua composer coverage: 21/21 mapped");
});

it.each(rows)("rejects forged plans, draft lineage, revision semantics and display for $skillId", row => {
  const segment = generateLinguaTeachingSegment(row.spec!.kind, row.spec!, { segmentId: "pin" })!;
  const state = segment.model.guided.choices[1]!.state;
  for (const change of [
    (s: typeof state) => { s.composer!.id = "unknown"; },
    (s: typeof state) => { s.composer!.draft = ""; },
    (s: typeof state) => { s.composer!.draft += " Otro texto."; },
    (s: typeof state) => { s.composer!.plan.audience = "different reader"; },
    (s: typeof state) => { s.composer!.plan.purpose = "different purpose"; },
    (s: typeof state) => { s.composer!.plan.voice = "imposed voice"; },
    (s: typeof state) => { s.composer!.plan.register = "different register"; },
    (s: typeof state) => { s.composer!.plan.goal = "different goal"; },
    (s: typeof state) => { s.composer!.meaning.span.start++; },
    (s: typeof state) => { s.composer!.meaning.span.end++; },
    (s: typeof state) => { s.composer!.meaning.span.text = "invented span"; },
    (s: typeof state) => { s.composer!.meaning.replacement = "invented revision"; },
    (s: typeof state) => { s.composer!.meaning.reason = "invented reason"; },
    (s: typeof state) => { s.composer!.form.before = "missing form"; },
    (s: typeof state) => { s.composer!.form.after = "invented form"; },
    (s: typeof state) => { s.composer!.form.reason = "invented form explanation"; },
    (s: typeof state) => { s.composer!.sources = [{ label: "invented source", excerpt: "invented evidence" }]; },
    (s: typeof state) => { s.options[0]!.composerChoice!.effect = "improves_meaning"; },
    (s: typeof state) => { s.options[1]!.composerChoice!.goal = "different goal"; },
    (s: typeof state) => { s.options[1]!.composerChoice!.span.start++; },
    (s: typeof state) => { s.options[1]!.composerChoice!.replacement = "changed revision"; s.options[1]!.message = composerLabel(s.options[1]!.composerChoice!); },
    (s: typeof state) => { s.options[1]!.composerChoice!.reason = "changed reasoning"; },
    (s: typeof state) => { s.composerStage = "plan"; },
    (s: typeof state) => { delete s.composer; },
  ]) {
    const changed = structuredClone(state); change(changed); changed.display = linguaDisplay(changed);
    expect(linguaStateSchema.safeParse(changed).success).toBe(false);
  }
  function paths(value: unknown, prefix: string[] = []): string[][] { return typeof value === "string" ? [prefix] : value && typeof value === "object" ? Object.entries(value).flatMap(([key, child]) => paths(child, [...prefix, key])) : []; }
  for (const original of [state, segment.model.beats[2]!.state]) for (const path of paths(original.display.composer)) {
    const changed = structuredClone(original);
    let target = changed.display.composer as unknown as Record<string, unknown>;
    for (const part of path.slice(0, -1)) target = target[part] as Record<string, unknown>;
    target[path.at(-1)!] = "forged displayed fact";
    expect(linguaStateSchema.safeParse(changed).success, path.join(".")).toBe(false);
  }
  expect(linguaStateSchema.safeParse({ ...state, composer: { ...state.composer, learnerDraft: "private" } }).success).toBe(false);
  const merged = structuredClone(segment); merged.model.beats.splice(2, 1);
  expect(linguaTeachingSegmentSchema.safeParse(merged).success).toBe(false);
  const noPlanning = structuredClone(segment); noPlanning.model.beats[0]!.caption = "Choose the correct spelling.";
  expect(linguaTeachingSegmentSchema.safeParse(noPlanning).success).toBe(false);
  const invalidForm = linguaSelect(segment.model.guided.state, 0); invalidForm.composerStage = "form"; invalidForm.display = linguaDisplay(invalidForm);
  expect(linguaStateSchema.safeParse(invalidForm).success).toBe(false);
  const nfd = structuredClone(segment); nfd.model.beats[0]!.caption += " e\u0301";
  expect(linguaTeachingSegmentSchema.safeParse(nfd).success).toBe(false);
});

it("fails closed for empty, mismatched and out-of-range revision spans", () => {
  const draft = "Un árbol.", span = composerSpan(draft, "árbol");
  expect(composerRevise(draft, span, "jardín")).toBe("Un jardín.");
  for (const bad of [{ ...span, start: -1 }, { ...span, start: 0.5 }, { ...span, end: 100 }, { ...span, end: span.start }, { ...span, text: "" }, { ...span, text: "wrong" }, composerSpan(draft, "missing")]) expect(composerRevise(draft, bad, "jardín")).toBeNull();
  expect(composerRevise(draft, span, "")).toBeNull();
  expect(composerRevise("", composerSpan("", ""), "new")).toBeNull();
  expect(composerRevise(draft, span, "a\u0301rbol")).toBeNull();
  const source = rows[0]!.spec!.demo.composer!, choice = rows[0]!.spec!.demo.options[1]!.composerChoice!;
  expect(composerSatisfies(source, { ...choice, effect: "form_only" })).toBe(false);
  expect(composerSatisfies(source, { ...choice, goal: "wrong" })).toBe(false);
  expect(composerSatisfies(source, { ...choice, replacement: "" })).toBe(false);
  expect(composerDisplay(source, { ...choice, span: { ...choice.span, start: 999 } }).meaningDraft).toBe("");
});

it("keeps report citations explicitly fictional, attached to the claim and backed by provided excerpts", () => {
  const spec = rows.find(r => r.skillId.endsWith("researched-report-citations"))!.spec!;
  for (const phase of [spec.demo, spec.guided, spec.fresh]) {
    const source = phase.composer!;
    expect(source.sources).toHaveLength(1);
    expect(source.sources[0]!.label).toContain("fuente inventada");
    expect(source.meaning.replacement).toContain(source.sources[0]!.label.split(" —")[0]);
    expect(source.meaning.replacement).toMatch(/sombra|tres cuentos|hojas húmedas/);
    expect(JSON.stringify(source)).not.toMatch(/https?:|doi:|www\./);
  }
});
