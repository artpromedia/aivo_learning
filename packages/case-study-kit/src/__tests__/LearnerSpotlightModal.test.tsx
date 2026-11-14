import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, vi } from "vitest";
import { LearnerSpotlightModal } from "../components/LearnerSpotlightModal";
import { getValidatedCaseStudyPayload } from "../payload";
import {
  getFeaturedLearner,
  getSpotlightTestimonialForLearner,
} from "../selectors";

describe("LearnerSpotlightModal interactive Before/After Case Card", () => {
  afterEach(() => {
    cleanup();
  });

  const payload = getValidatedCaseStudyPayload();
  const sampleLearner = getFeaturedLearner(payload);
  const sampleCheckin = payload.monitoring_checkins_feed[0];
  const pathwayTestimonial = getSpotlightTestimonialForLearner(
    payload.parent_testimonials,
    sampleLearner
  );

  test("renders 5-domain radar polygon, unlinked pathway parent voice, Shift Bars toggle, and keyboard nav", () => {
    const onClose = vi.fn();
    const onNavigate = vi.fn();

    render(
      <LearnerSpotlightModal
        learner={sampleLearner}
        checkinEvent={sampleCheckin}
        pathwayTestimonial={pathwayTestimonial}
        onClose={onClose}
        onNavigate={onNavigate}
      />
    );

    expect(screen.getByTestId("learner-spotlight-modal")).toBeTruthy();
    expect(screen.getByTestId("spotlight-radar-svg")).toBeTruthy();
    expect(screen.getByTestId("spotlight-pathway-parent-voice").textContent).toContain(
      `Unlinked pathway perspective • Not tied to ${sampleLearner.learner_id}`
    );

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
