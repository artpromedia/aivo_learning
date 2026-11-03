"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { appHostUrl } from "@/lib/marketing-links";

/**
 * Header CTAs: one primary action ("Start free") plus "Log in".
 *
 * GTM rule: the header must NEVER show three equally dominant calls to action.
 * Audience-path re-weighting (the selected path promoting a different primary)
 * is retired by owner decision: every visitor gets the same single primary.
 */
export function HeaderCtas() {
  const t = useTranslations("marketing.cta");

  return (
    <div className="flex items-center gap-3">
      <a
        href={appHostUrl("/signin")}
        className="hidden font-body text-sm font-bold text-muted-strong transition hover:text-ink sm:inline
      ">
        {t("logIn")}
      </a>
      {/* The header's single primary CTA. `data-cta="primary"` is the stable
          hook for the "never three equally dominant CTAs" guardrail, so it does
          not depend on the color utility. min-h-11: 44px adult target
          (design/proposal.md §2). */}
      <Link
        href={appHostUrl("/signup")}
        data-cta="primary"
        className="inline-flex min-h-11 items-center justify-center rounded-sm bg-action px-4 font-body text-sm font-bold text-action-fg transition hover:bg-action-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
      >
        {t("startFree")}
      </Link>
    </div>
  );
}
