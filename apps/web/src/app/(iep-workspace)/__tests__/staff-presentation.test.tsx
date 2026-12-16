// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import StaffIepPage from "../learners/[learnerId]/iep/page";
import GoalProgressPage from "../learners/[learnerId]/iep/goals/[goalId]/page";

const data = vi.hoisted(() => ({
  enabled: false, canonical: true, role: "teacher", locale: "en", signedIn: true, failRead: false,
  flag: vi.fn(), name: vi.fn(), overview: vi.fn(), observations: vi.fn(),
}));
vi.mock("next-intl/server", () => ({ getLocale: async () => data.locale }));
vi.mock("next/navigation", () => ({ redirect: (url: string) => { throw new Error(url); } }));
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: async () => data.signedIn
  ? { role: data.role, id: "operator", tenantId: "campus" } : null }));
vi.mock("@/lib/one-product/area-flags", () => ({ oneProductIepEnabled: async () => {
  data.flag();
  return data.enabled;
} }));
vi.mock("@/server/services/iep/cutover", () => ({ isIepCanonicalEnabledForTenant: async () => data.canonical }));
vi.mock("@/components/iep/LivingIEP", () => ({ LivingIEP: () => <section data-testid="legacy" /> }));
vi.mock("@/lib/api/useLearnerNames", () => ({ useLearnerNames: () => data.name }));
vi.mock("@/lib/api/iepCanonical", () => ({
  getCanonicalLearnerOverview: data.overview,
  getLearnerImplementation: async () => ({ status: "success", data: { planStatus: "in_force", accommodations: [] } }),
  getGoal: async () => ({ status: "success", data: { id: "g", versionId: "v", learnerId: "case-id",
    statement: data.locale === "ar" ? "طلب الدور" : "Request a turn", domain: "Communication", standardRefs: [], skillRefs: [] } }),
  getVersion: async () => ({ status: "success", data: { versionNumber: 3, state: "active" } }),
  listGoalObservations: data.observations,
  listMeasurementPlans: async () => ({ status: "success", data: [] }),
  getGoalProgress: async () => ({ status: "success", data: { status: "insufficient_data" } }),
  isCanonicalNotEnabled: () => false,
  isCanonicalRetired: () => false,
  isSupportReasonRequired: () => false,
}));

const params = Promise.resolve({ learnerId: "case-id", goalId: "g" });
const date = "2026-12-08T12:00:00Z";
async function open(surface: "case" | "goal", enabled: boolean, locale = "en", tab = "overview") {
  const ar = locale === "ar";
  data.enabled = enabled;
  data.locale = locale;
  data.name.mockReturnValue(ar ? "سام ر." : "Sam R.");
  data.overview.mockResolvedValue({ status: "success", data: {
    learnerId: "case-id", plan: { activeVersionId: "v", effectiveStart: "2026-11-12", annualReviewDue: "2026-12-19" },
    versions: [{ id: "v", versionNumber: 3, state: "active", effectiveStart: "2026-11-12" }],
    renderedVersion: { id: "v", versionNumber: 3, state: "active", servicePrescriptions: [],
      goals: [{ id: "g", statement: ar ? "طلب الدور" : "Request a turn", domain: ar ? "التواصل" : "Communication",
        progress: { status: "insufficient_data" } }] },
    consents: [], meetings: [], recentNotices: [], signatureStatus: null,
    openRecommendations: [{ id: "p", materiality: "material", title: ar ? "مراجعة طريقة التواصل" : "Review communication options" }],
  } });
  const observation = { observedAt: date, observerId: "private-id", observerRole: "teacher", setting: ar ? "اللعب الجماعي" : "Group play",
    channel: "supported", sourceKind: "teacher_entry", valueRaw: null, quality: "high" };
  data.observations.mockResolvedValue(data.failRead ? { status: "error", error: { code: "SVC_503" } }
    : { status: "success", data: [{ ...observation, id: "one" }, { ...observation, id: "two", channel: "independent", valueRaw: 0 }] });
  const view = surface === "case"
    ? await StaffIepPage({ params, searchParams: Promise.resolve({ returnTo: "/teacher/iep", tab }) })
    : await GoalProgressPage({ params });
  const { container } = render(<NextIntlClientProvider locale={locale} messages={{ staffIep: { author: { edit: { accommodations: {} } }, supportTokens: {} } }} timeZone="UTC">{view}</NextIntlClientProvider>);
  await screen.findByRole("heading", { level: 1 });
  return container;
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  Object.assign(data, { role: "teacher", signedIn: true, canonical: true, failRead: false });
});

