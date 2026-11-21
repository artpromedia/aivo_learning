"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { appHostUrl } from "@/lib/marketing-links";

/**
 * Header account actions: "Log in" plus the single primary "Start free".
 *
 * GTM rule: the header must NEVER show three equally dominant calls to action.
 * Log in is a text link on the full desktop bar and moves into the compact
 * drawer below it; Start free stays visible at every width.
 */
export function HeaderCtas() {
  const t = useTranslations("marketing.cta");

  return (
    <div className="flex items-center gap-[clamp(10px,1vw,20px)]">
      <a
        href={appHostUrl("/signin")}
        data-header-login=""
        className="hidden min-h-11 items-center whitespace-nowrap font-body text-[clamp(.91rem,1.05vw,1.075rem)] font-[650] leading-[1.3] text-ink underline-offset-[.36em] hover:text-action hover:underline min-[1100px]:inline-flex min-[1100px]:group-data-[crowded=true]/bar:hidden"
      >
        {t("logIn")}
      </a>
      {/* `data-cta="primary"` is the stable hook for the "never three equally
          dominant CTAs" guardrail, so it does not depend on the color utility. */}
      <Link
        href={appHostUrl("/signup")}
        data-cta="primary"
        className="inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-action border border-transparent bg-action px-[clamp(.85rem,2vw,1.25rem)] font-body text-[.95rem] font-bold leading-tight text-action-fg transition-colors hover:bg-action-hover focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-action"
      >
        {t("startFree")}
      </Link>
    </div>
  );
}
