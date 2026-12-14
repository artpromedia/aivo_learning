import { afterEach, it, expect, vi } from "vitest";
import { render, cleanup, screen, fireEvent } from "@testing-library/react";
import { frame, format, labels, states } from "./__fixtures__/dashboard";
import { AttentionStrip, DashboardState } from "./DashboardStates";
import { ChartFrame } from "./ChartFrame";

afterEach(cleanup);
const props = {
  ...frame,
  format,
  severityLabels: { critical: "Urgent", warning: "Warning", notice: "Notice" },
};
it("marks a withheld plan count with its actual state and includes the source date and zone", () => {
  const { container } = render(
    <AttentionStrip
      {...props}
      result={{
        state: "items",
        items: [
          {
            id: "r",
            label: "Plan reviews",
            severity: "critical",
            count: { state: "withheld", reason: "below_source_threshold" },
            renderLink: (body) => <a href="#plans">{body}</a>,
          },
        ],
      }}
    />,
  );
  const link = screen.getByRole("link");
  expect(link.textContent).toContain(states.below_source_threshold);
  expect(link.textContent).toContain("Urgent");
  expect(link.textContent).not.toMatch(/[0-9]/);
  expect(container.querySelector("time")?.dateTime).toBe(frame.asOf.at);
  expect(screen.getByText(frame.period)).toBeTruthy();
});
it("distinguishes all-clear from failed attention reads", () => {
  const { rerender } = render(
    <AttentionStrip {...props} result={{ state: "clear", message: "All clear" }} />,
  );
  expect(screen.getByRole("status").textContent).toBe("All clear");
  const retry = vi.fn();
  rerender(
    <AttentionStrip
      {...props}
      result={{
        state: "unavailable",
        message: states.unavailable,
        retry: (
          <button type="button" onClick={retry}>
            Retry
          </button>
        ),
      }}
    />,
  );
  fireEvent.click(screen.getByRole("button"));
  expect(retry).toHaveBeenCalledOnce();
  expect(screen.queryByText("All clear")).toBeNull();
});
it("removes previous rows for loading, empty and failed reads", () => {
  const { rerender, container } = render(<DashboardState state="ready">Prior rows</DashboardState>);
  expect(screen.getByText("Prior rows")).toBeTruthy();
  rerender(<DashboardState state="loading" message="Reading" />);
  expect(container.querySelector('[aria-busy="true"]')).not.toBeNull();
  expect(screen.queryByText("Prior rows")).toBeNull();
  rerender(<DashboardState state="empty" message={states.empty} />);
  expect(screen.getByRole("status").textContent).toBe(states.empty);
  rerender(
    <DashboardState
      state="unavailable"
      message={states.unavailable}
      retry={<button type="button">Retry</button>}
    />,
  );
  expect(screen.getByRole("status").textContent).toBe(states.unavailable);
  expect(container.textContent).not.toMatch(/0|Prior rows/);
});
it.each(["partial", "stale"] as const)("retains dated %s data", (state) => {
  render(
    <DashboardState {...frame} state={state} message={states[state]}>
      Verified rows
    </DashboardState>,
  );
  expect(screen.getByText(frame.asOf.label)).toBeTruthy();
  expect(screen.getByText("Verified rows")).toBeTruthy();
});
it("gives charts unique controls and stable view names with keyboard-reachable table regions", () => {
  const sample = (
    <ChartFrame
      {...frame}
      table={
        <table>
          <caption>Details</caption>
        </table>
      }
    >
      Daily chart
    </ChartFrame>
  );
  const { container } = render(
    <>
      {sample}
      {sample}
    </>,
  );
  const [first, second] = screen.getAllByRole("button", { name: labels.table });
  expect(first.getAttribute("aria-controls")).not.toBe(second.getAttribute("aria-controls"));
  fireEvent.click(first);
  expect(first.getAttribute("aria-pressed")).toBe("true");
  expect(second.getAttribute("aria-pressed")).toBe("false");
  expect(screen.getByRole("region").tabIndex).toBe(0);
  expect(container.querySelectorAll("table")).toHaveLength(2);
});

it("preserves the same dashboard and focused input across valid refresh states", () => {
  const child = <input aria-label="Filter" defaultValue="All" />;
  const { rerender } = render(<DashboardState state="ready">{child}</DashboardState>);
  const input = screen.getByRole("textbox");
  const home = input.parentElement;
  input.focus();
  for (const state of ["partial", "stale"] as const) {
    rerender(
      <DashboardState {...frame} state={state} message={states[state]}>
        {child}
      </DashboardState>,
    );
    expect(screen.getByRole("textbox")).toBe(input);
    expect(input.parentElement).toBe(home);
    expect(document.activeElement).toBe(input);
    expect(screen.getByRole("status").textContent).toBe(states[state]);
  }
  rerender(<DashboardState state="ready">{child}</DashboardState>);
  expect(screen.getByRole("textbox")).toBe(input);
  expect(screen.queryByRole("status")).toBeNull();
});
