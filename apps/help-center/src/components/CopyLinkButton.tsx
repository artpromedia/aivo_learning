"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Link2, Check, Printer } from "lucide-react";

/** Copy-link + print actions for an article. */
export function ArticleActions() {
  const t = useTranslations("help.article");
  const [copied, setCopied] = React.useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* clipboard may be unavailable */ }
  }

  return (
    <div className="flex flex-wrap gap-2 no-print">
      <button type="button" onClick={copy} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-pill border border-default bg-canvas px-3.5 py-1.5 text-sm font-semibold text-ink-2 transition hover:border-primary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
        {copied ? <Check className="size-4 text-[var(--status-ok-fg)]" aria-hidden /> : <Link2 className="size-4" aria-hidden />}
        {copied ? t("copied") : t("copyLink")}
      </button>
      <button type="button" onClick={() => window.print()} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-pill border border-default bg-canvas px-3.5 py-1.5 text-sm font-semibold text-ink-2 transition hover:border-primary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
        <Printer className="size-4" aria-hidden /> {t("print")}
      </button>
    </div>
  );
}
