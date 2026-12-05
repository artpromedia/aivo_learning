// @vitest-environment jsdom
/**
 * AG3 (U3, U5) — Teacher syllabus workspace:
 *   - objectives needing mapping with server proposals and DV2 batch confirm
 *   - unverified standard codes callout
 *   - NEEDS_REVIEW drafts banner
 *   - parse failure state with Retry parse and Re-upload actions
 */
import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl, WEB_LOCALES, type IntlRender } from "@/test/render-with-intl";

const getMappings = vi.fn();
const confirmBatch = vi.fn();
const getDetail = vi.fn();
const getStatus = vi.fn();
vi.mock("@/lib/api/teacher-curriculum", async (original) => ({
  ...(await original<typeof import("@/lib/api/teacher-curriculum")>()),
  getCurriculumMappings: (...a: unknown[]) => getMappings(...a),
  confirmCurriculumMappingsBatch: (...a: unknown[]) => confirmBatch(...a),
  getTeacherCurriculumDetail: (...a: unknown[]) => getDetail(...a),
  getCurriculumApplicationStatus: (...a: unknown[]) => getStatus(...a),
}));

const listVersions = vi.fn();
const listDocs = vi.fn();
const retryParse = vi.fn();
vi.mock("@/lib/api", () => ({
  listCurriculumVersions: (...a: unknown[]) => listVersions(...a),
  listCurriculumDocuments: (...a: unknown[]) => listDocs(...a),
  retryCurriculumParse: (...a: unknown[]) => retryParse(...a),
  listCurriculumRequests: vi.fn(async () => ({ status: "success", data: [] })),
  listAssignableCurriculumTargets: vi.fn(async () => ({ status: "success", data: { learners: [], classrooms: [] } })),
}));

const intakeOpenSpy = vi.fn();
vi.mock("@/components/teacher/curriculum/IntakeModal", () => ({
  IntakeModal: ({ open }: { open: boolean }) => {
    if (open) intakeOpenSpy();
    return open ? <div data-testid="intake-modal-open">Intake Open</div> : null;
  },
}));
vi.mock("@/components/teacher/curriculum/RequestsInbox", () => ({
  RequestsInbox: () => <div data-testid="requests-inbox" />,
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>{children}</a>
  ),
}));

import { parseCurriculumMappingReview } from "@/lib/api/teacher-curriculum";
import { DocumentsPanel } from "../DocumentsPanel";
import { ObjectiveMappingsPanel } from "../ObjectiveMappingsPanel";
import { TeacherCurriculumPageClient } from "../TeacherCurriculumPageClient";
import { click, flush, ok, pageText, wireDetail, withToasts } from "./harness";

let view: IntlRender | null = null;

function wireMappingReview(over: Record<string, unknown> = {}) {
  return {
    versionId: "v-ag3",
    status: "NEEDS_REVIEW",
    subject: "math",
    gradeLevel: "4",
    policy: { proposedMappingsSteer: false },
    summary: {
      total: 3,
      confirmed: 0,
      proposed: 2,
      unmapped: 1,
      noMatch: 0,
      needsReview: 3,
      reviewObjectiveIds: ["obj-1", "obj-2", "obj-3"],
    },
    mappingAttention: {
      needsConfirmation: 2,
      objectiveIds: ["obj-1", "obj-2"],
    },
    unverifiedStandards: ["CUSTOM.4.X", "LEGACY.9"],
    units: [
      {
        id: "u1",
        termNumber: 1,
        orderIndex: 0,
        title: "Fractions",
        objectives: [
          {
            id: "obj-1",
            orderIndex: 0,
            text: "Compare fractions with unlike denominators",
            standards: [{ code: "CUSTOM.4.X", validationStatus: "invalid" }],
            skillRefs: [
              {
                graph: "math-k8",
                skillId: "ccss.4.nf.a.2",
                title: "Compare two fractions",
                gradeBand: "g35",
                standardCode: "4.NF.A.2",
              },
            ],
            mappingSource: "text_match",
            mappingStatus: "proposed",
            mappingConfidence: 0.86,
            steering: false,
            needsReview: true,
          },
          {
            id: "obj-2",
            orderIndex: 1,
            text: "Add fractions with like denominators",
            standards: [],
            skillRefs: [
              {
                graph: "math-k8",
                skillId: "ccss.4.nf.b.3",
                title: "Add and subtract fractions",
                gradeBand: "g35",
                standardCode: "4.NF.B.3",
              },
            ],
            mappingSource: "text_match",
            mappingStatus: "proposed",
            mappingConfidence: 0.91,
            steering: false,
            needsReview: true,
          },
          {
            id: "obj-3",
            orderIndex: 2,
            text: "Explain fraction models in writing",
            standards: [{ code: "LEGACY.9", validationStatus: "pending" }],
            skillRefs: [],
            mappingSource: null,
            mappingStatus: "unmapped",
            mappingConfidence: null,
            steering: false,
            needsReview: true,
          },
        ],
      },
    ],
    ...over,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  listVersions.mockResolvedValue(ok([]));
  listDocs.mockResolvedValue(ok([]));
  retryParse.mockResolvedValue(ok({ queued: true }));
  getStatus.mockResolvedValue(ok(null));
});

