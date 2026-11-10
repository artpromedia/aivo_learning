// @vitest-environment jsdom
/**
 * Exact version destinations (CONTRACT.md §3, §6; SG09, SG11 / SC03, SC10,
 * SC13): `?versionId=` opens that version and no other, a published version
 * is read-only with its lineage, and pacing is shown only as the server
 * reports it was applied.
 */
import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { messagesFor, renderWithIntl, WEB_LOCALES, type IntlRender } from "@/test/render-with-intl";

const getDetail = vi.fn();
const getStatus = vi.fn();
const getSource = vi.fn();
const saveContent = vi.fn();
vi.mock("@/lib/api/teacher-curriculum", async (original) => ({
  ...(await original<typeof import("@/lib/api/teacher-curriculum")>()),
  getTeacherCurriculumDetail: (...a: unknown[]) => getDetail(...a),
  getCurriculumApplicationStatus: (...a: unknown[]) => getStatus(...a),
  getObjectiveSource: (...a: unknown[]) => getSource(...a),
  saveCurriculumContent: (...a: unknown[]) => saveContent(...a),
}));
const listVersions = vi.fn();
const listRequests = vi.fn();
vi.mock("@/lib/api", () => ({
  listCurriculumVersions: (...a: unknown[]) => listVersions(...a),
  listCurriculumRequests: (...a: unknown[]) => listRequests(...a),
  listCurriculumDocuments: vi.fn(async () => ({ status: "success", data: [] })),
  listAssignableCurriculumTargets: vi.fn(async () => ({ status: "success", data: { learners: [], classrooms: [] } })),
}));
vi.mock("@/components/teacher/curriculum/IntakeModal", () => ({ IntakeModal: () => null }));
vi.mock("@/components/teacher/curriculum/RequestsInbox", () => ({
  RequestsInbox: () => <div data-testid="requests-inbox" />,
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>{children}</a>
  ),
}));

import { TeacherCurriculumPageClient } from "../TeacherCurriculumPageClient";
import { VersionView } from "../VersionView";
import {
  button,
  click,
  conflictResult,
  detailOf,
  dialog,
  failure,
  flush,
  ok,
  rev,
  typeInto,
  wireDetail,
  wireObjective,
  wireUnit,
  wireVersion,
  withToasts,
} from "./harness";

let view: IntlRender | null = null;
const onBack = vi.fn();
const onPublished = vi.fn();
const onOpenVersion = vi.fn();
const root = () => view!.container;
const text = () => (root().textContent ?? "").replace(/\s+/g, " ");

const publishedWire = (over: Record<string, unknown> = {}) =>
  wireDetail({
    version: wireVersion({ id: "v9", status: "PUBLISHED", title: "Grade 4 math — spring" }),
    readOnly: true,
    revision: rev(4),
    validatedRevision: 4,
    source: { documentId: "doc-1", fileName: "term-plan.pdf", extraction: { status: "partial", origin: "text", coverage: { unitsRead: 3, unitsTotal: 5, unit: "page" }, omitted: [{ label: "Page 4", reason: "scan too faint" }] } },
    lineage: {
      supersedesVersionId: "v8",
      supersededByVersionId: null,
      publishedAt: "2026-11-01T09:00:00.000Z",
      effectiveFrom: "2026-11-03",
      effectiveTo: null,
      assignments: [
        { id: "a1", scopeType: "CLASSROOM", scopeId: "c1", scopeName: "Room 4B", status: "active", effectiveFrom: "2026-11-03", effectiveTo: null },
        { id: "a2", scopeType: "LEARNER", scopeId: "l1", scopeName: null, status: "scheduled", effectiveFrom: "2026-12-01", effectiveTo: null },
        { id: "a3", scopeType: "LEARNER", scopeId: "l2", scopeName: "Maya", status: "paused_by_admin", effectiveFrom: null, effectiveTo: null },
      ],
    },
    units: [
      wireUnit("u1", "Word problems", [
        wireObjective("o1", "Solve multi-step word problems", {
          sourceAnchor: { label: "p.3 §2", page: 3, locator: "§2" },
          catalogueStatus: "valid",
          skillMatchStatus: "matched",
          teacherConstraints: ["Use a number line"],
        }),
      ], { termLabel: "Spring term", startDate: "2026-01-12", endDate: "2026-03-20" }),
    ],
    ...over,
  });

