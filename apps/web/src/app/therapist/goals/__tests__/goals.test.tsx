// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EducatorChoiceProvider } from "@/components/teacher/EducatorChoice";
import en from "../../../../../messages/en.json";
import ar from "../../../../../messages/ar.json";
import copy from "../goals.json";
import { SUPPORTED_LOCALES } from "@aivo/i18n-contract";
import Page from "../page";

const stub = vi.hoisted(() => ({
  goals: vi.fn(),
  caseload: vi.fn(),
  post: vi.fn(),
  toast: vi.fn(),
  search: new URLSearchParams(),
  scope: { status: "ready", activeLearnerId: "sample", learners: [{ id: "sample" }], contexts: [] },
}));
vi.mock("next/navigation", () => ({ useSearchParams: () => stub.search }));
vi.mock("@/components/therapist/TherapistScope", () => ({
  useRequestedTherapistLearner: () => ({ scope: stub.scope, selectionLoading: false, unavailable: false }),
  useTherapistScope: () => stub.scope,
  useTherapistExactRouteOverride: () => ({ unpinned: false, clearExactRoute: vi.fn() }),
}));
vi.mock("@/components/primitives/Toast", () => ({ useToast: () => ({ toast: stub.toast }) }));
vi.mock("@/lib/api", () => ({
  listTherapyGoals: stub.goals,
  listCaseload: stub.caseload,
  contributeToIep: stub.post,
}));

const ok = (data: unknown) => ({ status: "success", data });
const goal = {
  learnerId: "sample",
  id: "one",
  title: "Request a turn",
  area: "Communication",
  progressPct: null,
  sessionsDone: 4,
  sessionsTotal: null,
  updatedAt: "2026-12-08T10:00:00Z",
};
const measured = {
  ...goal,
  id: "two",
  title: "Describe an object",
  progressPct: 0,
  measurement: { kind: "stale", pct: 0, staleAfterDays: 30, observedAt: "2026-10-08T10:00:00Z" },
};
beforeEach(() => {
  vi.clearAllMocks();
  stub.search = new URLSearchParams();
  stub.goals.mockResolvedValue(ok([goal, measured]));
  stub.caseload.mockResolvedValue(ok([{ id: "sample", name: "Sam R." }]));
  stub.post.mockResolvedValue(ok({ contributed: true }));
});
afterEach(cleanup);
function show(enabled: boolean, locale: "en" | "ar" = "en") {
  const m = locale === "en" ? en : ar;
  return render(
    <NextIntlClientProvider
      locale={locale}
      timeZone="UTC"
      messages={{
        therapist: { goals: m.therapist.goals, caseload: m.therapist.caseload },
        common: {
          actions: m.common.actions,
          states: m.common.states,
          nameUnavailable: m.common.nameUnavailable,
        },
        errors: m.errors,
      }}
    >
      <EducatorChoiceProvider enabled={enabled}>
        <Page />
      </EducatorChoiceProvider>
    </NextIntlClientProvider>,
  );
}

describe("therapist goals", () => {
  it.each(SUPPORTED_LOCALES)("supplies every goals label in %s", (locale) => {
    expect(Object.keys(copy[locale]).sort()).toEqual(Object.keys(copy.en).sort());
    expect(Object.values(copy[locale]).every((value) => value.trim().length > 0)).toBe(true);
  });
  it("keeps the exact goal readable through a failed name lookup without reloading clinical data", async () => {
    stub.search.set("goal", "one");
    stub.caseload.mockResolvedValueOnce({ status: "error", error: { code: "SVC_DOWN" } });
    show(true);
    expect(await screen.findByText(goal.title)).toBeTruthy();
    expect(screen.getByText(en.common.nameUnavailable)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: en.common.actions.tryAgain }));
    expect(await screen.findByText("Sam R.")).toBeTruthy();
    expect(stub.goals).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(measured.title)).toBeNull();
    expect(screen.getByRole("link", { name: "Open learner record" }).getAttribute("href")).toBe(
      "/therapist/clients/sample/adaptive-care",
    );
  });
  it("leaves the existing goal page and its action untouched outside the therapist choice", async () => {
    show(false);
    expect(await screen.findByText(goal.title)).toBeTruthy();
    expect(screen.getByText(en.therapist.goals.subtitle)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: en.therapist.goals.contribute }));
    expect(stub.post).toHaveBeenCalledWith("sample");
  });
  it.each([false, true])(
    "never reads or contributes for a requested learner outside the resolved scope (%s)",
    async (enabled) => {
      stub.search.set("learner", "other");
      show(enabled);
      expect(await screen.findByText(en.common.states.notFoundTitle)).toBeTruthy();
      expect(stub.goals).not.toHaveBeenCalled();
      expect(stub.post).not.toHaveBeenCalled();
    },
  );
  it("shows the actual measurements and timestamps, and no unsupported observation or proposal writes", async () => {
    show(true);
    expect(await screen.findByText(goal.title)).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Goals and data" })).toBeTruthy();
    expect(screen.getByText(en.therapist.goals.progressNotMeasured)).toBeTruthy();
    expect(screen.getByText("0%")).toBeTruthy();
    expect(screen.getByText(/30 days/)).toBeTruthy();
    expect(document.querySelector('time[datetime="' + measured.measurement.observedAt + '"]')).toBeTruthy();
    expect(screen.getByText("Support-level observations are unavailable here.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: en.therapist.goals.contribute })).toBeNull();
    expect(stub.post).not.toHaveBeenCalled();
  });
  it("keeps a deep link exact and withholds unrelated rows", async () => {
    stub.search.set("goal", "one");
    stub.goals.mockResolvedValue(
      ok([goal, measured, { ...goal, learnerId: "other", title: "Other record" }]),
    );
    show(true);
    expect(await screen.findByText(goal.title)).toBeTruthy();
    expect(screen.queryByText(measured.title)).toBeNull();
    expect(screen.queryByText("Other record")).toBeNull();
  });
  it("keeps errors separate from empty reads and supports a scoped retry", async () => {
    stub.goals
      .mockResolvedValueOnce({ status: "error", error: { code: "SVC_DOWN" } })
      .mockResolvedValueOnce(ok([]));
    show(true);
    expect(await screen.findByText(en.therapist.goals.errorTitle)).toBeTruthy();
    expect(screen.queryByText(en.therapist.goals.empty)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: en.common.actions.tryAgain }));
    expect(await screen.findByText(en.therapist.goals.empty)).toBeTruthy();
    expect(stub.goals).toHaveBeenCalledTimes(2);
  });
  it("never offers a retry or a contribution for denied reads", async () => {
    stub.goals.mockResolvedValue({ status: "error", error: { code: "403" } });
    show(true);
    expect(await screen.findByText(en.errors.denied)).toBeTruthy();
    expect(screen.queryByRole("button", { name: en.common.actions.tryAgain })).toBeNull();
    expect(screen.queryByRole("button", { name: en.therapist.goals.contribute })).toBeNull();
  });
  it("renders the Arabic headings and unmeasured state", async () => {
    show(true, "ar");
    expect(await screen.findByText(ar.therapist.goals.progressNotMeasured)).toBeTruthy();
    expect(screen.getByRole("heading", { name: "الأهداف والبيانات" })).toBeTruthy();
  });
});
