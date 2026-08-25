// @vitest-environment jsdom
/**
 * Station J render-level invariants:
 *   • a band-calibrated subject renders its band label as a range and NEVER
 *     the exact grade equivalent;
 *   • no sourceMode on the wire ⇒ no source chip (and reviewed_bank stays
 *     neutral, never "AI-personalized");
 *   • target grade and current independent level render as distinct facts;
 *   • acknowledge: 200 updates the guardian state; 409 revision_superseded
 *     refetches and shows the newer-version state; 403 shows seat-denied;
 *   • newerPendingRevision renders its banner;
 *   • the measured placement is display-only — no placement input exists.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { Result } from "@/lib/contracts/types";
import type {
  AcknowledgeDecision,
  AcknowledgeReceipt,
  FamilyLearningProfileView as FamilyView,
} from "@/lib/api/family-learning-profile";
import enMessages from "../../../../messages/en.json";

vi.mock("next-intl", () => {
  const lookup = (path: string): unknown =>
    path.split(".").reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), enMessages as Record<string, unknown>);
  return {
    useTranslations: (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
      const full = ns ? `${ns}.${key}` : key;
      const raw = lookup(full);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
      return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
    useFormatter: () => ({
      dateTime: (d: Date) => d.toISOString().slice(0, 10),
    }),
  };
});

const getFamilyLearningProfile =
  vi.fn<(learnerId: string) => Promise<Result<FamilyView | null>>>();
const acknowledgeProfileRevision =
  vi.fn<
    (
      learnerId: string,
      revisionId: string,
      decision: AcknowledgeDecision,
      note?: string,
    ) => Promise<Result<AcknowledgeReceipt | null>>
  >();
// importActual keeps the REAL acknowledgeFailure classifier active so the 409
// cases exercise the same details-based branching production uses.
vi.mock("@/lib/api/family-learning-profile", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api/family-learning-profile")>();
  return {
    ...actual,
    getFamilyLearningProfile: (...args: [string]) => getFamilyLearningProfile(...args),
    acknowledgeProfileRevision: (...args: [string, string, AcknowledgeDecision, string?]) =>
      acknowledgeProfileRevision(...args),
  };
});

import { FamilyLearningProfileView } from "./FamilyLearningProfileView";

function view(overrides: Partial<FamilyView> = {}): FamilyView {
  return {
    familyViewVersion: "family-learning-profile/1.0",
    learnerId: "l1",
    revisionId: "rev-1",
    profileVersion: 3,
    revisionReason: "baseline",
    exactEnrolledGrade: "4",
    normalizedAssessmentBand: "3-5",
    targetCurriculumGrade: "4",
    curriculumFramework: "us_common_core",
    assessmentMethod: "adaptive-baseline-2pl/estimator-1",
    calibrationVersion: null,
    academicPlacements: [
      {
        subjectKey: "math",
        targetGrade: "4",
        currentIndependentLevel: "3",
        currentSupportedLevel: null,
        currentInstructionalLevel: null,
        confidence: 0.7,
        evidenceSources: [],
        calibration: "band",
        bandLabel: "3-5",
        exactGradeEquivalent: null,
        precisionReason: null,
        lastUpdatedAt: null,
      },
      {
        subjectKey: "reading",
        targetGrade: "4",
        currentIndependentLevel: "4",
        currentSupportedLevel: null,
        currentInstructionalLevel: null,
        confidence: 0.8,
        evidenceSources: [],
        calibration: "point",
        bandLabel: null,
        exactGradeEquivalent: "4.2",
        precisionReason: null,
        lastUpdatedAt: null,
      },
    ],
    accessProfile: {},
    accommodations: [],
    prerequisiteGaps: [],
    communicationProfile: null,
    regulationSupports: [],
    strengths: [],
    interestsAndMotivators: [],
    evidenceSufficiency: null,
    contradictions: [],
    missingEvidence: [],
    fieldProvenanceSummary: {},
    evidenceProvenance: [],
    createdAt: "2026-08-20T10:00:00.000Z",
    effectiveAt: "2026-08-20T10:00:00.000Z",
    guardianReviewStatus: "pending",
    guardianAcknowledgement: null,
    professionalReviewStatus: "not_required",
    newerPendingRevision: null,
    ...overrides,
  };
}

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  getFamilyLearningProfile.mockReset();
  acknowledgeProfileRevision.mockReset();
});

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});

async function render(el: React.ReactElement) {
  if (root) {
    act(() => root!.unmount());
    container?.remove();
  }
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => root!.render(el));
}

const text = () => container!.textContent ?? "";
const findButton = (label: string) =>
  [...container!.querySelectorAll("button")].find((b) => (b.textContent ?? "").includes(label));

describe("FamilyLearningProfileView — honest labels", () => {
  it("renders a band placement as a range and NEVER the exact grade", async () => {
    getFamilyLearningProfile.mockResolvedValue({ status: "success", data: view() });
    await render(<FamilyLearningProfileView learnerId="l1" learnerName="Sam" />);
    // Band subject (math): range label present…
    expect(text()).toContain("Grades 3-5 (range)");
    expect(text()).toContain("This subject is measured as a working range, not an exact grade.");
    // Point subject (reading): the exact equivalent renders.
    expect(text()).toContain("4.2");
  });

  it("keeps a defensive band row honest even if the wire carried an exact equivalent", async () => {
    getFamilyLearningProfile.mockResolvedValue({
      status: "success",
      data: view({
        academicPlacements: [
          {
            subjectKey: "math",
            targetGrade: "4",
            currentIndependentLevel: "3",
            currentSupportedLevel: null,
            currentInstructionalLevel: null,
            confidence: 0.7,
            evidenceSources: [],
            calibration: "band",
            bandLabel: "3-5",
            exactGradeEquivalent: "3.7",
            precisionReason: null,
            lastUpdatedAt: null,
          },
        ],
      }),
    });
    await render(<FamilyLearningProfileView learnerId="l1" learnerName="Sam" />);
    expect(text()).toContain("Grades 3-5 (range)");
    expect(text()).not.toContain("3.7");
  });

  it("renders NO source chip when sourceMode is absent, even with an assessmentMethod", async () => {
    getFamilyLearningProfile.mockResolvedValue({ status: "success", data: view() });
    await render(<FamilyLearningProfileView learnerId="l1" learnerName="Sam" />);
    expect(text()).not.toContain("Reviewed item bank");
    expect(text()).not.toContain("AI-personalized");
    expect(text()).not.toContain("adaptive-baseline-2pl");
  });

  it("labels reviewed_bank neutrally when the wire carries it — never AI-personalized", async () => {
    getFamilyLearningProfile.mockResolvedValue({
      status: "success",
      data: view({ sourceMode: "reviewed_bank" }),
    });
    await render(<FamilyLearningProfileView learnerId="l1" learnerName="Sam" />);
    expect(text()).toContain("Reviewed item bank");
    expect(text()).not.toContain("AI-personalized");
  });

  it("keeps target grade and current independent level as distinct labeled facts", async () => {
    getFamilyLearningProfile.mockResolvedValue({ status: "success", data: view() });
    await render(<FamilyLearningProfileView learnerId="l1" learnerName="Sam" />);
    expect(text()).toContain("Target grade");
    expect(text()).toContain("Current independent level");
  });

  it("offers no input that could write a placement", async () => {
    getFamilyLearningProfile.mockResolvedValue({ status: "success", data: view() });
    await render(<FamilyLearningProfileView learnerId="l1" learnerName="Sam" />);
    // The only free-text field on the surface is the acknowledgement note.
    const inputs = [...container!.querySelectorAll("input, select")];
    expect(inputs).toHaveLength(0);
    expect(container!.querySelectorAll("textarea")).toHaveLength(1);
  });
});

describe("FamilyLearningProfileView — governance explainer + banner", () => {
  it("renders the three separate concepts", async () => {
    getFamilyLearningProfile.mockResolvedValue({ status: "success", data: view() });
    await render(<FamilyLearningProfileView learnerId="l1" learnerName="Sam" />);
    expect(text()).toContain("Measured placement");
    expect(text()).toContain("Your acknowledgement");
    expect(text()).toContain("Professional review");
    expect(text()).toContain("Nobody can edit it here");
  });

  it("shows the newer-pending-revision banner when the read carries one", async () => {
    getFamilyLearningProfile.mockResolvedValue({
      status: "success",
      data: view({ newerPendingRevision: { revisionId: "rev-2", profileVersion: 4 } }),
    });
    await render(<FamilyLearningProfileView learnerId="l1" learnerName="Sam" />);
    expect(text()).toContain("A newer profile version (v4) is awaiting professional review.");
  });
});

describe("FamilyLearningProfileView — acknowledge outcomes", () => {
  it("200 → shows the updated guardian state pinned to this version", async () => {
    getFamilyLearningProfile.mockResolvedValue({ status: "success", data: view() });
    acknowledgeProfileRevision.mockResolvedValue({
      status: "success",
      data: {
        acknowledged: true,
        replayed: false,
        revisionId: "rev-1",
        profileVersion: 3,
        decision: "approved",
        guardianReviewStatus: "acknowledged",
      },
    });
    await render(<FamilyLearningProfileView learnerId="l1" learnerName="Sam" />);
    await act(async () => findButton("Acknowledge this version")!.click());
    expect(acknowledgeProfileRevision).toHaveBeenCalledWith("l1", "rev-1", "approved", undefined);
    expect(text()).toContain("Acknowledged — recorded for this exact version.");
  });

  it("409 revision_superseded → refetches and shows the newer-version state", async () => {
    getFamilyLearningProfile.mockResolvedValue({ status: "success", data: view() });
    acknowledgeProfileRevision.mockResolvedValue({
      status: "error",
      error: {
        code: "SVC_409",
        message: "revision_superseded",
        ref: "AIVO-SVC-409",
        details: { error: "revision_superseded", currentRevisionId: "rev-2", currentProfileVersion: 4 },
      },
    });
    await render(<FamilyLearningProfileView learnerId="l1" learnerName="Sam" />);
    expect(getFamilyLearningProfile).toHaveBeenCalledTimes(1);
    await act(async () => findButton("Acknowledge this version")!.click());
    expect(text()).toContain("A newer profile version exists");
    // The surface refetched the governing revision.
    expect(getFamilyLearningProfile.mock.calls.length).toBeGreaterThan(1);
  });

  it("403 → renders the guardian-seat-denied copy", async () => {
    getFamilyLearningProfile.mockResolvedValue({ status: "success", data: view() });
    acknowledgeProfileRevision.mockResolvedValue({
      status: "error",
      error: { code: "SVC_403", message: "guardian_seat_required", ref: "AIVO-SVC-403" },
    });
    await render(<FamilyLearningProfileView learnerId="l1" learnerName="Sam" />);
    await act(async () => findButton("Acknowledge this version")!.click());
    expect(text()).toContain("Only a parent or guardian seat can acknowledge this profile.");
  });

  it("request changes requires a note and sends it", async () => {
    getFamilyLearningProfile.mockResolvedValue({ status: "success", data: view() });
    acknowledgeProfileRevision.mockResolvedValue({
      status: "success",
      data: {
        acknowledged: true,
        replayed: false,
        revisionId: "rev-1",
        profileVersion: 3,
        decision: "changes_requested",
        guardianReviewStatus: "changes_requested",
      },
    });
    await render(<FamilyLearningProfileView learnerId="l1" learnerName="Sam" />);
    const requestBtn = findButton("Request changes")!;
    expect(requestBtn.disabled).toBe(true);
    await act(async () => requestBtn.click());
    expect(acknowledgeProfileRevision).not.toHaveBeenCalled();

    const textarea = container!.querySelector("textarea")!;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
      setter.call(textarea, "The math band looks too low");
      textarea.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => findButton("Request changes")!.click());
    expect(acknowledgeProfileRevision).toHaveBeenCalledWith(
      "l1",
      "rev-1",
      "changes_requested",
      "The math band looks too low",
    );
    expect(text()).toContain("Changes requested — recorded for this exact version.");
  });
});

describe("FamilyLearningProfileView — read states", () => {
  it("renders the honest empty state for success(null) (no revision yet)", async () => {
    getFamilyLearningProfile.mockResolvedValue({ status: "success", data: null });
    await render(<FamilyLearningProfileView learnerId="l1" learnerName="Sam" />);
    expect(text()).toContain("No learning profile yet");
  });

  it("renders the unavailable card with the reference on an outage", async () => {
    getFamilyLearningProfile.mockResolvedValue({
      status: "error",
      error: { code: "FAMILY_PROFILE_UNAVAILABLE", message: "down", ref: "AIVO-FLP-503" },
    });
    await render(<FamilyLearningProfileView learnerId="l1" learnerName="Sam" />);
    expect(text()).toContain("The learning profile can't be reached");
    expect(text()).toContain("AIVO-FLP-503");
  });
});
