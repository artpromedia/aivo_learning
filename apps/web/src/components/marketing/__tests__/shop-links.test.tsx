import { describe, expect, it, vi } from "vitest";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => (key === "items.shop" ? "Shop" : key),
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

describe("marketing shop links", () => {
  it("renders a regular Shop link in the server-rendered header", async () => {
    const html = renderToStaticMarkup(await SiteHeader({}));
    expect(html).toContain('<a href="https://shop.aivolearning.com/"');
    expect(html).toContain(">Shop</a>");
  });

  it("renders a regular Shop link in the server-rendered footer", async () => {
    const html = renderToStaticMarkup(await SiteFooter());
    expect(html).toContain('<a href="https://shop.aivolearning.com/"');
    expect(html).toContain(">Shop</a>");
  });
});
