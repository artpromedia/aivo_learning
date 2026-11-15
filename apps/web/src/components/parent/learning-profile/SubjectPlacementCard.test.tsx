// @vitest-environment jsdom
/**
 * SubjectPlacementCard — render-level honesty (D01 16 / 03 / 24):
 *   • a band placement renders its range label and NEVER exactGradeEquivalent;
 *   • a point renders its calibrated value only under a valid artifact
 *     (test-only says so), and degrades to band / "not yet measured" otherwise;
 *   • the "with supports" level shows only when the placement carries
 *     supportedEvidence — never the 1.0 currentSupportedLevel alone;
 *   • ELA renders both subdomains; a missing one is "Not yet measured", never
 *     its sibling's value.
 */
import { afterEach, describe, expect, it } from "vitest";
import * as React from "react";
import {
  familyMathPlacementFixture,
  familyReadingPlacementFixture,
} from "@aivo/aivo-intelligence-contracts/fixtures";
import type { FamilyAcademicPlacementV2, MeasurementClaim } from "@aivo/aivo-intelligence-contracts";
import { messagesFor, renderWithIntl, WEB_LOCALES, type IntlRender } from "@/test/render-with-intl";
import { subdomainRows } from "@/lib/family/learning-profile-model";
import { ElaPlacementCard, MathPlacementCard } from "./SubjectPlacementCard";

let r: IntlRender | null = null;
afterEach(() => {
  r?.unmount();
  r = null;
});

const pointClaim: MeasurementClaim = {
  kind: "point",
  value: 5.5,
  lower: 5.0,
  upper: 6.0,
  resolution: 0.5,
  unit: "grade_equivalent",
  bandLabel: null,
  storedPolicyLevel: null,
  reason: "calibrated",
  artifact: null,
};

const withPoint = (scope: "test_only" | "production"): FamilyAcademicPlacementV2 => ({
  ...familyMathPlacementFixture,
  precision: pointClaim,
  calibrationArtifact:
    scope === "test_only"
      ? { artifactId: "art-1", scope: "test_only" }
      : { artifactId: "art-1", scope: "production", approvedAt: "2026-09-01T00:00:00Z" },
});

describe("MathPlacementCard — precision honesty", () => {
  it("band placement: renders the range, the band note, and never exactGradeEquivalent", async () => {
    const p: FamilyAcademicPlacementV2 = { ...familyMathPlacementFixture, exactGradeEquivalent: "5.1" };
    r = await renderWithIntl(
      <MathPlacementCard placement={p} coverage={{ state: "provisional", subdomains: null }} learnerName="Sam" onOpenEvidence={() => {}} />,
    );
    const text = r.container.textContent ?? "";
    expect(text).toContain("Grades 4-6 (range)");
    expect(text).toContain("A working range, not an exact grade.");
    expect(text).not.toContain("5.1");
    expect(r.intlErrors).toEqual([]);
  });

  it("test-only point: renders the value and the test-only contract label", async () => {
    r = await renderWithIntl(
      <MathPlacementCard placement={withPoint("test_only")} coverage={{ state: "provisional", subdomains: null }} learnerName="Sam" onOpenEvidence={() => {}} />,
    );
    const text = r.container.textContent ?? "";
    expect(text).toContain("5.5");
    expect(text).toContain("(test-only contract)");
    expect(r.container.querySelector('[data-precision="pointTestOnly"]')).not.toBeNull();
  });

  it("production point with an approved artifact: renders the value without the test-only tag", async () => {
    r = await renderWithIntl(
      <MathPlacementCard placement={withPoint("production")} coverage={{ state: "provisional", subdomains: null }} learnerName="Sam" onOpenEvidence={() => {}} />,
    );
    const text = r.container.textContent ?? "";
    expect(text).toContain("5.5");
    expect(text).not.toContain("(test-only contract)");
    expect(r.container.querySelector('[data-precision="point"]')).not.toBeNull();
  });

  it("point claim with NO artifact: degrades to the band, never a point", async () => {
    const p: FamilyAcademicPlacementV2 = { ...familyMathPlacementFixture, precision: pointClaim, calibrationArtifact: null };
    r = await renderWithIntl(
      <MathPlacementCard placement={p} coverage={{ state: "provisional", subdomains: null }} learnerName="Sam" onOpenEvidence={() => {}} />,
    );
    const text = r.container.textContent ?? "";
    expect(text).not.toContain("5.5");
    expect(text).toContain("Grades 4-6 (range)");
    expect(r.container.querySelector('[data-precision="band"]')).not.toBeNull();
  });

  it("supported level renders only with supportedEvidence, showing the condition labels", async () => {
    r = await renderWithIntl(
      <MathPlacementCard placement={familyMathPlacementFixture} coverage={{ state: "provisional", subdomains: null }} learnerName="Sam" onOpenEvidence={() => {}} />,
    );
    const text = r.container.textContent ?? "";
    // Fixture carries supportedEvidence.conditionKeys = ["visual_model_shown"].
    expect(text).toContain("Visual model shown");
    expect(text).not.toContain("Not enough supported evidence yet");
  });

  it("hides the supported level when the placement carries no supportedEvidence", async () => {
    const p: FamilyAcademicPlacementV2 = { ...familyMathPlacementFixture, supportedEvidence: null };
    r = await renderWithIntl(
      <MathPlacementCard placement={p} coverage={{ state: "provisional", subdomains: null }} learnerName="Sam" onOpenEvidence={() => {}} />,
    );
    expect(r.container.textContent).toContain("Not enough supported evidence yet");
  });

  it("empty placement renders the not-yet-measured level, never a fabricated one", async () => {
    r = await renderWithIntl(
      <MathPlacementCard placement={null} coverage={{ state: "not_started", subdomains: null }} learnerName="Sam" onOpenEvidence={() => {}} />,
    );
    expect(r.container.textContent).toContain("Not measured yet");
    expect(r.container.querySelector('[data-precision="none"]')).not.toBeNull();
  });
});

