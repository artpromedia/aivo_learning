"use client";

import * as React from "react";
import type { StoreLink } from "@/lib/app-store-links";
import { AppDownloadLink } from "./AppDownloadLink";
import { AppleGlyph, GooglePlayGlyph } from "./StoreGlyphs";
import type { AppDownloadLabels } from "./labels";

/**
 * Mobile drawer "Get the app" group (board 1d).
 *
 * Sits between the CTA stack and the language section of MobileNavDrawer and
 * uses the drawer's own row treatment (44px `hit-target` rows, violet hover)
 * so it reads as navigation, not as a banner. The drawer's focus trap picks
 * the links up automatically. Returns null when no store is live so the
 * drawer closes up with no divider or heading left behind.
 */
export function MobileNavAppLink({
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
    <div className="mt-3 border-t border-subtle pt-3.5" data-testid="drawer-app-links">
      <h2 className="mb-1.5 font-body text-[11px] font-extrabold uppercase tracking-[0.1em] text-muted-faint">
        {heading}
      </h2>
      <ul className="flex flex-col">
        {links.map((link) => (
          <li key={link.store}>
            <AppDownloadLink
              store={link.store}
              href={link.url}
              surface="mobile_nav"
              ariaLabel={labels.aria[link.store]}
              className="hit-target flex items-center gap-2.5 rounded-lg px-2.5 py-2.5 font-body text-[15px] font-bold text-ink hover:bg-violet-50 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              {link.store === "apple" ? <AppleGlyph className="size-4" /> : <GooglePlayGlyph className="size-4" />}
              {labels.visible[link.store]}
            </AppDownloadLink>
          </li>
        ))}
      </ul>
    </div>
  );
}
