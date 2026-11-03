import * as React from "react";
import { SiteHeader } from "@/components/marketing/nav/SiteHeader";
import { SiteFooter } from "@/components/marketing/SiteFooter";
import { ConsentBanner } from "@/components/marketing/ConsentBanner";
import { MarketingAnalyticsProvider } from "@/components/marketing/MarketingAnalyticsProvider";

/**
 * Marketing route-group layout.
 *
 * Replaces the previous inline header/footer literals with the shared NAV model
 * (components/marketing/nav/nav-model.ts) so the header, drawer and footer
 * cannot drift apart.
 *
 * Landmark structure is fixed here and asserted by
 * e2e/tests/ui/a11y-marketing.ui.spec.ts:
 *   header[role=banner] → main#main → footer[role=contentinfo]
 * plus the skip link as the first tab stop (rendered inside SiteHeader).
 *
 * The consent banner is a complementary region after main, not a modal — a
 * cookie choice must never trap focus or block the page.
 */
export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-canvas text-ink-2" style={{ paddingBottom: "var(--consent-bar-h, 0px)" }}>
      <SiteHeader />
      <main id="main">{children}</main>
      <SiteFooter />
      <ConsentBanner />
      <MarketingAnalyticsProvider />
    </div>
  );
}