afterEach(() => {
  view?.unmount();
  view = null;
});

describe("AG3 ObjectiveMappingsPanel (U3)", () => {
  it("renders unverified standards, proposed skill matches, unmapped objectives, and confirms all in one batch", async () => {
    const initial = parseCurriculumMappingReview(wireMappingReview())!;
    getMappings.mockResolvedValue(ok(initial));
    const afterAll = parseCurriculumMappingReview(
      wireMappingReview({
        summary: {
          total: 3,
          confirmed: 2,
          proposed: 0,
          unmapped: 1,
          noMatch: 0,
          needsReview: 1,
          reviewObjectiveIds: ["obj-3"],
        },
        mappingAttention: { needsConfirmation: 0, objectiveIds: [] },
        units: [
          {
            id: "u1",
            termNumber: 1,
            orderIndex: 0,
            title: "Fractions",
            objectives: [
              { ...wireMappingReview().units[0].objectives[0], mappingStatus: "confirmed", steering: true, needsReview: false },
              { ...wireMappingReview().units[0].objectives[1], mappingStatus: "confirmed", steering: true, needsReview: false },
              wireMappingReview().units[0].objectives[2],
            ],
          },
        ],
      }),
    )!;
    confirmBatch.mockResolvedValue(
      ok({ ...afterAll, confirmedObjectiveIds: ["obj-1", "obj-2"], weeklyPlansUpdated: 1 }),
    );

    view = await renderWithIntl(
      withToasts(
        <ObjectiveMappingsPanel
          versionId="v-ag3"
          mappingAttention={initial.mappingAttention}
          unverifiedStandards={initial.unverifiedStandards}
        />,
      ),
    );
    await flush();

    // Unverified codes callout
    const unverified = document.body.querySelector('[data-testid="unverified-standards-callout"]');
    expect(unverified).not.toBeNull();
    expect(unverified!.textContent).toContain("CUSTOM.4.X");
    expect(unverified!.textContent).toContain("LEGACY.9");

    // Proposed proposals + unmapped notice
    expect(pageText()).toContain("Compare two fractions");
    expect(pageText()).toContain("86% match");
    expect(pageText()).toContain("Add and subtract fractions");
    expect(pageText()).toContain("Explain fraction models in writing");
    expect(pageText()).toContain("practice-only until it is mapped");

    // Batch confirm all
    await click(document.body.querySelector('[data-testid="confirm-all-mappings"]'));
    expect(confirmBatch).toHaveBeenCalledWith("v-ag3", { all: true });
    // Confirmed objectives leave the review list; unmapped stays visible
    expect(document.body.querySelector('[data-testid="mapping-objective-obj-1"]')).toBeNull();
    expect(document.body.querySelector('[data-testid="mapping-objective-obj-2"]')).toBeNull();
    expect(document.body.querySelector('[data-testid="mapping-objective-obj-3"]')).not.toBeNull();
    expect(view.intlErrors).toEqual([]);
  });

  it("supports confirming a subset of selected proposals", async () => {
    const initial = parseCurriculumMappingReview(wireMappingReview())!;
    getMappings.mockResolvedValue(ok(initial));
    confirmBatch.mockResolvedValue(
      ok({
        ...initial,
        confirmedObjectiveIds: ["obj-1"],
        weeklyPlansUpdated: 0,
      }),
    );

    view = await renderWithIntl(withToasts(<ObjectiveMappingsPanel versionId="v-ag3" />));
    await flush();

    const checkboxes = document.body.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
    expect(checkboxes.length).toBe(2);
    // Uncheck the second proposed objective
    await click(checkboxes[1]);
    const confirmSelected = document.body.querySelector('[data-testid="confirm-selected-mappings"]');
    expect(confirmSelected).not.toBeNull();
    await click(confirmSelected);
    expect(confirmBatch).toHaveBeenCalledWith("v-ag3", { objectiveIds: ["obj-1"] });
  });

  it.each(WEB_LOCALES)("renders with zero missing translation keys in %s", async (locale) => {
    const initial = parseCurriculumMappingReview(wireMappingReview())!;
    getMappings.mockResolvedValue(ok(initial));
    view = await renderWithIntl(
      withToasts(
        <ObjectiveMappingsPanel
          versionId="v-ag3"
          mappingAttention={initial.mappingAttention}
          unverifiedStandards={initial.unverifiedStandards}
        />,
      ),
      { locale },
    );
    await flush();
    expect(view.intlErrors).toEqual([]);
  });
});

