import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { vi } from "vitest";
import { LearnerSpotlightModal } from "../components/LearnerSpotlightModal";
import { getValidatedCaseStudyPayload } from "../payload";

describe("LearnerSpotlightModal interactive Before/After Case Card", () => {
  const payload = getValidatedCaseStudyPayload();
  const sampleLearner = payload.blended_learner_summaries[0];
  const sampleCheckin = payload.monitoring_checkins_feed[0];

  test("renders 5-domain radar polygon by default, toggles to shift bars, and supports keyboard navigation", () => {
    const onClose = vi.fn();
    const onNavigate = vi.fn();

    render(
      <LearnerSpotlightModal
        learner={sampleLearner}
        checkinEvent={sampleCheckin}
        onClose={onClose}
        onNavigate={onNavigate}
      />
    );

    expect(screen.getByTestId("learner-spotlight-modal")).toBeTruthy();
    expect(screen.getByTestId("spotlight-radar-svg")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Shift Bars/i }));
    expect(screen.getByTestId("spotlight-bars-view")).toBeTruthy();

    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(onNavigate).toHaveBeenCalledWith("next");

    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(onNavigate).toHaveBeenCalledWith("prev");

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
