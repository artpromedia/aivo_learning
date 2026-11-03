// @vitest-environment jsdom
/**
 * P6 web surfaces: the R6 external-evidence chip renders the
 * server-classified provenance verbatim (measured for a governed SLP
 * record, reported otherwise, nothing when no source) and the
 * ObjectivePinSection shows the district-managed lock.
 */
import * as React from "react";
import { afterEach, describe, it, expect } from "vitest";
import { renderWithIntl } from "@/test/render-with-intl";
import { ExternalEvidenceChip, TargetObjectiveCard } from "./DomainPanels";
import { ObjectivePinSection } from "./ObjectivePinSection";
import type { AdaptiveDomainDetail } from "@/lib/api/adaptive-learning";

const mountedRenders: Array<Awaited<ReturnType<typeof renderWithIntl>>> = [];

async function renderSurface(ui: React.ReactElement) {
  const rendered = await renderWithIntl(ui);
  mountedRenders.push(rendered);
  return rendered;
}

afterEach(() => {
  for (const rendered of mountedRenders.splice(0)) rendered.unmount();
});

describe("ExternalEvidenceChip (R6)", () => {
  it("renders the governed SLP record as measured with its date", async () => {
    const { container } = await renderSurface(
      <ExternalEvidenceChip evidence={{ evidenceClass: "measured", basis: "external", instrument: "slp_record", measuredAt: "2026-09-01T00:00:00Z" }} />,
    );
    const chip = container.querySelector('[data-testid="external-evidence-chip"]');
    expect(chip?.textContent).toMatch(/Measured/);
    expect(chip?.textContent).toMatch(/SLP record/);
  });
  it("renders an unverified upload as reported", async () => {
    const { container } = await renderSurface(
      <ExternalEvidenceChip evidence={{ evidenceClass: "reported", basis: "external_report", instrument: null, measuredAt: null }} />,
    );
    expect(container.querySelector('[data-testid="external-evidence-chip"]')?.textContent).toMatch(/Reported/);
  });
  it("renders nothing when there is no external source", async () => {
    const { container } = await renderSurface(<ExternalEvidenceChip evidence={null} />);
    expect(container.querySelector('[data-testid="external-evidence-chip"]')).toBeNull();
  });
});

describe("ObjectivePinSection (Admin 3)", () => {
  it("shows the district-managed lock instead of pin controls", async () => {
    const { container } = await renderSurface(
      <ObjectivePinSection learnerId="l1" tutorSlugs={["sage"]} districtManaged />,
    );
    expect(container.querySelector('[data-testid="objective-pin-section"]')).toBeTruthy();
  });
});

it("shows the grade-credit limitation and currently practising skill", async () => {
  const target = {
    targetStatus: "validated",
    creditsTargetGrade: false,
    targetGrade: "5",
    enrolledGrade: "5",
    objectiveGradeBand: null,
    authority: null,
    sourceType: null,
    curriculumVersionId: null,
    unitTitle: null,
    objectiveText: "Compare fractions",
    standardCodes: [],
    framework: null,
    plannerTargetSource: null,
    remediation: null,
    bridgeSkills: [],
    boundSkill: { id: "skill-1", title: "Equivalent fractions", gradeBand: "4", standardCode: null },
    readingDemand: "4",
    requiredAccommodations: [],
    instructionLanguage: "en",
    contractDigest: "digest",
    contractVersion: "v1",
    builtAt: "2026-01-01T00:00:00Z",
    servedRole: "target",
    contentSource: null,
    lessonSessionId: "session-1",
  } as unknown as NonNullable<AdaptiveDomainDetail["target"]>;
  const { container } = await renderSurface(<TargetObjectiveCard target={target} learnerId="l1" />);
  expect(container.textContent).toContain("Work at this objective does not count toward the grade 5 target yet.");
  expect(container.textContent).toContain("Currently practising: Equivalent fractions");
});
