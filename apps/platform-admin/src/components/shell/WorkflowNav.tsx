"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { OPERATOR_MENU_ITEM, type SerializableNavGroup } from "@/components/nav/platform-admin-nav";
import { isNavItemActive, resolveActiveNav } from "@/lib/nav-active";

/**
 * Location crumb above the workspace ("Control plane / <group> / <console>").
 * Console navigation itself lives in the grouped left rail (PlatformSidebar,
 * variant "rail"), so nothing here can clip or overflow horizontally (F13).
 */
export function ContextNav({ groups, title }: { groups: SerializableNavGroup[]; title: string }) {
  const t = useTranslations("shell");
  const pathname = usePathname();
  // Every filter/tab/record lives in the URL; disclosing it lets an operator
  // see and share exactly the context they are looking at.
  const query = useSearchParams()?.toString() ?? "";
  const currentUrl = query ? `${pathname}?${query}` : pathname;
  const active = resolveActiveNav(pathname, groups);
  const crumb = active
    ? active.group.label
    : isNavItemActive(pathname, OPERATOR_MENU_ITEM.href)
      ? t("nav.items.settings")
      : title;

  return (
    <div className="border-b border-ws-border bg-white">
      <div className="mx-auto flex min-h-10 w-full max-w-[var(--platform-content-width,1680px)] items-center px-4 sm:px-6 plane-wide:px-8">
        <nav aria-label={t("breadcrumbLabel")}>
        <ol className="flex min-w-0 flex-wrap items-center gap-1.5 py-2 text-xs font-semibold text-slate-600">
          <li><Link href="/platform">{t("breadcrumbRoot")}</Link></li>
          <li className="flex items-center gap-1.5">
            <ChevronRight aria-hidden className="h-3 w-3 shrink-0" />
            {active ? <span>{crumb}</span> : <span aria-current="page" className="font-bold text-ink">{crumb}</span>}
          </li>
          {active ? (
            <li className="flex items-center gap-1.5">
              <ChevronRight aria-hidden className="h-3 w-3 shrink-0" />
              <span aria-current="page" className="font-bold text-ink">{active.item.label}</span>
            </li>
          ) : null}
        </ol>
        </nav>
        <code
          title={t("currentUrl")}
          aria-label={t("currentUrl")}
          className="ms-auto hidden max-w-[45%] truncate font-mono text-[11px] text-slate-500 md:block"
        >
          {currentUrl}
        </code>
      </div>
    </div>
  );
}
