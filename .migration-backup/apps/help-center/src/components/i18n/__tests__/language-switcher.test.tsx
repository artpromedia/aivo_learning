/**
 * The switcher wrapper's labels come from the catalogs — no hard-coded English chrome.
 * Rendered with react-dom/server (closed state) inside a real NextIntlClientProvider fed
 * the actual message files, once for English and once for Arabic.
 */
import { describe, expect, it, vi } from "vitest";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { LOCALE_NATIVE_NAMES } from "@aivo/i18n-contract";
import enMessages from "../../../../messages/en.json";
import arMessages from "../../../../messages/ar.json";
import { LanguageSwitcher } from "../LanguageSwitcher";
import { MobileNav } from "../../MobileNav";
import { Breadcrumbs } from "../../Breadcrumbs";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/",
}));

function render(locale: string, messages: Record<string, unknown>, node: React.ReactNode) {
  return renderToStaticMarkup(
    <NextIntlClientProvider locale={locale} messages={messages as never} timeZone="UTC">
      {node}
    </NextIntlClientProvider>,
  );
}

describe("LanguageSwitcher wrapper", () => {
  it("names the current language on the trigger from the en catalog (endonym, no raw tag)", () => {
    const html = render("en", enMessages, <LanguageSwitcher />);
    const expected = enMessages.language.switcher.triggerLabel.replace(
      "{locale}",
      LOCALE_NATIVE_NAMES.en,
    );
    expect(html).toContain(`aria-label="${expected}"`);
    // Visible label is the native name, not an uppercased tag.
    expect(html).toContain(`>${LOCALE_NATIVE_NAMES.en}<`);
    expect(html).not.toContain("uppercase");
    expect(html).not.toContain(">EN<");
  });

  it("renders Arabic labels when the ar catalog is active — nothing hard-coded", () => {
    const html = render("ar", arMessages, <LanguageSwitcher />);
    const expected = arMessages.language.switcher.triggerLabel.replace(
      "{locale}",
      LOCALE_NATIVE_NAMES.ar,
    );
    expect(html).toContain(`aria-label="${expected}"`);
    expect(html).toContain(LOCALE_NATIVE_NAMES.ar);
  });

  it("the old hard-coded English aria labels are gone from the rendered markup", () => {
    for (const [locale, messages] of [["en", enMessages], ["ar", arMessages]] as const) {
      const html = render(locale, messages as never, <LanguageSwitcher />);
      expect(html).not.toContain('aria-label="Change language"');
      expect(html).not.toContain('aria-label="Languages"');
    }
  });

  it("the old strings are gone from the component sources too", () => {
    const src = readFileSync(join(__dirname, "../LanguageSwitcher.tsx"), "utf8");
    expect(src).not.toContain('"Change language"');
    expect(src).not.toContain('"Languages"');
    expect(src).not.toContain("uppercase");
    const nav = readFileSync(join(__dirname, "../../MobileNav.tsx"), "utf8");
    expect(nav).not.toContain('aria-label="Open menu"');
    expect(nav).not.toContain('aria-label="Close menu"');
    expect(nav).not.toContain('aria-label="Menu"');
    expect(nav).not.toContain('aria-label="Help"');
    const crumbs = readFileSync(join(__dirname, "../../Breadcrumbs.tsx"), "utf8");
    expect(crumbs).not.toContain('label = "Breadcrumb"');
  });
});

describe("MobileNav chrome labels", () => {
  const props = { items: [], signInLabel: "s", signInHref: "/x", contactLabel: "c" };

  it("uses the en catalog for the open-menu control", () => {
    const html = render("en", enMessages, <MobileNav {...props} />);
    expect(html).toContain(`aria-label="${enMessages.help.nav.openMenu}"`);
  });

  it("uses the ar catalog for the open-menu control", () => {
    const html = render("ar", arMessages, <MobileNav {...props} />);
    expect(html).toContain(`aria-label="${arMessages.help.nav.openMenu}"`);
  });
});

describe("Breadcrumbs default label", () => {
  it("comes from the catalog in en and ar", () => {
    const en = render("en", enMessages, <Breadcrumbs items={[{ name: "A" }]} />);
    expect(en).toContain(`aria-label="${enMessages.help.common.breadcrumb}"`);
    const ar = render("ar", arMessages, <Breadcrumbs items={[{ name: "A" }]} />);
    expect(ar).toContain(`aria-label="${arMessages.help.common.breadcrumb}"`);
  });
});
