// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { URL as NodeURL } from "node:url";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import en from "../../../../messages/en.json";
import ar from "../../../../messages/ar.json";
import SchoolSpedWorkspacePage from "../school/[schoolId]/sped/page";

const io = vi.hoisted(() => ({
  flags: vi.fn(),
  session: vi.fn(),
  canonical: vi.fn(),
  queues: vi.fn(),
  caseload: vi.fn(),
  overview: vi.fn(),
  server: vi.fn(),
  refresh: vi.fn(),
}));
vi.mock("@/lib/admin/admin-dashboards-v3", () => ({ adminDashboardsV3Enabled: io.flags }));
vi.mock("@/lib/auth/session", () => ({ getSession: io.session }));
vi.mock("@/server/services/iep/cutover", () => ({ isIepCanonicalEnabledForTenant: io.canonical }));
vi.mock("@/lib/admin-dashboard/sources/server", () => ({
  readService: io.server,
  failedSource: ({ state }: { state: string }) => ({ state, data: null }),
}));
vi.mock("@/lib/api", () => ({ getSchoolOverview: io.overview }));
vi.mock("@/lib/api/iepCanonical", () => ({
  getSchoolSpedQueues: io.queues,
  getSchoolSpedCaseload: io.caseload,
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: io.refresh }),
  redirect: (to: string) => {
    throw new Error(to);
  },
}));
vi.mock("@/components/admin/SchoolSpedWorkspace", () => ({
  SchoolSpedWorkspace: ({ section }: { section: string }) => <p>Legacy {section}</p>,
}));
vi.mock("@/components/iep-canonical/SchoolSpedWorkspaceCanonical", () => ({
  SchoolSpedWorkspaceCanonical: ({ initialTab }: { initialTab: string }) => <p>Canonical {initialTab}</p>,
}));
vi.mock("@/components/admin/SpedActions", () => ({
  EscalateIepButton: ({ learnerId }: { learnerId: string }) => <button>Escalate {learnerId}</button>,
}));

const schoolId = "north";
const readAt = "2026-12-16T12:00:00.000Z";
const offset = [-1, 0, 6.9, 7, 29.9, 30, 119];
const reviews = offset.map((days, i) => ({
  learnerId: `id-${i}`,
  learnerName: `Example ${i}`,
  reviewDate: new Date(Date.parse(readAt) + days * 86400000).toISOString(),
  daysUntilReview: Math.round(days),
  overdue: days < 0,
}));
const windows = {
  activeIeps: 7,
  reviewsOverdue: 1,
  reviewsDue7: 2,
  reviewsDue30: 4,
  reviewsDue120: 6,
  windowDays: 120,
};
function reply(changes = {}) {
  return {
    status: "success",
    data: {
      schoolId,
      activeIepGoals: 3,
      sources: { schoolIep: { state: "ok", readAt } },
      upcomingIepReviews: reviews,
      iepWindows: windows,
      ...changes,
    },
  };
}

async function show(filter?: string, locale = "en", tab = "deadlines") {
  const page = await SchoolSpedWorkspacePage({
    params: Promise.resolve({ schoolId }),
    searchParams: Promise.resolve({ tab, filter }),
  });
  const { admin, common, iep } = locale === "ar" ? ar : en;
  const messages = {
    admin: { school: { pages: admin.school.pages }, dashboard: admin.dashboard },
    common: { states: common.states, actions: common.actions },
    iep: { canonical: { schoolWorkspace: iep.canonical.schoolWorkspace } },
  };
  return render(
    <NextIntlClientProvider locale={locale} messages={messages} timeZone="UTC">
      {page}
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  io.session.mockResolvedValue({ userId: "operator", tenantId: "org", role: "school_admin", schoolId });
  io.flags.mockResolvedValue(true);
  io.canonical.mockResolvedValue(true);
  io.queues.mockResolvedValue({ status: "success", data: [] });
  io.caseload.mockResolvedValue({
    status: "success",
    data: {
      schoolId,
      rows: [{ learnerId: "id-0", caseManager: { personId: "private-id" } }],
    },
  });
  io.overview.mockResolvedValue(reply());
  io.server.mockResolvedValue({ kind: "ok", body: reply().data, status: 200, requestId: "test" });
  history.replaceState(null, "", "/admin/school/north/sped?tab=deadlines");
});
afterEach(cleanup);

