import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ChevronRight } from "lucide-react";

export interface Crumb { name: string; href?: string }

/** Accessible breadcrumb trail (nav + ordered list, current page marked). The nav's
 *  accessible name defaults to the translated help.common.breadcrumb catalog string. */
export function Breadcrumbs({ items, label }: { items: Crumb[]; label?: string }) {
  const t = useTranslations("help.common");
  return (
    <nav aria-label={label ?? t("breadcrumb")} className="text-sm text-ink-2">
      <ol className="flex flex-wrap items-center gap-2 text-ink-2">
        {items.map((c, i) => {
          const last = i === items.length - 1;
          return (
            <li key={i} className="flex items-center gap-1.5">
              {c.href && !last ? (
                <Link href={c.href} className="inline-flex min-h-6 items-center rounded-pill border border-default px-3 py-1 font-semibold underline-offset-4 hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{c.name}</Link>
              ) : (
                <span aria-current={last ? "page" : undefined} className={last ? "font-semibold text-ink" : ""}>{c.name}</span>
              )}
              {!last ? <ChevronRight className="size-3.5 text-muted" aria-hidden /> : null}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
