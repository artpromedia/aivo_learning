// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import path from "node:path";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PartnersHubPage from "@/app/(marketing)/partners/page";
import PartnerEnquiryPage from "@/app/(marketing)/partners/enquiry/page";
import DiscoveryPage from "@/app/(marketing)/institutions/discovery/page";

const state = vi.hoisted(() => ({ enabled: true, locale: "en" }));

vi.mock("@/lib/one-product/area-flags", () => ({
  oneProductPublicSiteEnabled: () => state.enabled,
}));

vi.mock("next-intl/server", () => ({
  getLocale: async () => state.locale,
  getTranslations: async (ns?: string) => {
    const fn = (key: string) => `${ns ?? ""}.${key}`;
    fn.raw = (key: string) => {
      if (key === "roles") {
        return [
          { title: "Providers", body: "Provider body", href: "/partners#providers" },
          { title: "Foundations", body: "Foundation body", href: "/partners#foundations" },
          { title: "Government", body: "Government body", href: "/partners#government" },
          { title: "Referral", body: "Referral body", href: "/partners#referral" },
          { title: "Research", body: "Research body", href: "/partners#research" },
        ];
      }
      if (key === "fields") return ["Organization", "Community"];
      if (key === "step1") return { title: "Step 1", fields: ["Grade bands"] };
      if (key === "step2") return { title: "Step 2", fields: ["Timeline"] };
      return [];
    };
    return fn;
  },
}));

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
  useLocale: () => state.locale,
}));

vi.mock("@/components/gate3/Institutions", () => ({
  default: ({ path: p }: { path: string }) => <div data-old="gate3" data-gate3="">{p}</div>,
}));

vi.mock("@/components/marketing/inner/InnerPage", () => ({
  InnerPage: ({ path: p }: { path: string }) => <div data-old="inner">{p}</div>,
}));

vi.mock("@/components/marketing/gtm/GtmSubPage", () => ({
  GtmSubPage: ({ path: p }: { path: string }) => <div data-old="gtm">{p}</div>,
  GtmStructuredData: () => null,
  gtmMetadata: async (ns: string) => ({ title: ns }),
}));

vi.mock("@/components/marketing/inner-pages/MarketingSurface", () => ({
  MarketingSurface: ({ children }: { children: React.ReactNode }) => (
    <div data-marketing-surface="journey">{children}</div>
  ),
}));

beforeEach(() => {
  state.enabled = true;
  state.locale = "en";
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Prompt 5: Partners & Institutions Discovery", () => {
  it.each(["en", "es", "ar"])("/partners renders cleanly in %s with all five canonical anchors", async (locale) => {
    state.locale = locale;
    const { container } = render(await PartnersHubPage());
    expect(container.querySelector("[data-gate3], [data-marketing-surface], [data-old]")).toBeNull();
    expect(container.innerHTML).not.toMatch(/Institutions_/);
    expect(container.querySelector("[dir]")?.getAttribute("dir")).toBe(locale === "ar" ? "rtl" : "ltr");
    for (const anchor of ["providers", "foundations", "government", "referral", "research"]) {
      expect(container.querySelector(`#${anchor}`), `Missing #${anchor} in ${locale}`).toBeTruthy();
    }
  });

  it.each(["en", "es", "ar"])("/partners/enquiry renders IntakeForm cleanly in %s", async (locale) => {
    state.locale = locale;
    const { container } = render(await PartnerEnquiryPage());
    expect(container.querySelector("[data-gate3], [data-marketing-surface], [data-old]")).toBeNull();
    expect(container.innerHTML).not.toMatch(/Institutions_/);
    expect(container.querySelector("form")).toBeTruthy();
    expect(screen.getAllByRole("textbox").length).toBeGreaterThanOrEqual(2);
  });

  it.each(["en", "es", "ar"])("/institutions/discovery renders IntakeForm cleanly in %s", async (locale) => {
    state.locale = locale;
    const { container } = render(await DiscoveryPage());
    expect(container.querySelector("[data-gate3], [data-marketing-surface], [data-old]")).toBeNull();
    expect(container.innerHTML).not.toMatch(/Institutions_/);
    expect(container.querySelector("form")).toBeTruthy();
    expect(screen.getAllByRole("textbox").length).toBeGreaterThanOrEqual(2);
  });

  it("preserves flag-off renderers when oneProductPublicSiteEnabled is false", async () => {
    state.enabled = false;
    state.locale = "en";
    const { container: c1 } = render(await PartnersHubPage());
    expect(c1.querySelector('[data-old="gate3"]')).toBeTruthy();
    cleanup();
    const { container: c2 } = render(await PartnerEnquiryPage());
    expect(c2.querySelector('[data-old="gate3"]')).toBeTruthy();
    cleanup();
    state.locale = "es";
    const { container: c3 } = render(await DiscoveryPage());
    expect(c3.querySelector("[data-marketing-surface]")).toBeTruthy();
  });

  it("Partners.module.css uses only --access-* tokens with no hex or retired fonts", () => {
    const css = readFileSync(path.resolve(__dirname, "Partners.module.css"), "utf8");
    expect(css).not.toMatch(/#[0-9a-f]{3,8}/i);
    expect(css).not.toMatch(/Manrope|DM Sans|Georgia/i);
    expect(css).toContain("var(--access-focus)");
    expect(css).toContain("var(--access-ink)");
  });
});