describe("the one school plan reviews queue", () => {
  it.each(["ar", "de", "en", "es", "fr", "hi", "ja", "ko", "pt", "zh"])(
    "ships the search, filter and incomplete-list copy in %s",
    (locale) => {
      const url = new NodeURL(`../../../../messages/${locale}.json`, import.meta.url);
      const { pages } = JSON.parse(readFileSync(url, "utf8")).admin.school;
      expect(pages.reviewWindow).toContain("{days}");
      for (const key of ["reviewSearch", "reviewClear", "reviewPartial", "reviewNoMatch"]) {
        expect(pages[key]?.trim().length).toBeGreaterThan(0);
      }
    },
  );

  it.each([true, false])(
    "keeps the original workspace with the switch off, canonical %s",
    async (canonical) => {
      io.flags.mockResolvedValue(false);
      io.canonical.mockResolvedValue(canonical);
      await show("due7");
      expect(screen.getByText(canonical ? "Canonical deadlines" : "Legacy reviews")).toBeTruthy();
      expect(io.overview).not.toHaveBeenCalled();
      expect(io.server).not.toHaveBeenCalled();
    },
  );

  it.each(["overview", "caseload"])("leaves the %s tab alone", async (tab) => {
    await show(undefined, "en", tab);
    expect(screen.getByText(`Canonical ${tab}`)).toBeTruthy();
    expect(io.overview).not.toHaveBeenCalled();
    expect(io.server).not.toHaveBeenCalled();
  });

  it.each([null, { role: "teacher", schoolId }, { role: "sped_lead", schoolId: "south" }])(
    "runs session, role and campus checks before the switch or reads",
    async (session) => {
      io.session.mockResolvedValue(
        session && { ...session, tenantId: "org", availableSchoolIds: [session.schoolId] },
      );
      await expect(show()).rejects.toThrow(session ? "/admin" : "/signin");
      expect(io.flags).not.toHaveBeenCalled();
      expect(io.overview).not.toHaveBeenCalled();
      expect(io.server).not.toHaveBeenCalled();
    },
  );

  it.each(["queues", "caseload"] as const)(
    "does not disclose a name if canonical %s denies access",
    async (key) => {
      io[key].mockResolvedValue({ status: "error", error: { code: "SVC_403", message: "Private detail" } });
      await show();
      expect(await screen.findByText(en.admin.dashboard.state.permissionLimited)).toBeTruthy();
      expect(io.overview).not.toHaveBeenCalled();
      expect(io.server).not.toHaveBeenCalled();
      expect(screen.queryByText("Private detail")).toBeNull();
    },
  );

  it.each([
    ["overdue", 1],
    ["due7", 2],
    ["due30", 4],
    ["due120", 6],
    ["bogus", 7],
  ] as const)("opens the %s window by due instant, with no extra boundary day", async (filter, count) => {
    await show(filter);
    const table = await screen.findByRole("table");
    expect(within(table).getAllByRole("rowheader")).toHaveLength(count);
    expect(screen.queryByText("private-id")).toBeNull();
    expect(screen.queryByText(/Escalate/)).toBeNull();
    expect(io.overview).toHaveBeenCalledWith(schoolId);
    expect(io.overview).toHaveBeenCalledTimes(1);
  });

  it.each(["en", "ar"])("filters and searches only in the visible queue in %s", async (locale) => {
    await show(undefined, locale);
    const table = await screen.findByRole("table");
    const controls = within(screen.getByRole("group")).getAllByRole("button");
    expect(controls).toHaveLength(4);
    for (const [i, count] of [1, 2, 4, 6].entries()) {
      fireEvent.click(controls[i]);
      expect(controls[i].getAttribute("aria-pressed")).toBe("true");
      expect(controls[i].textContent).toContain(new Intl.NumberFormat(locale).format(count));
      expect(within(table).getAllByRole("rowheader")).toHaveLength(count);
    }
    fireEvent.click(controls[3]);
    expect(within(table).getAllByRole("rowheader")).toHaveLength(7);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "example 0" } });
    expect(within(table).getAllByRole("rowheader")).toHaveLength(1);
    expect(location.search).not.toContain("example");
    expect(screen.getByRole("link", { name: "Example 0" }).getAttribute("href")).toBe("/learners/id-0/iep");
    expect(io.overview).toHaveBeenCalledTimes(1);
  });

  it("keeps the existing escalation action only on the legacy school path", async () => {
    io.session.mockResolvedValue({ userId: "operator", tenantId: "org", role: "sped_lead", schoolId });
    io.canonical.mockResolvedValue(false);
    await show("overdue");
    expect(await screen.findByText("Escalate id-0")).toBeTruthy();
    expect(io.queues).not.toHaveBeenCalled();
    expect(io.caseload).not.toHaveBeenCalled();
  });

  it.each(["school_admin", "sped_lead"])(
    "reads one authorized legacy preview on the server for %s",
    async (role) => {
      const session = { tenantId: "org", role, schoolId, accessToken: "never-serialize" };
      io.session.mockResolvedValue(session);
      io.canonical.mockResolvedValue(false);
      io.server.mockResolvedValue({
        kind: "ok",
        body: reply({ upcomingIepReviews: [...reviews].reverse() }).data,
      });
      await show("due7");
      expect(io.server).toHaveBeenCalledWith("admin", "/admin/schools/north/overview?period=30d", session);
      expect(io.server).toHaveBeenCalledTimes(1);
      expect(io.overview).not.toHaveBeenCalled();
      expect(screen.getAllByRole("rowheader").map((cell) => cell.textContent)).toEqual([
        "Example 1",
        "Example 2",
      ]);
      fireEvent.change(screen.getByRole("searchbox"), { target: { value: "Example 2" } });
      expect(screen.getAllByRole("rowheader")).toHaveLength(1);
      expect(io.server).toHaveBeenCalledTimes(1);
    },
  );

  it("sends only the authorized projection over the server boundary", async () => {
    io.canonical.mockResolvedValue(false);
    io.session.mockResolvedValue({
      tenantId: "org",
      role: "school_admin",
      schoolId,
      accessToken: "never-serialize",
    });
    io.server.mockResolvedValue({
      kind: "ok",
      body: reply({
        schoolName: "never-serialize",
        upcomingIepReviews: reviews.map((row) => ({ ...row, privateData: "never-serialize" })),
        iepWindows: { ...windows, hidden: "never-serialize" },
      }).data,
    });
    const page = await SchoolSpedWorkspacePage({
      params: Promise.resolve({ schoolId }),
      searchParams: Promise.resolve({ tab: "deadlines" }),
    });
    expect(JSON.stringify(page.props)).toContain("Example 0");
    expect(JSON.stringify(page.props)).not.toContain("never-serialize");
  });

  it.each(["permission_limited", "not_configured", "unavailable"] as const)(
    "does not pass names for a legacy %s source or fall through to client reads",
    async (state) => {
      io.canonical.mockResolvedValue(false);
      io.server.mockResolvedValue({
        kind: "ok",
        body: reply({ sources: { schoolIep: { state, readAt } } }).data,
      });
      const page = await SchoolSpedWorkspacePage({
        params: Promise.resolve({ schoolId }),
        searchParams: Promise.resolve({ tab: "deadlines" }),
      });
      expect(JSON.stringify(page.props)).not.toContain("Example");
      await show();
      const key = {
        permission_limited: "permissionLimited",
        not_configured: "notConfigured",
        unavailable: "unavailable",
      } as const;
      expect(screen.getByText(en.admin.dashboard.state[key[state]])).toBeTruthy();
      expect(screen.queryByRole("table")).toBeNull();
      expect(io.overview).not.toHaveBeenCalled();
    },
  );

  it.each(["stale", "partial"] as const)(
    "retains the %s legacy preview, totals and server retry",
    async (state) => {
      io.canonical.mockResolvedValue(false);
      io.server.mockResolvedValue({
        kind: "ok",
        body: reply({
          sources: { schoolIep: { state, readAt, snapshotAt: readAt, missingSources: ["other"] } },
          upcomingIepReviews: reviews.slice(0, 1),
        }).data,
      });
      await show("due120");
      expect(screen.getByText(en.admin.dashboard.state[state])).toBeTruthy();
      expect(screen.getByText(/Showing 0 of 6/)).toBeTruthy();
      expect(screen.getByText(/Showing 1 of 7/)).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: en.common.actions.tryAgain }));
      expect(io.refresh).toHaveBeenCalledTimes(1);
      expect(io.overview).not.toHaveBeenCalled();
    },
  );

  it("rejects another campus before passing the legacy preview to the browser", async () => {
    io.canonical.mockResolvedValue(false);
    io.server.mockResolvedValue({ kind: "ok", requestId: "sample", body: reply({ schoolId: "other" }).data });
    await show();
    expect(screen.getByText(en.admin.dashboard.state.unavailable)).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
    expect(io.overview).not.toHaveBeenCalled();
  });

  it("marks a capped read, including a window whose rows are outside the preview", async () => {
    io.overview.mockResolvedValue(reply({ upcomingIepReviews: reviews.slice(0, 1) }));
    await show("due30");
    expect(await screen.findByText(/Showing 0 of 4/)).toBeTruthy();
    expect(screen.queryByText(en.admin.school.pages.spedReviewsEmpty)).toBeNull();
    expect(screen.queryByText(/Example/)).toBeNull();
  });

  it.each([{ schoolId: "elsewhere" }, { upcomingIepReviews: null }, { sources: {} }])(
    "rejects mismatched or incomplete replies without a false zero",
    async (override) => {
      io.overview.mockResolvedValue(reply(override));
      await show();
      expect(await screen.findByText(en.admin.dashboard.state.unavailable)).toBeTruthy();
      expect(screen.queryByRole("group")).toBeNull();
      expect(screen.queryByText(/Example/)).toBeNull();
    },
  );

  it("retries a failed read in scope and distinguishes a confirmed empty result", async () => {
    io.overview.mockResolvedValueOnce({ status: "error" }).mockResolvedValue(
      reply({
        upcomingIepReviews: [],
        iepWindows: { ...windows, reviewsOverdue: 0, reviewsDue7: 0, reviewsDue30: 0, reviewsDue120: 0 },
      }),
    );
    await show();
    fireEvent.click(await screen.findByRole("button", { name: en.common.actions.tryAgain }));
    expect(await screen.findByText(en.admin.school.pages.spedReviewsEmpty)).toBeTruthy();
    expect(io.overview).toHaveBeenCalledTimes(2);
  });

  it.each(["partial", "stale"] as const)("marks %s rows and offers a fresh read", async (state) => {
    const source = { state, readAt, snapshotAt: readAt, missingSources: ["other"] };
    io.overview.mockResolvedValue(reply({ sources: { schoolIep: source } }));
    await show();
    expect(await screen.findByText(en.admin.dashboard.state[state])).toBeTruthy();
    expect(screen.getByRole("button", { name: en.common.actions.tryAgain })).toBeTruthy();
    expect(screen.getByRole("table")).toBeTruthy();
  });
});
