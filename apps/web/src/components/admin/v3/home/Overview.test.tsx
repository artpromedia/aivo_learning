// @vitest-environment jsdom
import { act } from "react";
import { hydrateRoot, type Root } from "react-dom/client";
import { getSession } from "@/lib/auth/session";
import { readHome } from "./readHome";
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
const ok = <T,>(data: T) => ({ state: "ok", data, readAt, source: "fixture" });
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
      reviewDate: "2026-12-13T00:00:00Z",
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

  it.each(["school_admin", "district_admin"])("holds the %s home even with the frame enabled", async (role) => {
    expect(await render(role, true)).toContain("Original home");
    expect(fixture.sped).not.toHaveBeenCalled();
  });
  it("uses the assigned campus and no learner identifier in text, links or accessible names", async () => {
    fixture.sped.mockResolvedValue({ reviewDeadlines: reviews });
    const html = await render("sped_lead", true);
    expect(html).toContain("/admin/school/west/sped?tab=deadlines&amp;filter=overdue");
    expect(html).not.toMatch(/Private Learner|secret-id|Original home|\/admin\/school\/sped\/consent/);
    expect(html).toContain("adu-kpi");
    expect(fixture.legacy).not.toHaveBeenCalled();
    expect(fixture.sped.mock.calls[0]?.[1]).toBe("west");
    expect(fixture.school).not.toHaveBeenCalled();
    expect(fixture.district).not.toHaveBeenCalled();
  });
  it("denies an unassigned campus before reading any source", async () => {
    expect(await render("sped_lead", true, false, "outside")).toContain("Denied");
    expect(fixture.sped).not.toHaveBeenCalled();
  });

  it.each(["stale", "empty", "permission_limited", "unavailable", "not_configured"] as const)(
    "renders a distinct %s reading, never a zero",
    async (state) => {
      const source = { ...reviews, state, sourceAsOf: readAt, data: state === "stale" ? reviews.data : null };
      fixture.sped.mockResolvedValue({ reviewDeadlines: source });
      const html = await render("sped_lead", true);
      const card = html.match(/<article[\s\S]*?<\/article>/)?.[0];
      expect(card).toContain(homeLabels(locale).states[state]);
      expect(card).not.toMatch(/<bdi>[0٠]<\/bdi>/);
      if (state === "stale") expect(card).toMatch(/18|١٨/);
    },
  );
  it("separates not read from failed, without inventing a number", async () => {
    fixture.sped.mockResolvedValue({ consent: { ...reviews, state: "unavailable", data: null } });
    const host = document.createElement("div");
    host.innerHTML = await render("sped_lead", true);
    const cards = host.querySelectorAll("article");
    const { states } = homeLabels(locale);
    expect(cards[3]?.textContent).toContain(states.not_configured);
    expect(cards[4]?.textContent).toContain(states.unavailable);
    expect(states.unavailable).not.toBe(states.not_configured);
    if (locale === "en") expect(states.not_configured).toBe("Not read");
  });

  it("renders the verified disjoint 1/1/2/2 mix and never uses the preview length for the total", async () => {
    fixture.sped.mockResolvedValue({ reviewDeadlines: reviews });
    const host = document.createElement("div");
    host.innerHTML = await render("sped_lead", true);
    const copy = homeCopy(locale);
    expect(host.textContent).toContain(copy.month);
    expect(host.textContent).toContain(copy.overdue);
    expect(host.textContent).toContain(copy.late);
    expect(host.querySelectorAll("[data-adu-piece]")).toHaveLength(4);
    expect(host.querySelectorAll("li")).toHaveLength(1);
    expect(host.textContent).toContain(homeLabels(locale).labels.total + " · " + new Intl.NumberFormat(locale).format(6));
    const width = Array.from(host.querySelectorAll("[data-adu-piece]"), (part) => Number.parseFloat(part.getAttribute("width")!));
    expect(width.map((w) => Math.round(w * 6 / 100))).toEqual([1, 1, 2, 2]);
  });

  it("rejects an inconsistent window without showing a deadline breakdown or review alert", async () => {
    const windows = { ...reviews.data.windows, reviewsDue7: 4, reviewsDue30: 3 };
    fixture.sped.mockResolvedValue({ reviewDeadlines: ok({ ...reviews.data, windows }) });
    const html = await render("sped_lead", true);
    expect(html).toContain(homeCopy(locale).deadlines);
    expect(html).not.toContain(homeCopy(locale).month);
    expect(html).not.toContain("data-adu-piece");
    expect(html).not.toContain("data-severity");
  });
  it("treats a review due a minute ago as overdue, even when the rounded interval is zero", async () => {
    const row = { ...reviews.data.upcomingReviews[0], daysUntilReview: 0, overdue: false, reviewDate: "2026-12-14T23:59:00Z" };
    fixture.sped.mockResolvedValue({ reviewDeadlines: ok({ ...reviews.data, upcomingReviews: [row] }) });
    const host = document.createElement("div");
    host.innerHTML = await render("sped_lead", true);
    expect(host.querySelector('li [data-tone="danger"]')?.textContent).toBe(homeCopy(locale).overdueStatus);
    expect(host.querySelector("li a")?.getAttribute("href")).toBe("/admin/school/west/sped?tab=deadlines&filter=overdue");
  });
});

it("hydrates the Arabic special education home at 320px without changing the server text or exposing a learner", async () => {
  vi.stubGlobal("innerWidth", 320);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  fixture.locale = "ar";
  fixture.role = "sped_lead";
  fixture.enabled = true;
  fixture.sped.mockResolvedValue({ reviewDeadlines: reviews });
  const page = await AdminOverviewPage({ searchParams: Promise.resolve({ school: "west" }) });
  const host = document.createElement("div");
  host.setAttribute("dir", "rtl");
  host.style.width = "320px";
  document.body.appendChild(host);
  let root: Root | undefined;
  try {
    host.innerHTML = renderToString(page);
    const initial = host.textContent;
    expect(initial).toContain(homeCopy("ar").sped);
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

it("projects only public panel metadata and dates each stale figure at its own snapshot", async () => {
  fixture.role = "sped_lead";
  const snapshotAt = "2026-12-11T11:30:00Z";
  const interventionsAt = "2026-12-13T10:00:00Z";
  fixture.sped.mockResolvedValue({
    reviewDeadlines: { ...reviews, state: "stale", snapshotAt, reasonCode: "internal-diagnostic" },
    interventions: { ...ok({ activeTotal: 3, inHistogram: 3, truncated: false, byTier: [], recent: [] }), state: "stale", snapshotAt: interventionsAt },
  });
  const result = await readHome((await getSession())!, "30d", "west");
  expect(result).not.toBeNull();
  const { status: _status, ...props } = result!;
  expect(JSON.stringify(props)).not.toMatch(/internal-diagnostic|Private Learner|secret-id/);
  expect(props.model.kpis[0]?.figure).toMatchObject({ state: "stale", snapshotAt });
  expect(props.model.kpis[3]?.figure).toMatchObject({ state: "stale", snapshotAt: interventionsAt });
});

it("keeps the interventions count without linking to a tab that canonical IEP cannot open", async () => {
  fixture.locale = "en";
  fixture.sped.mockResolvedValue({ interventions: ok({ activeTotal: 17, inHistogram: 17, truncated: false, byTier: [], recent: [] }) });
  const host = document.createElement("div");
  host.innerHTML = await render("sped_lead", true);
  const card = host.querySelectorAll("article")[3];
  expect(card?.textContent).toContain("17");
  expect(card?.querySelector("a")).toBeNull();
});
