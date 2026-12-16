import { oneProductPublicSiteEnabled } from "@/lib/one-product/area-flags";
import { PublicSite } from "@/components/public-site/PublicSite";
import brand from "@/components/gate3/Shell.module.css";
import * as React from "react";
import { ConsentBanner } from "@/components/marketing/ConsentBanner";
import { MarketingAnalyticsProvider } from "@/components/marketing/MarketingAnalyticsProvider";
import { CampaignHeader } from "@/components/marketing/landing/CampaignHeader";
import { CampaignFooter } from "@/components/marketing/landing/CampaignFooter";

/**
 * Campaign route-group layout — ad destinations live off the shared marketing
 * shell (design_handoff_family_landing/README.md): minimal chrome and one
 * primary action, with no mega menu or footer link wall to wander into.
 *
 * Same landmark contract as app/(marketing)/layout.tsx —
 *   header[role=banner] → main#main → footer[role=contentinfo]
 * with the skip link as the first tab stop — and the same consent banner and
 * attribution shell, so cookie choices and campaign attribution behave
 * identically on both route groups.
 */
export default function CampaignLayout({ children }: { children: React.ReactNode }) {
  if (oneProductPublicSiteEnabled()) {
    return (
      <div style={{ paddingBottom: "var(--consent-bar-h, 0px)" }}>
        <PublicSite campaign>{children}</PublicSite>
        <ConsentBanner />
        <MarketingAnalyticsProvider />
      </div>
    );
  }
  return (
    <div className={brand.campaign}>
      <CampaignHeader />
      <main id="main">{children}</main>
      <CampaignFooter />
      <ConsentBanner />
      <MarketingAnalyticsProvider />
    </div>
  );
}
