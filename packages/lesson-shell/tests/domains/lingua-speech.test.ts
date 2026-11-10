import { expect, it } from "vitest";
import { LINGUA_TOPIC_MAP, SPEECH_MISCONCEPTIONS, writtenStress, speechDisplay, speechPlanSatisfies, linguaDisplay, linguaSelect, linguaChoiceSatisfies, linguaStateSchema, generateLinguaTeachingSegment } from "../../src/teaching/domains/lingua.js";

it("maps all 27 speech rows with distinct phases and no observed speech", () => {
  const rows = LINGUA_TOPIC_MAP.filter(r => r.family === "lingua-06");
  expect(rows).toHaveLength(27);
  const messages: string[] = [];
  const tags: string[] = [];
  for (const row of rows) {
    expect(row.binding, row.skillId).toBe("mapped");
    const phases = [row.spec!.demo, row.spec!.guided, row.spec!.fresh];
    expect(new Set(phases.map(p => p.speech!.message)).size, row.skillId).toBe(3);
    for (const phase of phases) {
      const source = phase.speech!;
      messages.push(source.message); tags.push(...Object.values(phase.misconceptions!));
      expect(source.capture).toBe("none"); expect(source.modes).toEqual(["text", "aac", "typed"]);
      expect(source.groups.join(" ")).toBe(source.message);
      expect(source.words.map(w => w.syllables.join(""))).toEqual(source.message.split(/\s+/).map(w => w.replace(/^[^a-záéíóúüñ]+|[^a-záéíóúüñ]+$/gi, "")));
      const reviewedSplits: Record<string, string[]> = { una: ["u", "na"], inés: ["i", "nés"], río: ["rí", "o"], solo: ["so", "lo"], lee: ["le", "e"], trae: ["tra", "e"], veo: ["ve", "o"] };
      for (const word of source.words) { const split = reviewedSplits[word.text.toLocaleLowerCase("es")]; if (split) expect(word.syllables.map(s => s.toLocaleLowerCase("es"))).toEqual(split); }
      expect(phase.options[1]!.message).not.toBe(source.message);
      expect(source.repair.original).not.toBe(source.repair.repaired);
      expect(source.alternative).not.toBe(source.message);
      expect(speechPlanSatisfies(source, phase.options[0]!.speechPlan!)).toBe(false);
      expect(speechPlanSatisfies(source, phase.options[1]!.speechPlan!)).toBe(true);
    }
    const segment = generateLinguaTeachingSegment(row.spec!.kind, row.spec!, { segmentId: "speech" });
    expect(segment, row.skillId).not.toBeNull();
    const state = segment!.model.guided.state;
    expect(state.display.speech).toEqual(speechDisplay(state.speech!));
    expect(linguaChoiceSatisfies(state)).toBe(false);
    expect(linguaChoiceSatisfies(linguaSelect(state, 1))).toBe(true);
    expect(JSON.stringify(state)).not.toMatch(/"(?:correct|score|mastery|pronunciationScore|observedSpeech|isCorrect)"/);
  }
  expect(new Set(messages).size).toBe(81);
  for (const tag of SPEECH_MISCONCEPTIONS) expect(tags).toContain(tag);
  console.info("Lingua speech coverage: 27/27 mapped");
});

it.each([
  ["papa", ["pa", "pa"], 0], ["papá", ["pa", "pá"], 1],
  ["esta", ["es", "ta"], 0], ["está", ["es", "tá"], 1],
  ["término", ["tér", "mi", "no"], 0], ["termino", ["ter", "mi", "no"], 1],
  ["azul", ["a", "zul"], 1], ["reloj", ["re", "loj"], 1],
  ["robots", ["ro", "bots"], 1], ["canciones", ["can", "cio", "nes"], 1],
] as const)("derives the written stress in %s", (text, syllables, stress) => {
  expect(writtenStress({ text, syllables: [...syllables] })).toBe(stress);
});

it("annotates yes/no rises and wh-question falls as possible written cues, not voice judgments", () => {
  const spec = LINGUA_TOPIC_MAP.find(r => r.skillId === "aivo.world-languages.10.structured-topic-presentation")!.spec!;
  expect(speechDisplay(spec.guided.speech!).pauses[0]!.annotation).toContain("wh-question");
  expect(speechDisplay(spec.guided.speech!).pauses[0]!.annotation).toContain("↘");
  const yes = LINGUA_TOPIC_MAP.find(r => r.skillId === "aivo.world-languages.12.formal-talk-questions")!.spec!.demo.speech!;
  expect(speechDisplay(yes).pauses.find(p => p.text.startsWith("¿"))!.annotation).toContain("↗");
  expect(speechDisplay(yes).pauses[0]!.annotation).toContain("statement");
});

it("rejects an incomplete plan even when the goal value is copied", () => {
  const spec = LINGUA_TOPIC_MAP.find(r => r.family === "lingua-06")!.spec!;
  const state = generateLinguaTeachingSegment(spec.kind, spec, { segmentId: "plans" })!.model.guided.choices[1]!.state;
  for (const change of [
    (s: typeof state) => { s.options[1]!.speechPlan!.details = []; },
    (s: typeof state) => { s.options[1]!.speechPlan!.stress = 99; },
    (s: typeof state) => { s.options[1]!.speechPlan!.accent = "copy_one_model"; },
    (s: typeof state) => { s.options[1]!.speechPlan!.repair = "restart_all"; },
  ]) {
    const altered = structuredClone(state); change(altered);
    expect(linguaChoiceSatisfies(altered)).toBe(false);
    altered.display = linguaDisplay(altered);
    expect(linguaStateSchema.safeParse(altered).success).toBe(false);
  }
});

it("pins written accents, syllables, repair, modes and engine labels", () => {
  const spec = LINGUA_TOPIC_MAP.find(r => r.skillId === "aivo.world-languages.5.rehearsed-home-talk")!.spec!;
  const state = generateLinguaTeachingSegment(spec.kind, spec, { segmentId: "pin" })!.model.beats[0]!.state;
  for (const change of [
    (s: typeof state) => { s.speech!.message = ""; },
    (s: typeof state) => { s.speech!.words[0]!.syllables = []; },
    (s: typeof state) => { s.speech!.groups = ["A replacement."]; },
    (s: typeof state) => { s.speech!.focus = 999; },
    (s: typeof state) => { s.speech!.repair.reason = "invented"; },
    (s: typeof state) => { s.speech!.alternative = s.speech!.message; },
    (s: typeof state) => { s.display.speech!.focus = "Observed speech was perfect."; },
    (s: typeof state) => { delete s.speech; },
  ]) { const altered = structuredClone(state); change(altered); expect(linguaStateSchema.safeParse(altered).success).toBe(false); }
  for (const field of [{ capture: "microphone" }, { modes: ["speech"] }, { observedSpeech: true }, { pronunciationScore: 100 }]) expect(linguaStateSchema.safeParse({ ...state, speech: { ...state.speech, ...field } }).success).toBe(false);
});

it("fails closed when alternative or repaired demo content collides with a scored answer", () => {
  const spec = LINGUA_TOPIC_MAP.find(r => r.skillId === "aivo.world-languages.5.rehearsed-home-talk")!.spec!;
  for (const token of [spec.demo.speech!.alternative, spec.demo.speech!.repair.repaired, "potato"]) expect(generateLinguaTeachingSegment(spec.kind, spec, { segmentId: "avoid", avoid: [token] })).toBeNull();
});
