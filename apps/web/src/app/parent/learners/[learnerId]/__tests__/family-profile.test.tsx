// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createTranslator, NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import en from "../../../../../../messages/en.json";
import ar from "../../../../../../messages/ar.json";
import type { ReactNode } from "react";
import ParentLayout from "@/app/parent/layout";
import LearnerProfileLayout from "../layout";
import ProgressTab from "../progress/page";

const io = vi.hoisted(() => ({
  role: vi.fn(), flag: vi.fn(), access: vi.fn(), learner: vi.fn(), map: vi.fn(), levels: vi.fn(), holiday: vi.fn(),
}));
const profile = {
  id: "profile-2", firstName: "Sample", lastName: "Two", age: 9, gradeLevel: "Grade 4",
  gradeBand: "3-5", status: "active", streakDays: 11,
};
const parent = { id: "parent-1", role: "parent", tenantId: "family-1" };
const params = Promise.resolve({ learnerId: profile.id });
let locale: "en" | "ar";
const messages = () => locale === "ar" ? ar : en;
vi.mock("@/lib/one-product/area-flags", () => ({ oneProductFamilyEnabled: io.flag }));
vi.mock("@/lib/auth/session", () => ({ requireRole: io.role, getCurrentUser: async () => parent }));
vi.mock("@/lib/auth/access-entry", () => ({ accessEntryEnabled: () => false }));
vi.mock("@/app/parent/focus/focus-rollout-ui", () => ({ resolveFocusRolloutUiState: async () => ({}) }));
vi.mock("@/components/parent/ParentShell", () => ({
  ParentShell: ({ children }: { children: ReactNode }) => <div data-testid="original">{children}</div>,
}));
vi.mock("@/components/family/FamilyWorkspace", () => ({
  ParentWorkspace: ({ children }: { children: ReactNode }) => <div data-testid="family">{children}</div>,
}));
vi.mock("@/components/shell/RoleDenied", () => ({ RoleDenied: () => <div role="alert" /> }));
vi.mock("@/server/services/family/access", () => ({ resolveParentLearnerAccess: io.access }));
vi.mock("@/server/services/tenant-flags", () => ({ isWebTenantFlagEnabled: io.holiday }));
vi.mock("next/navigation", () => ({ useParams: () => ({ learnerId: profile.id }) }));
vi.mock("next-intl/server", () => ({
  getTranslations: async (namespace: string) => createTranslator({
    locale, messages: messages() as unknown as AbstractIntlMessages, namespace,
  }),
}));
vi.mock("@/components/parent/learner-profile/LearnerTabs", () => ({
  LearnerTabs: ({ learnerId }: { learnerId: string }) => <nav data-record={learnerId} />,
}));
vi.mock("@/components/parent/ParentLearnerContext", () => ({
  useParentLearners: () => ({ activeLearner: { id: "profile-1", firstName: "Sibling" } }),
}));
vi.mock("@/lib/api", () => ({ getMasteryMap: io.map, getLearner: io.learner }));
vi.mock("@/lib/api/adaptive-learning", () => ({ getProgressToGradeLevel: io.levels }));
vi.mock("@/lib/api/recommendation-approvals", () => ({
  listPendingProfileRecommendations: async () => ({ status: "success", data: [] }),
}));
vi.mock("@/components/parent/KParentProgressMount", () => ({
  KParentProgressMount: ({ learnerName }: { learnerName: string }) => <span data-testid="k">{learnerName}</span>,
}));
vi.mock("@/components/adaptive/LatestSessionEvidence", () => ({ LatestSessionEvidence: () => null }));
vi.mock("@/components/learner/stage/AdultStampComposer", () => ({
  AdultStampComposer: ({ learnerId }: { learnerId: string }) => <span data-testid="stamp">{learnerId}</span>,
}));

const success = (data: unknown) => ({ status: "success", data });
const map = {
  learnerId: profile.id, sourceAsOf: "2026-12-15T18:30:00Z", overallPct: 89, deltaPct: 9, skills: [],
  bySubject: [{ subject: "math", pct: 64, level: "building" }],
};
beforeEach(() => {
  vi.resetAllMocks();
  locale = "en";
  io.role.mockResolvedValue({ allowed: true, user: parent });
  io.access.mockResolvedValue({ allowed: true, learner: profile });
  io.learner.mockResolvedValue(success(profile));
  io.map.mockResolvedValue(success(map));
  io.levels.mockResolvedValue(success({
    learnerId: profile.id,
    subjects: {
      math: {
        subjectKey: "math", gradeBand: "3", deliveryLevel: "3", distinctSkills: 5,
        lastEvidenceAt: map.sourceAsOf,
        counts: { masteredIndependent: 3, masteredWithSupport: 1, notAssessed: 0 },
      },
    },
  }));
});
afterEach(cleanup);

async function mount(enabled: boolean, progress = true) {
  io.flag.mockResolvedValue(enabled);
  const children = progress ? <ProgressTab /> : <article />;
  const layout = await LearnerProfileLayout({ children, params });
  expect(io.flag).not.toHaveBeenCalled();
  const page = await ParentLayout({ children: layout });
  return render(
    <NextIntlClientProvider locale={locale} messages={messages() as unknown as AbstractIntlMessages} timeZone="UTC">
      {page}
    </NextIntlClientProvider>,
  ).container;
}

