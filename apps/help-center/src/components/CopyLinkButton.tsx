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
      <button type="button" onClick={copy} className="hit-target inline-flex items-center gap-1.5 rounded-pill border border-[#E6E0F4] bg-white px-3.5 py-1.5 text-sm font-bold text-[#3A3553] hover:border-primary hover:text-primary">
        {copied ? <Check className="size-4 text-emerald-600" aria-hidden /> : <Link2 className="size-4" aria-hidden />}
        {copied ? t("copied") : t("copyLink")}
      </button>
      <button type="button" onClick={() => window.print()} className="hit-target inline-flex items-center gap-1.5 rounded-pill border border-[#E6E0F4] bg-white px-3.5 py-1.5 text-sm font-bold text-[#3A3553] hover:border-primary hover:text-primary">
        <Printer className="size-4" aria-hidden /> {t("print")}
      </button>
    </div>
  );
}
