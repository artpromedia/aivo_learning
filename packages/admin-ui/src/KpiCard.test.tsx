import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { DashboardValue, SharedKpiFields, KpiDirection } from "@aivo/admin-contracts/dashboard";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { KpiCard, KpiRow, type KpiCardProps } from "./KpiCard";
import { frame, format, states } from "./__fixtures__/dashboard";

afterEach(cleanup);
const real = {
  kind: "real",
  deltaAbsolute: 7,
  deltaPct: 35,
  previousValue: 20,
  periodLabel: "Previous week (UTC)",
  windowStart: "2026-11-27T00:00:00Z",
  windowEnd: "2026-12-04T00:00:00Z",
} as const;
const metric: SharedKpiFields = {
  figure: { state: "ok", value: 27 },
  direction: "down_good",
  comparison: real,
  series: {
    granularity: "day",
    labels: ["2026-12-09", "2026-12-10"],
    points: [
      { state: "ok", value: 8 },
      { state: "ok", value: 11 },
    ],
  },
};
const change = {
  up: "Up",
  down: "Down",
  flat: "No change",
  favorable: "Favorable",
  adverse: "Adverse",
  neutral: "Neutral",
  // Older callers used this for every reason, even when a window was withheld.
  noHistory: "No earlier period",
  omitted: {
    no_historical_snapshot: "No saved history",
    earlier_window_not_read: "Earlier period not read",
    missing_earlier_window: "No earlier period",
    partial_earlier_window: "Earlier period incomplete",
    definition_changed: "Definition changed",
    stale_current_value: "Current reading is out of date",
    window_withheld: "Comparison withheld",
    countdown_metric: "Countdown",
    source_unreadable: "Cannot read source",
  },
};
const props: KpiCardProps = {
  ...frame,
  metric,
  change,
  dates: ["Dec 9", "Dec 10"],
  icon: <i />,
  format,
  changeUnit: "absolute",
  formatChange: (n, unit) => (unit === "percent" ? n + "%" : String(n)),
};

it.each<[KpiDirection, number, string, string]>([
  ["down_good", 7, "Adverse", "+7"],
  ["up_good", 7, "Favorable", "+7"],
  ["up_good", -7, "Adverse", "−7"],
  ["down_good", -7, "Favorable", "−7"],
  ["neutral", 7, "Neutral", "+7"],
  ["up_good", 0, "Neutral", "0"],
])(
  "prints the server delta for %s %d without deriving it from the series",
  (direction, delta, meaning, signed) => {
    render(
      <KpiCard
        {...props}
        metric={{
          ...metric,
          direction,
          comparison: { ...real, previousValue: 27 - delta, deltaAbsolute: delta },
        }}
      />,
    );
    const card = screen.getByRole("article", { name: frame.title });
    expect(card.textContent).toContain(meaning);
    expect(card.textContent).toContain(real.periodLabel);
    expect(screen.getByText(signed, { selector: "bdi" }).dir).toBe("ltr");
    expect(card.querySelector(".adu-spark")).not.toBeNull();
    expect(card.querySelector("time")?.textContent).toBe(frame.asOf.label);
  },
);

