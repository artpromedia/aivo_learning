// @vitest-environment jsdom
import { act } from "react";
import { hydrateRoot, type Root } from "react-dom/client";
import { homeCopy } from "./copy";
import { homeLabels } from "./labels";
import { renderToString, renderToStaticMarkup } from "react-dom/server";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import AdminOverviewPage from "@/app/admin/page";
import DistrictOverviewPage from "@/app/admin/district/overview/page";

const fixture = vi.hoisted(() => ({
  enabled: false,
  locale: "en",
  role: "school_admin",
  district: vi.fn(),
  school: vi.fn(),
  sped: vi.fn(),
  legacy: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("next-intl/server", () => ({
  getLocale: async () => fixture.locale,
  getTranslations: async () => (key: string) => key.split(".").at(-1),
}));
vi.mock("@/lib/admin/admin-dashboards-v3", () => ({ adminDashboardsV3Enabled: async () => fixture.enabled }));
vi.mock("@/lib/admin/org-admin-v2", () => ({ orgAdminContext: async () => null }));
vi.mock("@/lib/auth/session", () => ({
  getSession: async () => ({
    tenantId: "tenant-1",
    role: fixture.role,
    schoolId: "east",
    availableSchoolIds: ["east", "west"],
  }),
}));
vi.mock("@/lib/admin-dashboard/build-dashboard", () => ({ buildCustomerAdminDashboard: fixture.legacy }));
vi.mock("@/lib/admin-dashboard/sources/district", () => ({ readDistrictSources: fixture.district }));
vi.mock("@/lib/admin-dashboard/sources/school", () => ({ readSchoolSources: fixture.school }));
vi.mock("@/lib/admin-dashboard/sources/sped", () => ({ readSpedSources: fixture.sped }));
vi.mock("@/lib/admin-dashboard/tenant-identity", () => ({
  readVerifiedTenantIdentity: async () => ({ name: "North district", orgKind: "district" }),
}));
vi.mock("@/components/admin/v2/home/Home", () => ({ OrgHome: () => null }));
vi.mock("@/components/admin/dashboard/AdminDashboardShell", () => ({
  AdminDashboardShell: () => <div>Original home</div>,
}));
vi.mock("@/components/admin/dashboard/PermissionChangedState", () => ({
  PermissionChangedState: () => <div>Denied</div>,
}));
vi.mock("@/components/admin/dashboard/AdminMethodologyDrawer", () => ({ AdminMethodologyDrawer: () => null }));
vi.mock("@/components/admin/dashboard/AdminRefreshScope", () => ({
  AdminRefreshScope: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock("@/components/admin/dashboard/AdminRefreshButton", () => ({ AdminRefreshButton: () => null }));
vi.mock("@/components/admin/dashboard/AdminHomeViewed", () => ({ AdminHomeViewed: () => null }));
vi.mock("@/components/admin/dashboard/AdminSessionGuard", () => ({ AdminSessionGuard: () => null }));
vi.mock("@/components/admin/dashboard/AdminDataStatusIsland", () => ({ AdminDataStatusIsland: () => null }));
vi.mock("@/app/admin/district/overview/ContentCertificationCard", () => ({
  ContentCertificationCard: () => <div>Certification</div>,
}));
vi.mock("@/components/admin/DistrictFirstRunChecklist", () => ({ DistrictFirstRunChecklist: () => null }));
vi.mock("@/components/district-launch/LaunchEntry", () => ({ LaunchEntry: () => null }));

const readAt = "2026-12-15T00:00:00Z";
const ok = (data: unknown) => ({ state: "ok", data, readAt, source: "fixture" });
const reviews = ok({
  activeIepGoals: 30,
  windows: {
    activeIeps: 18,
    reviewsOverdue: 1,
    reviewsDue7: 1,
    reviewsDue30: 3,
    reviewsDue120: 5,
    windowDays: 120,
  },
  upcomingReviews: [
    {
      learnerId: "secret-id",
      learnerName: "Private Learner",
      name: "Private Learner",
      reviewDate: readAt,
      daysUntilReview: -2,
      overdue: true,
    },
  ],
});

async function render(role: string, enabled: boolean, direct = false, school = "west") {
  fixture.role = role;
  fixture.enabled = enabled;
  fixture.legacy.mockResolvedValue({ role, scope: { tenantId: "tenant-1" } });
  const params = { searchParams: Promise.resolve({ school, period: "30d" }) };
  return renderToStaticMarkup(await (direct ? DistrictOverviewPage(params) : AdminOverviewPage(params)));
}

afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});
describe.each(["en", "ar"])("rebuilt homes in %s at 320px", (locale) => {
  beforeEach(() => {
    vi.stubGlobal("innerWidth", 320);
    fixture.locale = locale;
  });
  it.each(["school_admin", "sped_lead", "district_admin"])(
    "keeps %s on the original page when off",
    async (role) => {
      fixture.locale = locale;
      expect(await render(role, false)).toContain("Original home");
      if (role === "district_admin") expect(await render(role, false, true)).toContain("Original home");
      for (const read of [fixture.school, fixture.district, fixture.sped]) expect(read).not.toHaveBeenCalled();
    },
  );
  it.each(["school_admin", "sped_lead"])(
    "shows obligations without identities in the %s home or its accessible names",
    async (role) => {
      fixture.locale = locale;
      fixture.school.mockResolvedValue({
        schoolIep: reviews,
        staff: ok({ total: 14 }),
        learners: ok({ total: 120 }),
      });
      fixture.sped.mockResolvedValue({ reviewDeadlines: reviews });
      const html = await render(role, true);
      expect(html).toContain("/admin/school/west/sped?tab=deadlines&amp;filter=overdue");
      expect(html).not.toMatch(/Private Learner|secret-id|Original home|\/admin\/school\/sped\/consent/);
      expect(html).toContain("adu-kpi");
      expect(fixture.legacy).not.toHaveBeenCalled();
      expect((role === "school_admin" ? fixture.school : fixture.sped).mock.calls[0]?.[1]).toBe("west");
      expect(role === "school_admin" ? fixture.sped : fixture.school).not.toHaveBeenCalled();
    },
  );
  it("denies an unassigned campus before reading any source", async () => {
    expect(await render("school_admin", true, false, "outside")).toContain("Denied");
    expect(fixture.school).not.toHaveBeenCalled();
  });
  it.each([false, true])(
    "keeps independent district figures when activity fails (direct=%s)",
    async (direct) => {
      fixture.locale = locale;
      fixture.district.mockResolvedValue({
        learners: ok({ total: 400, activityState: "unavailable" }),
        schools: ok({ total: 8 }),
        organizationSummary: ok({ name: "Fallback", orgKind: "district", seatLimit: 500 }),
      });
      const html = await render("district_admin", true, direct);
      expect(html).toContain("North district");
      expect(html).toContain("adu-unread");
      expect(html).toMatch(/400|٤٠٠/);
      expect(html.includes("Certification")).toBe(direct);
      expect(fixture.district).toHaveBeenCalledTimes(1);
      expect(fixture.legacy).not.toHaveBeenCalled();
    },
  );
});

describe.each(["en", "ar"])("source states in %s", (locale) => {
  it.each(["stale", "empty", "permission_limited", "unavailable", "not_configured"] as const)(
    "renders a distinct %s reading, never a zero",
    async (state) => {
      fixture.locale = locale;
      fixture.district.mockResolvedValue({
        learners: {
          state,
          readAt,
          source: "fixture",
          sourceAsOf: readAt,
          data: state === "stale" ? { total: 400 } : null,
        },
      });
      const html = await render("district_admin", true);
      const card = html.match(/<article[\s\S]*?<\/article>/)?.[0];
      expect(card).toContain(homeLabels(locale).states[state]);
      expect(card).not.toMatch(/<bdi>[0٠]<\/bdi>/);
      if (state === "stale") expect(card).toMatch(/400|٤٠٠/);
    },
  );
  it("keeps session counts distinct and refuses an overlapping review distribution", async () => {
    fixture.locale = locale;
    fixture.school.mockResolvedValue({
      lessonActivity: ok({ sessionsInWindow: 310, completionRate: 84, termTrend: [], windowDays: 30 }),
    });
    const school = await render("school_admin", true);
    expect(school).toContain(homeCopy(locale).sessions);
    expect(school).not.toContain(homeCopy(locale).active);
    fixture.sped.mockResolvedValue({ reviewDeadlines: reviews });
    const sped = await render("sped_lead", true);
    expect(sped).toContain(homeCopy(locale).deadlines);
    expect(sped).not.toContain(homeCopy(locale).month);
  });
});

it("hydrates the Arabic school home at 320px without changing the server text or exposing a learner", async () => {
  vi.stubGlobal("innerWidth", 320);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  fixture.locale = "ar";
  fixture.role = "school_admin";
  fixture.enabled = true;
  fixture.school.mockResolvedValue({ schoolIep: reviews, learners: ok({ total: 121 }) });
  const page = await AdminOverviewPage({ searchParams: Promise.resolve({ school: "west" }) });
  const host = document.createElement("div");
  host.setAttribute("dir", "rtl");
  host.style.width = "320px";
  document.body.appendChild(host);
  let root: Root | undefined;
  try {
    host.innerHTML = renderToString(page);
    const initial = host.textContent;
    expect(initial).toContain(homeCopy("ar").school);
    const errors: unknown[] = [];
    await act(async () => {
      root = hydrateRoot(host, page, { onRecoverableError: (e) => errors.push(e) });
    });
    expect(host.textContent).toBe(initial);
    expect(errors).toEqual([]);
    expect(host.innerHTML).not.toMatch(/Private Learner|secret-id/);
  } finally {
    await act(async () => {
      root?.unmount();
    });
    host.remove();
  }
});
