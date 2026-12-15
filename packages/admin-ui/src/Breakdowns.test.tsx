import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type {
  DashboardValue,
  RankedRowsPanelData,
  RingPanelData,
  StackedBarPanelData,
} from "@aivo/admin-contracts/dashboard";
import { DonutChart, RankedBars, RingChart, StackedBar } from "./Breakdowns";
import { format, frame, labels, percent, states } from "./__fixtures__/dashboard";
import { valueText } from "./values";

afterEach(cleanup);

const ok = (value: number): DashboardValue => ({ state: "ok", value });
const withheld: DashboardValue = { state: "withheld", reason: "protects_other_group" };
const props = { ...frame, format, percent, title: "Capacity" };
const ring: RingPanelData = {
  kind: "ring",
  value: ok(32),
  total: ok(40),
  pct: ok(80),
  summary: "32 of 40 seats in use",
};
const ranking: RankedRowsPanelData = {
  kind: "ranked_rows",
  direction: "neutral",
  rows: [
    { id: "a", label: "West", value: ok(27), href: "/west" },
    { id: "b", label: "North", value: withheld, sharePct: ok(57) },
    { id: "c", label: "East", value: ok(12) },
  ],
};
const mix: StackedBarPanelData = {
  kind: "stacked_bar",
  basis: { kind: "complete" },
  total: ok(40),
  segments: [
    { id: "one", label: "Issued", value: ok(30), tone: "ok" },
    { id: "two", label: "Expired", value: ok(10), tone: "warn" },
  ],
};

function openTable() {
  fireEvent.click(screen.getByRole("button", { name: labels.table }));
  return within(screen.getByRole("table"));
}

describe("RingChart", () => {
  it.each<DashboardValue>([
    { state: "estimated", value: 80 },
    { state: "partial", value: 80 },
    { state: "stale", value: 80, snapshotAt: frame.asOf.at },
  ])("keeps a qualified percentage in text and table without drawing a verified meter: %j", (pct) => {
    const { container, rerender } = render(<RingChart {...props} data={{ ...ring, pct }} />);
    const reading = valueText(pct, percent, states);
    expect(screen.queryByRole("meter")).toBeNull();
    expect(screen.getByText(reading, { selector: "p" })).toBeTruthy();
    expect(openTable().getByText(reading)).toBeTruthy();
    rerender(<RingChart {...props} data={{ ...ring, pct, total: withheld }} />);
    expect(container.textContent).not.toContain(percent(80));
    expect(container.textContent).not.toContain(ring.summary);
  });

  it("keeps a named meter and its published figures together in the chart and table", () => {
    render(<RingChart {...props} data={ring} />);
    const meter = screen.getByRole("meter", { name: props.title });
    expect(meter.getAttribute("aria-valuemax")).toBe("40");
    expect(meter.getAttribute("aria-valuenow")).toBe("32");
    fireEvent.focus(meter);
    fireEvent.blur(meter);
    expect(screen.getByText(ring.summary)).toBeTruthy();
    const table = openTable();
    for (const value of [format(32), format(40), percent(80)]) {
      expect(table.getByText(value)).toBeTruthy();
    }
  });

  it.each([ok(0), withheld, { state: "unavailable" } as const])(
    "draws no meter, percentage or stale summary when the denominator is unusable: %j",
    (total) => {
      const { container } = render(<RingChart {...props} data={{ ...ring, total }} />);
      expect(screen.queryByRole("meter")).toBeNull();
      expect(container.textContent).not.toContain(ring.summary);
      expect(container.textContent).not.toContain(percent(80));
      const table = openTable();
      expect(table.getByText(valueText(total, format, states))).toBeTruthy();
      expect(container.innerHTML).not.toMatch(/NaN|Infinity/);
    },
  );

  it("discards obsolete derived values if the numerator becomes withheld", () => {
    const { container } = render(<RingChart {...props} data={{ ...ring, value: withheld }} />);
    expect(container.textContent).not.toContain(ring.summary);
    expect(container.textContent).not.toContain(percent(80));
    expect(openTable().getByText(valueText(withheld, format, states))).toBeTruthy();
  });
});

