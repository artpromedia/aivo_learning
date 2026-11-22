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
        confidence: null,
        evidenceSources: [],
        calibration: "point",
        bandLabel: null,
        // exactGradeEquivalent is NEVER read for precision; the point renders
        // only under a real point claim backed by a (test-only) artifact.
        exactGradeEquivalent: "4.2",
        precisionReason: null,
        lastUpdatedAt: null,
        precision: {
          kind: "point",
          value: 4.2,
          lower: 4.0,
          upper: 4.4,
          resolution: 0.5,
          unit: "grade_equivalent",
          bandLabel: null,
          storedPolicyLevel: null,
          reason: "calibrated",
          artifact: null,
        },
        estimate: { independentCount: 5, supportedCount: 0, evidenceCount: 5 },
        calibrationArtifact: { artifactId: "art-reading-test-only", scope: "test_only" },
        evidence: { assessedAt: null, stale: false, staleSince: null, sufficiency: "sufficient" },
        supportedEvidence: null,
        baselineArea: "ela",
        subdomain: "reading",
        source: "baseline",
        baselineScope: "in_blueprint",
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
    // Band subject (math): range label present + the band note…
    expect(text()).toContain("Grades 3-5 (range)");
    expect(text()).toContain("A working range, not an exact grade.");
    // Point subject (reading): renders the calibrated point value (from the
    // point claim + test-only artifact), never from exactGradeEquivalent.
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

  it("keeps curriculum target and independent performance as distinct labeled facts", async () => {
    getFamilyLearningProfile.mockResolvedValue({ status: "success", data: view() });
    await render(<FamilyLearningProfileView learnerId="l1" learnerName="Sam" />);
    // The card keeps target and measured level apart (implementation contract §1.3).
    expect(text()).toContain("Curriculum target");
    expect(text()).toContain("Independent performance");
  });

  it("labels a bare target grade code like the enrolled grade ('Grade 5', never a lone '5')", async () => {
    getFamilyLearningProfile.mockResolvedValue({
      status: "success",
      data: view({ exactEnrolledGrade: "Grade 7", targetCurriculumGrade: "5" }),
    });
    await render(<FamilyLearningProfileView learnerId="l1" learnerName="Sam" />);
    const facts = [...container!.querySelectorAll("dd")].map((d) => d.textContent);
    expect(facts).toContain("Grade 7");
    expect(facts).toContain("Grade 5");
    expect(facts).not.toContain("5");
  });

  /** The enrolled-grade and target-grade header facts, in render order. */
  async function gradeFacts(grades: Partial<Pick<FamilyView, "exactEnrolledGrade" | "targetCurriculumGrade">>) {
    getFamilyLearningProfile.mockResolvedValue({ status: "success", data: view(grades) });
    await render(<FamilyLearningProfileView learnerId="l1" learnerName="Sam" />);
    return [...container!.querySelectorAll("dd")].slice(0, 2).map((d) => d.textContent);
  }

  it("labels both header grades when both arrive as bare codes (the default fixture's '4')", async () => {
    expect(await gradeFacts({})).toEqual(["Grade 4", "Grade 4"]);
  });

  // C4: the header words grades through the shared learner-meta grade
  // vocabulary (mobile.components.learnerMeta.grade.*), like every roster.
  it.each([
    { code: "k", label: "Kindergarten" },
    { code: "K", label: "Kindergarten" },
    { code: "pk", label: "Pre-K" },
    { code: "PreK", label: "Pre-K" },
    { code: "tk", label: "Grade TK" },
    { code: " 12 ", label: "Grade 12" },
  ])("labels the bare code '$code' as '$label'", async ({ code, label }) => {
    expect(await gradeFacts({ exactEnrolledGrade: code, targetCurriculumGrade: code })).toEqual([label, label]);
  });

  it.each([{ missing: null }, { missing: "" }, { missing: "   " }, { missing: "unspecified" }, { missing: "Unspecified" }])(
    "shows 'Not set' for a missing grade ($missing), never an empty fact or 'Grade '",
    async ({ missing }) => {
      expect(await gradeFacts({ exactEnrolledGrade: missing, targetCurriculumGrade: missing })).toEqual([
        "Not set",
        "Not set",
      ]);
    },
  );

  it.each([
    { value: "Grade 7", label: "Grade 7" },
    { value: "Grade Grade 4", label: "Grade 4" },
    { value: "3-5", label: "Grades 3\u20135" },
    { value: "g68", label: "Grades 6\u20138" },
    { value: "K-2", label: "Grades K\u20132" },
    { value: "5th", label: "Grade 5" },
  ])("labels the grade value '$value' as '$label', never raw and never double-labelled", async ({ value, label }) => {
    expect(await gradeFacts({ exactEnrolledGrade: value, targetCurriculumGrade: value })).toEqual([label, label]);
  });

  it.each(["123", "Transition"])(
    "passes a value outside the grade vocabulary ('%s') through as sent, never guessed into a grade",
    async (value) => {
      expect(await gradeFacts({ exactEnrolledGrade: value, targetCurriculumGrade: value })).toEqual([value, value]);
    },
  );

  it("retires the aggregate assessment-band header fact and shows Discovery coverage instead", async () => {
    getFamilyLearningProfile.mockResolvedValue({ status: "success", data: view() });
    await render(<FamilyLearningProfileView learnerId="l1" learnerName="Sam" />);
    // The old header showed the enrolled band mislabelled as an assessment result.
    expect(text()).not.toContain("Assessment band");
    expect(text()).toContain("Discovery coverage");
    // math (band placement) counts; ELA rolls up to not-started (writing not started).
    expect(text()).toContain("1 of 4 areas");
  });

  it("renders exactly four areas in order, dropping a non-Discovery science placement", async () => {
    getFamilyLearningProfile.mockResolvedValue({
      status: "success",
      data: view({
        academicPlacements: [
          ...view().academicPlacements,
          {
            subjectKey: "science",
            targetGrade: "4",
            currentIndependentLevel: "5",
            currentSupportedLevel: null,
            currentInstructionalLevel: null,
            confidence: null,
            evidenceSources: [],
            calibration: "band",
            bandLabel: "4-6",
            exactGradeEquivalent: null,
            precisionReason: null,
            lastUpdatedAt: null,
          },
        ],
      }),
    });
    await render(<FamilyLearningProfileView learnerId="l1" learnerName="Sam" />);
    const cards = [...container!.querySelectorAll("[data-area]")];
    const keys = cards.map((c) => c.getAttribute("data-area"));
    expect(keys).toEqual(["math", "ela", "speech", "sel"]);
    // The science placement is never rendered as an academic grade tile.
    expect(text()).not.toContain("Grades 4-6 (range)");
  });

  it("ELA writing with no placement reads 'not yet measured', never the reading value", async () => {
    getFamilyLearningProfile.mockResolvedValue({ status: "success", data: view() });
    await render(<FamilyLearningProfileView learnerId="l1" learnerName="Sam" />);
    const reading = container!.querySelector('[data-subdomain="reading"]')!;
    const writing = container!.querySelector('[data-subdomain="writing"]')!;
    // Reading renders its point (4.2); writing is not measured and never 4.2.
    expect(reading.textContent).toContain("4.2");
    expect(writing.textContent).toContain("Not measured yet");
    expect(writing.textContent).not.toContain("4.2");
  });

  it("hides the 'with supports' level when the placement carries no supportedEvidence", async () => {
    getFamilyLearningProfile.mockResolvedValue({ status: "success", data: view() });
    await render(<FamilyLearningProfileView learnerId="l1" learnerName="Sam" />);
    const math = container!.querySelector('[data-area="math"]')!;
    expect(math.textContent).toContain("Not enough supported evidence yet");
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

describe("FamilyLearningProfileView — parent input, IEP instructions, missing evidence, and contradictions", () => {
  it("renders reported interests, communication preferences, access needs, IEP vs parent accommodations, missing evidence distinctions, and pending contradictions", async () => {
    getFamilyLearningProfile.mockResolvedValue({
      status: "success",
      data: view({
        interestsAndMotivators: ["Space exploration", "Building trains"],
        reportedCommunication: {
          expressiveForms: ["Spoken words", "Picture cards"],
          aacAvailable: true,
          homeLanguage: "Spanish",
          bySetting: [{ setting: "Home", forms: ["Spoken words"], sourceRole: "parent" }],
        },
        accessProfile: { reducedMotion: true, readAloud: "on_request" },
        accommodations: [
          { source: "iep", accommodation: "Extended time on assessments", required: true, confidence: 1 },
          { source: "parent", accommodation: "Short movement breaks", required: false, confidence: 0.8 },
        ],
        missingEvidence: [
          { constructId: "COM-02", domain: "communication", reason: "declared_unsure", knowledgeState: "unsure" },
          { constructId: "SEN-03", domain: "sensory", reason: "incomplete_response" },
        ],
        contradictions: [
          {
            constructId: "COM-MODE",
            summary: "Different communication modes reported across settings",
            status: "pending",
            createdAt: "2026-08-19T12:00:00.000Z",
            positions: [
              { sourceRole: "parent", setting: "Home", value: "Spoken words", createdAt: "2026-08-18T10:00:00.000Z" },
              { sourceRole: "teacher", setting: "Classroom", value: "AAC tablet", createdAt: "2026-08-19T10:00:00.000Z" },
            ],
          },
        ],
      }),
    });
    await render(<FamilyLearningProfileView learnerId="l1" learnerName="Sam" />);

    // Visual distinction between independently observed skills, approved IEP instructions, and parent input
    expect(container!.querySelector('[data-testid="family-profile-observed-skills"]')?.textContent).toContain("Independently observed skills");
    const iepSection = container!.querySelector('[data-testid="family-profile-iep-instructions"]')!;
    expect(iepSection.textContent).toContain("Approved IEP instructions");
    expect(iepSection.textContent).toContain("Extended time on assessments");
    expect(iepSection.textContent).not.toContain("Short movement breaks");

    const parentSection = container!.querySelector('[data-testid="family-profile-parent-input"]')!;
    expect(parentSection.textContent).toContain("Space exploration");
    expect(parentSection.textContent).toContain("Building trains");
    expect(parentSection.textContent).toContain("Picture cards");
    expect(parentSection.textContent).toContain("AAC available");
    expect(parentSection.textContent).toContain("Reduced motion");
    expect(parentSection.textContent).toContain("Short movement breaks");

    // Missing evidence distinguishes declared unsure/not_observed vs incomplete response
    const missingSection = container!.querySelector('[data-testid="family-profile-missing-evidence"]')!;
    expect(missingSection.querySelector('[data-missing-kind="declared"]')?.textContent).toContain("Declared unsure / not observed");
    expect(missingSection.querySelector('[data-missing-kind="incomplete"]')?.textContent).toContain("Incomplete response");

    // Contradictions show pending status, contributor source, and date
    const conflictsSection = container!.querySelector('[data-testid="family-profile-contradictions"]')!;
    expect(conflictsSection.textContent).toContain("Pending review");
    expect(conflictsSection.textContent).toContain("Parent input");
    expect(conflictsSection.textContent).toContain("Teacher observation");
    expect(conflictsSection.textContent).toContain("2026-08-19");
  });
});
