// @vitest-environment jsdom
/**
 * Request and parse recovery (SG09 / SC03, F3): a started request always has
 * a way back to its exact draft, and the intake narrates only what the last
 * status read actually said.
 */
import * as React from "react";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl, type IntlRender } from "@/test/render-with-intl";

const listRequests = vi.fn();
const actOnRequest = vi.fn();
const uploadDocument = vi.fn();
const listDocuments = vi.fn();
const retryParse = vi.fn();
vi.mock("@/lib/api", () => ({
  listTeacherCurriculumRequests: (...a: unknown[]) => listRequests(...a),
  actOnCurriculumRequest: (...a: unknown[]) => actOnRequest(...a),
  uploadCurriculumDocument: (...a: unknown[]) => uploadDocument(...a),
  listCurriculumDocuments: (...a: unknown[]) => listDocuments(...a),
  retryCurriculumParse: (...a: unknown[]) => retryParse(...a),
}));

import { IntakeModal } from "../IntakeModal";
import { RequestsInbox } from "../RequestsInbox";
import { button, click, dialog, failure, flush, ok, typeInto, withToasts } from "./harness";

let view: IntlRender | null = null;
const root = () => view!.container;

const request = (over: Record<string, unknown>) => ({
  id: "r1",
  learnerId: "l1",
  subject: "math",
  gradeLevel: "4",
  courseName: null,
  academicYear: null,
  term: null,
  message: null,
  status: "IN_PROGRESS",
  declineReason: null,
  teacherUserId: "t1",
  teacherEmail: null,
  expiresAt: null,
  linkedVersionId: null,
  statusEvents: [],
  createdAt: "2026-11-01T00:00:00.000Z",
  learnerName: "Maya",
  learnerGrade: "4",
  ...over,
});

beforeEach(() => {
  for (const fn of [listRequests, actOnRequest, uploadDocument, listDocuments, retryParse]) fn.mockReset();
});
afterEach(() => {
  vi.useRealTimers();
  view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

describe("request inbox recovery", () => {
  const onStart = vi.fn();
  const onOpenVersion = vi.fn();
  const mount = async (rows: unknown[]) => {
    onStart.mockReset();
    onOpenVersion.mockReset();
    listRequests.mockResolvedValue(ok(rows));
    view = await renderWithIntl(withToasts(<RequestsInbox onStart={onStart} onOpenVersion={onOpenVersion} />));
    await flush();
  };

  it("lets a started request with no upload yet continue, without changing its status again", async () => {
    const row = request({ status: "IN_PROGRESS" });
    await mount([row]);
    await click(button("Continue the plan", root()));
    expect(onStart).toHaveBeenCalledWith(row);
    expect(actOnRequest).not.toHaveBeenCalled();
    expect(onOpenVersion).not.toHaveBeenCalled();
  });

  it("opens the exact linked draft for a started or needs-review request", async () => {
    await mount([request({ id: "r1", status: "IN_PROGRESS", linkedVersionId: "v-7" }), request({ id: "r2", status: "NEEDS_REVIEW", linkedVersionId: "v-8" })]);
    const resume = Array.from(root().querySelectorAll("[data-request-resume]")) as HTMLElement[];
    expect(resume.map((b) => b.textContent)).toEqual(["Review the draft", "Review the draft"]);
    await click(resume[0]);
    await click(resume[1]);
    expect(onOpenVersion.mock.calls).toEqual([["v-7"], ["v-8"]]);
    expect(onStart).not.toHaveBeenCalled();
  });

  it("opens the published plan a request led to", async () => {
    await mount([request({ status: "PUBLISHED", linkedVersionId: "v-9" })]);
    await click(button("View the published plan", root()));
    expect(onOpenVersion).toHaveBeenCalledWith("v-9");
  });

  it("offers nothing it cannot honour, and never calls an unknown status New", async () => {
    await mount([request({ id: "r1", status: "PUBLISHED" }), request({ id: "r2", status: "ESCALATED" }), request({ id: "r3", status: "CANCELLED" })]);
    expect(root().querySelector("[data-request-resume]")).toBeNull();
    const text = root().textContent ?? "";
    expect(text).toContain("Status not reported");
    expect(text).toContain("Cancelled");
    expect(text).not.toContain("New");
    expect(view!.intlErrors).toEqual([]);
  });
});

describe("intake parse status", () => {
  const doc = (over: Record<string, unknown> = {}) => ({ id: "d1", fileName: "plan.txt", byteSize: 120, malwareScanStatus: "clean", parseStatus: "queued", ...over });
  const tick = async (ms: number) => {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });
  };
  const narration = () => dialog()!.querySelector('[aria-live="polite"]')!.textContent;

  const upload = async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    uploadDocument.mockResolvedValue(ok({ document: doc(), parseJobId: "j1" }));
    view = await renderWithIntl(withToasts(<IntakeModal open onClose={() => undefined} linkedRequest={null} onParsed={() => undefined} />));
    await tick(50);
    const sheet = dialog()!;
    await act(async () => {
      (Array.from(sheet.querySelectorAll("button")).find((b) => b.textContent === "Paste text") as HTMLElement).click();
    });
    await typeInto(sheet.querySelector("textarea"), "Unit 1: Word problems\nObjective: solve multi-step problems");
    await act(async () => {
      (Array.from(sheet.querySelectorAll("button")).filter((b) => b.textContent === "Add curriculum").pop() as HTMLElement).click();
    });
    await tick(10);
    expect(uploadDocument).toHaveBeenCalledTimes(1);
  };

  it("says 'waiting to parse' only for a queued document", async () => {
    await upload();
    expect(narration()).toBe("Waiting to parse");
    listDocuments.mockResolvedValue(ok([doc({ parseStatus: "reconciling" })]));
    await tick(3100);
    expect(narration()).toBe("Status not reported");
  });

  it("says the status read failed instead of keeping the last reassuring label", async () => {
    await upload();
    listDocuments.mockResolvedValue(failure(503));
    await tick(3100);
    expect(narration()).toBe("We can't check on this file right now. It may still be processing.");
    listDocuments.mockResolvedValue(ok([doc({ parseStatus: "parsing", extractionStatus: "pending" })]));
    await tick(3100);
    expect(narration()).toBe("Reading the file");
  });

  it("says the file was not found in the status list rather than assuming progress", async () => {
    await upload();
    listDocuments.mockResolvedValue(ok([]));
    await tick(3100);
    expect(narration()).toBe("We can't check on this file right now. It may still be processing.");
  });

  it("names an unreadable file and why, with a real retry", async () => {
    await upload();
    listDocuments.mockResolvedValue(
      ok([doc({ parseStatus: "failed", extraction: { status: "unreadable", origin: "none", coverage: null, omitted: [{ label: "Document body", reason: "no_text_found" }] } })]),
    );
    await tick(3100);
    expect(narration()).toBe("File couldn't be read");
    const text = dialog()!.textContent ?? "";
    expect(text).toContain("no units or objectives were taken from it");
    expect(text).toContain("Document body — No text was found");
    expect(button("Try parsing again", dialog()!)).not.toBeNull();
  });

  it("keeps the generic parse failure when the backend does not report extraction", async () => {
    await upload();
    listDocuments.mockResolvedValue(ok([doc({ parseStatus: "failed" })]));
    await tick(3100);
    expect(narration()).toBe("We couldn't read a plan out of that file. Try pasting the text instead.");
    expect(dialog()!.querySelector("[data-extraction-status]")).toBeNull();
  });
});
