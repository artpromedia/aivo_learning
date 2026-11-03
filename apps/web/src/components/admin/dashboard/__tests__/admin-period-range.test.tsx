// @vitest-environment jsdom

import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AdminPeriodRange } from "../AdminPeriodRange";

afterEach(cleanup);

describe("AdminPeriodRange", () => {
  it("keeps range labels on one line and scrolls a focused chip into view", () => {
    const scrollIntoView = vi.fn();
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
      configurable: true,
      value: scrollIntoView,
    });
    const { getByRole } = render(
      <AdminPeriodRange
        label="Reporting period"
        options={[
          { href: "/admin?period=7d", label: "7 days", current: false },
          { href: "/admin?period=90d", label: "90 days", current: true },
          { href: "/admin?period=year", label: "School year", current: false },
        ]}
      />,
    );
    const range = getByRole("navigation", { name: "Reporting period" });
    const focusedOption = getByRole("link", { name: "School year" });

    expect(range.className).toContain("overflow-x-auto");
    expect(range.className).toContain("whitespace-nowrap");
    expect(focusedOption.className).toContain("shrink-0");
    expect(focusedOption.className).toContain("whitespace-nowrap");
    focusedOption.focus();
    expect(scrollIntoView).toHaveBeenCalledWith({ block: "nearest", inline: "nearest" });
  });
});