describe("RankedBars", () => {
  it("visits hidden rows in keyboard order without a bar, link or secondary percentage", () => {
    render(<RankedBars {...props} data={ranking} />);
    const rows = screen.getAllByRole("option");
    expect(rows.map((row) => row.tabIndex)).toEqual([0, -1, -1]);
    fireEvent.keyDown(rows[0], { key: "ArrowDown" });
    expect(document.activeElement).toBe(rows[1]);
    expect(rows[1].querySelector("svg, a")).toBeNull();
    expect(rows[1].textContent).not.toContain(percent(57));
    expect(screen.getByRole("status").textContent).toContain(valueText(withheld, format, states));
    fireEvent.keyDown(rows[1], { key: "End" });
    expect(document.activeElement).toBe(rows[2]);
    fireEvent.keyDown(rows[2], { key: "Escape" });
    expect(document.activeElement).toBe(rows[0]);
    const table = openTable();
    expect(table.getByText(valueText(withheld, format, states))).toBeTruthy();
    expect(table.queryByText(percent(57))).toBeNull();
  });

  it("never recovers a withheld denominator from a percentage or an inferred scale", () => {
    const data = { ...ranking, total: withheld, rows: [{ ...ranking.rows[0], sharePct: ok(43) }] };
    render(<RankedBars {...props} data={data} />);
    const row = screen.getByRole("option");
    expect(row.querySelector("svg")).toBeNull();
    expect(row.textContent).not.toContain(percent(43));
    expect(openTable().queryByText(percent(43))).toBeNull();
  });

  it("leaves a withheld share text-only while preserving the permitted count", () => {
    const data = { ...ranking, total: ok(100), rows: [{ ...ranking.rows[0], sharePct: withheld }] };
    render(<RankedBars {...props} data={data} />);
    const row = screen.getByRole("option");
    expect(row.textContent).toContain(format(27));
    expect(row.textContent).toContain(valueText(withheld, percent, states));
    expect(row.querySelector("svg")).toBeNull();
  });

  it("distinguishes withholding reasons, read failures and a known zero in the table", () => {
    const values: DashboardValue[] = [
      ok(0),
      { state: "withheld", reason: "small_group" },
      { state: "withheld", reason: "below_source_threshold" },
      withheld,
      { state: "unavailable" },
    ];
    const rows = values.map((value, i) => ({
      id: String(i),
      label: String.fromCharCode(65 + i),
      value,
    }));
    render(<RankedBars {...props} data={{ ...ranking, rows }} />);
    const table = openTable();
    const cells = table.getAllByRole("cell").map((cell) => cell.textContent);
    expect(cells).toEqual([
      format(0),
      states.small_group,
      states.below_source_threshold,
      states.protects_other_group,
      states.unavailable,
    ]);
  });

  it("keeps host links outside options and honors right-to-left navigation", () => {
    render(
      <div dir="rtl">
        <RankedBars {...props} data={ranking} renderLink={(href, label) => <a href={href}>{label}</a>} />
      </div>,
    );
    const rows = screen.getAllByRole("option");
    expect(rows[0].querySelector("a")).toBeNull();
    fireEvent.keyDown(rows[0], { key: "ArrowLeft" });
    expect(document.activeElement).toBe(rows[1]);
    expect(openTable().getByRole("link", { name: "West" }).getAttribute("href")).toBe("/west");
  });
});

