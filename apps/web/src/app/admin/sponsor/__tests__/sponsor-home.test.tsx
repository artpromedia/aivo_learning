// @vitest-environment jsdom
import { renderToString } from "react-dom/server";
import { Suspense, type ReactNode } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SUPPORTED_LOCALES } from "@aivo/i18n-contract";
import AdminSponsorPage from "../page";
import { SponsorDashboard } from "@/components/admin/SponsorDashboard";

const stub = vi.hoisted(() => ({
  session: vi.fn(),
  flag: vi.fn(),
  locale: vi.fn(),
  read: vi.fn(),
  refresh: vi.fn(),
}));
vi.mock("@/lib/auth/session", () => ({ getSession: stub.session }));
vi.mock("@/lib/admin/admin-dashboards-v3", () => ({ adminDashboardsV3Enabled: stub.flag }));
vi.mock("@/lib/admin-dashboard/sources/server", () => ({ readService: stub.read }));
vi.mock("next-intl/server", () => ({ getLocale: stub.locale }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(path);
  },
  useRouter: () => ({ refresh: stub.refresh }),
}));

const tenantId = "sample-sponsor";
const asOf = "2026-12-14T10:20:00.000Z";
const token = (role: string, tenant = tenantId) =>
  [
    "test",
    Buffer.from(JSON.stringify({ role, tenantId: tenant, sub: "operator" })).toString("base64url"),
    "fixture",
  ].join(".");
