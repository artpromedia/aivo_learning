import { describe, expect, it } from "vitest";
import { getAllProductionItems } from "../production.js";
import { isK2Item, validateK2ChoiceMedia } from "../k2-choice-media.js";
import {
  scoreNumberLineResponse,
  scoreOrderingResponse,
  validateNumberLineItem,
  validateOrderingItem,
} from "../interactive-item-schema.js";

describe("K-2 serving bank choice media & Spanish translation status (LJ WS3)", () => {
  it("gives every K-2 serving item choice audio, icon/image ref, and altText, and records Spanish status for every item", () => {
    const items = getAllProductionItems();
    const k2Items = items.filter(isK2Item);
    expect(k2Items.length).toBeGreaterThanOrEqual(200);
    const issues = validateK2ChoiceMedia(items);
    expect(issues).toEqual([]);
  });

  it("validates and deterministically server-scores number_line items", () => {
    const spec = {
      kind: "number_line" as const,
      schemaVersion: 1 as const,
      min: 0,
      max: 1,
      tickStep: 0.25,
      targetValue: 0.75,
      tolerance: 0.05,
      prompt: "Place the marker at 3/4 on the number line.",
      audioScript: "Place the marker at three fourths on the number line.",
      altText: "Number line from 0 to 1 marked in quarters.",
    };
    expect(validateNumberLineItem(spec)).toEqual([]);
    expect(scoreNumberLineResponse(spec, 0.75).correct).toBe(true);
    expect(scoreNumberLineResponse(spec, 0.72).correct).toBe(true);
    expect(scoreNumberLineResponse(spec, 0.5).correct).toBe(false);
  });

  it("validates and deterministically server-scores ordering items", () => {
    const spec = {
      kind: "ordering" as const,
      schemaVersion: 1 as const,
      prompt: "Put the numbers in order from smallest to largest.",
      audioScript: "Put the numbers in order from smallest to largest.",
      directionLabel: "Smallest to largest",
      options: [
        { id: "a", label: "3", audioScript: "Three", altText: "Number 3" },
        { id: "b", label: "1", audioScript: "One", altText: "Number 1" },
        { id: "c", label: "2", audioScript: "Two", altText: "Number 2" },
      ],
      correctOrderIds: ["b", "c", "a"],
    };
    expect(validateOrderingItem(spec)).toEqual([]);
    expect(scoreOrderingResponse(spec, ["b", "c", "a"])).toEqual({
      correct: true,
      matchedPositions: 3,
      totalPositions: 3,
    });
    expect(scoreOrderingResponse(spec, ["a", "b", "c"])).toEqual({
      correct: false,
      matchedPositions: 0,
      totalPositions: 3,
    });
  });
});