describe("staff IEP presentation", () => {
  it.each(["case", "goal"] as const)("keeps the original %s off", async surface => {
    const page = await open(surface, false);
    expect(page.querySelector("[data-iep-view]")).toBeNull();
    expect(page.querySelector("h1")?.textContent).toBe(surface === "case" ? "IEP overview — canonical" : "Goal progress");
    expect(data.name).not.toHaveBeenCalled();
    expect(data.flag).toHaveBeenCalledOnce();
  });
  it("preserves the current plan and its decision links with seven URL sections", async () => {
    const page = await open("case", true);
    expect(page.querySelector('[data-iep-view="case"]')).toBeTruthy();
    expect(page.textContent).toContain("Sam R.");
    expect(page.textContent).toContain("Version 3");
    expect(page.querySelectorAll('nav a[href*="tab="]')).toHaveLength(7);
    expect(page.querySelector('a[aria-current="page"]')?.textContent).toBe("Overview");
    expect(page.querySelector('a[href$="/recommendations/p"]')).toBeTruthy();
    expect(page.querySelector('a[href$="/goals/g"]')).toBeTruthy();
    expect(data.overview).toHaveBeenCalledOnce();
  });
  it("respects a selected section and falls back safely on invalid tab names", async () => {
    const page = await open("case", true, "en", "versions");
    expect(page.querySelector('nav [aria-current="page"]')?.textContent).toBe("Plan history");
    cleanup();
    const other = await open("case", true, "en", "constructor");
    expect(other.querySelector('nav [aria-current="page"]')?.textContent).toBe("Overview");
  });
  it("separates the observer role and setting from help, and a missing measure from zero", async () => {
    const page = await open("goal", true);
    expect(page.querySelector('[data-iep-view="goal"]')).toBeTruthy();
    expect(page.textContent).toContain("Group play");
    expect(page.textContent).not.toContain("private-id");
    expect(page.querySelector("th")?.textContent).toBe("Observed");
    expect(page.querySelector("tbody")?.textContent).toContain("teacher");
    expect(page.querySelector("tbody")?.textContent).toContain("supported");
    expect(page.querySelector("tbody")?.textContent).toContain("independent");
    expect(page.querySelectorAll("tbody tr")[0].textContent).toContain("Not reported");
    expect(page.querySelectorAll("tbody tr")[1].textContent).toContain("0");
    expect(data.observations).toHaveBeenCalledOnce();
  });
  it("never claims there were no observations after a failed read", async () => {
    data.failRead = true;
    const page = await open("goal", true);
    expect(page.textContent).toContain("Evidence unavailable");
    expect(page.textContent).not.toContain("No observations");
  });
  it.each(["en","es","fr","de","pt","ar","hi","ja","ko","zh"])("localizes both switched pages in %s", async locale => {
    const page = await open("case", true, locale);
    expect(page.querySelector("nav")?.querySelectorAll("a")).toHaveLength(7);
    if (locale !== "en") expect(page.querySelector("h1")?.textContent).not.toBe("Plan overview");
    cleanup();
    const goal = await open("goal", true, locale);
    expect(goal.querySelector('th[scope="col"]')?.textContent).toBeTruthy();
    if (locale !== "en") expect(goal.querySelector("th")?.textContent).not.toBe("Observed");
  });
  it("localizes the active version and insufficient-evidence state on both Arabic surfaces", async () => {
    for (const area of ["case", "goal"] as const) {
      const page = await open(area, true, "ar");
      expect(page.textContent).toContain("النسخة ٣");
      expect(page.textContent).toContain("البيانات غير كافية");
      expect(page.textContent).not.toContain("Insufficient data");
      expect(page.textContent).not.toContain("CURRENT ACTIVE");
      cleanup();
    }
  });
  it("keeps parent redirects and the legacy plane outside the new staff presentation", async () => {
    data.role = "parent";
    await expect(StaffIepPage({ params })).rejects.toThrow("/family/case-id/iep");
    const page = await open("goal", true);
    expect(page.querySelector("[data-iep-view]")).toBeNull();
    cleanup();
    data.canonical = false;
    expect((await openLegacy()).querySelector('[data-testid="legacy"]')).toBeTruthy();
    expect(data.flag).not.toHaveBeenCalled();
  });
  it("redirects signed-out sessions before the switch or reads", async () => {
    data.signedIn = false;
    await expect(StaffIepPage({ params })).rejects.toThrow("/signin");
    await expect(GoalProgressPage({ params })).rejects.toThrow("/signin");
    expect(data.flag).not.toHaveBeenCalled();
    expect(data.overview).not.toHaveBeenCalled();
    expect(data.observations).not.toHaveBeenCalled();
  });
});

async function openLegacy() {
  return render(await StaffIepPage({ params })).container;
}