describe.each(["en", "ar"] as const)("deep-linked family progress in %s", language => {
  it.each([false, true])("uses the route learner for both screens and preserves actions (family=%s)", async enabled => {
    locale = language;
    const el = await mount(enabled);
    // The original panel mounts the stamp before the grade strip starts its own read.
    await screen.findByTestId("level-strip-row-math");
    expect(io.access).toHaveBeenCalledWith(parent, profile.id);
    expect(io.holiday).toHaveBeenCalledWith(parent.tenantId, "holidayPlans");
    for (const read of [io.map, io.learner, io.levels]) {
      expect(read).toHaveBeenCalledOnce();
      expect(read).toHaveBeenCalledWith(profile.id);
    }
    expect(screen.getByTestId("k").textContent).toBe(profile.firstName);
    expect(screen.getByTestId("stamp").textContent).toBe(profile.id);
    expect(el.textContent).not.toContain("Sibling");
    expect(el.querySelector("nav")?.dataset.record).toBe(profile.id);
    expect(el.querySelector('a[href="/parent/learners/profile-2/edit"]')).toBeTruthy();
    const pin = el.querySelector<HTMLAnchorElement>('a[href^="/onboarding/pin-gate?"]')!;
    expect(new URL(pin.href).searchParams.get("learnerId")).toBe(profile.id);
    const meta = screen.getByTestId("learner-profile-meta").textContent;
    const t = createTranslator({ locale, messages: messages() as unknown as AbstractIntlMessages });
    const streak = t("mobile.components.learnerMeta.streak", { streak: profile.streakDays });
    if (enabled) {
      expect(meta).not.toContain(streak);
      expect(meta).not.toContain(t("parent.learnerProfile.meta", { age: 9, grade: "4", streak: 11 }));
      expect(meta).toContain(messages().parent.learners.activeLearning);
      expect(meta).toContain(t("mobile.components.learnerMeta.grade.single", { grade: "4" }));
      expect(new URL(pin.href).searchParams.has("name")).toBe(false);
      expect(el.querySelectorAll("h1")).toHaveLength(1);
      expect(el.querySelector("h2")?.textContent).toBe(messages().parent.progress.bySubject.heading);
      expect(el.querySelector('[data-subject="math"] table')).toBeTruthy();
      expect(el.textContent).not.toContain(messages().parent.learnerProfile.progress.growthTitle);
    } else {
      expect(meta).toBe(t("parent.learnerProfile.meta", { age: 9, grade: "4", streak: 11 }));
      expect(new URL(pin.href).searchParams.get("name")).toBe(profile.firstName);
      expect(el.textContent).toContain(messages().parent.learnerProfile.progress.growthTitle);
      expect(el.querySelector("[data-subject]")).toBeNull();
    }
    expect(io.role).toHaveBeenCalledWith(["parent"]);
    expect(io.flag).toHaveBeenCalledOnce();
    expect(screen.getByTestId(enabled ? "family" : "original").contains(screen.getByTestId("stamp"))).toBe(true);
  });
});

it.each([false, true])("refuses a missing grant before choosing a header or mounting children (family=%s)", async enabled => {
  io.access.mockResolvedValue({ allowed: false, learner: null });
  io.flag.mockResolvedValue(enabled);
  const { container: el } = render(await LearnerProfileLayout({ children: <article />, params }));
  expect(screen.getByRole("alert")).toBeTruthy();
  expect(el.querySelector("article")).toBeNull();
  expect(io.flag).not.toHaveBeenCalled();
  expect(io.holiday).not.toHaveBeenCalled();
});

it("keeps unknown placement and setup distinct from a measured age or active learner", async () => {
  io.access.mockResolvedValue({ allowed: true, learner: { ...profile, age: 0, placementUnavailable: true, status: "unknown" } });
  const el = await mount(true, false);
  expect(screen.getByTestId("learner-profile-meta").textContent).toBe(en.mobile.components.learnerMeta.placementUnavailable);
  expect(el.textContent).not.toContain(en.parent.learnerProfile.activeLearning);
});

it("keeps the support table available on a failed mastery read and retries only mastery", async () => {
  io.map.mockResolvedValueOnce({ status: "error", error: { code: "SERVICE_UNREACHABLE" } });
  const el = await mount(true);
  await waitFor(() => expect(el.querySelector('[data-subject="math"] table')).toBeTruthy());
  expect(el.textContent).toContain(en.parent.progress.bySubject.resultsUnavailable);
  fireEvent.click(screen.getByTestId("retry-results"));
  await screen.findByTestId("stamp");
  expect(io.map).toHaveBeenCalledTimes(2);
  expect(io.levels).toHaveBeenCalledOnce();
});

it("never uses another learner's name for profile progress", async () => {
  io.learner.mockResolvedValue(success({ id: "profile-1", firstName: "Sibling" }));
  const el = await mount(true);
  await screen.findByTestId("stamp");
  expect(screen.getByTestId("k").textContent).toBe(en.common.aLearner);
  expect(el.textContent).not.toContain("Sibling");
  expect(screen.getByRole("alert")).toBeTruthy();
});


it("identifies pending setup instead of labelling it active", async () => {
  io.access.mockResolvedValue({ allowed: true, learner: { ...profile, status: "setup_needed" } });
  const el = await mount(true, false);
  expect(screen.getByTestId("learner-profile-meta").textContent).toContain(en.parent.learners.assessmentNeeded);
  expect(el.textContent).not.toContain(en.parent.learnerProfile.activeLearning);
});
