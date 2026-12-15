import { describe, expect, it } from "vitest";
import {
  composeExplainerScript,
  ExplainerComposeError,
} from "../src/compose.js";
import {
  EXPLAINER_MAX_DURATION_MS,
  EXPLAINER_MIN_DURATION_MS,
  explainerScriptSchema,
} from "../src/schema.js";
import { globalCues, validateCaptionTiming } from "../src/captions.js";
import { composeArgs, neutralProfile, novaLesson } from "./fixtures.js";

function normalizeWhitespace(text: string): string {
  return text.trim().replace(/\s+/g, " ");
}

function cuePartsForText(cueTexts: string[], source: string): string[] {
  const normalized = normalizeWhitespace(source);
  for (let start = 0; start < cueTexts.length; start++) {
    let joined = "";
    for (let end = start; end < cueTexts.length; end++) {
      joined = joined ? `${joined} ${cueTexts[end]}` : cueTexts[end]!;
      if (joined === normalized) return cueTexts.slice(start, end + 1);
      if (!normalized.startsWith(joined)) break;
    }
  }
  throw new Error("source text is not present as a sequence of narration cues");
}

function cueTextsForScene(script: ReturnType<typeof composeExplainerScript>, id: string): string[] {
  return script.scenes
    .filter((scene) => scene.id === id || scene.id.startsWith(`${id}-`))
    .flatMap((scene) => scene.cues.map((cue) => cue.text));
}

