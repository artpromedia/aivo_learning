import * as React from "react";
import { render, screen, waitFor } from "@testing-library/react-native";

jest.mock("@/lib/api/baseline-new", () => {
  const actual = jest.requireActual("@/lib/api/baseline-new");
  return {
    ...actual,
    getBaselinePlacements: jest.fn(),
  };
});

import { BaselineResult } from "@mobile/components/BaselineResult";
import * as baselineApi from "@/lib/api/baseline-new";

const getPlacementsMock = baselineApi.getBaselinePlacements as unknown as jest.Mock;

describe("BaselineResult — C5 distinct statuses", () => {
  beforeEach(() => {
    getPlacementsMock.mockReset();
    getPlacementsMock.mockResolvedValue({
      status: "success",
      data: {
        learnerId: "l-ada",
        gradeBand: "5",
        baselineCompletedAt: "2026-11-16T00:00:00Z",
        measuredBand: "5",
        deliveryLevelsStatus: {
          math: "sufficient",
          coding: "provisional",
          art: "deferred",
          writing: "insufficient_items",
          music: "not_measured",
          social: "observation",
        },
        transitionedFromPreK: null,
        placementSource: "baseline_theta",
        placements: [
          { subjectKey: "math", tutorSlug: "nova", status: "sufficient", reason: null, deliveryBand: "3", confidence: 0.9, itemsSeen: 6 },
          { subjectKey: "coding", tutorSlug: "pixel", status: "provisional", reason: "se_above_stop", deliveryBand: "4", confidence: 0.4, itemsSeen: 4 },
          { subjectKey: "art", tutorSlug: "muse", status: "deferred", reason: "deferred_by_adult", deliveryBand: "5", confidence: null, itemsSeen: 0 },
          { subjectKey: "writing", tutorSlug: "quill", status: "insufficient_items", reason: "no_independent_evidence", deliveryBand: "5", confidence: null, itemsSeen: 2 },
          { subjectKey: "music", tutorSlug: "cadence", status: "not_measured", reason: "no_items_in_bank", deliveryBand: "5", confidence: null, itemsSeen: 0 },
          { subjectKey: "social", tutorSlug: "harmony", status: "observation", reason: null, deliveryBand: null, confidence: null, itemsSeen: 1 },
        ],
      },
    });
  });

  it("parent view renders distinct copy for sufficient, provisional, deferred, insufficient_items, not_measured, and observation", async () => {
    render(<BaselineResult learnerId="l-ada" name="Ada" audience="parent" onContinue={jest.fn()} />);
    await waitFor(() => expect(screen.getByTestId("baseline-result-nova-sufficient")).toBeTruthy());
    expect(screen.getByText(/Nova starts at Level 3/)).toBeTruthy();
    expect(screen.getByTestId("baseline-result-pixel-provisional")).toBeTruthy();
    expect(screen.getByText(/Pixel starts provisionally at Level 4 — more items needed/)).toBeTruthy();
    expect(screen.getByTestId("baseline-result-muse-deferred")).toBeTruthy();
    expect(screen.getByText(/Muse starts at class level for now — placement is deferred/)).toBeTruthy();
    expect(screen.getByTestId("baseline-result-quill-insufficient_items")).toBeTruthy();
    expect(screen.getByText(/No independent answers recorded yet/)).toBeTruthy();
    expect(screen.getByTestId("baseline-result-cadence-not_measured")).toBeTruthy();
    expect(screen.getByTestId("baseline-result-harmony-observation")).toBeTruthy();
  });

  it("learner view renders calm provisional and deferred copy without grade comparisons", async () => {
    render(<BaselineResult learnerId="l-ada" name="Ada" audience="learner" onContinue={jest.fn()} />);
    await waitFor(() => expect(screen.getByTestId("baseline-result-nova-sufficient")).toBeTruthy());
    expect(screen.getByText(/Nova starts you at Level 3/)).toBeTruthy();
    expect(screen.getByText(/Pixel starts you around Level 4 \(early check\)/)).toBeTruthy();
    expect(screen.getByText(/Muse starts with you today and will check your level later/)).toBeTruthy();
    expect(screen.queryByText(/grade \d|grade level|below/i)).toBeNull();
  });
});
