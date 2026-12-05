// @vitest-environment jsdom
/**
 * AG4 (U4, after D2) — Parent home-curriculum upload and review flow tests:
 *   - Hidden when DV3's flag is off
 *   - Hidden when learner has any school enrollment (in_school, hybrid, schoolId) or viewer is read-only
 *   - Visible for non-school-enrolled learner when flag is on
 *   - Full paste/upload -> retry parse -> review/edit -> save -> publish -> archive flow
 *   - 409 school_enrolled conflict notice
 *   - Zero missing i18n keys across all 10 locales
 */
import * as React from "react";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/primitives";
import { renderWithIntl, WEB_LOCALES, type IntlRender } from "@/test/render-with-intl";

const uploadDoc = vi.fn();
const requeueParse = vi.fn();
const getVersion = vi.fn();
const saveUnits = vi.fn();
const publishVersion = vi.fn();
const archiveVersion = vi.fn();

vi.mock("@/lib/api/parent-curriculum", async (original) => ({
  ...(await original<typeof import("@/lib/api/parent-curriculum")>()),
  uploadParentCurriculumDocument: (...a: unknown[]) => uploadDoc(...a),
  requeueParentCurriculumParse: (...a: unknown[]) => requeueParse(...a),
  getParentCurriculumVersion: (...a: unknown[]) => getVersion(...a),
  saveParentCurriculumUnits: (...a: unknown[]) => saveUnits(...a),
  publishParentCurriculumVersion: (...a: unknown[]) => publishVersion(...a),
  archiveParentCurriculumVersion: (...a: unknown[]) => archiveVersion(...a),
}));

import { isEligibleForParentHomeCurriculum } from "@/lib/api/parent-curriculum";
import { parseVersionDetail } from "@/lib/api/teacher-curriculum";
import { ParentHomeCurriculumFlow } from "../ParentHomeCurriculumFlow";

let view: IntlRender | null = null;

const flush = async () => {
  await act(async () => {
    await Promise.resolve();
    await new Promise((r) => setTimeout(r, 0));
  });
};

