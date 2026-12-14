import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { format, states } from "./__fixtures__/dashboard";
import { Board, BoardCard, CountTiles, StatusPill, TableHeader, Tabs } from "./Patterns";

afterEach(cleanup);

describe("StatusPill", () => {
  it("keeps words and four different symbols when colour is unavailable", () => {
    const { container } = render(
      <>
        <StatusPill tone="ok" label="Connected" />
        <StatusPill tone="warn" label="Due soon" />
        <StatusPill tone="danger" label="Overdue" />
        <StatusPill tone="neutral" label="Scheduled" />
      </>,
    );
    const symbols = Array.from(container.querySelectorAll('svg[aria-hidden="true"]'));
    expect(symbols).toHaveLength(4);
    expect(new Set(symbols.map((symbol) => symbol.innerHTML)).size).toBe(4);
    for (const label of ["Connected", "Due soon", "Overdue", "Scheduled"]) {
      expect(screen.getByText(label)).toBeTruthy();
    }
  });
});

describe("CountTiles", () => {
  it("exposes a single pressed filter and toggles it back to the unfiltered view", () => {
    const onSelect = vi.fn();
    const props = {
      label: "Review filters",
      items: [
        { id: "all", label: "All", count: { state: "ok", value: 32 } },
        { id: "soon", label: "Upcoming", count: { state: "ok", value: 12 } },
      ],
      format,
      states,
      onSelect,
      allId: "all",
    } as const;
    const view = render(<CountTiles {...props} selected="all" />);
    const group = within(screen.getByRole("group", { name: "Review filters" }));
    const upcoming = group.getByRole("button", { name: /Upcoming.*12/, pressed: false });
    upcoming.focus();
    fireEvent.click(upcoming);
    expect(onSelect).toHaveBeenCalledWith("soon");
    view.rerender(<CountTiles {...props} selected="soon" announcement="Showing 12" />);
    expect(document.activeElement).toBe(upcoming);
    expect(group.getAllByRole("button", { pressed: true })).toEqual([upcoming]);
    expect(screen.getByRole("status").textContent).toBe("Showing 12");
    fireEvent.click(upcoming);
    expect(onSelect).toHaveBeenLastCalledWith("all");
  });

  it("distinguishes a withheld count, a failed read and a measured zero", () => {
    const number = vi.fn(String);
    render(
      <CountTiles
        label="Filters"
        allId="all"
        selected="all"
        format={number}
        states={states}
        onSelect={vi.fn()}
        retry={<button type="button">Retry</button>}
        items={[
          { id: "all", label: "All", count: { state: "unavailable" } },
          {
            id: "late",
            label: "Overdue",
            count: { state: "withheld", reason: "below_source_threshold" },
          },
          { id: "later", label: "Scheduled", count: { state: "ok", value: 0 } },
        ]}
      />,
    );
    expect(number.mock.calls).toEqual([[0]]);
    const failed = screen.getByRole("button", { name: /^All/ });
    const withheld = screen.getByRole("button", { name: /^Overdue/ });
    expect(failed.querySelector("strong")?.textContent).toBe(states.unavailable);
    expect(withheld.querySelector("strong")?.textContent).toBe(states.below_source_threshold);
    expect(screen.getByRole("button", { name: /Scheduled.*0/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Retry" }).closest("[aria-pressed]")).toBeNull();
  });
});

describe("TableHeader", () => {
  it("connects the filter disclosure and preserves the host search and navigation", () => {
    const onToggle = vi.fn();
    render(
      <TableHeader
        title="Recent reviews"
        search={<input type="search" aria-label="Find" />}
        filter={{ label: "Filter", controls: "choices", expanded: false, onToggle }}
        seeAll={<a href="/reviews">See all</a>}
      />,
    );
    const button = screen.getByRole("button", { name: "Filter", expanded: false });
    expect(button.getAttribute("aria-controls")).toBe("choices");
    fireEvent.click(button);
    expect(onToggle).toHaveBeenCalledOnce();
    expect(screen.getByRole("searchbox", { name: "Find" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "See all" }).getAttribute("href")).toBe("/reviews");
  });
});

const tabs = [
  { id: "alerts", label: "Alerts", panel: "Delivery" },
  { id: "branding", label: "Branding", panel: "Appearance" },
  { id: "privacy", label: "Privacy", panel: "Reporting" },
];

describe("Tabs", () => {
  it.each(["ltr", "rtl"])("wraps focus in %s without changing the requested route", (dir) => {
    const onSelect = vi.fn();
    render(
      <div dir={dir}>
        <Tabs items={tabs} label="Settings" selected="alerts" onSelect={onSelect} />
      </div>,
    );
    const [first, middle, last] = screen.getAllByRole("tab");
    const panel = screen.getByRole("tabpanel", { name: "Alerts" });
    expect(panel.id).toBe(first.getAttribute("aria-controls"));
    expect([first.tabIndex, middle.tabIndex, last.tabIndex]).toEqual([0, -1, -1]);
    first.focus();
    fireEvent.keyDown(first, { key: dir === "rtl" ? "ArrowRight" : "ArrowLeft" });
    expect(document.activeElement).toBe(last);
    fireEvent.keyDown(last, { key: "Home" });
    expect(document.activeElement).toBe(first);
    fireEvent.keyDown(first, { key: "End" });
    expect(document.activeElement).toBe(last);
    expect(onSelect).not.toHaveBeenCalled();
    fireEvent.click(last);
    expect(onSelect).toHaveBeenCalledWith("privacy");
  });

  it("respects the host-selected deep link and keeps instance identifiers distinct", () => {
    render(
      <>
        <Tabs items={tabs} label="Settings" selected="privacy" onSelect={vi.fn()} />
        <Tabs items={tabs} label="Workspace" selected="branding" onSelect={vi.fn()} />
      </>,
    );
    const panels = screen.getAllByRole("tabpanel");
    expect(panels.map((panel) => panel.textContent)).toEqual(["Reporting", "Appearance"]);
    const ids = screen.getAllByRole("tab").map((tab) => tab.id);
    expect(new Set(ids).size).toBe(6);
  });
});

describe("Board and BoardCard", () => {
  const destinations = [
    { id: "launch", label: "Launching" },
    { id: "review", label: "In review" },
  ];
  const move = { label: "Move to", accessibleLabel: "Move Willow to", destinations };

  it("retains the supplied counts and lists only permitted destinations without dragging", () => {
    const onMove = vi.fn();
    render(
      <Board
        title="School rollout"
        empty="No schools"
        announcement="One update"
        stages={[
          {
            id: "plan",
            label: "Planning",
            count: "12",
            cards: [
              <BoardCard key="willow" title="Willow" move={{ ...move, onMove }}>
                Check the roster
              </BoardCard>,
            ],
          },
          { id: "launch", label: "Launching", count: "0", cards: [] },
        ]}
      />,
    );
    expect(screen.getByRole("region", { name: /Planning.*12/ })).toBeTruthy();
    expect(screen.getByText("No schools")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe("One update");
    const button = screen.getByRole("button", { name: move.accessibleLabel });
    fireEvent.keyDown(button, { key: "ArrowDown" });
    const [first, last] = screen.getAllByRole("menuitem");
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual([
      "Launching",
      "In review",
    ]);
    expect(document.activeElement).toBe(first);
    fireEvent.keyDown(first, { key: "ArrowUp" });
    expect(document.activeElement).toBe(last);
    fireEvent.keyDown(last, { key: "Escape" });
    expect(document.activeElement).toBe(button);
    expect(onMove).not.toHaveBeenCalled();
    fireEvent.click(button);
    fireEvent.click(screen.getByRole("menuitem", { name: "In review" }));
    expect(onMove).toHaveBeenCalledWith("review");
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("omits the action on cards with no legal destination", () => {
    render(<BoardCard title="Cedar" move={{ ...move, destinations: [], onMove: vi.fn() }} />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByRole("heading", { name: "Cedar" })).toBeTruthy();
  });
});

it("contains button styling inside the tab list and outside host-provided tab and board content", () => {
  render(
    <>
      <Tabs
        label="Panels"
        selected="one"
        onSelect={vi.fn()}
        items={[{ id: "one", label: "Tab", panel: <button type="button">In a tab</button> }]}
      />
      <BoardCard title="Card">
        <button type="button">In a board</button>
      </BoardCard>
    </>,
  );
  expect(screen.getByRole("tab").closest(".adu-controls")).not.toBeNull();
  for (const button of screen.getAllByRole("button")) {
    expect(button.closest(".adu-controls, .adu-card")).toBeNull();
  }
});
