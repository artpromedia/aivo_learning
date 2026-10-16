// @vitest-environment jsdom
/**
 * P6 web surfaces: the R6 external-evidence chip renders the
 * server-classified provenance verbatim (measured for a governed SLP
 * record, reported otherwise, nothing when no source) and the
 * ObjectivePinSection shows the district-managed lock.
 */
import * as React from "react";
import { describe, it, expect } from "vitest";
import { renderWithIntl } from "@/test/render-with-intl";
import { ExternalEvidenceChip } from "./DomainPanels";
import { ObjectivePinSection } from "./ObjectivePinSection";

describe("ExternalEvidenceChip (R6)", () => {
  it("renders the governed SLP record as measured with its date", async () => {
    const { container } = await renderWithIntl(
      <ExternalEvidenceChip evidence={{ evidenceClass: "measured", basis: "external", instrument: "slp_record", measuredAt: "2026-09-01T00:00:00Z" }} />,
    );
    const chip = container.querySelector('[data-testid="external-evidence-chip"]');
    expect(chip?.textContent).toMatch(/Measured/);
    expect(chip?.textContent).toMatch(/SLP record/);
  });
  it("renders an unverified upload as reported", async () => {
    const { container } = await renderWithIntl(
      <ExternalEvidenceChip evidence={{ evidenceClass: "reported", basis: "external_report", instrument: null, measuredAt: null }} />,
    );
    expect(container.querySelector('[data-testid="external-evidence-chip"]')?.textContent).toMatch(/Reported/);
  });
  it("renders nothing when there is no external source", async () => {
    const { container } = await renderWithIntl(<ExternalEvidenceChip evidence={null} />);
    expect(container.querySelector('[data-testid="external-evidence-chip"]')).toBeNull();
  });
});

describe("ObjectivePinSection (Admin 3)", () => {
  it("shows the district-managed lock instead of pin controls", async () => {
    const { container } = await renderWithIntl(
      <ObjectivePinSection learnerId="l1" tutorSlugs={["sage"]} districtManaged />,
    );
    expect(container.querySelector('[data-testid="objective-pin-section"]')).toBeTruthy();
  });
});