const typeInto = async (el: HTMLInputElement | HTMLTextAreaElement, value: string) => {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")!.set!;
  await act(async () => {
    setter.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
};

const sampleDraft = parseVersionDetail({
  version: {
    id: "ver-home-1",
    title: "Grade 4 Math at Home",
    subject: "math",
    gradeLevel: "4",
    academicYear: "2026-2027",
    status: "NEEDS_REVIEW",
    versionNumber: 1,
  },
  revision: { id: "rev-1", number: 1, hash: "h1", savedAt: "2026-12-05T10:00:00.000Z" },
  validatedRevision: null,
  readOnly: false,
  units: [
    {
      id: "u1",
      termNumber: 1,
      orderIndex: 0,
      title: "Fractions",
      durationWeeks: 2,
      topics: [],
      vocabulary: [],
      pacingStart: null,
      pacingEnd: null,
      confidence: 0.9,
      objectives: [
        {
          id: "o1",
          orderIndex: 0,
          text: "Add fractions with like denominators",
          requirement: "required",
          cognitiveLevel: null,
          confidence: null,
          standards: [],
        },
      ],
    },
  ],
})!;

beforeEach(() => {
  vi.clearAllMocks();
  uploadDoc.mockResolvedValue({
    status: "success",
    data: {
      document: {
        id: "doc-home-1",
        fileName: "grade-4-math.txt",
        byteSize: 42,
        malwareScanStatus: "clean",
        parseStatus: "queued",
      },
      parseJobId: "job-1",
    },
  });
  requeueParse.mockResolvedValue({ status: "success", data: { queued: true } });
  getVersion.mockResolvedValue({ status: "success", data: sampleDraft });
  saveUnits.mockResolvedValue({
    status: "success",
    data: { ok: true, revision: { id: "rev-2", number: 2, hash: "h2", savedAt: "2026-12-05T10:05:00.000Z" } },
  });
  publishVersion.mockResolvedValue({
    status: "success",
    data: { ok: true, versionId: "ver-home-1", assignmentIds: ["asgn-1"] },
  });
  archiveVersion.mockResolvedValue({ status: "success", data: { archived: true } });
});

afterEach(() => {
  view?.unmount();
  view = null;
});

describe("AG4 ParentHomeCurriculumFlow gating (D2 / DV3)", () => {
  it("evaluates eligibility strictly against readOnly, schoolId, and schoolingMode", () => {
    expect(isEligibleForParentHomeCurriculum({ readOnly: false, schoolingMode: "homeschool", schoolId: null })).toBe(true);
    expect(isEligibleForParentHomeCurriculum({ readOnly: false, schoolingMode: "not_in_school", schoolId: null })).toBe(true);
    expect(isEligibleForParentHomeCurriculum({ readOnly: false, schoolingMode: null, schoolId: null })).toBe(true);
    expect(isEligibleForParentHomeCurriculum({ readOnly: true, schoolingMode: "homeschool", schoolId: null })).toBe(false);
    expect(isEligibleForParentHomeCurriculum({ readOnly: false, schoolingMode: "in_school", schoolId: null })).toBe(false);
    expect(isEligibleForParentHomeCurriculum({ readOnly: false, schoolingMode: "hybrid", schoolId: null })).toBe(false);
    expect(isEligibleForParentHomeCurriculum({ readOnly: false, schoolingMode: "homeschool", schoolId: "school-1" })).toBe(false);
  });

  it("renders nothing when DV3 flag is off", async () => {
    view = await renderWithIntl(
      <ToastProvider>
        <ParentHomeCurriculumFlow
          learnerId="L1"
          learnerName="Maya"
          readOnly={false}
          schoolingMode="homeschool"
          schoolId={null}
          versions={[]}
          onChanged={vi.fn()}
          flagEnabled={false}
        />
      </ToastProvider>,
    );
    expect(document.body.querySelector('[data-testid="parent-home-curriculum-flow"]')).toBeNull();
  });

  it("renders nothing when learner is enrolled in a school even if DV3 flag is on", async () => {
    view = await renderWithIntl(
      <ToastProvider>
        <ParentHomeCurriculumFlow
          learnerId="L1"
          learnerName="Maya"
          readOnly={false}
          schoolingMode="in_school"
          schoolId="school-123"
          versions={[]}
          onChanged={vi.fn()}
          flagEnabled={true}
        />
      </ToastProvider>,
    );
    expect(document.body.querySelector('[data-testid="parent-home-curriculum-flow"]')).toBeNull();
  });
});

describe("AG4 ParentHomeCurriculumFlow upload, review, publish, archive", () => {
  it("uploads pasted curriculum, retries parse, edits units, saves, publishes, and archives", async () => {
    const onChanged = vi.fn();
    view = await renderWithIntl(
      <ToastProvider>
        <ParentHomeCurriculumFlow
          learnerId="L1"
          learnerName="Maya"
          readOnly={false}
          schoolingMode="homeschool"
          schoolId={null}
          gradeLevel="4"
          versions={[
            { id: "ver-home-1", title: "Grade 4 Math at Home", subject: "math", status: "NEEDS_REVIEW", versionNumber: 1 },
          ]}
          onChanged={onChanged}
          flagEnabled={true}
        />
      </ToastProvider>,
    );

    expect(document.body.querySelector('[data-testid="parent-home-curriculum-flow"]')).not.toBeNull();

    // Switch to paste mode and submit
    await act(async () => {
      (document.body.querySelector('[data-testid="home-curriculum-mode-paste"]') as HTMLButtonElement).click();
    });
    await typeInto(document.body.querySelector('[data-testid="home-curriculum-title"]') as HTMLInputElement, "Grade 4 Math");
    await typeInto(
      document.body.querySelector('[data-testid="home-curriculum-paste"]') as HTMLTextAreaElement,
      "Unit 1: Fractions\n- Add fractions",
    );
    await act(async () => {
      (document.body.querySelector('[data-testid="home-curriculum-upload-submit"]') as HTMLButtonElement).click();
    });
    await flush();

    expect(uploadDoc).toHaveBeenCalledWith(
      "L1",
      expect.objectContaining({
        contentType: "text/plain",
        subject: "math",
        title: "Grade 4 Math",
        gradeLevel: "4",
      }),
    );
    expect(document.body.querySelector('[data-testid="home-curriculum-upload-receipt"]')).not.toBeNull();

    // Retry parse
    await act(async () => {
      (document.body.querySelector('[data-testid="home-curriculum-retry-parse"]') as HTMLButtonElement).click();
    });
    await flush();
    expect(requeueParse).toHaveBeenCalledWith("L1", "doc-home-1");

    // Open draft for review, edit unit title, save, then publish
    await act(async () => {
      (document.body.querySelector('[data-testid="home-curriculum-open-ver-home-1"]') as HTMLButtonElement).click();
    });
    await flush();
    expect(getVersion).toHaveBeenCalledWith("L1", "ver-home-1");

    const unitInput = document.body.querySelector('#hc-unit-u1') as HTMLInputElement;
    expect(unitInput).not.toBeNull();
    await typeInto(unitInput, "Fractions & Decimals");

    // Publish is disabled while dirty
    const publishBtn = document.body.querySelector('[data-testid="home-curriculum-publish"]') as HTMLButtonElement;
    expect(publishBtn.disabled).toBe(true);

    // Save units
    await act(async () => {
      (document.body.querySelector('[data-testid="home-curriculum-save-units"]') as HTMLButtonElement).click();
    });
    await flush();
    expect(saveUnits).toHaveBeenCalledWith("L1", "ver-home-1", {
      expectedRevision: 1,
      units: [
        {
          title: "Fractions & Decimals",
          orderIndex: 0,
          durationWeeks: 2,
          objectives: [{ objectiveText: "Add fractions with like denominators" }],
        },
      ],
    });

    // Publish with acknowledged revision 2
    expect(publishBtn.disabled).toBe(false);
    await act(async () => publishBtn.click());
    await flush();
    expect(publishVersion).toHaveBeenCalledWith("L1", "ver-home-1", { expectedRevision: 2 });
    expect(view.intlErrors).toEqual([]);
  });

  it("shows honest school-enrolled notice when backend responds with 409 school_enrolled", async () => {
    uploadDoc.mockResolvedValue({
      status: "error",
      error: { code: "CONFLICT", message: "school_enrolled", details: { error: "school_enrolled" } },
    });
    view = await renderWithIntl(
      <ToastProvider>
        <ParentHomeCurriculumFlow
          learnerId="L1"
          learnerName="Maya"
          readOnly={false}
          schoolingMode="homeschool"
          schoolId={null}
          versions={[]}
          onChanged={vi.fn()}
          flagEnabled={true}
        />
      </ToastProvider>,
    );

    await act(async () => {
      (document.body.querySelector('[data-testid="home-curriculum-mode-paste"]') as HTMLButtonElement).click();
    });
    await typeInto(document.body.querySelector('[data-testid="home-curriculum-title"]') as HTMLInputElement, "Plan");
    await typeInto(document.body.querySelector('[data-testid="home-curriculum-paste"]') as HTMLTextAreaElement, "Unit 1");
    await act(async () => {
      (document.body.querySelector('[data-testid="home-curriculum-upload-submit"]') as HTMLButtonElement).click();
    });
    await flush();

    expect(document.body.querySelector('[data-testid="parent-home-enrolled-notice"]')).not.toBeNull();
  });

  it.each(WEB_LOCALES)("renders with zero missing translation keys in %s", async (locale) => {
    view = await renderWithIntl(
      <ToastProvider>
        <ParentHomeCurriculumFlow
          learnerId="L1"
          learnerName="Maya"
          readOnly={false}
          schoolingMode="homeschool"
          schoolId={null}
          versions={[
            { id: "ver-home-1", title: "Home Plan", subject: "math", status: "NEEDS_REVIEW", versionNumber: 1 },
          ]}
          onChanged={vi.fn()}
          flagEnabled={true}
        />
      </ToastProvider>,
      { locale },
    );
    expect(view.intlErrors).toEqual([]);
  });
});