describe("composeExplainerScript", () => {
  it("composes a schema-valid script from the Nova anchor lesson", () => {
    const script = composeExplainerScript(composeArgs());
    expect(explainerScriptSchema.safeParse(script).success).toBe(true);
    expect(script.lessonTitle).toBe("Comparing fractions");
    expect(script.scenes[0].kind).toBe("tutor_intro");
    expect(script.scenes.at(-1)!.kind).toBe("lesson_transition");
    expect(script.scenes.some((s) => s.kind === "concept")).toBe(true);
    expect(script.scenes.some((s) => s.kind === "worked_example")).toBe(true);
    expect(script.scenes.some((s) => s.kind === "misconception")).toBe(true);
  });

  it("keeps the duration inside the 75–110s policy window", () => {
    const script = composeExplainerScript(composeArgs());
    expect(script.totalDurationMs).toBeGreaterThanOrEqual(EXPLAINER_MIN_DURATION_MS);
    expect(script.totalDurationMs).toBeLessThanOrEqual(EXPLAINER_MAX_DURATION_MS);
    expect(script.totalDurationMs).toBe(script.scenes.reduce((a, s) => a + s.durationMs, 0));
  });

  it("keeps the Nova anchor narration byte-identical", () => {
    const lesson = novaLesson();
    const teach = lesson.steps.find((step) => step.kind === "teach")!;
    const worked = lesson.steps.find((step) => step.kind === "guided")!;
    const answer = worked.choices!.find((choice) => choice.correct)!;
    const script = composeExplainerScript({ ...composeArgs(), lesson });

    expect(script.scenes.map((scene) => scene.cues.map((cue) => cue.text))).toEqual([
      ["Hi, it's Nova!", "Today is about Comparing fractions."],
      [lesson.byEnd, "That's our goal today."],
      [
        "Let's start with what you already know.",
        "You already know about sharing fairly.",
        "You already know about counting pieces.",
      ],
      [teach.prompt, ...teach.chunks!],
      [
        worked.prompt,
        "Let's think it through together.",
        `The answer: ${answer.t}.`,
        worked.feedbackRight!,
      ],
      ["Careful — here's a common mix-up.", worked.hints![0]!],
      ["Remember:", teach.chunks![0]!, teach.chunks![1]!],
      ["You're ready. Let's try it together!"],
    ]);
    expect(script.scenes.map((scene) => scene.cues.length)).toEqual([2, 2, 3, 4, 4, 2, 3, 1]);
  });

  it("splits long lesson fields into schema-valid narration cues without losing text", () => {
    const lesson = novaLesson();
    const teach = lesson.steps.find((step) => step.kind === "teach")!;
    const worked = lesson.steps.find((step) => step.kind === "guided")!;
    teach.prompt = [
      "Fractions show equal parts, and each number tells us something important here.",
      "The bottom number says how many equal pieces make the whole picture.",
      "The top number tells how many of those pieces we have in our fraction.",
      "Together, these numbers help us compare the shaded parts in each bar.",
    ].join(" ");
    teach.chunks = [];
    lesson.already = [];
    lesson.byEnd =
      "By the end, you'll explain how the top and bottom numbers describe a fraction, compare two amounts by looking at equal-sized pieces, and use the bars to show why one fraction represents more of the same whole than another.";
    worked.prompt =
      "Look closely at both bars, count their equal pieces, and compare the shaded parts before deciding which fraction is larger. Explain how equal-sized pieces support your choice, and name the number that tells how many pieces are counted.";
    worked.feedbackRight =
      "Your comparison is correct because both bars show equal-sized pieces, so we can compare how many are shaded. You used the model as evidence and explained which fraction shows more of the same whole with clear reasoning. That is a strong explanation.";
    worked.hints![0] =
      "If you are unsure, notice how many equal pieces make one whole in each bar. Compare their size, then count the shaded parts. Use the same whole as your reference before deciding which amount is greater, and explain what you noticed in the model.";

    const longFields = [
      teach.prompt,
      lesson.byEnd,
      worked.prompt,
      worked.feedbackRight!,
      worked.hints![0]!,
    ];
    expect(longFields.map((text) => text.length).every((length) => length > 220)).toBe(true);
    expect(teach.prompt.split(/(?<=[.!?])\s+/)).toHaveLength(4);

    const script = composeExplainerScript({ ...composeArgs(), lesson });
    expect(explainerScriptSchema.safeParse(script).success).toBe(true);
    expect(script.totalDurationMs).toBeLessThanOrEqual(EXPLAINER_MAX_DURATION_MS);
    for (const scene of script.scenes) {
      expect(scene.cues.every((cue) => cue.text.length <= 220)).toBe(true);
      expect(scene.accessibilityDescription.length).toBeLessThanOrEqual(400);
    }

    for (const [sceneId, source] of [
      ["sc-concept", teach.prompt],
      ["sc-goal", lesson.byEnd],
      ["sc-worked", worked.prompt],
      ["sc-worked", worked.feedbackRight!],
      ["sc-watchout", worked.hints![0]!],
    ] as const) {
      const pieces = cuePartsForText(cueTextsForScene(script, sceneId), source);
      expect(pieces.every((piece) => piece.length <= 220)).toBe(true);
      expect(pieces.join(" ")).toBe(normalizeWhitespace(source));
    }
  });

  it("splits a 260-character unpunctuated sentence only at whole-word boundaries", () => {
    const lesson = novaLesson();
    const worked = lesson.steps.find((step) => step.kind === "guided")!;
    const sentence = [
      ...Array(11).fill("characteristicallyxy"),
      `characteristically${"x".repeat(11)}`,
    ].join(" ");
    expect(sentence).toHaveLength(260);
    worked.feedbackRight = sentence;

    const script = composeExplainerScript({ ...composeArgs(), lesson });
    const pieces = cuePartsForText(cueTextsForScene(script, "sc-worked"), sentence);

    expect(pieces.length).toBeGreaterThan(1);
    expect(pieces.every((piece) => piece.length <= 220)).toBe(true);
    expect(pieces.join(" ")).toBe(sentence);
    expect(pieces.flatMap((piece) => piece.split(" "))).toEqual(sentence.split(" "));
  });

  it("continues a scene over six cues and keeps the narrated step on the first part", () => {
    const lesson = novaLesson();
    const worked = lesson.steps.find((step) => step.kind === "guided")!;
    const longWord = "characteristicallycharacteristically";
    const sentence = `${Array(6).fill(longWord).join(" ")}.`;
    expect(sentence.length).toBeGreaterThan(220);
    worked.prompt = Array(4).fill(sentence).join(" ");

    const script = composeExplainerScript({ ...composeArgs(), lesson });
    const workedScenes = script.scenes.filter((scene) => scene.id.startsWith("sc-worked"));
    const first = workedScenes[0]!;
    const continued = workedScenes[1]!;

    expect(workedScenes.map((scene) => scene.id)).toEqual(["sc-worked", "sc-worked-2"]);
    expect(new Set(script.scenes.map((scene) => scene.id)).size).toBe(script.scenes.length);
    expect(script.scenes.length).toBeLessThanOrEqual(10);
    expect(workedScenes.every((scene) => scene.cues.length <= 6)).toBe(true);
    expect(first.narratedStepId).toBe(worked.id);
    expect(continued.narratedStepId).toBeUndefined();
    expect(continued).toMatchObject({
      kind: first.kind,
      label: first.label,
      visual: first.visual,
      motionLevel: first.motionLevel,
      accessibilityDescription: first.accessibilityDescription,
      lessonFactRefs: first.lessonFactRefs,
    });
  });

  it("fits lesson-derived descriptions at sentence and whole-word boundaries", () => {
    const lesson = novaLesson();
    const teach = lesson.steps.find((step) => step.kind === "teach")!;
    teach.visual = undefined;
    teach.prompt = Array(20).fill("characteristicallycharacteristically").join(" ");

    const script = composeExplainerScript({ ...composeArgs(), lesson });
    const concept = script.scenes.find((scene) => scene.id === "sc-concept")!;
    expect(concept.accessibilityDescription.length).toBeLessThanOrEqual(400);
    expect(concept.accessibilityDescription.endsWith("…")).toBe(true);
    expect(concept.accessibilityDescription).toMatch(/(?:^|\s)characteristicallycharacteristically…$/);

    const longTokenLesson = novaLesson();
    const longTokenTeach = longTokenLesson.steps.find((step) => step.kind === "teach")!;
    longTokenTeach.title = "x".repeat(450);
    longTokenTeach.visual = undefined;
    const longTokenScript = composeExplainerScript({ ...composeArgs(), lesson: longTokenLesson });
    const longTokenConcept = longTokenScript.scenes.find((scene) => scene.id === "sc-concept")!;

    expect(longTokenConcept.accessibilityDescription).toBe("…");
  });

  it("names the first schema-invalid path without including lesson text", () => {
    const lesson = novaLesson();
    const privateText = "vocabulary-secret-that-must-not-appear-in-schema-errors";
    lesson.steps.find((step) => step.kind === "teach")!.vocab = [privateText];

    try {
      composeExplainerScript({ ...composeArgs(), lesson });
      expect.unreachable("should have thrown");
    } catch (err) {
      expect(err).toBeInstanceOf(ExplainerComposeError);
      expect((err as ExplainerComposeError).reason).toBe("schema_invalid");
      expect((err as Error).message).toContain("vocabulary.0");
      expect((err as Error).message).not.toContain(privateText);
    }
  });

  it("always ends on the approved transition line — never a quiz", () => {
    const script = composeExplainerScript(composeArgs());
    const last = script.scenes.at(-1)!;
    expect(last.cues.at(-1)!.text).toBe("You're ready. Let's try it together!");
  });

  it("only splices validated lesson text into narration (no new facts)", () => {
    const args = composeArgs();
    const script = composeExplainerScript(args);
    const lesson = args.lesson;
    const lessonText = [
      lesson.title,
      lesson.byEnd,
      ...lesson.already,
      ...lesson.steps.flatMap((s) => [
        s.prompt,
        s.simplePrompt ?? "",
        ...(s.chunks ?? []),
        ...(s.hints ?? []),
        s.feedbackRight ?? "",
        ...(s.choices ?? []).map((c) => c.t),
      ]),
    ].join("\n");
    // Every scene records which lesson fields it compiled from.
    for (const scene of script.scenes) {
      expect(scene.lessonFactRefs.length).toBeGreaterThan(0);
    }
    // The worked example's factual claims come from the lesson verbatim.
    const worked = script.scenes.find((s) => s.kind === "worked_example")!;
    const answerCue = worked.cues.find((c) => c.text.startsWith("The answer:"));
    expect(answerCue).toBeDefined();
    expect(lessonText).toContain("One half");
    // C03: a narrated key names the step it taught, so the runtime can
    // classify that step's later attempt as guided practice.
    const narrated = lesson.steps.find((s) => s.id === worked.narratedStepId);
    expect(narrated, "narratedStepId names a lesson step").toBeDefined();
    expect((narrated!.choices ?? []).some((c) => c.correct)).toBe(true);
    expect(narrated!.id).toBe(worked.lessonFactRefs[0].replace(/^steps\[(\d+)\]$/, (_m, i) => lesson.steps[Number(i)].id));
    // Only the worked example carries it.
    for (const scene of script.scenes) if (scene.kind !== "worked_example") expect(scene.narratedStepId).toBeUndefined();
  });

  it("simplifiedCopy swaps to simple variants without changing the target", () => {
    const std = composeExplainerScript(composeArgs());
    const simple = composeExplainerScript({ ...composeArgs(), profile: neutralProfile({ simplifiedCopy: true }) });
    expect(simple.scenes[0].cues[0].text).toBe("Hi! I'm Nova.");
    expect(std.scenes[0].cues[0].text).toBe("Hi, it's Nova!");
    // Same objective, same goal line — clearer delivery, never reduced demand.
    expect(simple.objective).toBe(std.objective);
    expect(simple.scenes[1].cues[0].text).toBe(std.scenes[1].cues[0].text);
  });

  it("uses simpler copy and longer speech cues for the served early reading band", () => {
    const args = composeArgs();
    const early = composeExplainerScript({ ...args, overviewLevel: { deliveryLevel: "4", readingDemand: "2", source: "lesson_cell" } });
    const standard = composeExplainerScript({ ...args, overviewLevel: { deliveryLevel: "4", readingDemand: "3", source: "lesson_cell" } });
    expect(early.narrationPace).toBe("early_reader");
    expect(standard.narrationPace).toBeUndefined();
    expect(early.scenes[0].cues[0].text).toBe("Hi! I'm Nova.");
    expect(standard.scenes[0].cues[0].text).toBe("Hi, it's Nova!");
    expect(early.scenes[1].cues[0].text).toBe(standard.scenes[1].cues[0].text);
    expect(early.scenes[1].cues[0].durationMs).toBeGreaterThan(standard.scenes[1].cues[0].durationMs);
    expect(early.totalDurationMs).toBeLessThanOrEqual(EXPLAINER_MAX_DURATION_MS);
  });

  it("chunking splits the concept scene (design §5)", () => {
    const std = composeExplainerScript(composeArgs());
    const chunked = composeExplainerScript({ ...composeArgs(), profile: neutralProfile({ chunking: true }) });
    const conceptScenes = (s: typeof std) => s.scenes.filter((x) => x.kind === "concept").length;
    expect(conceptScenes(std)).toBe(1);
    expect(conceptScenes(chunked)).toBe(2);
  });

  it("slow pacing lengthens the timeline; fast tightens it — both stay in policy", () => {
    const slow = composeExplainerScript({ ...composeArgs(), profile: neutralProfile({ pacing: "slow" }) });
    const fast = composeExplainerScript({ ...composeArgs(), profile: neutralProfile({ pacing: "fast" }) });
    expect(slow.totalDurationMs).toBeGreaterThanOrEqual(fast.totalDurationMs);
    for (const s of [slow, fast]) {
      expect(s.totalDurationMs).toBeGreaterThanOrEqual(EXPLAINER_MIN_DURATION_MS);
      expect(s.totalDurationMs).toBeLessThanOrEqual(EXPLAINER_MAX_DURATION_MS);
    }
  });

  it("caption cues are the narration cues and pass the §19 timing lint", () => {
    const script = composeExplainerScript(composeArgs());
    const cues = globalCues(script);
    expect(validateCaptionTiming(cues)).toEqual([]);
    // Caption/transcript parity: transcript text is exactly the cue text.
    for (const [i, block] of script.transcript.entries()) {
      const scene = script.scenes[i];
      expect(block.text).toBe(scene.cues.map((c) => c.text).join(" "));
      expect(block.description).toBe(scene.accessibilityDescription);
    }
  });

  it("every scene carries a non-empty accessibility description", () => {
    const script = composeExplainerScript(composeArgs());
    for (const scene of script.scenes) {
      expect(scene.accessibilityDescription.trim().length).toBeGreaterThan(0);
    }
  });

  it("derives ≤3 key ideas that the recap scene mirrors", () => {
    const script = composeExplainerScript(composeArgs());
    expect(script.keyIdeas.length).toBeGreaterThan(0);
    expect(script.keyIdeas.length).toBeLessThanOrEqual(3);
    const recap = script.scenes.find((s) => s.kind === "recap")!;
    expect(recap.visual).toEqual({ type: "keyIdeas", items: script.keyIdeas });
  });

  it("fails closed when the lesson has no teach step", () => {
    const lesson = novaLesson();
    lesson.steps = lesson.steps.filter((s) => s.kind !== "teach");
    expect(() => composeExplainerScript({ ...composeArgs(), lesson })).toThrowError(ExplainerComposeError);
  });

  it("fails closed on forbidden clinical vocabulary in lesson content", () => {
    const lesson = novaLesson();
    lesson.steps[1].chunks![0] = "Your IEP accommodation says you struggle with this.";
    try {
      composeExplainerScript({ ...composeArgs(), lesson });
      expect.unreachable("should have thrown");
    } catch (err) {
      expect(err).toBeInstanceOf(ExplainerComposeError);
      expect((err as ExplainerComposeError).reason).toBe("forbidden_vocabulary");
    }
  });

  it("uses encouragement instead of misconception when the lesson has no hints", () => {
    const lesson = novaLesson();
    lesson.steps = lesson.steps.map((s) => ({ ...s, hints: [] }));
    const script = composeExplainerScript({ ...composeArgs(), lesson });
    expect(script.scenes.some((s) => s.kind === "encouragement")).toBe(true);
    expect(script.scenes.some((s) => s.kind === "misconception")).toBe(false);
  });

  it("is deterministic: same input, same output", () => {
    const a = composeExplainerScript(composeArgs());
    const b = composeExplainerScript(composeArgs());
    expect(a).toEqual(b);
  });
});
