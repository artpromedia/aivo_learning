import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { categoryPresentation } from "@aivo/admin-contracts";
import { CATEGORY_CASES, TREND_CASES } from "@aivo/admin-contracts/chart-cases";
import { AdminBarsChart, AdminDonutChart, AdminTrendChart } from "./AdminCharts";

const formatDe = (value: number) => new Intl.NumberFormat("de-DE").format(value);

function render(node: ReactNode) {
  return renderToStaticMarkup(node);
}

describe("admin chart rendering", () => {
  it("keeps missing, zero, singleton, and sparse observations truthful", () => {
    const cases: Array<Array<number | null>> = [
      [null, null, null],
      [0, 0, 0],
      [4],
      Array.from({ length: 32 }, (_, index) => index === 1 ? 9 : null),
    ];
    for (const values of cases) {
      const html = render(
        <AdminTrendChart
          id="trend"
          title="Trend"
          description="Observed values"
          unit="students"
          labels={values.map((_, index) => `Day ${index}`)}
          series={[{ label: "Learners", values }]}
          tableLabel="View as table"
          tableEmptyLabel="No observation"
          formatNumber={formatDe}
        />,
      );
      expect(html).not.toMatch(/NaN|undefined/);
      if (values.every((value) => value === null)) expect(html).toContain("No observation");
      if (values.some((value) => value === 0)) expect(html).toContain(">0<");
    }
  });

  it("rejects mismatched trend labels and values", () => {
    const html = render(
      <AdminTrendChart
        id="incomplete"
        title="Trend"
        description="Unavailable"
        unit="students"
        labels={["Monday", "Tuesday"]}
        series={[{ label: "Learners", values: [3] }]}
        tableLabel="View as table"
        tableEmptyLabel="—"
      />,
    );
    expect(html).toContain("Chart data is incomplete — values unavailable, not zero.");
    expect(html).not.toContain("<svg");
  });

  it("uses compact large-number ticks while retaining exact table values", () => {
    const html = render(
      <AdminTrendChart
        id="large-trend"
        title="Trend"
        description="Large values"
        unit="learners"
        labels={["Monday", "Tuesday"]}
        series={[{ label: "Learners", values: [0, 1_234_567] }]}
        tableLabel="View as table"
        tableEmptyLabel="—"
      />,
    );
    expect(html).toContain(">2M<");
    expect(html).toContain(">1,234,567<");
  });

  it("wraps long labels and many categories while keeping localized exact values", () => {
    const html = render(
      <AdminBarsChart
        id="bars"
        title="Counts"
        description="Eight categories"
        unit="learners"
        data={Array.from({ length: 8 }, (_, index) => ({
          label: index === 0 ? "A very long category label" : `Category ${index}`,
          value: index === 0 ? 1_234_567 : 0,
        }))}
        tableLabel="View as table"
        formatNumber={formatDe}
      />,
    );
    expect(html.match(/1\.234\.567/g)).toHaveLength(2);
    expect(html).toContain("A very long category label");
    expect(html).not.toMatch(/NaN|undefined/);
  });

  it("keeps donut legend values and shares visible with the same number formatting", () => {
    const html = render(
      <AdminDonutChart
        id="donut"
        title="Learners"
        description="By group"
        slices={[{ label: "Long learner group label", value: 1_234_567 }, { label: "Other", value: 0 }]}
        centerLabel="Total"
        tableLabel="View as table"
        shareLabel="Share"
        formatNumber={formatDe}
        formatPercent={(value) => new Intl.NumberFormat("de-DE", { style: "percent" }).format(value)}
      />,
    );
    expect(html.match(/1\.234\.567/g)).toHaveLength(3);
    expect(html).toContain("Long learner group label");
    expect(html.replace(/\u00a0/g, " ").match(/100 %/g)).toHaveLength(2);
    expect(html).not.toMatch(/NaN|undefined/);
  });

  it("renders every mandatory chart-case marker and the catalogued category presentation", () => {
    for (const chartCase of TREND_CASES) {
      const html = render(
        <AdminTrendChart
          id={chartCase.id}
          title={chartCase.id}
          description={chartCase.expectation}
          unit="learners"
          labels={chartCase.labels}
          series={chartCase.series}
          tableLabel="View as table"
          tableEmptyLabel="No observation"
        />,
      );
      chartCase.mustMark.forEach((indices, seriesIndex) => {
        for (const index of indices) expect(html).toContain(`data-marker-id="${seriesIndex}:${index}"`);
      });
    }

    for (const chartCase of CATEGORY_CASES) {
      const html = render(
        <AdminBarsChart
          id={chartCase.id}
          title={chartCase.id}
          description={chartCase.expectation}
          unit="learners"
          data={chartCase.data}
          tableLabel="View as table"
        />,
      );
      expect(html).toContain(`data-presentation="${chartCase.presentation}"`);
      expect(categoryPresentation(chartCase.data)).toBe(chartCase.presentation);
    }
  });
});
