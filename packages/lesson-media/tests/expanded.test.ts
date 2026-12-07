import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import {
  composeExpandedExplainerScript,
  deriveExplainerProfile,
  ExpandedNotApplicable,
  ExplainerComposeError,
  expandedExplainerScriptSchema,
  EXPANDED_DURATION_POLICY,
  type ExplanationExtensionSource,
} from "../src/index.js";
import { getTemplateById } from "../../lesson-shell/src/templates/index.js";
import { explanationExtensionFor } from "../../lesson-shell/src/templates/explanation-extensions.js";

const profile = (over: Partial<Parameters<typeof deriveExplainerProfile>[0]["renderProfile"]> = {}, acc = {}) =>
  deriveExplainerProfile({
    renderProfile: { readAloudAuto: false, chunking: false, reducedChoices: false, largeText: false, visualsFirst: false, simplifiedCopy: false, confidenceGoal: false, extraWaitTime: false, ...over },
    pacing: "moderate",
    locale: "en",
    tutorSlug: "nova",
    accessibility: acc,
  });

function extensionOf(templateId: string): ExplanationExtensionSource {
  const ext = explanationExtensionFor(templateId, 1)!;
  const digest = createHash("sha256").update(JSON.stringify(ext)).digest("hex");
  return { extensionId: ext.extensionId, digest, ideas: ext.ideas, workedExamples: ext.workedExamples, misconceptions: ext.misconceptions, connections: ext.connections };
}

const NOVA = getTemplateById("nova.comparing-fractions.v1")!;
const base = (over: Partial<Parameters<typeof composeExpandedExplainerScript>[0]> = {}) => ({
  purpose: "preview" as const,
  lesson: NOVA.lesson as never,
  profile: profile(),
  tutor: { slug: "nova", name: "Nova", emoji: "🔢" },
  lessonTemplateId: NOVA.id,
  lessonVersion: NOVA.version,
  lessonContentHash: "sha256:" + "b".repeat(64),
  ...over,
});

