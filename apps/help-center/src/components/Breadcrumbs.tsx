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
    <nav aria-label={label ?? t("breadcrumb")} className="text-[13px]">
      <ol className="flex flex-wrap items-center gap-1.5 text-[#6B6485]">
        {items.map((c, i) => {
          const last = i === items.length - 1;
          return (
            <li key={i} className="flex items-center gap-1.5">
              {c.href && !last ? (
                <Link href={c.href} className="font-semibold hover:text-primary">{c.name}</Link>
              ) : (
                <span aria-current={last ? "page" : undefined} className={last ? "font-bold text-[#5B5470]" : ""}>{c.name}</span>
              )}
              {!last ? <ChevronRight className="size-3.5 text-[#C9C2DC]" aria-hidden /> : null}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
