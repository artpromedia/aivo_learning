"use client";

import * as React from "react";
import { track } from "@/lib/marketing/analytics";
import type { MarketingRouteId } from "@/lib/marketing/analytics";

/**
 * Fires the `landing_page_viewed` acquisition event once, on mount, for the
 * marketing page it is dropped onto. Consent-gated and payload-safe at the
 * analytics choke point: before opt-in it buffers in memory only, and a
 * declined visitor sends nothing. Renders nothing.
 *
 * `route` is one of the approved static marketing route ids (event-schema.ts
 * MARKETING_ROUTE_IDS) — never the raw URL, never a dynamic learner path.
 */
export function MarketingPageView({ route }: { route: MarketingRouteId }) {
  React.useEffect(() => {
    track({ name: "landing_page_viewed", route });
    // Fire exactly once per mount; route is stable for a given page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}
