import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { getValidatedCaseStudyPayload } from "../payload";
import { verifyTestimonialSafety } from "../types";
import { ParentTestimonialsSection } from "../components/ParentTestimonialsSection";

describe("De-Identified Parent Testimonials — Privacy, FTC Provenance & Sync Filtering", () => {
  afterEach(() => {
    cleanup();
  });

  const payload = getValidatedCaseStudyPayload();

  test("passes verifyTestimonialSafety on calibrated seed testimonials without false positives", () => {
    expect(payload.parent_testimonials).toHaveLength(6);
    expect(() => verifyTestimonialSafety(payload.parent_testimonials)).not.toThrow();
  });

  test("blocks cross-attribute triangulation tokens, partner names, single-grade PII, and learner_id foreign keys", () => {
    const base = structuredClone(payload.parent_testimonials);

    const badLocation = structuredClone(base);
    badLocation[0].redacted_quote = "After relocating to Doha, routines stabilized.";
    expect(() => verifyTestimonialSafety(badLocation)).toThrow(/Testimonial PII Violation/i);

    const badGender = structuredClone(base);
    badGender[0].redacted_quote = "Watching my son finish assignments changed our evenings.";
    expect(() => verifyTestimonialSafety(badGender)).toThrow(/Testimonial PII Violation/i);

    const badPartner = structuredClone(base);
    badPartner[0].redacted_quote = "The Rewired team recommended six-minute sprints.";
    expect(() => verifyTestimonialSafety(badPartner)).toThrow(/Testimonial PII Violation/i);

    const badSingleGrade = structuredClone(base);
    badSingleGrade[0].redacted_quote = "Starting Grade 4 felt manageable.";
    expect(() => verifyTestimonialSafety(badSingleGrade)).toThrow(/Testimonial PII Violation/i);

    const badOrdinalGrade = structuredClone(base);
    badOrdinalGrade[0].redacted_quote = "As a 4th grader, reading became calmer.";
    expect(() => verifyTestimonialSafety(badOrdinalGrade)).toThrow(/Testimonial PII Violation/i);

    const badTwinId = structuredClone(base);
    (badTwinId[0] as unknown as Record<string, unknown>).learner_id = "LRN-1531";
    expect(() => verifyTestimonialSafety(badTwinId)).toThrow(/unwhitelisted \/ foreign-key/i);
  });

  test("renders de-identified pilot parent testimonial disclosure and hides raw consent hashes", () => {
    const { container } = render(
      <ParentTestimonialsSection
        testimonials={payload.parent_testimonials}
        activeProfile="ALL"
        onSelectProfile={() => {}}
      />
    );

    expect(screen.getByTestId("testimonial-provenance-banner").textContent).toMatch(
      /These testimonials come from parents who took part in the Aivo pilot\. Identifying details have been removed\./i
    );
    expect(container.textContent).not.toMatch(/synthesized from pilot check-in notes/i);
    expect(container.textContent).not.toMatch(/preview-sha256|release-sha256/i);
  });

  test("retains verified guardian release status without exposing internal consent hashes", () => {
    const verifiedList = payload.parent_testimonials.map((t) => ({
      ...t,
      verification_status: "VERIFIED_GUARDIAN_CONSENT" as const,
    }));

    const { container } = render(
      <ParentTestimonialsSection
        testimonials={verifiedList}
        activeProfile="ALL"
        onSelectProfile={() => {}}
      />
    );

    expect(screen.getByTestId("testimonial-provenance-banner").textContent).toMatch(
      /parents who took part in the Aivo pilot/i
    );
    expect(container.textContent).not.toMatch(/preview-sha256|release-sha256/i);
  });

  test("synchronizes active profile filter and quantitative callout", () => {
    const onSelect = vi.fn();
    const dyslexiaOutcome = payload.disability_profile_outcomes.find(
      (p) => p.learning_profile === "Dyslexia & Reading SLD"
    );

    render(
      <ParentTestimonialsSection
        testimonials={payload.parent_testimonials}
        activeProfile="Dyslexia & Reading SLD"
        onSelectProfile={onSelect}
        profileOutcome={dyslexiaOutcome}
      />
    );

    expect(screen.getByTestId("synchronized-profile-callout").textContent).toContain("45.6 → 63.8");
    expect(screen.getByTestId("testimonial-card-PT-02")).toBeTruthy();
    expect(screen.queryByTestId("testimonial-card-PT-01")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /All Pathways/i }));
    expect(onSelect).toHaveBeenCalledWith("ALL");
  });
});