const applied = (over: Record<string, unknown> = {}) =>
  ok({ versionId: "v9", pacing: { status: "applied", receiptId: "rcpt-77", appliedAt: "2026-11-03T08:00:00.000Z", ...over }, scopes: [{ scopeType: "CLASSROOM", scopeId: "c1", status: "pending", receiptId: null }] });

const mountView = async (versionId = "v9") => {
  view = await renderWithIntl(
    withToasts(<VersionView versionId={versionId} onBack={onBack} onPublished={onPublished} onOpenVersion={onOpenVersion} />),
  );
  await flush();
};

beforeEach(() => {
  window.localStorage.clear();
  window.history.replaceState(null, "", "/teacher/syllabus");
  for (const fn of [getDetail, getStatus, getSource, saveContent, listVersions, listRequests, onBack, onPublished, onOpenVersion]) fn.mockReset();
  listVersions.mockResolvedValue(ok([]));
  listRequests.mockResolvedValue(ok([]));
  getStatus.mockResolvedValue(applied());
});
afterEach(() => {
  view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

describe("version view", () => {
  it("opens a draft in the review editor", async () => {
    getDetail.mockResolvedValue(ok(detailOf(wireDetail())));
    await mountView("v1");
    expect(getDetail).toHaveBeenCalledWith("v1");
    expect(root().querySelector("[data-review-state]")).not.toBeNull();
    expect(root().querySelector('[data-version-view="read-only"]')).toBeNull();
    expect(getStatus).not.toHaveBeenCalled();
  });

  it("opens a published version read-only: no field, no save, no publish", async () => {
    getDetail.mockResolvedValue(ok(detailOf(publishedWire())));
    await mountView();
    expect(root().querySelector('[data-version-view="read-only"]')).not.toBeNull();
    expect(root().querySelectorAll("input, textarea, select")).toHaveLength(0);
    expect(button("Save", root())).toBeNull();
    expect(button("Publish", root())).toBeNull();
    expect(text()).toContain("Read only");
    expect(text()).toContain("Published versions can't be edited — corrections create a new version.");
    expect(text()).toContain("Solve multi-step word problems");
    expect(text()).toContain("Your file asks for");
    expect(text()).toContain("p.3 §2");
    expect(text()).toContain("In your file: Spring term");
    expect(view!.intlErrors).toEqual([]);
  });

  it("treats an editable-looking status as read-only when the server says readOnly", async () => {
    getDetail.mockResolvedValue(ok(detailOf(wireDetail({ readOnly: true }))));
    await mountView("v1");
    expect(root().querySelector('[data-version-view="read-only"]')).not.toBeNull();
    expect(root().querySelectorAll("input, textarea")).toHaveLength(0);
  });

  it("shows lineage and each assignment with its own status", async () => {
    getDetail.mockResolvedValue(ok(detailOf(publishedWire())));
    await mountView();
    const rows = Array.from(root().querySelectorAll("[data-assignment-status]"));
    expect(rows.map((r) => r.getAttribute("data-assignment-status"))).toEqual(["active", "scheduled", "paused_by_admin"]);
    expect(rows[0].textContent).toContain("Room 4B");
    expect(rows[0].textContent).toContain("In effect");
    // A future-dated assignment is scheduled, not in effect.
    expect(rows[1].textContent).toContain("Scheduled");
    expect(rows[1].textContent).not.toContain("In effect");
    // Unknown assignment status: neutral words, not "In effect".
    expect(rows[2].textContent).toContain("Status not reported");
    await click(button("Open the version this replaced", root()));
    expect(onOpenVersion).toHaveBeenCalledWith("v8");
    expect(button("Open the version that replaced this", root())).toBeNull();
  });

  it("says lineage was not reported instead of showing an empty assignment list", async () => {
    getDetail.mockResolvedValue(ok(detailOf(publishedWire({ lineage: undefined }))));
    await mountView();
    expect(text()).toContain("Publication and assignment details weren't reported for this version.");
    expect(text()).not.toContain("No assignments are recorded");
  });

  it("says the version can't be opened on 404/403 and opens nothing in its place", async () => {
    getDetail.mockResolvedValue(failure(404));
    await mountView("gone");
    expect(root().querySelector('[data-version-view="unavailable"]')).not.toBeNull();
    expect(text()).toContain("This version can't be opened");
    expect(text()).toContain("AIVO-SVC-404");
    expect(root().querySelector("[data-review-state]")).toBeNull();
    await click(button("Back to curriculum", root()));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it("offers a retry, not a verdict, when the read fails for another reason", async () => {
    getDetail.mockResolvedValue(failure(503));
    await mountView();
    expect(root().querySelector('[data-version-view="unavailable"]')).toBeNull();
    expect(root().querySelector('[data-version-view="read-only"]')).toBeNull();
    expect(getDetail).toHaveBeenCalledTimes(1);
  });
});

describe("pacing application status", () => {
  const pacing = () => root().querySelector("[data-pacing-status]");
  const mountPublished = async () => {
    getDetail.mockResolvedValue(ok(detailOf(publishedWire())));
    await mountView();
  };

  it("shows applied with its receipt, and a pending scope separately", async () => {
    await mountPublished();
    expect(getStatus).toHaveBeenCalledWith("v9");
    expect(pacing()!.getAttribute("data-pacing-status")).toBe("applied");
    expect(pacing()!.textContent).toContain("Pacing updated");
    expect(pacing()!.textContent).toContain("Receipt rcpt-77");
    expect(pacing()!.textContent).toContain("Pacing update pending");
    expect(text()).toContain("Publishing a plan does not by itself update pacing.");
  });

  it.each([
    ["pending", "Pacing update pending"],
    ["failed", "Pacing update failed"],
    ["unknown", "Pacing status not reported"],
    ["reconciling", "Pacing status not reported"],
  ])("never shows %s as applied", async (status, label) => {
    getStatus.mockResolvedValue(ok({ versionId: "v9", pacing: { status, receiptId: null, appliedAt: null }, scopes: [] }));
    await mountPublished();
    expect(pacing()!.textContent).toContain(label);
    expect(pacing()!.textContent).not.toContain("Pacing updated");
  });

  it("stays neutral when the status cannot be read or the route is absent", async () => {
    getStatus.mockResolvedValue(failure(404));
    await mountPublished();
    expect(pacing()!.getAttribute("data-pacing-status")).toBe("unavailable");
    expect(pacing()!.textContent).toContain("Pacing status couldn't be loaded");
    expect(text()).not.toContain("Pacing updated");
    getStatus.mockResolvedValue(applied());
    await click(button("Try again", pacing()!));
    expect(root().querySelector("[data-pacing-status]")!.getAttribute("data-pacing-status")).toBe("applied");
  });

  it("stays neutral when the body has no pacing", async () => {
    getStatus.mockResolvedValue(ok(null));
    await mountPublished();
    expect(pacing()!.getAttribute("data-pacing-status")).toBe("unavailable");
  });
});

describe("workspace deep link", () => {
  const mountPage = async (initialVersionId: string | null) => {
    view = await renderWithIntl(withToasts(<TeacherCurriculumPageClient initialVersionId={initialVersionId} />));
    await flush();
  };

  it("opens exactly the version in ?versionId= instead of the Requests tab", async () => {
    getDetail.mockResolvedValue(ok(detailOf(wireDetail({ version: wireVersion({ id: "v-42" }) }))));
    await mountPage("v-42");
    expect(getDetail).toHaveBeenCalledWith("v-42");
    expect(root().querySelector("[data-review-state]")).not.toBeNull();
    expect(root().querySelector('[data-testid="requests-inbox"]')).toBeNull();
    expect(new URL(window.location.href).searchParams.get("versionId")).toBe("v-42");
  });

  it("opens a published version from the link read-only", async () => {
    getDetail.mockResolvedValue(ok(detailOf(publishedWire())));
    await mountPage("v9");
    expect(root().querySelector('[data-version-view="read-only"]')).not.toBeNull();
  });

  it("starts on Requests without the parameter, and clears it when the version is closed", async () => {
    await mountPage(null);
    expect(getDetail).not.toHaveBeenCalled();
    expect(root().querySelector('[data-testid="requests-inbox"]')).not.toBeNull();
    view!.unmount();
    getDetail.mockResolvedValue(ok(detailOf(wireDetail())));
    await mountPage("v1");
    await click(button("Back", root()));
    expect(new URL(window.location.href).searchParams.get("versionId")).toBeNull();
    expect(root().querySelector("[data-review-state]")).toBeNull();
  });

  it("follows a link to another version while the page is already open", async () => {
    getDetail.mockImplementation(async (id: string) => ok(detailOf(wireDetail({ version: wireVersion({ id, title: `Plan ${id}` }) }))));
    await mountPage("v-1");
    await view!.rerender(withToasts(<TeacherCurriculumPageClient initialVersionId="v-2" />));
    await flush();
    expect(getDetail).toHaveBeenLastCalledWith("v-2");
    expect((root().querySelector("#review-version-title") as HTMLInputElement).value).toBe("Plan v-2");
    expect(new URL(window.location.href).searchParams.get("versionId")).toBe("v-2");
  });

  it("asks before a tab change drops unsaved edits", async () => {
    getDetail.mockResolvedValue(ok(detailOf(wireDetail())));
    await mountPage("v1");
    await typeInto(root().querySelector("#review-version-title"), "Unsaved title");
    const tab = Array.from(root().querySelectorAll('[role="tab"], button')).find((b) => b.textContent === "My curricula") as HTMLElement;
    await click(tab);
    expect(dialog()).not.toBeNull();
    expect(root().querySelector("[data-review-state]")).not.toBeNull();
    await click(button("Stay", dialog()!));
    expect((root().querySelector("#review-version-title") as HTMLInputElement).value).toBe("Unsaved title");
  });
});

describe("every locale", () => {
  it.each(WEB_LOCALES.map((locale) => [locale]))("%s renders the unsaved, conflict and read-only states with no missing or malformed copy", async (locale) => {
    const messages = await messagesFor(locale);
    // Draft: unsaved edits, then a conflict with a comparison.
    getDetail.mockResolvedValue(
      ok(detailOf(wireDetail({
        source: publishedWire().source,
        units: [wireUnit("u1", "Word problems", [wireObjective("o1", "Solve", { sourceAnchor: { label: "p.3", page: 3, locator: null }, catalogueStatus: "pending", skillMatchStatus: "unmatched", teacherConstraints: ["Use a number line"] })])],
      }))),
    );
    view = await renderWithIntl(
      withToasts(<VersionView versionId="v1" onBack={onBack} onPublished={onPublished} onOpenVersion={onOpenVersion} />),
      { locale, messages },
    );
    await flush();
    await typeInto(root().querySelector("#review-version-title"), "Mine");
    expect(root().querySelector("[data-unsaved-edits]")).not.toBeNull();
    const saveButton = root().querySelectorAll("button")[1] as HTMLButtonElement;
    saveContent.mockResolvedValue(conflictResult(9, { version: detailOf(wireDetail({ version: wireVersion({ title: "Theirs" }) })).version, units: wireDetail().units }));
    await click(saveButton);
    expect(root().querySelector('[data-state-id="conflict"]')).not.toBeNull();
    expect(root().querySelector('[data-diff-path="title"]')).not.toBeNull();
    const draftErrors = view.intlErrors.map((e) => e.message);
    view.unmount();
    // Published: lineage, pacing, source.
    getDetail.mockResolvedValue(ok(detailOf(publishedWire())));
    view = await renderWithIntl(
      withToasts(<VersionView versionId="v9" onBack={onBack} onPublished={onPublished} onOpenVersion={onOpenVersion} />),
      { locale, messages },
    );
    await flush();
    expect(root().querySelector("[data-pacing-status]")).not.toBeNull();
    expect([...draftErrors, ...view.intlErrors.map((e) => e.message)]).toEqual([]);
  });
});
