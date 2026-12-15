import type { DashboardValue, KpiSeries, TrendPanelData } from "@aivo/admin-contracts/dashboard";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { frame, labels, percent, states } from "./__fixtures__/dashboard";
import { Sparkline, TrendChart } from "./TimeSeries";

afterEach(cleanup);

const ok = (value: number): DashboardValue => ({ state: "ok", value });
const empty: DashboardValue = { state: "empty" };
const dates = ["Dec 1", "Dec 2", "Dec 3", "Dec 4", "Dec 5", "Dec 6", "Dec 7"];
const series: KpiSeries = {
  labels: dates.map((_, i) => `2026-12-0${i + 1}`),
  granularity: "day",
  points: [ok(10), ok(0), empty, ok(20), { state: "withheld", reason: "small_group" }, ok(40), ok(32)],
};
const data: TrendPanelData = {
  kind: "trend",
  granularity: series.granularity,
  variant: "area",
  labels: series.labels,
  series: [{ id: "attendance", label: "Attendance", direction: "up_good", points: series.points }],
};
const trend = { ...frame, data, dates, format: percent };
const spark = { ...frame, series, dates, format: percent };

describe("TrendChart", () => {
  it("separates area and line paths at each gap, preserves zero and keeps isolated observations", () => {
    const { container } = render(<TrendChart {...trend} />);
    expect(container.querySelectorAll(".adu-ts-line")).toHaveLength(2);
    expect(container.querySelectorAll(".adu-ts-area")).toHaveLength(2);
    expect(container.querySelectorAll(".adu-ts-marker")).toHaveLength(5);
    const slider = screen.getByRole("slider");
    expect(slider.getAttribute("aria-valuetext")).toContain("32%");
    fireEvent.keyDown(slider, { key: "Home" });
    expect(screen.getByRole("status").textContent).toContain("10%");
    for (const text of ["0%", states.empty, "20%", states.small_group]) {
      fireEvent.keyDown(slider, { key: "ArrowRight" });
      expect(screen.getByRole("status").textContent).toContain(text);
      expect(slider.getAttribute("aria-valuetext")).toContain(text);
    }
    expect(container.querySelector(".adu-ts-marker[data-selected=true]")).toBeNull();
    fireEvent.keyDown(slider, { key: "Escape" });
    expect(slider.getAttribute("aria-valuenow")).toBe("7");
  });

  it("shares the same readings and named states in the graph and accessible table", () => {
    render(<TrendChart {...trend} />);
    fireEvent.click(screen.getByRole("button", { name: labels.table }));
    const table = within(screen.getByRole("table", { name: frame.title }));
    expect(table.getAllByRole("rowheader").map((cell) => cell.textContent)).toEqual(dates);
    expect(table.getAllByRole("cell").map((cell) => cell.textContent)).toEqual([
      "10%",
      "0%",
      states.empty,
      "20%",
      states.small_group,
      "40%",
      "32%",
    ]);
  });

  it("keeps the timeline chronological in RTL and navigates both series without extra plot stops", () => {
    const second = {
      ...data.series[0],
      label: "Mastery",
      id: "mastery",
      points: dates.map(() => ok(31)),
    };
    const { container } = render(
      <div dir="rtl">
        <TrendChart {...trend} data={{ ...data, variant: "line", series: [...data.series, second] }} />
      </div>,
    );
    expect(container.querySelector(".adu-ts-area")).toBeNull();
    expect(container.querySelector(".adu-ts-line[stroke-dasharray]")).toBeTruthy();
    expect(container.querySelector(".adu-ts-marker rect")).toBeTruthy();
    const slider = screen.getByRole("slider");
    expect(slider.dir).toBe("ltr");
    fireEvent.keyDown(slider, { key: "ArrowLeft" });
    expect(slider.getAttribute("aria-valuetext")).toContain("Dec 6");
    fireEvent.keyDown(slider, { key: "ArrowDown" });
    fireEvent.keyDown(slider, { key: "ArrowDown" });
    expect(container.querySelector(".adu-ts-readout [data-emphasis=true]")?.textContent).toContain(
      "Mastery",
    );
    fireEvent.keyDown(slider, { key: "End" });
    expect(slider.getAttribute("aria-valuetext")).toContain("31%");
  });

  it("pins a tapped column after pointer leave and restores it after mouse preview", () => {
    render(<TrendChart {...trend} />);
    const slider = screen.getByRole("slider");
    slider.getBoundingClientRect = () => new DOMRect(10, 0, 300, 170);
    fireEvent(slider, new MouseEvent("pointerdown", { bubbles: true, clientX: 160 }));
    expect(slider.getAttribute("aria-valuenow")).toBe("4");
    fireEvent(slider, new MouseEvent("pointermove", { bubbles: true, clientX: 62 }));
    expect(slider.getAttribute("aria-valuenow")).toBe("2");
    fireEvent.pointerLeave(slider);
    expect(slider.getAttribute("aria-valuenow")).toBe("4");
  });

  it("selects the latest reading by default but still visits the final failed or withheld day", () => {
    const points: DashboardValue[] = [
      ok(44),
      empty,
      { state: "unavailable" },
      { state: "permission_limited" },
      { state: "not_configured" },
      { state: "withheld", reason: "below_source_threshold" },
      { state: "withheld", reason: "protects_other_group" },
    ];
    render(<TrendChart {...trend} data={{ ...data, series: [{ ...data.series[0], points }] }} />);
    const slider = screen.getByRole("slider");
    expect(slider.getAttribute("aria-valuenow")).toBe("1");
    for (const text of [
      states.empty,
      states.unavailable,
      states.permission_limited,
      states.not_configured,
      states.below_source_threshold,
      states.protects_other_group,
    ]) {
      fireEvent.keyDown(slider, { key: "ArrowRight" });
      expect(slider.getAttribute("aria-valuetext")).toContain(text);
    }
  });

  it("keeps an unreported series out of numeric geometry and the scale", () => {
    const points: DashboardValue[] = dates.map(() => ({
      state: "withheld",
      reason: "protects_other_group",
    }));
    const { container } = render(
      <TrendChart {...trend} data={{ ...data, series: [{ ...data.series[0], points }] }} />,
    );
    expect(container.querySelector(".adu-ts-traces")).toBeNull();
    expect(container.querySelector(".adu-ts-scale")).toBeNull();
    expect(screen.getByRole("status").textContent).toContain(states.protects_other_group);
    expect(container.textContent).not.toMatch(/NaN|Infinity|0%/);
  });

  it("rejects misaligned labels rather than assigning a number to the wrong date", () => {
    render(<TrendChart {...trend} dates={dates.slice(1)} />);
    expect(screen.queryByRole("slider")).toBeNull();
    expect(screen.getByRole("status").textContent).toContain(states.unavailable);
  });
});

