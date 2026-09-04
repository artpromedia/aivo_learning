import * as React from "react";
import type { StoreLink } from "@/lib/app-store-links";
import { AppDownloadButtons } from "./AppDownloadButtons";
import type { AppDownloadLabels } from "./labels";

/**
 * "Prefer the AIVO app?" — the auth-zone module (board 1e).
 *
 * Mounted ONCE from app/(auth)/layout.tsx below whichever card renders, so
 * the legacy AuthShell and the Clerk AuthScreenShell share one implementation
 * and one visual system. Quiet by design: a bordered strip at the card's max
 * width, title + one-line subtitle on the inline-start side, the store pills
 * on the inline-end side (wrapping underneath on narrow viewports). It never
 * reads or mutates auth query params, cookies, tokens, or returnTo, and it
 * returns null when no store is live so the auth layout stays visually
 * stable without it.
 */
export function AuthAppDownloadPrompt({
  links,
  title,
  subtitle,
  labels,
}: {
  links: readonly StoreLink[];
  title: string;
  subtitle: string;
  labels: AppDownloadLabels;
}) {
  if (links.length === 0) return null;
  return (
    <aside
      aria-label={title}
      data-testid="auth-app-prompt"
      className="mx-auto mt-5 flex w-full max-w-[520px] flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-[20px] border border-subtle bg-card/70 px-4 py-3.5 sm:px-5"
    >
      <div className="min-w-[180px] flex-1">
        <p className="font-body text-sm font-extrabold text-ink">{title}</p>
        <p className="mt-0.5 font-body text-[12.5px] leading-snug text-muted">{subtitle}</p>
      </div>
      <AppDownloadButtons links={links} variant="auth" surface="auth" labels={labels} className="flex flex-wrap gap-2" />
    </aside>
  );
}