it("uses the signed relative change if present and the absolute change for a zero baseline", () => {
  const { rerender } = render(<KpiCard {...props} changeUnit="percent" />);
  expect(screen.getByText("+35%")).toBeTruthy();
  rerender(
    <KpiCard
      {...props}
      changeUnit="percent"
      metric={{
        ...metric,
        comparison: { ...real, previousValue: 0, deltaAbsolute: 27, deltaPct: null },
      }}
    />,
  );
  expect(screen.getByText("+27")).toBeTruthy();
});
it.each(Object.keys(change.omitted) as (keyof typeof change.omitted)[])(
  "omits the sparkline, point table and change on %s",
  (reason) => {
    const { container } = render(
      <KpiCard {...props} metric={{ ...metric, comparison: { kind: "none", reason } }} />,
    );
    expect(screen.getByText(change.omitted[reason])).toBeTruthy();
    for (const message of Object.values(change.omitted)) {
      if (message !== change.omitted[reason]) expect(screen.queryByText(message)).toBeNull();
    }
    expect(container.querySelector(".adu-spark, .adu-change, table")).toBeNull();
  },
);
it.each<[DashboardValue, string]>([
  [{ state: "withheld", reason: "small_group" }, states.small_group],
  [{ state: "withheld", reason: "protects_other_group" }, states.protects_other_group],
  [{ state: "withheld", reason: "below_source_threshold" }, states.below_source_threshold],
  [{ state: "empty" }, states.empty],
  [{ state: "unavailable" }, states.unavailable],
  [{ state: "not_configured" }, states.not_configured],
  [{ state: "permission_limited" }, states.permission_limited],
  [{ state: "ok", value: NaN }, states.unavailable],
])("protects the unreadable figure %j even if the caller passes an old comparison", (figure, label) => {
  const { container } = render(<KpiCard {...props} metric={{ ...metric, figure }} />);
  expect(screen.getByText(label)).toBeTruthy();
  expect(container.querySelector("strong, .adu-spark, .adu-change")).toBeNull();
  expect(container.textContent).not.toMatch(/NaN|Infinity|27|Previous week/);
});
it("retains a stale snapshot's date and distinguishes a verified zero", () => {
  const { container, rerender } = render(
    <KpiRow>
      <KpiCard
        {...props}
        metric={{
          ...metric,
          figure: { state: "stale", value: 2, snapshotAt: "2026-12-08T06:00:00Z" },
          asOf: { at: "2026-12-08T06:00:00Z", label: "Dec 8, 2026 06:00 UTC" },
        }}
      />
    </KpiRow>,
  );
  expect(screen.getByText(states.stale)).toBeTruthy();
  expect(container.querySelector("time")?.dateTime).toBe("2026-12-08T06:00:00Z");
  expect(container.querySelector(".adu-spark")).toBeNull();
  rerender(
    <KpiCard
      {...props}
      metric={{
        ...metric,
        figure: { state: "ok", value: 0 },
        comparison: { kind: "none", reason: "countdown_metric" },
      }}
    />,
  );
  expect(screen.getByText("0")).toBeTruthy();
});
it("keeps retry and disclosure outside the heading link", () => {
  const retry = vi.fn();
  const { container } = render(
    <KpiCard
      {...props}
      metric={{ ...metric, figure: { state: "unavailable" } }}
      methodology={{ label: "Method", content: "Source definition" }}
      retry={
        <button type="button" onClick={retry}>
          Retry
        </button>
      }
      renderLink={(name) => <a href="#detail">{name}</a>}
    />,
  );
  expect(container.querySelector("a button, a details, a a")).toBeNull();
  const disclosure = screen.getByRole("button", { name: "Method" });
  fireEvent.click(disclosure);
  expect(disclosure.getAttribute("aria-expanded")).toBe("true");
  fireEvent.keyDown(disclosure, { key: "Escape" });
  expect(disclosure.getAttribute("aria-expanded")).toBe("false");
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  expect(retry).toHaveBeenCalledOnce();
});

it.each([undefined, frame.asOf])("omits a mismatched or missing stale timestamp (%j)", (asOf) => {
  const { container } = render(
    <KpiCard
      {...props}
      metric={{
        ...metric,
        asOf,
        figure: { state: "stale", snapshotAt: "2026-12-07T00:00:00Z", value: 4 },
      }}
    />,
  );
  expect(screen.getByText(states.stale)).toBeTruthy();
  expect(container.querySelector("time")).toBeNull();
  expect(screen.getByText(frame.source)).toBeTruthy();
  expect(screen.getByText(frame.period)).toBeTruthy();
});

it.each(["partial", "estimated", "stale"] as const)(
  "never invents a reason for a suppressed %s change",
  (state) => {
    const { container } = render(
      <KpiCard
        {...props}
        metric={{ ...metric, figure: { state, snapshotAt: frame.asOf.at, value: 27 } }}
      />,
    );
    expect(screen.getByText(states[state])).toBeTruthy();
    expect(container.querySelector(".adu-no-history, .adu-change, .adu-spark")).toBeNull();
  },
);

it.each([undefined, "unrecognised"])("assigns no judgement to an unknown direction %s", (direction) => {
  render(<KpiCard {...props} metric={{ ...metric, direction: direction as KpiDirection }} />);
  expect(screen.getByText("+7")).toBeTruthy();
  expect(screen.queryByText(change.favorable)).toBeNull();
  expect(screen.queryByText(change.adverse)).toBeNull();
});

it("uses two columns inside the 16px gutters of a 390px shell", () => {
  const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "KpiCard.css"), "utf8");
  const available = 390 - 2 * 16;
  const rules = [
    ...css.matchAll(
      /@container adu-row \(max-width:\s*(\d+)px\)\s*\{\s*\.adu-kpis\s*\{\s*grid-template-columns:\s*([^;]+)/g,
    ),
  ];
  const matching = rules.filter(([, limit]) => Number(limit) >= available);
  expect(matching.at(-1)?.[2]).toBe("repeat(2, minmax(0, 1fr))");
});
