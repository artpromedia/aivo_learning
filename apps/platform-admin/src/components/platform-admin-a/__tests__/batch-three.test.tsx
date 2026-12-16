// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider } from "next-intl";
import messages from "../../../../messages/en.json";
import { RecoveryClient } from "@/app/platform/billing/recovery/RecoveryClient";
import { ServiceCostListClient } from "@/app/platform/billing/service-cost/ServiceCostListClient";
import { ServiceCostDetailClient } from "@/app/platform/billing/service-cost/ServiceCostDetailClient";
import { CouponsClient } from "@/app/platform/coupons/CouponsClient";
import { CampaignsClient } from "@/app/platform/coupons/campaigns/CampaignsClient";
import { SectionStateProvider } from "@/components/ui/SectionState";
import { BILLING_SOURCE_IDS } from "@/lib/platform-api/source-ids";
import * as cost from "@/lib/platform-api/service-cost";
import { deactivateCoupon, getCouponRedemptions } from "@/lib/platform-api";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/platform-api", () => ({
  createCoupon: vi.fn(), bulkGenerateCoupons: vi.fn(),
  deactivateCoupon: vi.fn(), getCouponRedemptions: vi.fn(),
}));
vi.mock("@/lib/platform-api/service-cost", async (original) => ({
  ...await original<typeof cost>(),
  listServiceCostPeriods: vi.fn(), getServiceCostPeriod: vi.fn(), getServiceCostReadModel: vi.fn(),
  collectServiceCost: vi.fn(), collectServiceCostRevenue: vi.fn(), reconcileServiceCost: vi.fn(), closeServiceCostPeriod: vi.fn(),
}));
let root: Root | null = null;
let host: HTMLDivElement | null = null;
const asOf = "2026-05-01T00:00:00.000Z";
const period: cost.ServiceCostPeriod = {
  id: "synthetic-period", period: "2026-04", subjectKind: "tenant", subjectKey: "synthetic-tenant",
  currency: "USD", status: "open", allocationPolicyId: null, version: 7,
  denominators: {
    activeLearner: { definition: "synthetic-active", version: "1", value: null, asOf: null },
    completedValidSession: { definition: "synthetic-session", version: "1", value: null, asOf: null },
  },
};
const source = { service: "billing-svc", contract: "product-success/v1" } as const;
const component: cost.ServiceCostComponent = {
  componentKey: "synthetic-component", category: "support", source: "manual_record", valueStatus: "actual",
  valueMinor: 123456, currency: "USD", fxProvenance: null, quantity: {}, provenance: {}, allocationPolicyVersion: null, asOf,
};
const detail: cost.ServiceCostDetailResponse = { period, components: [component], revenue: [], reconciliation: null, asOf, source };
const denominator: cost.ServiceCostPerDenominator = { definition: "synthetic", version: "1", denominator: null, valueMinor: null, status: "unavailable", coverage: "partial", reason: null };
const model: cost.ServiceCostReadModel = {
  totals: {
    byCategory: [], costMinor: 123456, costStatus: "actual", costCoverage: "complete", revenueMinor: 200000,
    revenueCoverage: "complete", contributionMarginMinor: 76544, marginReason: null,
    completeness: { actual: 1, estimated: 0, allocated: 0, pending: 0, unavailable: 0 },
    revenueCompleteness: { actual: 1, estimated: 0, allocated: 0, pending: 0, unavailable: 0 },
  },
  perActiveLearner: denominator, perCompletedValidSession: denominator, tail: { p95Minor: null, topDrivers: [] }, currency: "USD", asOf, source,
};
const recovery = {
  ok: false, railsOk: false, generatedAt: asOf,
  rails: [{ rail: "synthetic-rail", counts: { retryable: 4, dead_letter: 2 }, staleLeases: 1, oldestUnappliedAt: asOf, replay: { canReplay: true, note: "synthetic" } }],
  reconciliation: { state: "mid_sweep", sweepEpoch: 3, resumeCursorPresent: true, updatedAt: asOf },
};
const operator = { name: "Finance desk", email: "", initials: "FD", role: "finance" as const, canReadAudit: false };
const coupon = { code: "SYNTHETIC", coupon_type: "DISCOUNT", discount_pct: 20, redemptions: 2, active: true, max_redemptions: 5 };
beforeEach(() => {
  vi.mocked(cost.listServiceCostPeriods).mockResolvedValue({ status: "success", data: { periods: [period], asOf, source } });
  vi.mocked(cost.getServiceCostPeriod).mockResolvedValue({ status: "success", data: structuredClone(detail) });
  vi.mocked(cost.getServiceCostReadModel).mockResolvedValue({ status: "success", data: structuredClone(model) });
  vi.mocked(getCouponRedemptions).mockResolvedValue({ status: "success", data: { redemptions: [] } });
});
afterEach(() => {
  act(() => root?.unmount());
  host?.remove(); host = null; root = null;
  vi.unstubAllGlobals(); vi.resetAllMocks();
});
async function mount(node: ReactNode) {
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  await act(async () => root!.render(<NextIntlClientProvider locale="en" timeZone="UTC" messages={messages}><SectionStateProvider>{node}</SectionStateProvider></NextIntlClientProvider>));
  return host;
}
async function click(label: string, within: ParentNode = document) {
  const button = [...within.querySelectorAll("button")].find((el) => el.textContent?.trim() === label);
  expect(button, label).toBeDefined();
  await act(async () => button!.click());
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
function dialog() { return document.querySelector('[aria-labelledby="confirm-dialog-title"]')!; }

describe("billing recovery", () => {
  it("reviews the rail, per-rail limit and dead-letter exclusion before sending a replay", async () => {
    const fetcher = vi.fn(async (_url: unknown, init?: RequestInit) => init?.method === "POST"
      ? json({ ok: false, replayed: 1, failed: 1, unrecoverable: 1, leaseLost: 1, rails: [{ rail: "synthetic-rail", due: 4, replayed: 1, failed: 1, unrecoverable: 1, leaseLost: 1 }] })
      : json(recovery));
    vi.stubGlobal("fetch", fetcher);
    await mount(<RecoveryClient canManage />);
    await click("Run replay pass");
    expect(fetcher.mock.calls.filter(([, init]) => init?.method === "POST")).toHaveLength(0);
    expect(dialog().textContent).toContain("synthetic-rail");
    expect(dialog().textContent).toContain("50 events per rail");
    expect(dialog().textContent).toContain("Dead-letter events are not replayed");
    await click("Cancel", dialog());
    expect(fetcher.mock.calls.filter(([, init]) => init?.method === "POST")).toHaveLength(0);
    await click("Run replay pass");
    await click("Run replay pass", dialog());
    const post = fetcher.mock.calls.find(([, init]) => init?.method === "POST")!;
    expect(JSON.parse(String(post[1]?.body))).toEqual({ limit: 50 });
    expect(document.body.textContent).toContain("Replay pass result");
    expect(document.body.textContent).toContain("Lease lost");
    expect(document.body.textContent).toContain("lease lost 1");
  });
  it.each([false, true])("keeps mutation failures and malformed outcomes in the confirmation rather than inventing counts (%s)", async (malformed) => {
    vi.stubGlobal("fetch", vi.fn(async (_url: unknown, init?: RequestInit) => init?.method === "POST" ? json({}, malformed ? 200 : 503) : json(recovery)));
    await mount(<RecoveryClient canManage />);
    await click("Run replay pass");
    await click("Run replay pass", dialog());
    expect(dialog()).not.toBeNull();
    expect(dialog().querySelector('[role="alert"]')).not.toBeNull();
    expect(document.body.textContent).not.toContain("Replay pass result");
    expect(document.body.textContent).toContain("synthetic-rail");
  });
  it("retains the old view visibly stale after a failed refresh and blocks replay until retry succeeds", async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(json(recovery)).mockResolvedValueOnce(json({}, 503)).mockResolvedValue(json(recovery));
    vi.stubGlobal("fetch", fetcher);
    await mount(<RecoveryClient canManage />);
    await click("Refresh");
    expect(document.body.textContent).toContain("Stale recovery view");
    expect(document.body.textContent).toContain("synthetic-rail");
    expect([...document.querySelectorAll("button")].find((b) => b.textContent === "Run replay pass")!.disabled).toBe(true);
    await click("Retry");
    expect(document.body.textContent).not.toContain("Stale recovery view");
  });
  it("fails closed on a first-load failure and retries without fabricated queue counts", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(json({}, 503)).mockResolvedValue(json(recovery)));
    await mount(<RecoveryClient canManage />);
    expect(document.body.textContent).toContain("Recovery state unavailable");
    expect(document.body.textContent).not.toContain("All rails clean");
    await click("Retry");
    expect(document.body.textContent).toContain("synthetic-rail");
  });
  it("does not call an empty rail list clean or expose replay to read-only operators", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ ...recovery, ok: true, rails: [] })));
    await mount(<RecoveryClient />);
    expect(document.body.textContent).toContain("No rails returned");
    expect(document.body.textContent).not.toContain("All rails clean");
    expect(document.body.textContent).not.toContain("Run replay pass");
  });
});

