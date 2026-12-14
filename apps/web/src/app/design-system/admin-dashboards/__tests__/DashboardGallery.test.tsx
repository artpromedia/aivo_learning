// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import DashboardComponentsPage, { metadata } from "../page";
import DashboardGallery from "../DashboardGallery";
import { catalogs } from "../catalog";

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

describe("Internal admin dashboard component gallery", () => {
  it("uses the existing production gate and excludes indexing", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AIVO_SHOW_DESIGN_SYSTEM", undefined);
    expect(() => DashboardComponentsPage()).toThrow("NEXT_NOT_FOUND");
    expect(metadata.robots.index).toBe(false);
    vi.stubEnv("AIVO_SHOW_DESIGN_SYSTEM", "1");
    expect(DashboardComponentsPage().type).toBe(DashboardGallery);
  });

  it.each(Object.entries(catalogs))(
    "renders %s with localised controls, charts and named states",
    (locale, strings) => {
      const { container } = render(<DashboardGallery />);
      fireEvent.change(screen.getByRole("combobox"), { target: { value: locale } });
      const gallery = container.querySelector(".adu-gallery");
      expect(gallery?.getAttribute("lang")).toBe(locale);
      expect(gallery?.getAttribute("dir")).toBe(locale === "ar" ? "rtl" : "ltr");
      expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(strings.copy.heading);
      expect(screen.getAllByRole("article").length).toBeGreaterThanOrEqual(8);
      for (const reason of [
        "small_group",
        "protects_other_group",
        "below_source_threshold",
        "unavailable",
      ] as const)
        expect(gallery?.textContent).toContain(strings.states[reason]);
      const toggles = container.querySelectorAll<HTMLButtonElement>(".adu-switch > button:last-child");
      expect(toggles).toHaveLength(6);
      for (const toggle of toggles) {
        expect(toggle.textContent).toBe(strings.labels.table);
        fireEvent.click(toggle);
      }
      expect(screen.getAllByRole("table")).toHaveLength(6);
      expect(gallery?.textContent).not.toMatch(/undefined|NaN|Infinity/);
      expect(container.querySelector("a button,button a,[role=option] button")).toBeNull();
    },
  );

  it("keeps the demo local when a state is retried", () => {
    render(<DashboardGallery />);
    expect(screen.getAllByRole("meter")).toHaveLength(1);
    fireEvent.click(screen.getAllByRole("button", { name: catalogs.en.copy.retry })[0]);
    expect(screen.getAllByRole("meter")).toHaveLength(2);
    fireEvent.click(screen.getAllByRole("button", { name: catalogs.en.copy.retry })[0]);
    expect(screen.queryByText(catalogs.en.states.unavailable, { selector: ".adu-unread" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: catalogs.en.copy.reset }));
    expect(screen.getByText(catalogs.en.states.unavailable, { selector: ".adu-unread" })).toBeTruthy();
  });
});
