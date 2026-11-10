import { expect, it } from "vitest";
import { workshopCases } from "./muse-workshop-cases.js";
import { generateFrameModel, frameModelSchema, deriveFrame, frameAnswer, renderFrame, FRAME_FOCUSES } from "../../src/teaching/domains/muse-frame.js";

workshopCases({ kind: "frame_sequence", focuses: FRAME_FOCUSES, generate: generateFrameModel, schema: frameModelSchema, derive: deriveFrame, answer: frameAnswer, render: renderFrame, invalidateCreate: d => { d.crops.forEach((c: any) => { c.x = 235; c.w = 1; }); d.phases[11] = 180; d.glare = true; d.order = [0,2,1,3]; } });

it("derives the thirds crossing from the pictured feature geometry", () => {
  const m = generateFrameModel({ focus: "thirds", scenario: "garden", gradeBand: "35" }, "thirds");
  const data = structuredClone(m.guided.state.data);
  expect(deriveFrame(data).intersection).toBe("upper-left");
  data.subjectBox.x = 145;
  expect(deriveFrame(data).intersection).toBe("upper-right");
  expect(frameAnswer(data, "thirds")).toBe("Upper-right grid crossing");
});

it("clips the actual setting geometry instead of redrawing a closed cropped box", () => {
  const m = generateFrameModel({ focus: "crop_subject", scenario: "garden", gradeBand: "35" }, "setting");
  const setting = m.guided.state.visual[2]!.marks.find(mark => mark.fill === "#cbd5e1")!;
  expect(setting.clip).toBeDefined();
  expect(setting.x + setting.w).toBeGreaterThan(setting.clip!.x + setting.clip!.w);
});

it("checks suitability for the stated question, not whether a distractor is ever factual", () => {
  const m = generateFrameModel({ focus: "crop_subject", scenario: "garden", gradeBand: "35" }, "intention");
  expect(m.guided.state.derived.subjectKept[1]).toBe(true);
  expect(m.misconception.prompt).toContain("best answer the stated question");
  expect(m.misconception.claimHolds).toBe(false);
});
