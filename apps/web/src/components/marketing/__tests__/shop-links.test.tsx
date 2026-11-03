import { describe, expect, it, vi } from "vitest";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next-intl/server", () => ({
  getTranslations: async (namespace: string) => (key: string) => {
    if (key === "items.shop") return "Shop";
    if (namespace === "marketing.home.shop" && key === "imageAlt") return "Aivo Pad in three colorways";
    return key;
  },
}));
vi.mock("next-intl", () => ({
  useTranslations: (namespace: string) => (key: string) =>
    namespace === "brand" && key === "logoAlt" ? "Aivo Learning" : key,
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children: React.ReactNode }) => <a href={href} {...props}>{children}</a>,
}));
vi.mock("next/image", () => ({
  default: (props: React.ImgHTMLAttributes<HTMLImageElement> & { priority?: boolean }) => {
    const { priority, alt, ...imageProps } = props;
    void priority;
    return <img alt={alt ?? ""} {...imageProps} />;
  },
}));
vi.mock("@/components/shell/Topbar", () => ({ SkipLink: () => null }));
vi.mock("../nav/MegaMenu", () => ({ MegaMenu: () => null }));
vi.mock("../nav/MobileNavDrawer", () => ({ MobileNavDrawer: () => null }));
vi.mock("../nav/HeaderCtas", () => ({ HeaderCtas: () => null }));
vi.mock("@/components/i18n/LanguageSwitcher", () => ({ LanguageSwitcher: () => null }));
vi.mock("@/lib/app-stores", () => ({ resolveAppStoreLinks: () => [] }));
vi.mock("../ConsentBanner", () => ({ ReopenConsentButton: () => null }));
vi.mock("@/lib/marketing-links", () => ({ appHostUrl: (path: string) => path }));
vi.mock("../app-download/MarketingFooterAppLinks", () => ({ MarketingFooterAppLinks: () => null }));
vi.mock("../app-download/labels", () => ({ appDownloadLabels: () => ({}) }));

import { SiteFooter } from "../SiteFooter";
import { SiteHeader } from "../nav/SiteHeader";
import { ShopBandSection } from "../home/ShopBandSection";
import { SHOP_URL } from "../nav/nav-model";

describe("marketing shop links", () => {
  it("keeps Shop out of the acquisition header", async () => {
    const html = renderToStaticMarkup(await SiteHeader({}));
    expect(html).not.toContain('<a href="https://shop.aivolearning.com/"');
    expect(html).not.toContain(">Shop</a>");
  });

  it("renders a regular Shop link in the server-rendered footer", async () => {
    const html = renderToStaticMarkup(await SiteFooter());
    expect(html).toContain('<a href="https://shop.aivolearning.com/"');
    expect(html).toContain(">Shop</a>");
  });

  it("renders the homepage Shop link, Aivo Pad link, and localized product image", async () => {
    const html = renderToStaticMarkup(await ShopBandSection());
    expect(html).toContain(`<a href="${SHOP_URL}"`);
    expect(html).toContain('href="/aivo-pad"');
    expect(html).toContain('alt="Aivo Pad in three colorways"');
  });
});
