import { describe, it, expect } from "vitest";
import { createTranslator } from "next-intl";
import es from "../../../messages/es.json";
import { profileToDecisions, classifySupport, type ProfileLike } from "./adapt";
import { inferenceIntegrityProblems } from "./provenance";
import { buildStoryboard } from "./storyboard";

const profile: ProfileLike = {
  learnerId: "lrn_1",
  tutorPersona: "warm and encouraging",
  sensory: { pattern: "low-stimulation", sensitivities: ["loud sound", "bright light"] },
  attention: { focusWindowMin: 12, breakStyle: "movement", movementHelps: true },
  comfort: { reading: "building", math: "on_grade" },
  modalities: ["visual", "hands-on"],
  supports: ["read-aloud", "AAC responses", "extended time", "sensory breaks"],
  motivators: ["dinosaurs", "space"],
  superpowers: ["pattern spotting", "memory"],
  supportAreas: ["writing stamina"],
};

describe("brain-clone profile adapter", () => {
  it("classifies supports into access-oriented categories", () => {
    expect(classifySupport("read-aloud")).toBe("accessibility");
    expect(classifySupport("AAC responses")).toBe("communication");
    expect(classifySupport("extended time")).toBe("attention_pacing");
    expect(classifySupport("sensory breaks")).toBe("sensory_support");
  });

  it("produces decisions across the right categories with honest provenance", () => {
    const decisions = profileToDecisions(profile, { hasIep: true });
    const cats = new Set(decisions.map((d) => d.category));
    expect(cats.has("strengths")).toBe(true);
    expect(cats.has("academic_starting_points")).toBe(true);
    expect(cats.has("accessibility")).toBe(true);
    expect(cats.has("communication")).toBe(true);
    expect(cats.has("tutor_strategies")).toBe(true);

    // every decision has provenance and passes the inference-integrity guard
    for (const d of decisions) {
      expect(d.provenance.sources.length).toBeGreaterThan(0);
      expect(inferenceIntegrityProblems(d)).toEqual([]);
    }

    // the tutor persona is an explicit AIVO inference, never a human source
    const persona = decisions.find((d) => d.id === "tutor_persona")!;
    expect(persona.provenance.isInference).toBe(true);
    expect(persona.provenance.sources.every((s) => s.source === "system_inference")).toBe(true);

    // IEP-on-file supports cite the IEP document
    const readAloud = decisions.find((d) => d.id === "support_read_aloud")!;
    expect(readAloud.provenance.sources.some((s) => s.source === "iep_document")).toBe(true);
  });

  it("localizes decision prose and known profile values while preserving provenance", () => {
    const translate = createTranslator({ locale: "es", messages: es, namespace: "brainNarration.decisions" });
    const mastery = createTranslator({ locale: "es", messages: es, namespace: "common.mastery" });
    const input = { ...profile, supports: ["read-aloud", "Apoyo que escribió la familia"], motivators: ["soccer", "space"] };
    const decisions = profileToDecisions(input, { hasIep: true, localization: { locale: "es", translate, mastery } });
    const support = decisions.find((d) => d.id === "support_read_aloud");
    expect(support?.title).toContain("Lectura en voz alta");
    expect(support?.provenance.sources.some((s) => s.source === "iep_document")).toBe(true);
    expect(decisions.find((d) => d.id === "motivation")?.summary).toContain("fútbol y el espacio");
    expect(decisions.find((d) => d.id === "start_reading")?.title).toBe("Punto de partida en lectura");
    expect(decisions.some((d) => d.title.includes("Apoyo que escribió la familia"))).toBe(true);
  });

  it("feeds a valid storyboard end-to-end", () => {
    const decisions = profileToDecisions(profile);
    const sb = buildStoryboard({
      learnerFirstName: "Sam",
      mode: "replay",
      decisions,
      visualSignature: { primaryHue: 210, accentHues: [330], pulseMs: 1400 },
    });
    expect(sb.completedStageCount).toBe(7);
    expect(sb.stages.find((s) => s.id === "finding_strengths")!.decisions.length).toBeGreaterThan(0);
    expect(sb.stages.find((s) => s.id === "adding_supports")!.decisions.length).toBeGreaterThan(0);
  });
});

describe("J4 real provenance", () => {
  const base = {
    learnerId: "l",
    tutorPersona: "Coach",
    sensory: { pattern: "Balanced", sensitivities: [] },
    attention: { focusWindowMin: 20, breakStyle: "Short break", movementHelps: false },
    comfort: { reading: "building", math: "building" },
    modalities: [],
    supports: ["visual timer"],
    motivators: ["space"],
    superpowers: ["space"],
    supportAreas: [],
  };
  const sourcesOf = (ds: ReturnType<typeof profileToDecisions>, id: string) =>
    ds.find((d) => d.id === id)!.provenance.sources.map((s) => s.source);

  it("cites the baseline only when it is complete", () => {
    const without = profileToDecisions(base, { completeSources: ["parent_report"] });
    expect(sourcesOf(without, "start_math")).toEqual(["parent_report"]);
    expect(sourcesOf(without, "strength_space")).toEqual(["parent_report"]);
    const withBaseline = profileToDecisions(base, { completeSources: ["parent_report", "learner_baseline"] });
    expect(sourcesOf(withBaseline, "start_math")).toEqual(["learner_baseline"]);
  });

  it("an unreported parent topic is shown as an AIVO inference, not a parent report", () => {
    const ds = profileToDecisions(
      { ...base, evidence: { sensoryReported: false, energyReported: false, interestsReported: true, guideChosen: false } },
      { completeSources: ["parent_report"] },
    );
    expect(sourcesOf(ds, "sensory_profile")).toEqual(["system_inference"]);
    expect(sourcesOf(ds, "attention_pacing")).toEqual(["system_inference"]);
    expect(ds.find((d) => d.id === "sensory_profile")!.provenance.isInference).toBe(true);
    expect(sourcesOf(ds, "motivation")).toEqual(["parent_report"]);
  });
});
