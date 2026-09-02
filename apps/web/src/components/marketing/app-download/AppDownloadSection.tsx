import * as React from "react";
import type { StoreLink } from "@/lib/app-store-links";
import { AppDownloadButtons } from "./AppDownloadButtons";
import type { AppDownloadLabels } from "./labels";

/**
 * Homepage final-CTA app module (board 1c, dark variant).
 *
 * Sits BELOW the audience CTA pair inside the closing band and never competes
 * with it: a quiet divider, a short uppercase prompt, then the store pills.
 * Presentational — the homepage passes the server-resolved links through the
 * client FinalCtaSection as a slot, so the band stays a client island without
 * ever reading env itself. Returns null with no divider, prompt, or spacing
 * when no store is live.
 */
export function AppDownloadSection({
  links,
  prompt,
  labels,
}: {
  links: readonly StoreLink[];
  prompt: string;
  labels: AppDownloadLabels;
}) {
  if (links.length === 0) return null;
  return (
    <div className="mt-8 border-t border-white/15 pt-6" data-testid="app-download-section">
      <p className="font-body text-[12.5px] font-extrabold uppercase tracking-[0.08em] text-white/75">{prompt}</p>
      <AppDownloadButtons
        links={links}
        variant="dark"
        surface="homepage_final_cta"
        labels={labels}
        className="mt-3.5 flex flex-wrap justify-center gap-3"
      />
    </div>
  );
}