describe("ElaPlacementCard — reading and writing are separate", () => {
  it("renders reading's value; a missing writing reads 'not yet measured', never reading's value", async () => {
    // A view with a reading point and no writing placement.
    const readingPoint: FamilyAcademicPlacementV2 = {
      ...familyReadingPlacementFixture,
      precision: pointClaim,
      calibrationArtifact: { artifactId: "art-r", scope: "test_only" },
    };
    const rows = subdomainRows({ academicPlacements: [readingPoint] });
    r = await renderWithIntl(
      <ElaPlacementCard
        subdomains={rows}
        coverage={{ state: "provisional", subdomains: [{ key: "reading", state: "sufficient" }, { key: "writing", state: "not_started" }] }}
        learnerName="Sam"
        onOpenEvidence={() => {}}
      />,
    );
    const reading = r.container.querySelector('[data-subdomain="reading"]')!;
    const writing = r.container.querySelector('[data-subdomain="writing"]')!;
    expect(reading.textContent).toContain("5.5");
    expect(writing.textContent).toContain("Not measured yet");
    expect(writing.textContent).not.toContain("5.5");
    expect(r.container.textContent).toContain("ELA is never just reading");
    expect(r.intlErrors).toEqual([]);
  });
});

/**
 * C4: the curriculum-target fact is worded through the shared learner-meta
 * grade vocabulary (mobile.components.learnerMeta.grade.*), in every locale.
 * A band code ("3-5") or the "unspecified" sentinel is never printed raw.
 */
describe("curriculum target grade wording (C4)", () => {
  /** The curriculum-target fact: the first fact row of the card's `dl`. */
  const targetFact = (root: HTMLElement) => root.querySelector("dl dd")?.textContent ?? null;
  const mathWith = (targetGrade: string | null): FamilyAcademicPlacementV2 => ({ ...familyMathPlacementFixture, targetGrade } as FamilyAcademicPlacementV2);

  it.each([
    { targetGrade: "3-5", label: "Grades 3\u20135" },
    { targetGrade: "g68", label: "Grades 6\u20138" },
    { targetGrade: "4", label: "Grade 4" },
    { targetGrade: "Grade 4", label: "Grade 4" },
    { targetGrade: "K", label: "Kindergarten" },
    { targetGrade: "unspecified", label: "Not set" },
    { targetGrade: null, label: "Not set" },
  ])("Math: '$targetGrade' reads '$label'", async ({ targetGrade, label }) => {
    r = await renderWithIntl(
      <MathPlacementCard placement={mathWith(targetGrade)} coverage={{ state: "provisional", subdomains: null }} learnerName="Sam" onOpenEvidence={() => {}} />,
    );
    expect(targetFact(r.container)).toBe(label);
    expect(r.intlErrors).toEqual([]);
  });

  it("ELA: a band target reads as a grade range and 'unspecified' reads 'Not set'", async () => {
    const reading = (targetGrade: string): FamilyAcademicPlacementV2 => ({ ...familyReadingPlacementFixture, targetGrade } as FamilyAcademicPlacementV2);
    const coverage = { state: "provisional" as const, subdomains: null };
    r = await renderWithIntl(
      <ElaPlacementCard subdomains={subdomainRows({ academicPlacements: [reading("3-5")] })} coverage={coverage} learnerName="Sam" onOpenEvidence={() => {}} />,
    );
    expect(targetFact(r.container)).toBe("Grades 3\u20135");
    await r.rerender(
      <ElaPlacementCard subdomains={subdomainRows({ academicPlacements: [reading("unspecified")] })} coverage={coverage} learnerName="Sam" onOpenEvidence={() => {}} />,
    );
    expect(targetFact(r.container)).toBe("Not set");
    expect(r.intlErrors).toEqual([]);
  });

  it.each(WEB_LOCALES.map((locale) => [locale]))("%s: a band and the sentinel resolve through the catalog, never raw", async (locale) => {
    const messages = await messagesFor(locale);
    const meta = (messages as any).mobile.components.learnerMeta.grade;
    const notSet = (messages as any).parent.learningProfile.notSet as string;
    const range = (meta.range as string).replace("{from}", "3").replace("{to}", "5");
    r = await renderWithIntl(
      <MathPlacementCard placement={mathWith("3-5")} coverage={{ state: "provisional", subdomains: null }} learnerName="Sam" onOpenEvidence={() => {}} />,
      { locale, messages },
    );
    expect(targetFact(r.container)).toBe(range);
    await r.rerender(
      <MathPlacementCard placement={mathWith("unspecified")} coverage={{ state: "provisional", subdomains: null }} learnerName="Sam" onOpenEvidence={() => {}} />,
    );
    expect(targetFact(r.container)).toBe(notSet);
    expect(targetFact(r.container)).not.toBe("unspecified");
    expect(r.intlErrors).toEqual([]);
  });
});
