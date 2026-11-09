"use client";

import * as React from "react";
import { initMarketingCollector, setAttribution } from "@/lib/marketing/analytics";
import { ATTRIBUTION_ID } from "@/lib/marketing/event-schema";

/**
 * Mount-once marketing shell (M04): installs the first-party collector on every
 * marketing route (not just the homepage) and captures campaign/partner
 * attribution from the URL as BOUNDED, OPAQUE ids. Renders nothing.
 *
 * The collector send itself is consent-gated inside analytics.ts (track → send
 * only fires once the visitor opts into analytics), so installing it here is
 * safe pre-consent; nothing flows until consent is given, and a decline sends
 * no optional events.
 */
export function MarketingAnalyticsProvider() {
  React.useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const attribution: { campaign?: string; partner?: string } = {};
      const campaign = params.get("utm_campaign") ?? params.get("campaign");
      const partner = params.get("partner") ?? params.get("ref");
      // Only accept opaque, bounded ids — never arbitrary query strings.
      if (campaign && ATTRIBUTION_ID.test(campaign)) attribution.campaign = campaign;
      if (partner && ATTRIBUTION_ID.test(partner)) attribution.partner = partner;
      if (attribution.campaign || attribution.partner) setAttribution(attribution);
    } catch {
      /* URL/attribution parsing must never break the page */
    }
    initMarketingCollector();
  }, []);
  return null;
}