describe("service-cost read models and versioned actions", () => {
  it("renders source-backed period badges and honest missing-read-model panels", async () => {
    await mount(<ServiceCostListClient canManage />);
    expect(document.body.textContent).toContain("2026-04");
    await click("Allocation policies");
    expect(document.body.textContent).toContain(messages.serviceCost.policyReadGap);
    await click("Provider records");
    expect(document.body.textContent).toContain(messages.serviceCost.providerReadGap);
  });
  it("shows a real empty list and an explicit source failure rather than zero totals", async () => {
    vi.mocked(cost.listServiceCostPeriods).mockResolvedValue({ status: "error", error: "HTTP_503" });
    await mount(<ServiceCostListClient canManage={false} />);
    expect(document.body.textContent).toContain(messages.serviceCost.unavailable);
    vi.mocked(cost.listServiceCostPeriods).mockResolvedValue({ status: "success", data: { periods: [], asOf, source } });
    await click(messages.serviceCost.reload);
    expect(document.body.textContent).toContain(messages.serviceCost.emptyPeriods);
  });
  it("preserves the finance-only denied copy on an authorized-console but forbidden finance read", async () => {
    vi.mocked(cost.listServiceCostPeriods).mockResolvedValue({ status: "error", code: "FORBIDDEN", error: "HTTP_403" });
    await mount(<ServiceCostListClient canManage={false} />);
    expect(document.body.textContent).toContain("This service-cost console is available only to Finance and platform administrators.");
  });
  it.each([
    ["collect", "collectServiceCost"],
    ["collectRevenue", "collectServiceCostRevenue"],
    ["reconcile", "reconcileServiceCost"],
  ] as const)("confirms %s with the resource/version before mutating", async (label, method) => {
    vi.mocked(cost[method]).mockResolvedValue({ status: "error", error: "HTTP_503" });
    await mount(<ServiceCostDetailClient periodId={period.id} canManage />);
    await click(messages.serviceCost[label]);
    expect(cost[method]).not.toHaveBeenCalled();
    expect(dialog().textContent).toContain("Version: 7");
    expect(dialog().textContent).toContain(period.subjectKey);
    await click(messages.serviceCost[label], dialog());
    expect(cost[method]).toHaveBeenCalledWith(period.id, 7, ...(method === "reconcileServiceCost" ? [100] : []));
    expect(dialog()).not.toBeNull();
  });
  it("blocks all writes on STALE_VERSION until a successful reload", async () => {
    vi.mocked(cost.collectServiceCost).mockResolvedValue({ status: "error", code: "STALE_VERSION", error: "stale" });
    await mount(<ServiceCostDetailClient periodId={period.id} canManage />);
    await click(messages.serviceCost.collect);
    await click(messages.serviceCost.collect, dialog());
    expect(dialog()).toBeNull();
    expect(document.body.textContent).toContain(messages.serviceCost.stale);
    expect(document.body.textContent).toContain("$1,234.56");
    expect([...document.querySelectorAll("button")].find((b) => b.textContent === messages.serviceCost.collect)!.disabled).toBe(true);
    await click(messages.serviceCost.reloadLatest);
    expect([...document.querySelectorAll("button")].find((b) => b.textContent === messages.serviceCost.collect)!.disabled).toBe(false);
  });
  it("labels partial costs Estimated and keeps the five completeness counts distinct", async () => {
    const pending = structuredClone(model); pending.totals.completeness.pending = 2;
    vi.mocked(cost.getServiceCostReadModel).mockResolvedValue({ status: "success", data: pending });
    await mount(<ServiceCostDetailClient periodId={period.id} canManage={false} />);
    expect(document.body.textContent).toContain(messages.serviceCost.estimatedTotal);
    for (const status of ["actual", "estimated", "allocated", "pending", "unavailable"] as const) expect(document.body.textContent).toContain(messages.serviceCost.valueStatuses[status]);
  });
  it("does not show an understated total or margin when components are unavailable", async () => {
    const missing = structuredClone(model); missing.totals.completeness.unavailable = 1;
    vi.mocked(cost.getServiceCostReadModel).mockResolvedValue({ status: "success", data: missing });
    await mount(<ServiceCostDetailClient periodId={period.id} canManage={false} />);
    expect(document.querySelectorAll('[data-state-id="data.unavailable"]').length).toBeGreaterThanOrEqual(3);
    expect(document.body.textContent).not.toContain("$765.44");
  });
});

