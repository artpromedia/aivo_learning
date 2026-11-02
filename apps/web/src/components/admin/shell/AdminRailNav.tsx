"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import type { Role } from "@/lib/contracts/types";
import { adminNavGroups, type AdminNavGroup } from "@/components/shell/nav-config";
import { cn } from "@/lib/cn";
import { isAdminNavItemActive } from "./nav-active";

/**
 * Grouped customer-admin navigation (R4; the R5 rail pattern in the warm
 * system). One registry (`adminNavGroups`, role-filtered — the grouping can
 * only arrange items the role holds), three presentations:
 *
 *   ≥1024px   full rail: group headings + icon + label rows (variant "rail")
 *   834–1023  icon rail: icon over a 12px label, groups separated by rules
 *   <834      not rendered here — AdminNavDrawer owns it behind the topbar
 *             menu button (variant "drawer" reuses this list)
 *
 * The active console carries aria-current="page"; every link has a visible
 * focus outline.
 */
export function AdminRailNav({ role, variant = "rail", onNavigate }: {
  role: Role;
  variant?: "rail" | "drawer";
  onNavigate?: () => void;
}) {
  const pathname = usePathname() ?? "";
  const groups = React.useMemo(() => adminNavGroups(role), [role]);
  const rail = variant === "rail";
  const list = (
    <AdminNavList groups={groups} pathname={pathname} compactBelowLg={rail} onNavigate={onNavigate} />
  );
  if (!rail) return list;
  return (
    <aside
      data-e2e="admin-rail"
      className="sticky top-14 hidden h-[calc(100vh-56px)] w-[88px] shrink-0 flex-col overflow-y-auto border-e border-default bg-canvas min-[834px]:flex lg:w-[248px]"
    >
      {list}
    </aside>
  );
}

function AdminNavList({ groups, pathname, compactBelowLg, onNavigate }: {
  groups: AdminNavGroup[];
  pathname: string;
  /** Rail mode: 834–1023 renders the icon rail; ≥1024 the full rail. */
  compactBelowLg: boolean;
  onNavigate?: () => void;
}) {
  const t = useTranslations();
  const idPrefix = React.useId();
  const all = groups.flatMap((g) => g.items);
  return (
    <nav aria-label={t("nav.primary")} className={cn("flex-1 py-3", compactBelowLg ? "px-1 lg:px-2.5" : "px-2.5")}>
      {groups.map((group, gi) => {
        const headingId = `${idPrefix}-${group.id}`;
        return (
          <div
            key={group.id}
            className={cn(
              "mb-3",
              compactBelowLg && gi > 0 && "border-t border-default pt-1.5 lg:border-t-0 lg:pt-0",
            )}
          >
            <h2
              id={headingId}
              className={cn(
                "px-2 py-1 text-xs font-bold uppercase !tracking-[0.12em] text-muted",
                compactBelowLg && "sr-only lg:not-sr-only",
              )}
            >
              {t(group.labelKey)}
            </h2>
            <ul aria-labelledby={headingId} className="flex flex-col gap-0.5">
              {group.items.map((item) => {
                const active = isAdminNavItemActive(pathname, item, all);
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      data-e2e="admin-nav-link"
                      className={cn(
                        "flex rounded-sm text-sm font-semibold transition-colors motion-reduce:transition-none motion-reduce:!duration-0 motion-reduce:animate-none motion-reduce:!animate-none",
                        "focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-action",
                        compactBelowLg
                          ? "min-h-[52px] flex-col items-center justify-center gap-0.5 px-0.5 py-1.5 text-center lg:min-h-[36px] lg:flex-row lg:justify-start lg:gap-2.5 lg:px-2.5 lg:py-0 lg:text-start"
                          : "min-h-[40px] items-center gap-2.5 px-2.5",
                        active
                          ? "bg-ws-pill text-ink shadow-[inset_3px_0_0_var(--action-bg)]"
                          : "text-ink-2 hover:bg-ws-pill-hover hover:text-ink",
                      )}
                    >
                      <Icon className="size-[18px] shrink-0" aria-hidden />
                      <span
                        className={cn(
                          "min-w-0 break-words",
                          compactBelowLg && "w-full hyphens-auto text-xs leading-tight lg:w-auto lg:text-sm lg:hyphens-manual",
                        )}
                      >
                        {t(item.key)}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}
