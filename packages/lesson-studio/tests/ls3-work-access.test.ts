import { expect, it } from "vitest";
import { lessonPresentationSchema } from "../src/served";
import { emptyStudioWork, studioSubmittedWorkSchema, studioWorkSchema } from "../src/work";

it("retains ordered AAC symbols in both the durable draft and the submitted answer", () => {
  const message = [{ id: "want", label: "want" }, { id: "river", label: "river" }];
  const work = { ...emptyStudioWork(), fields: { answer: "want river" }, aacSymbols: { answer: message } };
  for (const contract of [studioWorkSchema, studioSubmittedWorkSchema]) {
    expect(contract.parse(work).aacSymbols?.answer).toEqual(message);
    expect(contract.parse(emptyStudioWork()).aacSymbols).toBeUndefined();
    expect(contract.safeParse({ ...work, aacSymbols: { answer: Array(65).fill(message[0]) } }).success).toBe(false);
  }
});

it("retains actual functioning level and timing supports in the served contract without inferring from grade", () => {
  const legacy = { chunkSize: 1, readAloud: true, inputModes: ["aac"], reducedMotion: true, focusMode: false };
  expect(lessonPresentationSchema.parse(legacy)).not.toHaveProperty("functioningLevel");
  const current = { ...legacy, functioningLevel: "NON_VERBAL", switchScan: true, extraWaitTime: true };
  expect(lessonPresentationSchema.parse(current)).toEqual(current);
  expect(lessonPresentationSchema.safeParse({ ...current, functioningLevel: "Grade 7" }).success).toBe(false);
});