describe("coupons and campaigns", () => {
  it("uses the actual coupon envelope without dead tabs, search or sort controls, and confirms disabling", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ coupons: [coupon] })));
    vi.mocked(deactivateCoupon).mockResolvedValue({ status: "success", data: {} });
    await mount(<CouponsClient canManage operator={operator} />);
    expect(document.querySelector('[role="tablist"]')).toBeNull();
    expect(document.querySelector('input[type="search"]')).toBeNull();
    const row = [...document.querySelectorAll("tr")].find((row) => row.textContent?.includes(coupon.code))!;
    expect([...row.querySelectorAll("span")].find((span) => span.textContent?.trim() === "/ 5")?.className).toContain("text-slate-600");
    await act(async () => row.click());
    await click("Disable code");
    expect(deactivateCoupon).not.toHaveBeenCalled();
    expect(dialog().textContent).toContain("Existing grants stay in place");
    expect(dialog().textContent).toContain("SYNTHETIC");
    await click("Cancel", dialog());
    expect(deactivateCoupon).not.toHaveBeenCalled();
    await click("Disable code");
    await click("Disable code", dialog());
    expect(deactivateCoupon).toHaveBeenCalledWith("SYNTHETIC");
  });
  it.each([false, true])("keeps empty and unavailable coupon reads distinct (%s)", async (failed) => {
    vi.stubGlobal("fetch", vi.fn(async () => failed ? json({}, 503) : json({ coupons: [] })));
    await mount(<CouponsClient canManage={false} operator={operator} />);
    expect(document.body.textContent).toContain(failed ? messages.adminDataGrid.errorTitle : messages.paA.coupons.noCouponCodesYet);
  });
  it("preserves the truthful unshipped-campaign state and offers retry", async () => {
    const fetcher = vi.fn(async (_url: unknown) => json({}, 404)); vi.stubGlobal("fetch", fetcher);
    await mount(<CampaignsClient canManage />);
    expect(document.body.textContent).toContain("Price campaigns aren't available yet");
    expect(document.body.textContent).not.toContain("No price campaigns yet.");
    await click("Retry");
    expect(fetcher.mock.calls.filter(([url]) => String(url).endsWith("/campaigns"))).toHaveLength(2);
  });
  it("pins client-only billing provenance without inventing server reads", () => {
    expect(BILLING_SOURCE_IDS).toEqual({ recovery: "billing-svc · recovery", serviceCost: "billing-svc · product-success/v1", campaigns: "billing-svc · campaigns", couponLedger: "billing-svc · coupon ledger" });
  });
});
