// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import en from "../../../../../messages/en.json";
import ar from "../../../../../messages/ar.json";
import ParentProgressPage from "../page";

const reads = vi.hoisted(() => ({
  flag: vi.fn(), roster: vi.fn(), map: vi.fn(), levels: vi.fn(), reload: vi.fn(),
}));
vi.mock("@/lib/one-product/area-flags", () => ({ oneProductFamilyEnabled: reads.flag }));
vi.mock("@/components/parent/ParentLearnerContext", () => ({ useParentLearners: reads.roster }));
vi.mock("@/lib/api", () => ({
  getMasteryMap: reads.map,
  getLearner: async () => ({ status: "success", data: { firstName: "Sample" } }),
}));
vi.mock("@/lib/api/adaptive-learning", () => ({ getProgressToGradeLevel: reads.levels }));
vi.mock("@/lib/api/recommendation-approvals", () => ({
  listPendingProfileRecommendations: async () => ({ status: "success", data: [] }),
}));
vi.mock("@/components/parent/KParentProgressMount", () => ({ KParentProgressMount: () => null }));
vi.mock("@/components/adaptive/LatestSessionEvidence", () => ({ LatestSessionEvidence: () => null }));
vi.mock("@/components/learner/stage/AdultStampComposer", () => ({ AdultStampComposer: () => null }));

const learner = { id: "child-1", firstName: "Sample" };
const time = "2026-12-15T18:30:00Z";
const success = (data: unknown) => ({ status: "success", data });
const map = {
  learnerId: learner.id, sourceAsOf: time, overallPct: 89, deltaPct: 9, skills: [],
  bySubject: [{ subject: "math", pct: 64, level: "building" }, { subject: "science", pct: 82, level: "on_grade" }],
};
const math = {
  subjectKey: "math", distinctSkills: 11, lastEvidenceAt: time, gradeBand: "3", deliveryLevel: "3",
  counts: { masteredIndependent: 6, masteredWithSupport: 2, emerging: 3, notAssessed: 0, prerequisiteGap: 0, accessBarrier: 0 },
};
const levels = (row: unknown) => success({ learnerId: learner.id, subjects: { math: row } });
const failure = { status: "error", error: { code: "SERVICE_UNREACHABLE", message: "Failed" } };
let root: Root;
let el: HTMLElement;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.clearAllMocks();
  reads.roster.mockReturnValue({ status: "success", learners: [learner], activeLearner: learner });
  reads.map.mockResolvedValue(success(map));
  reads.levels.mockResolvedValue(levels(math));
  el = document.createElement("div");
  document.body.append(el);
  root = createRoot(el);
});

afterEach(() => {
  act(() => root.unmount());
  el.remove();
  vi.unstubAllGlobals();
});

async function mount(enabled: boolean, locale: "en" | "ar" = "en") {
  reads.flag.mockResolvedValue(enabled);
  const page = await ParentProgressPage();
  const messages = locale === "ar" ? ar : en;
  await act(async () => {
    root.render(
      <NextIntlClientProvider locale={locale} messages={messages as unknown as AbstractIntlMessages} timeZone="UTC">
        {page}
      </NextIntlClientProvider>,
    );
  });
}

describe.each(["en", "ar"] as const)("parent progress in %s", locale => {
  const labels = locale === "ar" ? ar : en;
  it("retains the original page when off", async () => {
    await mount(false, locale);
    expect(el.textContent).toContain(labels.parent.learnerProfile.progress.growthTitle);
    expect(el.querySelector("[data-subject]")).toBeNull();
    expect(el.querySelector('a[href="/parent/learners/child-1"]')).toBeTruthy();
  });

  it("keeps support counts with their subject and supplies text and a real table for the bar", async () => {
    await mount(true, locale);
    expect(reads.flag).toHaveBeenCalledOnce();
    expect(reads.map).toHaveBeenCalledWith(learner.id);
    expect(reads.levels).toHaveBeenCalledTimes(1);
    expect(reads.levels).toHaveBeenCalledWith(learner.id);
    expect(el.querySelector("h1")?.textContent).toBe(labels.parent.progress.bySubject.heading);
    const subject = el.querySelector('[data-subject="math"]');
    expect(subject?.querySelector("h2")?.textContent).toBe(labels.subjectNames.math);
    expect(subject?.querySelector("caption")?.textContent).toContain(labels.parent.home.metrics.skillsMastered);
    const cells = Array.from(subject!.querySelectorAll("td"), cell => cell.textContent);
    expect(cells).toEqual([6, 2].map(n => new Intl.NumberFormat(locale).format(n)));
    expect(subject?.querySelector('[data-pattern="solid"]')).toBeTruthy();
    expect(subject?.querySelector('[data-pattern="stripe"]')).toBeTruthy();
    expect(subject?.querySelector("time")?.dateTime).toBe(time);
    const other = el.querySelector('[data-subject="science"]');
    expect(other?.textContent).toContain(labels.parent.progress.bySubject.notMeasured);
    expect(other?.querySelector("table")).toBeNull();
    expect(el.textContent).not.toContain(labels.parent.learnerProfile.progress.growthTitle);
    expect(el.textContent).not.toContain("89%");
    expect(el.querySelector('a[href="/parent/learners/child-1"]')).toBeTruthy();
  });
});

