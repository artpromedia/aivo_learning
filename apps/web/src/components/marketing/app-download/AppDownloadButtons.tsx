import * as React from "react";
import type { StoreLink } from "@/lib/app-store-links";
import type { AppDownloadSurface } from "@/lib/marketing/analytics";
import { AppDownloadLink } from "./AppDownloadLink";
import { AppleGlyph, GooglePlayGlyph } from "./StoreGlyphs";
import type { AppDownloadLabels } from "./labels";

/**
 * Pure presentational store actions (design boards 1c/1d/1e).
 *
 * No hooks, no env reads, no translations: the caller resolves and VALIDATES
 * the links server-side (`resolveAppStoreLinks`) and passes them down with
 * already-localized labels. Renders null for an empty list so no surface is
 * left with a wrapper, divider, heading, or spacing artifact. Both stores
 * ⇒ two actions; one verified store ⇒ that one action only.
 *
 * Variants map to the surfaces in the handoff: `dark` (homepage closing band),
 * `light` (light cards), `compact` (footer text links), `auth` (the
 * "Prefer the app?" module under the auth card). Every variant keeps a 44px
 * minimum hit target and a visible 3px focus ring.
 */
export type AppDownloadVariant = "dark" | "light" | "compact" | "auth";

const VARIANT: Record<AppDownloadVariant, string> = {
  dark:
    "inline-flex min-h-11 items-center gap-2.5 rounded-pill bg-[#14101F]/80 px-5 py-3 font-heading text-[15px] font-semibold text-white ring-1 ring-white/25 transition hover:bg-[#14101F] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-primary motion-reduce:transition-none",
  light:
    "inline-flex min-h-11 items-center gap-2.5 rounded-pill border-[1.5px] border-[#E4DDF4] bg-card px-5 py-3 font-heading text-[15px] font-semibold text-ink transition hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary focus-visible:ring-offset-2 motion-reduce:transition-none",
  compact:
    "inline-flex min-h-11 min-w-11 items-center gap-2 font-body text-[13px] font-bold text-muted transition hover:text-primary focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary focus-visible:ring-offset-2 motion-reduce:transition-none",
  auth:
    "inline-flex min-h-11 items-center gap-2 rounded-pill border-[1.5px] border-[#E4DDF4] bg-card px-4 py-2 font-body text-[13px] font-extrabold text-ink transition hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary focus-visible:ring-offset-2 motion-reduce:transition-none",
};

const GLYPH: Record<AppDownloadVariant, string> = {
  dark: "size-5",
  light: "size-5",
  compact: "size-4",
  auth: "size-4",
};

export interface AppDownloadButtonsProps {
  links: readonly StoreLink[];
  variant: AppDownloadVariant;
  surface: AppDownloadSurface;
  labels: AppDownloadLabels;
  /** Layout wrapper classes; defaults to a wrapping flex row. */
  className?: string;
}

export function AppDownloadButtons({ links, variant, surface, labels, className }: AppDownloadButtonsProps) {
  if (links.length === 0) return null;
  return (
    <div className={className ?? "flex flex-wrap gap-3"} data-app-download-surface={surface}>
      {links.map((link) => (
        <AppDownloadLink
          key={link.store}
          store={link.store}
          href={link.url}
          surface={surface}
          ariaLabel={labels.aria[link.store]}
          className={VARIANT[variant]}
        >
          {link.store === "apple" ? (
            <AppleGlyph className={GLYPH[variant]} />
          ) : (
            <GooglePlayGlyph className={GLYPH[variant]} />
          )}
          {labels.visible[link.store]}
        </AppDownloadLink>
      ))}
    </div>
  );
}