describe("AG3 workspace NEEDS_REVIEW and parse-failure banners (U5)", () => {
  it("shows NEEDS_REVIEW banner and failed-parse banner with Retry parse and Re-upload actions", async () => {
    listVersions.mockImplementation(async (status?: string) => {
      if (status === "NEEDS_REVIEW") {
        return ok([
          {
            id: "draft-1",
            title: "Grade 4 Math Syllabus",
            subject: "math",
            gradeLevel: "4",
            academicYear: "2026-2027",
            status: "NEEDS_REVIEW",
            versionNumber: 1,
            createdAt: "2026-12-01T10:00:00.000Z",
          },
        ]);
      }
      return ok([]);
    });
    listDocs.mockResolvedValue(
      ok([
        {
          id: "doc-failed-1",
          fileName: "scanned-syllabus.pdf",
          byteSize: 4096,
          uploadedAt: "2026-12-01T10:00:00.000Z",
          parseStatus: "failed",
          malwareScanStatus: "clean",
        },
      ]),
    );
    getDetail.mockResolvedValue(ok(wireDetail({ version: { id: "draft-1", title: "Grade 4 Math Syllabus", subject: "math", status: "NEEDS_REVIEW", versionNumber: 1 } })));
    getMappings.mockResolvedValue(ok(null));

    view = await renderWithIntl(withToasts(<TeacherCurriculumPageClient willTeachEnabled={false} />));
    await flush();

    // NEEDS_REVIEW banner is visible
    const reviewBanner = document.body.querySelector('[data-testid="needs-review-banner"]');
    expect(reviewBanner).not.toBeNull();
    expect(reviewBanner!.textContent).toContain("1 syllabus draft is waiting for review");

    // Parse-failure banner lists the failed file with Retry parse and Re-upload
    const failBanner = document.body.querySelector('[data-testid="parse-failure-banner"]');
    expect(failBanner).not.toBeNull();
    expect(failBanner!.textContent).toContain("scanned-syllabus.pdf");

    const retryBtn = Array.from(failBanner!.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Try parsing again"),
    );
    const reuploadBtn = Array.from(failBanner!.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Re-upload"),
    );
    expect(retryBtn).toBeTruthy();
    expect(reuploadBtn).toBeTruthy();

    await click(retryBtn!);
    expect(retryParse).toHaveBeenCalledWith("doc-failed-1");

    await click(reuploadBtn!);
    expect(intakeOpenSpy).toHaveBeenCalled();
    expect(view.intlErrors).toEqual([]);
  });

  it("shows Re-upload beside Retry parse in DocumentsPanel for failed files", async () => {
    const onReupload = vi.fn();
    listDocs.mockResolvedValue(
      ok([
        {
          id: "doc-failed-2",
          fileName: "unit2.pdf",
          byteSize: 1024,
          uploadedAt: "2026-12-01T10:00:00.000Z",
          parseStatus: "failed",
          malwareScanStatus: "clean",
        },
      ]),
    );
    view = await renderWithIntl(withToasts(<DocumentsPanel onReupload={onReupload} />));
    await flush();

    const reuploadBtn = Array.from(document.body.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Re-upload"),
    );
    expect(reuploadBtn).toBeTruthy();
    await click(reuploadBtn!);
    expect(onReupload).toHaveBeenCalledTimes(1);
  });
});
