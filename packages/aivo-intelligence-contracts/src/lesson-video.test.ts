import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import {
  LESSON_VIDEO_CONTRACT_SCHEMAS,
  generatedOverviewExtensionWireSchema,
  overviewShotListWireSchema,
  shotReviewVerdictWireSchema,
  videoClipJobRequestWireSchema,
} from "./schema.js";

type ContractName = keyof typeof LESSON_VIDEO_CONTRACT_SCHEMAS;
type WireContractName = Extract<ContractName, `${string}Wire`>;

interface GoldenCase {
  contract: WireContractName;
  label: string;
  valid: boolean;
  payload: unknown;
}

const golden = JSON.parse(readFileSync(
  new URL("../schemas/golden/lesson-video.cases.json", import.meta.url),
  "utf8",
)) as { cases: GoldenCase[] };

/** Mirror test payload keys into TypeScript casing without changing values. */
function camelCaseKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(camelCaseKeys);
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [
    key.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase()),
    camelCaseKeys(item),
  ]));
}

function example(contract: WireContractName): unknown {
  const sample = golden.cases.find((testCase) => testCase.contract === contract && testCase.valid);
  if (!sample) throw new Error(`No valid fixture for ${contract}`);
  return sample.payload;
}

describe("lesson video contracts", () => {
  it.each(golden.cases)("$contract: $label", ({ contract, payload, valid }) => {
    const camelName = contract.slice(0, -4) as ContractName;
    expect(LESSON_VIDEO_CONTRACT_SCHEMAS[contract].safeParse(payload).success).toBe(valid);
    expect(LESSON_VIDEO_CONTRACT_SCHEMAS[camelName].safeParse(camelCaseKeys(payload)).success).toBe(valid);
    if (valid) {
      expect(LESSON_VIDEO_CONTRACT_SCHEMAS[contract].safeParse(camelCaseKeys(payload)).success).toBe(false);
    }
  });

  it("bounds every extension list and the chunk length", () => {
    const extension = generatedOverviewExtensionWireSchema.parse(example("GeneratedOverviewExtensionWire"));
    const [idea] = extension.ideas;
    const [workedExample] = extension.worked_examples;
    const [misconception] = extension.misconceptions;
    for (const additions of [
      { ideas: Array.from({ length: 5 }, () => idea) },
      { ideas: [{ ...idea, chunks: Array.from({ length: 7 }, () => "one chunk") }] },
      { ideas: [{ ...idea, chunks: ["a".repeat(161)] }] },
      { worked_examples: Array.from({ length: 4 }, () => workedExample) },
      { misconceptions: Array.from({ length: 4 }, () => misconception) },
      { connections: ["one", "two", "three"] },
    ]) {
      expect(generatedOverviewExtensionWireSchema.safeParse({ ...extension, ...additions }).success).toBe(false);
    }
  });

  it("rejects unknown nested fields and unverifiable provenance", () => {
    const extension = generatedOverviewExtensionWireSchema.parse(example("GeneratedOverviewExtensionWire"));
    expect(generatedOverviewExtensionWireSchema.safeParse({
      ...extension,
      level: { ...extension.level, learner_id: "test-only" },
    }).success).toBe(false);
    expect(generatedOverviewExtensionWireSchema.safeParse({
      ...extension,
      provenance: { ...extension.provenance, verifier_model_ref: null },
    }).success).toBe(false);
  });

  it("permits no more than four five-second shots from the closed motion vocabulary", () => {
    const shotList = overviewShotListWireSchema.parse(example("OverviewShotListWire"));
    const [shot] = shotList.shots;
    for (const shots of [
      Array.from({ length: 5 }, (_, index) => ({ ...shot, shot_id: `shot-${index}` })),
      [{ ...shot, motion: "roll_uphill" }],
      [{ ...shot, duration_s: 6 }],
      [{ ...shot, seed: 1.5 }],
    ]) {
      expect(overviewShotListWireSchema.safeParse({ ...shotList, shots }).success).toBe(false);
    }
    const verdict = shotReviewVerdictWireSchema.parse(example("ShotReviewVerdictWire"));
    expect(shotReviewVerdictWireSchema.safeParse({ ...verdict, reasons: ["free-form reason"] }).success).toBe(false);
  });

  it("accepts only supported resolution, frame count and steps on the video route", () => {
    const request = videoClipJobRequestWireSchema.parse(example("VideoClipJobRequestWire"));
    for (const additions of [
      { steps: 5 },
      { frames: 80 },
      { resolution: "1920x1080" },
      { keyframe: { ...request.keyframe, sha256: "placeholder" } },
    ]) {
      expect(videoClipJobRequestWireSchema.safeParse({ ...request, ...additions }).success).toBe(false);
    }
  });
});