it("keeps a readable mastery map when support fails and retries only the failed read", async () => {
  reads.levels.mockResolvedValueOnce(failure);
  await mount(true);
  expect(el.textContent).toContain(en.parent.progress.bySubject.supportUnavailable);
  expect(el.textContent).toContain("64%");
  expect(el.querySelector("[data-pattern]")).toBeNull();
  await act(async () => el.querySelector<HTMLButtonElement>('[data-testid="retry-support"]')!.click());
  expect(reads.levels).toHaveBeenCalledTimes(2);
  expect(reads.map).toHaveBeenCalledTimes(1);
  expect(el.querySelector('[data-subject="math"] table')).toBeTruthy();
});

it("keeps the subject evidence when the mastery map fails", async () => {
  reads.map.mockResolvedValue(failure);
  await mount(true);
  expect(el.textContent).toContain(en.parent.progress.bySubject.resultsUnavailable);
  expect(el.querySelector('[data-subject="math"] table')).toBeTruthy();
  expect(el.querySelector('[data-testid="retry-results"]')).toBeTruthy();
  expect(el.textContent).not.toContain(en.parent.learnerProfile.progress.empty);
});

it("does not manufacture support counts for a missing outcome", async () => {
  reads.levels.mockResolvedValue(levels({ ...math, counts: { masteredIndependent: 6 } }));
  await mount(true);
  expect(el.textContent).toContain(en.parent.progress.bySubject.supportUnavailable);
  expect(el.querySelector('[data-subject="math"] table')).toBeNull();
});

it("distinguishes an honest zero from a failed or absent read", async () => {
  reads.levels.mockResolvedValue(levels({ ...math, counts: { ...math.counts, masteredWithSupport: 0 } }));
  await mount(true);
  expect(el.querySelector('[data-subject="math"] tr:first-child td')?.textContent).toBe("6");
  expect(el.querySelector('[data-subject="math"] tr:last-child td')?.textContent).toBe("0");
  expect(el.querySelector('[aria-hidden="true"] [data-pattern="stripe"]')).toBeNull();
});

it("does not convert unassessed skills into zero mastery counts", async () => {
  reads.levels.mockResolvedValue(levels({ ...math, counts: {
    masteredIndependent: 0, masteredWithSupport: 0, notAssessed: 11,
  } }));
  await mount(true);
  const subject = el.querySelector('[data-subject="math"]');
  expect(subject?.textContent).toContain(en.parent.progress.bySubject.notMeasured);
  expect(subject?.querySelector("table")).toBeNull();
});

it("shows an empty state only after two successful empty reads", async () => {
  reads.map.mockResolvedValue(success({ ...map, bySubject: [] }));
  reads.levels.mockResolvedValue(success({ learnerId: learner.id, subjects: {} }));
  await mount(true);
  expect(el.textContent).toContain(en.parent.learnerProfile.progress.empty);
  expect(el.querySelector("img")).toBeNull();
  expect(el.querySelector("[data-subject]")).toBeNull();
});

it.each([true, false])("never issues subject reads for an unresolved learner (family=%s)", async enabled => {
  reads.roster.mockReturnValue({ status: "success", learners: [learner], reload: reads.reload });
  await mount(enabled);
  expect(el.querySelector('[role="alert"]')).toBeTruthy();
  expect(reads.levels).not.toHaveBeenCalled();
  expect(reads.map).not.toHaveBeenCalled();
});

it("reports unavailable rather than empty for unrecognised subjects", async () => {
  reads.map.mockResolvedValue(success({ ...map, bySubject: [{ subject: "unknown_raw_key", pct: 40 }] }));
  reads.levels.mockResolvedValue(levels({ ...math, subjectKey: "unknown_raw_key" }));
  await mount(true);
  expect(el.textContent).toContain(en.parent.progress.bySubject.resultsUnavailable);
  expect(el.textContent).toContain(en.parent.progress.bySubject.supportUnavailable);
  expect(el.textContent).not.toContain("unknown_raw_key");
  expect(el.textContent).not.toContain(en.parent.learnerProfile.progress.empty);
});

it("withholds both results if they belong to another learner", async () => {
  reads.map.mockResolvedValue(success({ ...map, learnerId: "different" }));
  reads.levels.mockResolvedValue(success({ learnerId: "different", subjects: { math } }));
  await mount(true);
  expect(el.querySelector("[data-subject]")).toBeNull();
  expect(el.textContent).toContain(en.parent.progress.bySubject.resultsUnavailable);
  expect(el.textContent).toContain(en.parent.progress.bySubject.supportUnavailable);
});
