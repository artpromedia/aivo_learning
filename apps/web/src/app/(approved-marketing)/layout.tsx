import * as React from "react";
import { ConsentBanner } from "@/components/marketing/ConsentBanner";
import { MarketingAnalyticsProvider } from "@/components/marketing/MarketingAnalyticsProvider";
import "./parity-isolation.css";

/**
 * Route-group layout for the five integrated approved family marketing pages
 * (`/`, `/how-it-works`, `/family-experiences` + `/testimonials`, `/pricing`,
 * `/educators`).
 *
 * Each `ApprovedFamilySite` page already renders the single approved `<header>`,
 * `<main id="main">`, and `<footer>` matching `reference/*.html`. Keeping this
 * layout wrapper chrome-free preserves exact landmark counts (1 header, 1 main,
 * 1 footer) and 0px visual parity while keeping the production `ConsentBanner`
 * and `MarketingAnalyticsProvider` mounted.
 */
export default function ApprovedMarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ paddingBottom: "var(--consent-bar-h, 0px)" }}>
      {children}
      <ConsentBanner />
      <MarketingAnalyticsProvider />
    </div>
  );
}
