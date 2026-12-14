// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { LOCALE_NATIVE_NAMES, SUPPORTED_LOCALES } from "@aivo/i18n-contract";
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

  it("offers the catalogues in registry order with their native names", () => {
    render(<DashboardGallery />);
    const selector = screen.getByRole("combobox", { name: "Language" }) as HTMLSelectElement;
    const options = Array.from(selector.options);
    expect(options.map(({ value, lang, text }) => [value, lang, text])).toEqual(
      SUPPORTED_LOCALES.filter((code) => code in catalogs).map((code) => [
        code,
        code,
        LOCALE_NATIVE_NAMES[code],
      ]),
    );
  });

  it("names the language selector independently of the page title as the locale changes", () => {
    render(<DashboardGallery />);
    const selector = screen.getByRole("combobox", { name: "Language" });
    fireEvent.change(selector, { target: { value: "ar" } });
    expect(screen.getByRole("combobox", { name: "اللغة" })).toBe(selector);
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
        "estimated",
        "permission_limited",
        "not_configured",
        "unavailable",
      ] as const)
        expect(gallery?.textContent).toContain(strings.states[reason]);
      for (const state of ["estimated", "permission_limited", "not_configured"] as const) {
        expect(
          screen.getByText(strings.states[state], {
            selector: state === "estimated" ? ".adu-qualifier" : ".adu-unread",
          }),
        ).toBeTruthy();
      }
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

  it("keeps focus in the example when a retry or reset removes its button", () => {
    render(<DashboardGallery />);
    const { retry, reset, placement, active, states } = catalogs.en.copy;
    function activate(button: HTMLElement, title: string) {
      button.focus();
      fireEvent.click(button);
      expect(document.activeElement?.textContent).toBe(title);
    }
    const [ring, kpi] = screen.getAllByRole("button", { name: retry });
    activate(ring, placement);
    activate(kpi, active);
    activate(screen.getByRole("button", { name: reset }), states);
    activate(screen.getAllByRole("button", { name: retry }).at(-1)!, states);
  });

  it("offers the demo reset after the card loses its final move action", () => {
    render(<DashboardGallery />);
    const { move, launch, reset, rollout } = catalogs.en.copy;
    const trigger = screen.getByRole("button", { name: move + " · Birch Hill" });
    trigger.focus();
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole("menuitem", { name: launch }));
    const restore = screen.getByRole("button", { name: reset });
    expect(document.activeElement === restore).toBe(true);
    fireEvent.click(restore);
    expect(document.activeElement?.textContent).toBe(rollout);
  });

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