describe("Sparkline", () => {
  it("maps hover and tap to the inset trace while keeping the full button target", () => {
    render(<Sparkline {...spark} />);
    const button = screen.getByRole("button");
    const trace = button.querySelector<SVGSVGElement>(".adu-ts-traces")!;
    button.getBoundingClientRect = () => new DOMRect(10, 0, 58, 46);
    trace.getBoundingClientRect = () => new DOMRect(18, 8, 42, 30);

    const inspect = (type: string, clientX: number) =>
      fireEvent(button, new MouseEvent(type, { bubbles: true, clientX }));
    inspect("pointermove", 18);
    expect(screen.getByRole("status").textContent).toContain("Dec 1");
    inspect("pointerdown", 60);
    fireEvent.pointerLeave(button);
    expect(screen.getByRole("status").textContent).toContain("Dec 7");
    inspect("pointermove", 32);
    expect(screen.getByRole("status").textContent).toContain(states.empty);
    inspect("pointermove", 10);
    expect(screen.getByRole("status").textContent).toContain("Dec 1");
    inspect("pointermove", 67);
    expect(screen.getByRole("status").textContent).toContain("Dec 7");
  });

  it("has one disclosure, a keyboard readout and the original observations including gaps", () => {
    const { container } = render(<Sparkline {...spark} />);
    const button = screen.getByRole("button");
    expect(container.querySelectorAll(".adu-ts-line")).toHaveLength(2);
    expect(container.querySelector(".adu-ts-marker[data-selected=true]")).toBeTruthy();
    fireEvent.focus(button);
    expect(screen.getByRole("status").textContent).toContain("32%");
    fireEvent.keyDown(button, { key: "ArrowLeft" });
    expect(screen.getByRole("status").textContent).toContain("40%");
    fireEvent.click(button);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(
      document
        .getElementById(button.getAttribute("aria-controls")!)
        ?.contains(screen.getByRole("table")),
    ).toBe(true);
    expect(screen.getAllByRole("cell").map((cell) => cell.textContent)).toEqual([
      "10%",
      "0%",
      states.empty,
      "20%",
      states.small_group,
      "40%",
      "32%",
    ]);
    fireEvent.keyDown(button, { key: "Escape" });
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("does not invent a history when no observations are readable", () => {
    const { container } = render(
      <Sparkline {...spark} series={{ ...series, points: dates.map(() => empty) }} />,
    );
    expect(container.childElementCount).toBe(0);
  });
});

it("distinguishes a fourth series in the graph and legend and names the preferred direction", () => {
  const series = Array.from({ length: 4 }, (_, i) => ({
    ...data.series[0],
    id: String(i),
    label: "Series " + i,
  }));
  const { container } = render(<TrendChart {...trend} data={{ ...data, series }} />);
  const tracks = container.querySelectorAll(".adu-ts-traces > g");
  expect(tracks).toHaveLength(4);
  const strokes = Array.from(tracks, (t) =>
    t.querySelector(".adu-ts-line")?.getAttribute("stroke-dasharray"),
  );
  expect(new Set(strokes).size).toBe(4);
  expect(container.querySelector(".adu-ts-readout")?.textContent).toContain(labels.direction.up_good);
  fireEvent.click(screen.getByRole("button", { name: labels.table }));
  expect(screen.getByRole("table").textContent).toContain(labels.direction.up_good);
});

it("keeps a sparse trend's real readings in a table without implying failure or interpolating gaps", () => {
  const sparse = {
    ...data,
    labels: ["2026-12-01", "2026-12-04"],
    series: [{ ...data.series[0], points: [ok(8), ok(5)] }],
  };
  render(<TrendChart {...trend} data={sparse} dates={["Dec 1", "Dec 4"]} />);
  expect(screen.queryByText(states.unavailable)).toBeNull();
  expect(screen.getByRole("status").textContent).toBe(labels.tableOnly);
  expect(screen.queryByRole("slider")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: labels.table }));
  expect(screen.getAllByRole("cell").map((c) => c.textContent)).toEqual(["8%", "5%"]);
});

it("keeps the sparkline readout in flow before focus without announcing it", () => {
  const { container } = render(<Sparkline {...spark} />);
  const readout = container.querySelector("output")!;
  expect(readout.hidden).toBe(false);
  expect(readout.getAttribute("aria-hidden")).toBe("true");
  fireEvent.focus(screen.getByRole("button"));
  expect(screen.getByRole("status")).toBe(readout);
  expect(readout.getAttribute("aria-hidden")).toBe("false");
});
