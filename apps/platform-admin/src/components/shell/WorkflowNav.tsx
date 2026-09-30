"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import { OPERATOR_MENU_ITEM, type SerializableNavGroup } from "@/components/nav/platform-admin-nav";
import { isNavItemActive, resolveActiveNav } from "@/lib/nav-active";

/**
 * Two-level workflow navigation (≥1280px).
 *
 *   Level 1 — `WorkflowPills`: one charcoal-active pill per workflow group the
 *   operator's role holds (server-filtered before it reaches the browser).
 *   A pill links to the group's first console, so every pill is a real
 *   destination and never a hover-only menu.
 *
 *   Level 2 — `ContextNav`: the active group's consoles as tabs, with a
 *   location crumb. It renders at every width, so tablet and phone operators
 *   keep the second level while the groups move behind the drawer.
 *
 * Both read the same serialisable groups as the drawer and ⌘K palette.
 */
export function WorkflowPills({ groups, className }: { groups: SerializableNavGroup[]; className?: string }) {
  const t = useTranslations("shell");
  const pathname = usePathname();
  const active = resolveActiveNav(pathname, groups);
  return (
    <nav aria-label={t("topbar.workflows")} className={cn("min-w-0", className)}>
      <ul className="flex items-center gap-1 overflow-x-auto rounded-full bg-ws-surface p-1 [scrollbar-width:none]">
        {groups.map((group) => {
          const current = active?.group.groupKey === group.groupKey;
          const first = group.items[0];
          if (!first) return null;
          return (
            <li key={group.groupKey} className="shrink-0">
              <Link
                href={first.href}
                title={group.label}
                aria-current={current ? "true" : undefined}
                className={cn(
                  "flex h-9 items-center whitespace-nowrap rounded-full px-4 text-[13.5px] font-semibold transition",
                  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aivo-primary",
                  current ? "bg-ws-pill text-white shadow-sm" : "text-slate-600 hover:bg-white hover:text-ink",
                )}
              >
                {group.pillLabel}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function ContextNav({ groups, title }: { groups: SerializableNavGroup[]; title: string }) {
  const t = useTranslations("shell");
  const pathname = usePathname();
  const active = resolveActiveNav(pathname, groups);
  const crumb = active
    ? active.group.label
    : isNavItemActive(pathname, OPERATOR_MENU_ITEM.href)
      ? t("nav.items.settings")
      : title;

  return (
    <div className="border-b border-ws-border bg-white">
      <div className="mx-auto flex min-h-12 w-full max-w-[1680px] items-center gap-x-5 px-4 sm:px-6 plane-wide:px-8">
        <p className="flex shrink-0 items-center gap-1.5 py-2 text-[12.5px] font-semibold text-slate-500">
          <span className="hidden sm:inline">{t("breadcrumbRoot")}</span>
          <span aria-hidden className="hidden text-slate-300 sm:inline">/</span>
          <span className="font-bold text-ink">{crumb}</span>
        </p>
        {active ? (
          <nav aria-label={t("topbar.consoles", { group: active.group.label })} className="min-w-0 flex-1">
            <ul className="-mb-px flex items-stretch gap-1 overflow-x-auto [scrollbar-width:thin]">
              {active.group.items.map((item) => {
                const current = item.navKey === active.item.navKey;
                return (
                  <li key={item.navKey} className="shrink-0">
                    <Link
                      href={item.href}
                      aria-current={current ? "page" : undefined}
                      className={cn(
                        "flex h-12 items-center whitespace-nowrap border-b-2 px-3 text-[13px] font-semibold transition",
                        "focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-aivo-primary",
                        current
                          ? "border-aivo-primary text-ink"
                          : "border-transparent text-slate-600 hover:border-ws-border hover:text-ink",
                      )}
                    >
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        ) : null}
      </div>
    </div>
  );
}
