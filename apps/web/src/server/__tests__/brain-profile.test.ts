/**
 * Brain-profile derivation — a brand-new web-DB learner gets a real,
 * learner-specific profile from their parent assessment; a learner with a
 * brain_states row gets that data merged in. Pure-function tests (no DB).
 */
import { describe, it, expect } from "vitest";
import { deriveBrainProfile } from "../services/brain/derive-profile";

const answers = {
  "focus.subjects": ["math", "reading"],
  "interests.interests": ["space", "building"],
  "sensory.sensory": ["loudNoises", "brightLights", "crowds", "textures"],
  "energy.focus": ["movementBreaks", "shortTasks", "visualTimer"],
  "comfort.reading_comfort": "buildingLevel",
  "comfort.math_comfort": "loves",
  "goals.goals": ["readingConfidence", "stayingFocused"],
};

describe("deriveBrainProfile from a parent assessment (no brain_states yet)", () => {
  const p = deriveBrainProfile("liam", { answers });

  it("derives sensory sensitivities + a pattern", () => {
    expect(p.sensory.sensitivities).toEqual(["Loud noises", "Bright lights", "Crowded spaces", "Certain textures"]);
    expect(p.sensory.pattern).toBe("Highly sensitive");
  });
  it("derives attention from the energy section", () => {
    expect(p.attention.movementHelps).toBe(true);
    expect(p.attention.breakStyle).toBe("Movement break");
    expect(p.attention.focusWindowMin).toBe(10); // shortTasks → shorter window
  });
  it("maps comfort self-report to bands", () => {
    expect(p.comfort.reading).toBe("building");
    expect(p.comfort.math).toBe("advanced"); // "loves"
  });
  it("uses interests as superpowers, goals as support areas, and picks a tutor", () => {
    expect(p.superpowers).toEqual(["Space", "Building"]);
    expect(p.supportAreas).toEqual(["Reading confidence", "Staying focused"]);
    expect(p.tutorPersona).toBe("Nova"); // first focus subject = math
    expect(p.status).toBe("pending_review");
  });
});

describe("deriveBrainProfile merges an existing brain_states row", () => {
  it("prefers stored mastery, accommodations, tutor, and approval", () => {
    const p = deriveBrainProfile("liam", {
      answers,
      brainState: {
        masteryLevels: { reading: 0.71, math: 0.45 },
        accommodations: ["extended_time", "text_to_speech"],
        activeTutors: ["sage", "nova"],
        sensoryProfile: { pattern: "sound-sensitive", sensitivities: ["Sound"] },
        approvalStatus: "approved",
      },
    });
    expect(p.comfort.reading).toBe("on_grade"); // 0.71
    expect(p.comfort.math).toBe("building"); // 0.45
    expect(p.supports).toEqual(["extended_time", "text_to_speech"]);
    expect(p.tutorPersona).toBe("sage");
    expect(p.sensory.pattern).toBe("sound-sensitive");
    expect(p.status).toBe("approved");
  });
});

describe("deriveBrainProfile tolerates an empty learner", () => {
  it("returns safe defaults", () => {
    const p = deriveBrainProfile("new", {});
    expect(p.tutorPersona).toBe("Nova");
    expect(p.sensory.pattern).toBe("Balanced");
    expect(p.superpowers).toEqual([]);
    expect(p.status).toBe("pending_review");
  });
});

describe("M04 — evidence flags keep conclusions honest", () => {
  it("a fully answered assessment marks every basis as reported", () => {
    const p = deriveBrainProfile("liam", { answers });
    expect(p.evidence).toEqual({
      sensoryReported: true,
      energyReported: true,
      interestsReported: true,
      guideChosen: true,
    });
  });

  it("an empty assessment yields defaults FLAGGED as unreported — never individualized findings", () => {
    const p = deriveBrainProfile("nova-kid", { answers: {} });
    expect(p.evidence).toEqual({
      sensoryReported: false,
      energyReported: false,
      interestsReported: false,
      guideChosen: false,
    });
    // The defaults still exist for the engine — but nothing marks them as
    // this child's reported traits.
    expect(p.attention.focusWindowMin).toBe(20);
    expect(p.sensory.sensitivities).toEqual([]);
  });

  it("two differently-answered learners derive DIFFERENT supported conclusions", () => {
    const a = deriveBrainProfile("a", { answers });
    const b = deriveBrainProfile("b", {
      answers: {
        "focus.subjects": ["science"],
        "interests.interests": ["music"],
        "energy.focus": ["quietSpace"],
        "sensory.sensory": ["smells"],
      },
    });
    expect(a.attention.focusWindowMin).not.toBe(b.attention.focusWindowMin);
    expect(a.attention.breakStyle).not.toBe(b.attention.breakStyle);
    expect(a.tutorPersona).not.toBe(b.tutorPersona);
    expect(a.sensory.sensitivities).not.toEqual(b.sensory.sensitivities);
  });

  it("a stored sensory profile counts as reported evidence", () => {
    const p = deriveBrainProfile("liam", {
      answers: {},
      brainState: { sensoryProfile: { pattern: "Sensitive", sensitivities: ["Loud noises"] } },
    });
    expect(p.evidence?.sensoryReported).toBe(true);
  });
});
