// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { locales, localePath } from "@/i18n/config";
import { SITE_URL } from "@/lib/seo";
import Schools, { generateMetadata as schoolsMetadata } from "@/app/(marketing)/institutions/schools-districts/page";
import SpecialEducation, { generateMetadata as specialMetadata } from "@/app/(marketing)/institutions/special-education/page";
import * as claims from "@/lib/marketing/public-site-reads";

const choice = vi.hoisted(() => ({ enabled: true, locale: "en" }));
vi.mock("@/lib/one-product/area-flags", () => ({ oneProductPublicSiteEnabled: () => choice.enabled }));
vi.mock("next-intl/server", () => ({
  getLocale: async () => choice.locale,
  getTranslations: async () => (key: string) => key,
}));
vi.mock("@/components/gate3/Institutions", () => ({
  default: ({ path }: { path: string }) => <div data-old="gate3">{path}</div>,
}));
vi.mock("@/components/marketing/inner/InnerPage", () => ({
  InnerPage: ({ path }: { path: string }) => <div data-old="inner">{path}</div>,
}));
vi.mock("@/components/marketing/gtm/GtmSubPage", () => ({
  GtmStructuredData: () => null,
  gtmMetadata: async (ns: string) => ({ title: ns }),
}));
vi.mock("@/components/marketing/gtm/DistrictRolesAside", () => ({ DistrictRolesAside: () => null }));
vi.mock("@/components/marketing/gtm/DistrictEngagementPath", () => ({ DistrictEngagementPath: () => null }));

beforeEach(() => {
  choice.enabled = true;
  choice.locale = "en";
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe.each([
  { page: Schools, metadata: schoolsMetadata, ns: "schoolsDistricts", path: "/institutions/schools-districts" },
  { page: SpecialEducation, metadata: specialMetadata, ns: "specialEducation", path: "/institutions/special-education" },
])("$path", ({ page, metadata, ns, path }) => {
  it.each(["en", "ar"])("preserves the current renderer and metadata when off in %s", async (locale) => {
    choice.enabled = false;
    choice.locale = locale;
    const { container } = render(await page());
    expect(container.querySelector(locale === "en" ? '[data-old="gate3"]' : '[data-old="inner"]')?.textContent).toBe(path);
    expect((await metadata()).title).toBe(ns);
  });

  it("renders one localized heading, image, discovery link and canonical per language when on", async () => {
    const headings = new Set<string>();
    for (const locale of locales) {
      choice.locale = locale;
      const { container, unmount } = render(await page());
      const heading = screen.getByRole("heading", { level: 1 });
      headings.add(heading.textContent!);
      expect(heading.closest("[lang]")?.getAttribute("lang")).toBe(locale);
      expect(heading.closest("[dir]")?.getAttribute("dir")).toBe(locale === "ar" ? "rtl" : "ltr");
      expect(screen.getByRole("img").getAttribute("alt")).toBeTruthy();
      expect(container.querySelector(`a[href="${localePath(locale, "/institutions/discovery")}"]`)).toBeTruthy();
      expect(container.querySelector('a[href="/institutions/pilots"], a[href="/institutions/implementation"]')).toBeNull();
      if (ns === "specialEducation") {
        expect(container.querySelector(`a[href="${localePath(locale, "/platform/tour#preview")}"]`)).toBeTruthy();
      }
      if (ns === "schoolsDistricts") {
        for (const anchor of ["pilots", "implementation", "cost"]) {
          expect(container.querySelector(`section#${anchor} h2`)?.textContent).toBeTruthy();
          expect(container.querySelector(`section#${anchor} p`)?.textContent).toBeTruthy();
        }
      }
      expect(container.querySelector("[data-old], main, header, footer")).toBeNull();
      const meta = await metadata();
      expect(meta.title).toEqual({ absolute: expect.stringContaining("Aivo Learning") });
      expect(meta.description).not.toMatch(/\bAivo\b(?! Learning)/);
      expect(meta.alternates?.canonical).toBe(`${SITE_URL}${locale === "en" ? "" : "/" + locale}${path}`);
      unmount();
    }
    expect(headings.size).toBe(locales.length);
  });
});

it("keeps an accessible pilot table and the three intake topics, cost and implementation destinations", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    vi.setSystemTime(new Date("2026-12-16"));
    const { container } = render(await Schools());
    expect(container.querySelector('a[href="#pilot-summary"]')).toBeTruthy();
    expect(container.querySelector("#pilot-summary table")).toBeTruthy();
    expect(container.querySelector("#pilot-summary")?.textContent).toContain("63.1");
    for (const topic of ["practice", "supports", "routines"]) {
      expect(container.querySelector(`#pilots a[href="/institutions/discovery?topic=${topic}#intake"]`)).toBeTruthy();
    }
    expect(container.querySelector('#cost a[href="/institutions/discovery"]')).toBeTruthy();
    expect(container.querySelector("#implementation")).toBeTruthy();
  } finally {
    vi.useRealTimers();
  }
});

it("passes only the selected question ids to the existing English intake", async () => {
  const { container } = render(await SpecialEducation());
  const questions = screen.getAllByRole("checkbox");
  expect(questions).toHaveLength(5);
  const action = container.querySelector("#questions a[href*='?questions=']")!;
  expect(action.getAttribute("aria-disabled")).toBe("true");
  expect(fireEvent.click(action)).toBe(false);
  fireEvent.click(questions[0]);
  fireEvent.click(questions[3]);
  expect(action.hasAttribute("aria-disabled")).toBe(false);
  expect(action.getAttribute("href")).toBe("/institutions/discovery?questions=access,response#intake");
  fireEvent.click(questions[0]);
  expect(action.getAttribute("href")).toBe("/institutions/discovery?questions=response#intake");
  expect(container.querySelector('a[href="/platform/tour#preview"]')).toBeTruthy();
});

it("pairs a governed statement with its disclosure and drops withheld statements", async () => {
  choice.locale = "ar";
  const read = vi.spyOn(claims, "readGovernedPublicClaim").mockImplementation((claimId) => {
    if (claimId !== "wcag-target") return { claimId, status: "unavailable", reason: "not_renderable" };
    return {
      status: "available", claimId, text: "Registry wording", disclosure: "Registry disclosure",
      verifiedAt: null, nextReviewAt: null, pastReview: true, figures: undefined,
    };
  });
  const { container } = render(await SpecialEducation());
  expect(read).toHaveBeenCalledWith("wcag-target");
  expect(read).toHaveBeenCalledWith("no-emotion-inference");
  const record = container.querySelector('[data-claim-id="wcag-target"][lang="en"][dir="ltr"]');
  expect(record?.textContent).toContain("Registry wording");
  expect(record?.textContent).toContain("Registry disclosure");
  expect(container.querySelector('[data-claim-id="no-emotion-inference"]')).toBeNull();
  expect(container.querySelector('a[href="/ar/trust/accessibility"]')).toBeTruthy();
});
