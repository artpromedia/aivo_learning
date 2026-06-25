import * as React from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";

export interface Crumb { name: string; href?: string }

/** Accessible breadcrumb trail (nav + ordered list, current page marked). */
export function Breadcrumbs({ items, label = "Breadcrumb" }: { items: Crumb[]; label?: string }) {
  return (
    <nav aria-label={label} className="text-[13px]">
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
