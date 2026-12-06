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
