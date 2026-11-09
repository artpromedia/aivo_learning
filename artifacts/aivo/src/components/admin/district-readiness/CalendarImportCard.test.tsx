// @vitest-environment jsdom
/**
 * CalendarImportCard (syllabus-sync GAP-8 closure).
 *   • preview shows the SERVER-parsed inventory verbatim — terms/breaks in
 *     the table, every skipped event WITH its reason, warnings;
 *   • Publish stays disabled until a preview exists and is disabled again
 *     when the publish-plane validation lists problems (which render as an
 *     alert), so an invalid file can never be committed from this surface;
 *   • a successful publish toasts the flagged-plan count and clears the
 *     staged file; a failed preview surfaces the server message, never a
 *     silent blank;
 *   • no district identifier on file → the honest empty note, no controls.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { Result } from "@/lib/contracts/types";
import type {
  CalendarImportPreview,
  CalendarImportPublished,
  CalendarImportRequest,
} from "@/lib/api/calendar-import";
import type { CurriculumCoverage } from "@/lib/api/curriculum-admin";
import enMessages from "../../../../messages/en.json";

vi.mock("next-intl", () => {
  const lookup = (path: string): unknown =>
    path
      .split(".")
      .reduce<unknown>(
        (acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined),
        enMessages as Record<string, unknown>,
      );
  return {
    useTranslations: (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
      const full = ns ? `${ns}.${key}` : key;
      const raw = lookup(full);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
      return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
  };
});

const toast = vi.fn();
vi.mock("@/components/primitives/Toast", () => ({
  useToast: () => ({ toast }),
}));

const getCurriculumCoverage = vi.fn<() => Promise<Result<CurriculumCoverage>>>();
vi.mock("@/lib/api/curriculum-admin", () => ({
  getCurriculumCoverage: () => getCurriculumCoverage(),
}));

const previewCalendarImport =
  vi.fn<(req: CalendarImportRequest) => Promise<Result<CalendarImportPreview>>>();
const publishCalendarImport =
  vi.fn<(req: CalendarImportRequest) => Promise<Result<CalendarImportPublished>>>();
vi.mock("@/lib/api/calendar-import", () => ({
  previewCalendarImport: (req: CalendarImportRequest) => previewCalendarImport(req),
  publishCalendarImport: (req: CalendarImportRequest) => publishCalendarImport(req),
}));

import { CalendarImportCard } from "./CalendarImportCard";

const COVERAGE: CurriculumCoverage = {
  schools: [],
  districtSubjects: [],
  districtIds: [{ districtId: "district-1", districtName: "Unified 12" }],
  expiring: [],
  totals: { learners: 0, covered: 0, overridden: 0, unmapped: 0 },
};

const PREVIEW: CalendarImportPreview = {
  scope: { type: "DISTRICT", id: "district-1" },
  committed: false,
  format: "ics",
  terms: [],
  breaks: [
    { name: "Thanksgiving Break", kind: "break", start_date: "2026-11-23", end_date: "2026-11-27" },
  ],
  skipped: [{ item: "Board Meeting", reason: "not recognized as a school closure" }],
  warnings: [],
  validationProblems: [],
};

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  toast.mockReset();
  getCurriculumCoverage.mockReset();
  previewCalendarImport.mockReset();
  publishCalendarImport.mockReset();
  getCurriculumCoverage.mockResolvedValue({ status: "success", data: COVERAGE });
});

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});

async function render(el: React.ReactElement) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => root!.render(el));
}

const text = () => document.body.textContent ?? "";
const buttons = () => [...document.body.querySelectorAll("button")];
const findButton = (label: string) => buttons().find((b) => (b.textContent ?? "").includes(label));

async function stageFile(contents = "BEGIN:VCALENDAR") {
  const input = document.body.querySelector<HTMLInputElement>('input[type="file"]')!;
  const file = new File([contents], "district.ics", { type: "text/calendar" });
  Object.defineProperty(input, "files", { value: [file] });
  await act(async () => {
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  // FileReader/text() resolves on a microtask after the event.
  await act(async () => Promise.resolve());
}

describe("CalendarImportCard", () => {
  it("previews the server-parsed inventory including skipped reasons", async () => {
    previewCalendarImport.mockResolvedValue({ status: "success", data: PREVIEW });
    await render(<CalendarImportCard />);
    expect(findButton("Publish calendar")!.disabled).toBe(true);

    await stageFile();
    await act(async () => findButton("Preview")!.click());

    expect(previewCalendarImport).toHaveBeenCalledTimes(1);
    expect(previewCalendarImport.mock.calls[0][0]).toMatchObject({
      scopeType: "DISTRICT",
      scopeId: "district-1",
    });
    expect(text()).toContain("Thanksgiving Break");
    expect(text()).toContain("2026-11-23");
    // Inventory honesty: the skipped event shows WITH its reason.
    expect(text()).toContain("Board Meeting");
    expect(text()).toContain("not recognized as a school closure");
    expect(findButton("Publish calendar")!.disabled).toBe(false);
  });

  it("keeps Publish disabled while the publish-plane validation lists problems", async () => {
    previewCalendarImport.mockResolvedValue({
      status: "success",
      data: { ...PREVIEW, validationProblems: ["terms 1 and 2 overlap"] },
    });
    await render(<CalendarImportCard />);
    await stageFile();
    await act(async () => findButton("Preview")!.click());

    expect(text()).toContain("terms 1 and 2 overlap");
    expect(findButton("Publish calendar")!.disabled).toBe(true);
    expect(publishCalendarImport).not.toHaveBeenCalled();
  });

  it("publishes through the same request shape and toasts the flagged-plan count", async () => {
    previewCalendarImport.mockResolvedValue({ status: "success", data: PREVIEW });
    publishCalendarImport.mockResolvedValue({
      status: "success",
      data: {
        ...PREVIEW,
        committed: true,
        calendarId: "cal-1",
        learnersInScope: 40,
        pacingPlansFlagged: 7,
      },
    });
    await render(<CalendarImportCard />);
    await stageFile();
    await act(async () => findButton("Preview")!.click());
    await act(async () => findButton("Publish calendar")!.click());

    expect(publishCalendarImport).toHaveBeenCalledTimes(1);
    expect(toast).toHaveBeenCalledWith(expect.stringContaining("7 pacing plans flagged"), {
      tone: "success",
    });
    // The staged preview clears after a successful publish.
    expect(text()).not.toContain("Thanksgiving Break");
  });

  it("surfaces a failed preview's server message instead of a silent blank", async () => {
    previewCalendarImport.mockResolvedValue({
      status: "error",
      error: { code: "SVC_422", message: "row 3: unparseable date(s)", ref: "AIVO-SVC-422" },
    });
    await render(<CalendarImportCard />);
    await stageFile("name,start\nWinter,2026-13-40");
    await act(async () => findButton("Preview")!.click());

    expect(text()).toContain("row 3: unparseable date(s)");
    expect(findButton("Publish calendar")!.disabled).toBe(true);
  });

  it("switching the target district invalidates the held preview", async () => {
    getCurriculumCoverage.mockResolvedValue({
      status: "success",
      data: {
        ...COVERAGE,
        districtIds: [
          { districtId: "district-1", districtName: "Unified 12" },
          { districtId: "district-2", districtName: "Unified 99" },
        ],
      },
    });
    previewCalendarImport.mockResolvedValue({ status: "success", data: PREVIEW });
    await render(<CalendarImportCard />);
    await stageFile();
    await act(async () => findButton("Preview")!.click());
    expect(findButton("Publish calendar")!.disabled).toBe(false);

    const select = document.body.querySelector("select")!;
    await act(async () => {
      select.value = "district-2";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    // The preview was scoped to district-1 — it must clear, and Publish
    // must disable until the admin re-previews against district-2.
    expect(text()).not.toContain("Thanksgiving Break");
    expect(findButton("Publish calendar")!.disabled).toBe(true);
    expect(publishCalendarImport).not.toHaveBeenCalled();
  });

  it("renders the honest no-district note when no identifier is on file", async () => {
    getCurriculumCoverage.mockResolvedValue({
      status: "success",
      data: { ...COVERAGE, districtIds: [] },
    });
    await render(<CalendarImportCard />);
    expect(text()).toContain("No district identifier is on file yet");
    expect(findButton("Preview")).toBeUndefined();
  });
});