describe.each([DonutChart, StackedBar])("%s", (Chart) => {
  const common = { ...props, basisLabel: "Latest 200 vouchers" };

  it("synchronizes selectable patterned marks, legend rows and the persistent readout", () => {
    const { container } = render(<Chart {...common} data={mix} />);
    const rows = screen.getAllByRole("option");
    const marks = container.querySelectorAll("[data-adu-piece]");
    expect(marks.length).toBe(2);
    expect(rows[1].querySelector("svg")).toBeTruthy();
    fireEvent.pointerUp(marks[1], { pointerType: "touch" });
    expect(screen.getByRole("status").textContent).toContain("Expired");
    fireEvent.pointerMove(rows[0], { pointerType: "mouse" });
    expect(screen.getByRole("status").textContent).toContain("Issued");
    fireEvent.pointerLeave(screen.getByRole("listbox"));
    expect(screen.getByRole("status").textContent).toContain("Expired");
    expect(openTable().getByText(format(40))).toBeTruthy();
  });

  it("uses the localized row-limit note instead of a grand total, including in the table", () => {
    const { container } = render(
      <Chart
        {...common}
        data={{
          ...mix,
          basis: { kind: "latest_rows", limit: 200 },
          total: ok(200),
        }}
      />,
    );
    expect(container.textContent).toContain(common.basisLabel);
    expect(container.querySelector(".adu-mix-total")).toBeNull();
    const table = openTable();
    expect(table.queryByText(labels.total)).toBeNull();
    expect(table.getByText(common.basisLabel)).toBeTruthy();
  });

  it("suppresses the entire geometry and aggregate if a segment is withheld", () => {
    const { container } = render(
      <Chart
        {...common}
        data={{
          ...mix,
          segments: [mix.segments[0], { ...mix.segments[1], value: withheld }],
        }}
      />,
    );
    expect(container.querySelector("[data-adu-piece]")).toBeNull();
    expect(container.textContent).not.toContain(format(40));
    const table = openTable();
    expect(table.getByText(valueText(withheld, format, states))).toBeTruthy();
    expect(table.queryByText(format(40))).toBeNull();
  });

  it("never presents a partial set of segments as a complete whole", () => {
    const { container } = render(<Chart {...common} data={{ ...mix, total: ok(85) }} />);
    expect(container.querySelector("[data-adu-piece]")).toBeNull();
    expect(openTable().getByText(format(85))).toBeTruthy();
  });

  it("draws one full slice rather than a zero-length arc", () => {
    const { container } = render(
      <Chart
        {...common}
        data={{
          ...mix,
          segments: [mix.segments[0]],
          total: ok(30),
        }}
      />,
    );
    const mark = container.querySelector("[data-adu-piece]");
    expect(["circle", "rect"]).toContain(mark?.tagName);
  });
});

it.each(["value", "total", "pct"] as const)(
  "hides the entire ring, including its table, for a withheld %s",
  (key) => {
    const { container } = render(<RingChart {...props} data={{ ...ring, [key]: withheld }} />);
    expect(screen.queryByRole("meter")).toBeNull();
    expect(container.querySelector(".adu-plot")?.textContent).toContain(states.protects_other_group);
    expect(openTable().getByText(states.protects_other_group)).toBeTruthy();
    expect(container.querySelector("table")?.textContent).not.toMatch(/32|40|80/);
    expect(container.querySelector(".adu-plot")?.textContent).not.toMatch(/32|40|80/);
  },
);

it("offers an authorized drill-down for a failed row in both views and distinguishes a warning", () => {
  const data: RankedRowsPanelData = {
    ...ranking,
    direction: "down_good",
    rows: [{ ...ranking.rows[0], tone: "danger", value: { state: "unavailable" } }],
  };
  render(<RankedBars {...props} data={data} renderLink={(href, name) => <a href={href}>{name}</a>} />);
  expect(screen.getByRole("link", { name: "West" }).getAttribute("href")).toBe("/west");
  expect(screen.getByRole("option").querySelector("a,svg")).toBeNull();
  expect(screen.getByRole("option").textContent).toContain(labels.tone.danger);
  expect(screen.getByRole("option").textContent).toContain(states.unavailable);
  const table = openTable();
  expect(table.getByRole("link", { name: "West" }).getAttribute("href")).toBe("/west");
  expect(table.getByText(labels.tone.danger)).toBeTruthy();
  expect(table.getByText(labels.direction.down_good)).toBeTruthy();
});

it.each([DonutChart, StackedBar])(
  "preserves monetary decimal slices and reports the segment tone: %s",
  (Chart) => {
    const data = {
      ...mix,
      total: ok(0.3),
      segments: mix.segments.map((s, i) => ({ ...s, value: ok(i === 0 ? 0.1 : 0.2) })),
    };
    const { container } = render(<Chart {...props} basisLabel={labels.total} data={data} />);
    expect(container.querySelectorAll("[data-adu-piece]")).toHaveLength(2);
    expect(screen.getAllByRole("option")[1].textContent).toContain(labels.tone.warn);
    expect(openTable().getByText(labels.tone.warn)).toBeTruthy();
  },
);

it.each([DonutChart, StackedBar])(
  "explains the list fallback for more than five segments: %s",
  (Chart) => {
    const data = {
      ...mix,
      total: ok(6),
      segments: Array.from({ length: 6 }, (_, i) => ({
        ...mix.segments[0],
        label: String(i),
        id: String(i),
        value: ok(1),
      })),
    };
    render(<Chart {...props} basisLabel={labels.total} data={data} />);
    expect(screen.getByText(labels.tableOnly)).toBeTruthy();
    expect(screen.getAllByRole("option")).toHaveLength(6);
    expect(openTable().getAllByRole("rowheader")).toHaveLength(7);
  },
);
