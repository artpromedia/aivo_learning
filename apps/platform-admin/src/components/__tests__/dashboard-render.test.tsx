import { describe, expect, it } from "vitest";
import type { ReactNode } from "react";
import { createTranslator, NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import { renderToStaticMarkup as renderMarkup } from "react-dom/server";
import enMessages from "../../../messages/en.json";
import deMessages from "../../../messages/de.json";
import { categoryPresentation } from "@aivo/admin-contracts";
import { CATEGORY_CASES, TREND_CASES } from "@aivo/admin-contracts/chart-cases";
import { AccessibleBarsChart, AccessibleDonutChart, AccessibleTrendChart } from "@/components/ui/charts";
import { PrimaryKpiCard } from "@/components/dashboard/PrimaryKpiCard";
import { AttentionCenter } from "@/components/dashboard/AttentionCenter";
import { InsightPanel } from "@/components/dashboard/InsightPanel";
import { RoleWorkQueue } from "@/components/dashboard/RoleWorkQueue";
import { PrimaryKpiGrid } from "@/components/dashboard/PrimaryKpiGrid";
import { SecondarySignals } from "@/components/dashboard/SecondarySignals";
import { QuickActions } from "@/components/dashboard/DashboardToolbar";
import { buildViewModel, localizeDashboard, type RegistryTranslator } from "@/lib/dashboard/registry";
import type { JobRow, OverviewSourceResult } from "@/lib/platform-api/types";
import type { AttentionItem, KpiView, PanelView } from "@/lib/dashboard/types";

/**
 * Server-render tests (node env, no DOM): accessible names, chart↔table data
 * parity by markup, and the truthful KPI states — a failed read must never
 * render a numeral.
 */

const READ_AT = "2026-08-06T09:12:44.000Z";
const renderToStaticMarkup = (element: ReactNode) =>
  renderMarkup(
    <NextIntlClientProvider locale="en" messages={enMessages as AbstractIntlMessages}>
      {element}
    </NextIntlClientProvider>,
  );

describe("localized registry overview rendering", () => {
  for (const [locale, messages] of Object.entries({ en: enMessages, de: deMessages })) {
    for (const state of ["ok", "empty", "unavailable"] as const) {
      it(`renders ${state} overview copy without raw keys in ${locale}`, () => {
        const t = createTranslator({ locale, messages, namespace: "platformB.dashboardRegistry", onError: error => { throw error; } }) as RegistryTranslator;
        const jobs: OverviewSourceResult<JobRow[]> = {
          state, source: "test-jobs", readAt: READ_AT,
          data: state === "unavailable" ? null : state === "empty" ? [] : [{ id: "j1", name: "roster-sync", schedule: "*/15 * * * *", lastRun: READ_AT, status: "failed" }],
        };
        const vm = localizeDashboard(buildViewModel({ role: "devops", operator: { email: "ops@aivo", operatorId: "op_1" }, period: "30d", readAt: READ_AT, bag: { jobs } }), t);
        const html = renderMarkup(
          <NextIntlClientProvider locale={locale} messages={messages as AbstractIntlMessages}>
            <AttentionCenter items={vm.attention} allClear={vm.allClear} snapshot={vm.snapshot} />
            <PrimaryKpiGrid kpis={vm.kpis} />
            {vm.panels.map(panel => <InsightPanel key={panel.id} panel={panel} />)}
            {vm.queue ? <RoleWorkQueue queue={vm.queue} /> : null}
            <SecondarySignals signals={vm.signals} />
            <QuickActions vm={vm} />
          </NextIntlClientProvider>,
        );
        expect(html).toContain(t("queue.jobQueue"));
        expect(html).not.toContain("dashboard:");
        expect(html).not.toContain("platformB.dashboardRegistry");
        if (state === "ok") expect(html).toContain(t("status.failed"));
        if (state === "empty") expect(html).toContain(vm.queue!.emptyLabel);
        if (state === "unavailable") {
          expect(html).toContain(t("attention.unreadable", { source: "test-jobs" }));
          expect(vm.kpis.every(kpi => kpi.value === null)).toBe(true);
        }
      });
    }
  }
});

describe("accessible chart contract", () => {
  it("names the trend chart via svg title/desc + aria-labelledby, shows axis values, and mirrors every value in the table", () => {
    const html = renderToStaticMarkup(
      <AccessibleTrendChart
        id="t1"
        title="Platform growth"
        description="Growth of learners and users."
        unit="sign-ups/day"
        labels={["08-01", "08-02", "08-03"]}
        series={[
          { label: "New learners", values: [40, 55, 61] },
          { label: "New users", values: [4, 6, 7] },
        ]}
      />,
    );
    expect(html).toContain('aria-labelledby="t1-title t1-desc"');
    expect(html).toContain('<title id="t1-title">Platform growth</title>');
    expect(html).toContain('<desc id="t1-desc">Growth of learners and users.</desc>');
    expect(html).toContain('role="img"');
    // The axis uses a nice ceiling while exact observations remain in the table.
    expect(html).toContain(">100<");
    expect(html).toContain(">50<");
    expect(html).toContain(">0<");
    // Table parity: every plotted value appears in the disclosure table.
    expect(html).toContain("View as table");
    for (const v of ["40", "55", "61", "4", "6", "7"]) expect(html).toContain(`>${v}<`);
    // Non-color differentiation: second series is dashed.
    expect(html).toContain("stroke-dasharray");
  });

  it("keeps gaps, zeros, singleton observations, and sparse samples truthful", () => {
    for (const values of [
      [null, null, null],
      [0, 0, 0],
      [7],
      Array.from({ length: 32 }, (_, index) => index === 1 ? 11 : null),
    ] as Array<Array<number | null>>) {
      const html = renderToStaticMarkup(
        <AccessibleTrendChart
          id="sparse"
          title="Sparse trend"
          description="Observed values"
          unit="learners"
          labels={values.map((_, index) => `Day ${index}`)}
          series={[{ label: "Learners", values }]}
        />,
      );
      expect(html).not.toMatch(/NaN|undefined/);
      if (values.every((value) => value === null)) expect(html).toContain("—");
      if (values.includes(0)) expect(html).toContain(">0<");
    }
  });

  it("shows the unavailable message instead of padding incomplete series", () => {
    const html = renderToStaticMarkup(
      <AccessibleTrendChart
        id="incomplete"
        title="Trend"
        description="Incomplete"
        unit="learners"
        labels={["Day 1", "Day 2"]}
        series={[{ label: "Learners", values: [5] }]}
      />,
    );
    expect(html).toContain("Chart data is incomplete — values unavailable, not zero.");
    expect(html).not.toContain("<svg");
  });

  it("uses compact large-number axis ticks while keeping exact table values", () => {
    const html = renderToStaticMarkup(
      <AccessibleTrendChart
        id="large-trend"
        title="Learners"
        description="Large values"
        unit="learners"
        labels={["Monday", "Tuesday"]}
        series={[{ label: "Learners", values: [0, 1_234_567] }]}
      />,
    );
    expect(html).toContain(">2M<");
    expect(html).toContain(">1,234,567<");
  });

  it("keeps long labels and exact large values visible for many bar categories", () => {
    const html = renderToStaticMarkup(
      <AccessibleBarsChart
        id="many-bars"
        title="Learners"
        description="Counts by category"
        unit="learners"
        data={Array.from({ length: 8 }, (_, index) => ({
          label: index === 0 ? "A long category that should wrap" : `Group ${index}`,
          value: index === 0 ? 1_234_567 : 0,
        }))}
      />,
    );
    expect(html).toContain("A long category that should wrap");
    expect(html).toContain("1,234,567");
    expect(html).not.toMatch(/NaN|undefined/);
  });

  it("keeps bars↔table parity and labels the unit", () => {
    const html = renderToStaticMarkup(
      <AccessibleBarsChart
        id="b1"
        title="Subscription status"
        description="Accounts by billing status."
        unit="accounts"
        data={[
          { label: "Current", value: 12, tone: "ok" },
          { label: "Past due", value: 3, tone: "warn" },
        ]}
      />,
    );
    expect(html).toContain('aria-labelledby="b1-title b1-desc"');
    expect(html).toContain(">12<");
    expect(html).toContain(">3<");
    expect(html).toContain("Past due");
    expect(html).toContain("accounts");
    expect(html).toContain("View as table");
  });

  it("gives the donut exact values and shares in legend AND table", () => {
    const html = renderToStaticMarkup(
      <AccessibleDonutChart
        id="d1"
        title="Email delivery"
        description="Outbox by status."
        slices={[
          { label: "Sent", value: 90 },
          { label: "Failed", value: 10 },
        ]}
        centerLabel="messages"
      />,
    );
    expect(html).toContain('aria-labelledby="d1-title d1-desc"');
    expect(html).toContain(">90<");
    expect(html).toContain(">10<");
    expect(html).toContain("90%");
    expect(html).toContain("10%");
    expect(html).toContain("View as table");
  });
});

describe("shared chart rendering cases", () => {
  it("renders every mandatory marker and each catalogued category presentation", () => {
    for (const chartCase of TREND_CASES) {
      const html = renderToStaticMarkup(
        <AccessibleTrendChart
          id={chartCase.id}
          title={chartCase.id}
          description={chartCase.expectation}
          unit="learners"
          labels={chartCase.labels}
          series={chartCase.series}
        />,
      );
      chartCase.mustMark.forEach((indices, seriesIndex) => {
        for (const index of indices) expect(html).toContain(`data-marker-id="${seriesIndex}:${index}"`);
      });
    }

    for (const chartCase of CATEGORY_CASES) {
      const html = renderToStaticMarkup(
        <AccessibleBarsChart
          id={chartCase.id}
          title={chartCase.id}
          description={chartCase.expectation}
          unit="learners"
          data={chartCase.data}
        />,
      );
      expect(html).toContain(`data-presentation="${chartCase.presentation}"`);
      expect(categoryPresentation(chartCase.data)).toBe(chartCase.presentation);
    }
  });
});

describe("KPI card truthful states", () => {
  const base: KpiView = {
    id: "x", label: "Failed jobs", value: "3", periodLabel: "Current snapshot",
    state: "ok", source: "admin-svc · jobs", readAt: READ_AT,
  };

  it("renders a linked KPI as one anchor with an accessible name", () => {
    const html = renderToStaticMarkup(<PrimaryKpiCard kpi={{ ...base, href: "/platform/jobs?tab=Failed" }} />);
    expect(html).toContain("<a ");
    expect(html).toContain('href="/platform/jobs?tab=Failed"');
    expect(html).toContain("aria-label");
  });

  it("renders a static KPI with no anchor and no interactive affordance", () => {
    const html = renderToStaticMarkup(<PrimaryKpiCard kpi={base} />);
    expect(html).not.toContain("<a ");
    expect(html).toContain("cursor-default");
  });

  it("never prints a numeral for a failed read — Unavailable instead of 0", () => {
    const html = renderToStaticMarkup(
      <PrimaryKpiCard kpi={{ ...base, value: null, state: "unavailable" }} />,
    );
    expect(html).toContain("Unavailable");
    expect(html).toContain("It is not zero");
    expect(html).not.toContain(">0<");
  });

  it("uses role-oriented copy for a permission refusal", () => {
    const html = renderToStaticMarkup(
      <PrimaryKpiCard kpi={{ ...base, value: null, state: "permission_limited" }} />,
    );
    expect(html).toContain("Not included in your role");
  });

  it("shows provenance (source + freshness) on every card", () => {
    const html = renderToStaticMarkup(<PrimaryKpiCard kpi={base} />);
    expect(html).toContain("admin-svc · jobs");
    expect(html).toContain("Live");
    expect(html).toContain("Read from source 09:12:44 UTC");
  });
});

describe("attention center", () => {
  const snapshot = { state: "live" as const, reporting: 5, total: 5, missing: [], readAt: READ_AT };

  it("renders items most-severe-first with word+glyph severity and one destination link each", () => {
    const items: AttentionItem[] = [
      { id: "a", severity: "critical", title: "Services down", detail: "identity-svc", consoleLabel: "System health", source: "s", href: "/platform/system-health" },
      { id: "b", severity: "medium", title: "Pilots expiring", detail: "Northgate", consoleLabel: "Pilots", source: "s", href: "/platform/pilots" },
    ];
    const html = renderToStaticMarkup(<AttentionCenter items={items} allClear={false} snapshot={snapshot} />);
    expect(html.indexOf("Services down")).toBeLessThan(html.indexOf("Pilots expiring"));
    expect(html).toContain("Critical");
    expect(html).toContain("▲");
    expect(html).toContain("Watch");
    expect(html).toContain('href="/platform/system-health"');
  });

  it("collapses to one compact all-clear statement", () => {
    const html = renderToStaticMarkup(<AttentionCenter items={[]} allClear snapshot={snapshot} />);
    expect(html).toContain("All clear — 5 sources reporting");
    expect(html).toContain("Read 09:12:44 UTC");
  });
});

describe("insight panel degraded chrome", () => {
  it("renders explicit unavailable chrome, never an empty plot", () => {
    const panel: PanelView = {
      kind: "bars", id: "p1", title: "Subscription status", unit: "accounts",
      periodLabel: "Current snapshot", state: "unavailable", format: { kind: "count" },
      source: "admin-svc · billing accounts", readAt: READ_AT,
      insight: "Billing accounts unreadable.", data: [],
    };
    const html = renderToStaticMarkup(<InsightPanel panel={panel} />);
    expect(html).toContain("unavailable, not zero");
    // No chart renders (the only svg is the freshness badge glyph).
    expect(html).not.toContain('role="img"');
  });
});
