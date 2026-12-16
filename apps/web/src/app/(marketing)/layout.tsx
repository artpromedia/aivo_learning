import { oneProductPublicSiteEnabled } from "@/lib/one-product/area-flags";
import { PublicSite } from "@/components/public-site/PublicSite";
import Shell from "@/components/gate3/Shell";
import * as React from "react";
import { ConsentBanner } from "@/components/marketing/ConsentBanner";
import { MarketingAnalyticsProvider } from "@/components/marketing/MarketingAnalyticsProvider";

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-canvas text-ink-2" style={{ paddingBottom: "var(--consent-bar-h, 0px)" }}>
      {oneProductPublicSiteEnabled() ? <PublicSite>{children}</PublicSite> : <Shell>{children}</Shell>}
      <ConsentBanner />
      <MarketingAnalyticsProvider />
    </div>
  );
}
