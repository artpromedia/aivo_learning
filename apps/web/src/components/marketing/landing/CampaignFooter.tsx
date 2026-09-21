import * as React from "react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

/**
 * Campaign footer. The handoff prints a row of bare compliance and assurance
 * acronyms here; this site never prints such a row on a marketing surface (see SiteFooter
 * — an acronym row reads as a wall of completed certifications, and assurance
 * statuses are legally gated through StatusChip). The scope line stays, and
 * the acronym row becomes a link to the page that says what is verified.
 */
export async function CampaignFooter() {
  const t = await getTranslations("marketing.start.footer");
  const year = new Date().getFullYear();

  return (
    <footer role="contentinfo" className="bg-surface-dark">
      <div className="mx-auto flex max-w-marketing-page flex-wrap items-center gap-x-2 gap-y-1 px-6 py-4 font-body text-xs text-white/50 sm:px-10">
        <span>
          {t("rights", { year })} · {t("scope")}
        </span>
        <span aria-hidden>·</span>
        <Link
          href="/trust"
          className="inline-flex min-h-11 items-center font-semibold text-white/80 underline-offset-2 transition hover:text-ink-inverse hover:underline motion-reduce:transition-none"
        >
          {t("trust")}
        </Link>
      </div>
    </footer>
  );
}
