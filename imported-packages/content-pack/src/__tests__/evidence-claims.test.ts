// task-support@v1 evidence-claim rule (validateContentPack). Deep imports,
// like content-pack.test.ts, so the seed registry gate stays separate.
import { describe, it, expect } from "vitest";
import { validateContentPack } from "../validate.js";
import type { Activity, ContentPack } from "../types.js";

function pack(subject: ContentPack["subject"], activity: Activity): ContentPack {
  return {
    id: "p", title: "P", version: "1.0.0", schemaVersion: 1, subject, gradeBand: "K", skillGraphRefs: [],
    publisher: { name: "AIVO" }, license: "CC-BY-4.0", publishedAt: "2026-09-01T00:00:00Z",
    assets: [], activities: [activity],
  };
}

const builder: Activity = {
  id: "w1",
  title: "Build the sentence",
  skillId: "ccss-writing.K.W.1",
  type: "drag_drop",
  phase: "independent_practice",
  prompt: "Drag the cards in order to make: 'I like the park.'",
  difficulty: "core",
  choices: [
    { id: "a", label: "I", value: "slot-1" },
    { id: "b", label: "like", value: "slot-2" },
    { id: "c", label: "the", value: "slot-3" },
    { id: "d", label: "park", value: "slot-4" },
  ],
};

const codes = (p: ContentPack) => validateContentPack(p).map((i) => i.code);

describe("evidence claims (falsely generative / falsely independent)", () => {
  it("T07: an independent activity that prints its own ordered answer must say it is reconstruction", () => {
    expect(codes(pack("writing", builder))).toContain("answer_supplied_in_prompt");
    const honest = { ...builder, evidenceClaim: { demand: "reconstruction" as const, note: "model reconstruction" } };
    expect(codes(pack("writing", honest))).not.toContain("answer_supplied_in_prompt");
  });
  it("an activity that supplies its answer can never claim independent generation", () => {
    const overclaim = { ...builder, evidenceClaim: { demand: "independent_generation" as const, note: "x" } };
    expect(codes(pack("writing", overclaim))).toContain("claim_exceeds_elicited_demand");
  });
  it("the same sentence task without the answer in the prompt is not flagged", () => {
    expect(codes(pack("writing", { ...builder, prompt: "Look at the picture. Build a sentence about it." }))).toEqual([]);
  });
  it("a printed spoken answer in a summative is flagged too", () => {
    const voice: Activity = {
      id: "v1", title: "Say it", skillId: "asha.school.syn.complex", type: "voice", phase: "summative", difficulty: "core",
      prompt: "Say: 'we left because it rained'.", expectedAnswer: "we left because it rained",
    };
    expect(codes(pack("speech", voice))).toContain("answer_supplied_in_prompt");
  });
  it("T17: a connector-only variant of a combining task must declare what it now elicits", () => {
    const combine: Activity = {
      id: "c1", title: "Combine", skillId: "asha.school.syn.complex", type: "voice", phase: "guided_practice", difficulty: "core",
      prompt: "Join 'We left.' and 'It rained.' with because.", expectedAnswer: "we left because it rained",
      adaptations: { functioningLevels: ["LOW_VERBAL"], variants: { LOW_VERBAL: { prompt: "Say just the joining word.", responseMode: "single_word", supports: [] } } },
    };
    expect(codes(pack("speech", combine))).toContain("variant_changes_demand_unclaimed");
    const claimed: Activity = {
      ...combine,
      adaptations: { functioningLevels: ["LOW_VERBAL"], variants: { LOW_VERBAL: { prompt: "Say just the joining word.", responseMode: "single_word", supports: [], evidenceClaim: { demand: "recognition", note: "connector only" } } } },
    };
    expect(codes(pack("speech", claimed))).not.toContain("variant_changes_demand_unclaimed");
  });
  it("where language is an access layer, a one-word variant keeps the concept claim (no flag)", () => {
    const science: Activity = {
      id: "s1", title: "Explain", skillId: "ngss.k.ps2", type: "voice", phase: "formative_check", difficulty: "core",
      prompt: "Why did the boat float?", expectedAnswer: "it is light and pushes water away",
      adaptations: { functioningLevels: ["LOW_VERBAL"], variants: { LOW_VERBAL: { prompt: "One word: light or heavy?", responseMode: "single_word", supports: [] } } },
    };
    expect(codes(pack("science", science))).toEqual([]);
    // Articulation is not sentence formulation either.
    const artic = { ...science, skillId: "asha.early.artic.initial", prompt: "Name the pictures." };
    expect(codes(pack("speech", artic))).toEqual([]);
  });
});