describe("expanded explanation (lesson-explainer-expanded/1)", () => {
  it("a lesson whose reviewed script cannot fill 3 minutes is not_applicable — never padded", () => {
    expect(() => composeExpandedExplainerScript(base())).toThrow(ExpandedNotApplicable);
    try {
      composeExpandedExplainerScript(base());
    } catch (err) {
      expect((err as ExpandedNotApplicable).reason).toBe("insufficient_reviewed_content");
    }
  });

  it("with a reviewed extension the preview is a 3–5 minute, sectioned, objective-bound explanation", () => {
    const script = composeExpandedExplainerScript(base({ extension: extensionOf(NOVA.id) }));
    expect(expandedExplainerScriptSchema.safeParse(script).success).toBe(true);
    const { minMs, maxMs } = EXPANDED_DURATION_POLICY.preview;
    expect(script.totalDurationMs).toBeGreaterThanOrEqual(minMs);
    expect(script.totalDurationMs).toBeLessThanOrEqual(maxMs);
    const kinds = script.sections.map((s) => s.kind);
    expect(kinds[0]).toBe("goal");
    expect(kinds).toEqual(expect.arrayContaining(["prior_knowledge", "idea", "worked_example", "misconception", "key_ideas"]));
    expect(kinds[kinds.length - 1]).toBe("practice_transition");
    expect(script.objective).toBe(NOVA.lesson.objective);
    expect(script.lessonContentHash).toBe("sha256:" + "b".repeat(64));
    // Extension facts are traceable to the reviewed extension.
    expect(script.scenes.some((s) => s.lessonFactRefs.some((r) => r.startsWith("extension:nova.comparing-fractions.v1#explain/1")))).toBe(true);
  });

  it("narrates guided examples only: every practice/show/exit check stays fresh (B7/P24)", () => {
    const script = composeExpandedExplainerScript(base({ extension: extensionOf(NOVA.id) }));
    expect(script.narratedStepIds).toEqual(["n5"]);
    expect(script.reservedCheckStepIds).toEqual(expect.arrayContaining(["n6", "n7", "n8", "n11"]));
    // Extension worked examples are not lesson items and expose nothing.
    const extScenes = script.scenes.filter((s) => s.kind === "worked_example" && s.lessonFactRefs.some((r) => r.startsWith("extension:")));
    expect(extScenes.length).toBeGreaterThan(0);
    expect(extScenes.every((s) => s.narratedStepId === undefined)).toBe(true);
  });

  it("uses the delivered band for early-reader narration when no reading demand is recorded", () => {
    const extension = extensionOf(NOVA.id);
    const early = composeExpandedExplainerScript(base({ extension, overviewLevel: { deliveryLevel: "2", readingDemand: null, source: "lesson_cell" } }));
    const standard = composeExpandedExplainerScript(base({ extension, overviewLevel: { deliveryLevel: "3", readingDemand: null, source: "lesson_cell" } }));
    expect(early.narrationPace).toBe("early_reader");
    expect(standard.narrationPace).toBeUndefined();
    expect(early.scenes[0].cues[0].text).toContain("Hi! I'm Nova.");
    expect(standard.scenes[0].cues[0].text).toContain("This is a longer look");
    expect(early.scenes[0].cues[1].text).toBe(standard.scenes[0].cues[1].text);
    expect(early.scenes[0].cues[1].durationMs).toBeGreaterThan(standard.scenes[0].cues[1].durationMs);
    expect(early.totalDurationMs).toBeGreaterThanOrEqual(180_000);
    expect(early.totalDurationMs).toBeLessThanOrEqual(300_000);
  });

  it("reteach targets the failed check without narrating it, so the re-check stays a separate check", () => {
    const script = composeExpandedExplainerScript(base({ purpose: "reteach", focusStepId: "n6" }));
    expect(script.purpose).toBe("reteach");
    expect(script.narratedStepIds).not.toContain("n6");
    expect(script.scenes.some((s) => s.kind === "misconception")).toBe(true);
    expect(script.totalDurationMs).toBeLessThanOrEqual(EXPANDED_DURATION_POLICY.reteach.maxMs);
  });

  it("recap only narrates items the learner already worked or was shown", () => {
    const withExposure = composeExpandedExplainerScript(base({ purpose: "recap", alreadyExposedStepIds: ["n5", "n6"], extension: extensionOf(NOVA.id) }));
    expect(withExposure.narratedStepIds.every((id) => ["n5", "n6"].includes(id))).toBe(true);
    // Nothing worked yet: no lesson item may be reviewed, and what remains is
    // too little for the window — an honest not_applicable, never padding.
    expect(() => composeExpandedExplainerScript(base({ purpose: "recap", alreadyExposedStepIds: [], extension: extensionOf(NOVA.id) }))).toThrow(ExpandedNotApplicable);
  });

  it("is deterministic and keeps described information when audio description is preferred", () => {
    const a = composeExpandedExplainerScript(base({ extension: extensionOf(NOVA.id) }));
    const b = composeExpandedExplainerScript(base({ extension: extensionOf(NOVA.id) }));
    expect(a).toEqual(b);
    const described = composeExpandedExplainerScript(base({ extension: extensionOf(NOVA.id), profile: profile({}, { audioDescriptionPreferred: true }) }));
    const conceptCues = described.scenes.find((s) => s.kind === "concept")!.cues.map((c) => c.text);
    expect(conceptCues[0]).toMatch(/^Bars side by side/);
  });

  it("fails closed when extension copy breaks the learner-safety audit", () => {
    const ext = extensionOf(NOVA.id);
    const bad = { ...ext, misconceptions: [{ mistake: "Learners with a diagnosis of ADHD mix this up.", correction: "Look again." }] };
    expect(() => composeExpandedExplainerScript(base({ extension: bad }))).toThrow(ExplainerComposeError);
  });

  it("every authored extension yields an in-window preview for its lesson", () => {
    for (const id of ["nova.comparing-fractions.v1", "sage.reading-for-meaning.v1", "spark.what-plants-need.v1", "chrono.life-long-ago-vs-today.v1", "atlas.continents-and-oceans.v1"]) {
      const t = getTemplateById(id)!;
      const script = composeExpandedExplainerScript(base({ lesson: t.lesson as never, lessonTemplateId: t.id, lessonVersion: t.version, tutor: { slug: String(t.tutorSlug), name: "Tutor", emoji: "x" }, extension: extensionOf(id) }));
      expect(script.totalDurationMs, id).toBeGreaterThanOrEqual(180_000);
      expect(script.totalDurationMs, id).toBeLessThanOrEqual(300_000);
      const reserved = new Set(script.reservedCheckStepIds);
      expect(script.narratedStepIds.some((s) => reserved.has(s)), id).toBe(false);
    }
  });
});