const session = { userId: "operator", tenantId, role: "district_admin", accessToken: token("FOUNDATION_ADMIN") };
const dashboard = {
  tenantId,
  asOf,
  organizationName: "Sample programme",
  privacyMode: "aggregate_only",
  minCellSize: 5,
  seats: {
    bought: 500,
    assigned: 450,
    active: 400,
    dormant: 50,
    activityState: "ok",
    available: 50,
    waitlisted: 0,
  },
  economics: {
    currency: "usd",
    costPerActiveLearnerCents: 15000,
    costPerActiveLearnerState: "ok",
    totalContractCents: 6000000,
  },
  term: { daysRemaining: 20, status: "active" },
  pendingRenewalRequests: 8,
};
const row = {
  learnerCount: 120,
  state: "ok",
  usageState: "ok",
  suppressed: false,
  learningMinutes: 11230,
  attendanceRatePct: 94,
};
const cohort = { ...row, cohortId: "c-1", cohortName: "Westside" };
const hidden = {
  ...cohort,
  cohortId: "c-2",
  cohortName: "Orchard",
  suppressed: true,
  state: "suppressed",
  suppressionReason: "complementary_region_lt_5",
  usageState: "suppressed",
  usageSuppressionReason: "pair_lt_5",
  learnerCount: 99991,
  learningMinutes: 99992,
  attendanceRatePct: 97,
};
const impact = {
  tenantId,
  generatedAt: asOf,
  windowDays: 30,
  privacyPosture: "aggregate_only_small_cell_suppressed",
  minCellSize: 5,
  cohortsState: "ok",
  usageState: "ok",
  overall: row,
  cohorts: [cohort, { ...cohort, cohortId: "c-3", cohortName: "Lakeside", attendanceRatePct: 88 }, hidden],
};
const vouchers = Array.from({ length: 200 }, (_, i) => ({
  createdAt: asOf,
  tier: "pro",
  active: true,
  redeemed: i < 140,
  expiresAt: null,
  code: "PRIVATE_CODE",
  assignedEmail: "PRIVATE_ADDRESS",
  redeemUrl: "PRIVATE_URL",
}));
const ok = (body: unknown) => ({ kind: "ok", body });
const failed = { kind: "failed", state: "unavailable", retryable: true };
function reads(summary = ok(dashboard), report = ok(impact), list = ok({ vouchers })) {
  stub.read.mockImplementation(async (_service: string, path: string) =>
    path.endsWith("/dashboard") ? summary : path.endsWith("/impact-report") ? report : list,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  stub.session.mockResolvedValue(session);
  stub.flag.mockResolvedValue(true);
  stub.locale.mockResolvedValue("en");
  reads();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function home() {
  const page = await AdminSponsorPage();
  expect(page.type).toBe(Suspense);
  return (await page.props.children) as ReactNode;
}

describe("sponsor home in the administration frame", () => {
  it("keeps the existing dashboard and landmark with the switch off", async () => {
    stub.flag.mockResolvedValue(false);
    const page = await AdminSponsorPage();
    expect(page.type).toBe("main");
    expect(page.props.className).toBe("mx-auto max-w-6xl px-4 py-8");
    expect(page.props.children.type).toBe(SponsorDashboard);
    expect(page.props.children.props).toEqual({ tenantId });
    expect(stub.read).not.toHaveBeenCalled();
  });

  it.each([null, { ...session, role: "parent" }, { ...session, tenantId: "" }])(
    "checks admission before the switch (%#)",
    async (value) => {
      stub.session.mockResolvedValue(value);
      await expect(AdminSponsorPage()).rejects.toThrow(value ? "/admin" : "/signin");
      expect(stub.flag).not.toHaveBeenCalled();
      expect(stub.read).not.toHaveBeenCalled();
    },
  );

  it.each([undefined, "malformed", token("DISTRICT_ADMIN"), token("FOUNDATION_ADMIN", "other")])(
    "does not infer a sponsor scope from a mapped web role (%#)",
    async (accessToken) => {
      stub.session.mockResolvedValue({ ...session, accessToken });
      const page = await AdminSponsorPage();
      expect(page.type).toBe("div");
      expect(page.props.children.type).toBe(SponsorDashboard);
      expect(stub.read).not.toHaveBeenCalled();
    },
  );

  it.each([...SUPPORTED_LOCALES])(
    "renders the real builder and strips private source fields in %s",
    async (locale) => {
      stub.locale.mockResolvedValue(locale);
      const body = await home();
      const { container } = render(
        <div style={{ inlineSize: 320 }} dir={locale === "ar" ? "rtl" : "ltr"}>
          {body}
        </div>,
      );
      expect(screen.getByRole("heading", { name: "Sample programme" })).toBeTruthy();
      expect(container.querySelector("main")).toBeNull();
      expect(container.querySelectorAll(".adu-kpi")).toHaveLength(4);
      expect(screen.getByRole("meter").getAttribute("aria-valuenow")).toBe("450");
      expect(container.textContent).toContain("Westside");
      expect(container.textContent).toContain("Orchard");
      expect(container.textContent).toContain(new Intl.NumberFormat(locale).format(200));
      expect(JSON.stringify(body && typeof body === "object" && "props" in body && body.props)).not.toMatch(
        /PRIVATE_|99991|99992|accessToken/,
      );
      expect(container.innerHTML).not.toMatch(/PRIVATE_|99991|99992|97%|undefined/);
      expect(stub.read.mock.calls.map(([svc, path]) => [svc, path])).toEqual(
        ["dashboard", "impact-report", "vouchers"].map((resource) => [
          "billing",
          "/api/billing/sponsors/" + tenantId + "/" + resource,
        ]),
      );
    },
  );

  it("keeps a released count when usage is withheld, including in the chart table", async () => {
    reads(
      ok(dashboard),
      ok({
        ...impact,
        cohorts: [{ ...hidden, suppressed: false, state: "ok", suppressionReason: null, learnerCount: 12 }],
      }),
    );
    const { container } = render(await home());
    expect(screen.getByRole("cell", { name: "12" })).toBeTruthy();
    for (const button of container.querySelectorAll('button[aria-pressed="false"]')) fireEvent.click(button);
    expect(screen.getAllByRole("table").length).toBeGreaterThan(3);
    expect(container.innerHTML).not.toMatch(/99992|97%/);
  });

  it("keeps the Arabic text identical across the server and client render", async () => {
    stub.locale.mockResolvedValue("ar");
    const body = await home();
    const server = document.createElement("div");
    server.innerHTML = renderToString(body);
    const { container } = render(body);
    expect(container.textContent).toContain("المقاعد المخصصة");
    expect(container.textContent).toBe(server.textContent);
  });

  it("does not expose a non-sponsor summary or a mismatched impact report", async () => {
    reads(ok({ ...dashboard, tenantId: "other" }));
    const { container, rerender } = render(await home());
    expect(container.textContent).not.toContain(dashboard.organizationName);
    expect(screen.queryByRole("meter")).toBeNull();
    reads(ok(dashboard), ok({ ...impact, tenantId: "other" }));
    rerender(await home());
    expect(screen.getByRole("meter")).toBeTruthy();
    expect(container.textContent).not.toContain(cohort.cohortName);
  });

  it("keeps an independently withheld cost and a failed cohort read apart from valid counts", async () => {
    reads(
      ok({
        ...dashboard,
        economics: {
          ...dashboard.economics,
          costPerActiveLearnerState: "suppressed",
          costPerActiveLearnerCents: 8888800,
        },
      }),
      ok({ ...impact, cohortsState: "unavailable" }),
    );
    const { container } = render(await home());
    expect(container.textContent).not.toMatch(/88,?888|Westside/);
    expect(container.textContent).toContain("400");
    expect(container.textContent).toContain("All sponsored learners");
    expect(container.querySelector('[data-state="unavailable"]')).toBeTruthy();
  });

  it("renders the suppressed pair without disclosing activity or cost", async () => {
    stub.session.mockResolvedValue({ ...session, accessToken: token("NONPROFIT_ADMIN") });
    reads(
      ok({
        ...dashboard,
        seats: {
          ...dashboard.seats,
          activityState: "suppressed",
          activitySuppressed: true,
          activitySuppressionReason: "small_cell_pair_lt_5",
          active: 99993,
          dormant: 99994,
        },
      }),
    );
    const body = await home();
    const { container } = render(body);
    expect(container.innerHTML).not.toMatch(/99,?993|99,?994|\$150|150\.00|under five|< 5/);
    expect(container.textContent).toMatch(/withheld|privacy/i);
  });

  it("shows loading then a retry for an unavailable dashboard without enabling writes", async () => {
    stub.read.mockResolvedValue(failed);
    const page = await AdminSponsorPage();
    const { rerender } = render(page.props.fallback);
    expect(screen.getByRole("status")).toBeTruthy();
    rerender(await page.props.children);
    expect(screen.queryByRole("meter")).toBeNull();
    expect(screen.getAllByRole("button")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button"));
    expect(stub.refresh).toHaveBeenCalledOnce();
  });

  it("does not convert a failed voucher list or impact read into an empty result", async () => {
    stub.read.mockImplementation(async (_: string, path: string) =>
      path.endsWith("/dashboard") ? ok(dashboard) : failed,
    );
    const { container } = render(await home());
    expect(screen.getByRole("meter")).toBeTruthy();
    expect(container.querySelectorAll('[data-state="unavailable"]').length).toBeGreaterThanOrEqual(2);
    expect(container.querySelector(".adu-stack")).toBeNull();
  });

  it("keeps an empty read distinct from failure", async () => {
    reads(
      ok({
        ...dashboard,
        seats: { ...dashboard.seats, bought: 0, assigned: 0, available: 0, active: 0, dormant: 0 },
        economics: { ...dashboard.economics, costPerActiveLearnerCents: null, costPerActiveLearnerState: "empty" },
      }),
      ok({ ...impact, cohorts: [] }),
      ok({ vouchers: [] }),
    );
    const { container } = render(await home());
    expect(screen.queryByRole("meter")).toBeNull();
    expect(container.querySelector('[data-state="empty"]')).toBeTruthy();
  });

  it("preserves voucher issue, renewal and the aggregate export on the existing paths", async () => {
    const send = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ vouchers: [{ code: "DEMO", redeemUrl: "/redeem?code=DEMO" }] }))
      .mockResolvedValueOnce(Response.json({ ok: true }));
    vi.stubGlobal("fetch", send);
    const { container } = render(await home());
    const path = "/api/bff/billing/api/billing/sponsors/" + tenantId;
    expect(container.querySelector('a[href$="format=csv"]')?.getAttribute("href")).toBe(
      path + "/impact-report?format=csv",
    );
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Issue vouchers" }));
    expect(await screen.findByText("DEMO")).toBeTruthy();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Request renewal" }).hasAttribute("disabled")).toBe(false),
    );
    fireEvent.click(screen.getByRole("button", { name: "Request renewal" }));
    await waitFor(() => expect(stub.refresh).toHaveBeenCalledTimes(2));
    expect(send.mock.calls.map(([url, init]) => [url, init?.method, JSON.parse(String(init?.body))])).toEqual([
      [path + "/vouchers", "POST", { count: 1, requireEligibilityAttestation: true }],
      [path + "/renewal-request", "POST", { requestedSeats: 500 }],
    ]);
  });
});
