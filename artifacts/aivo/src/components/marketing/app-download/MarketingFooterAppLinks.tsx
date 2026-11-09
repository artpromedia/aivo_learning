import * as React from "react";
import type { StoreLink } from "@/lib/app-store-links";
import { AppDownloadButtons } from "./AppDownloadButtons";
import type { AppDownloadLabels } from "./labels";

/**
 * Footer "Get the app" column (board 1d).
 *
 * Joins the NAV-model column grid in SiteFooter with the same heading and
 * row treatment as the link groups, so every public marketing page exposes
 * the app. Returns null when no store is live: the auto-fit grid reflows and
 * no empty column remains.
 */
export function MarketingFooterAppLinks({
  links,
  heading,
  labels,
}: {
  links: readonly StoreLink[];
  heading: string;
  labels: AppDownloadLabels;
}) {
  if (links.length === 0) return null;
  return (
    <div data-testid="footer-app-links">
      <h2 className="mb-1 font-body text-xs font-extrabold text-ink">{heading}</h2>
      <AppDownloadButtons
        links={links}
        variant="compact"
        surface="marketing_footer"
        labels={labels}
        className="flex flex-col"
      />
    </div>
  );
}
