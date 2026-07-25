"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { Menu, X } from "lucide-react";
import { cn } from "@/lib/cn";
import type { Role } from "@/lib/contracts/types";
import { adminPhoneLayout, navItemsForRole, type NavGroup, type NavItem } from "./nav-config";

/**
 * Responsive navigation for the ADMIN consoles (admin design doc 11; packet
 * A10; defect D18/H).
 *
 * The old admin sidebar was `hidden lg:flex`: below 1024px — every tablet in
 * a school office, any desktop window at 200% zoom — administrators had NO
 * navigation at all. This shell renders from the same role-filtered registry
 * at every width, pure-CSS switched so the server markup is correct before
 * hydration:
 *
 *   ≥1280px    persistent 256px sidebar
 *   768–1279   88px rail — icon + ≥11px label (the type-scale floor)
 *   <768px     four labeled bottom tabs + More sheet (the first four registry
 *              items are the role's tabs; everything else lives in More)
 *
 * 200% zoom puts a desktop into the rail/tab classes by definition — nav
 * never disappears at any width (acceptance ANAV-01).
 */
export function AdminResponsiveNav({ navGroup, role }: { navGroup: NavGroup; role: Role }) {
  const t = useTranslations();
  const pathname = usePathname() ?? "";
  const items = navItemsForRole(navGroup, role);
  const [moreOpen, setMoreOpen] = React.useState(false);

  // Any navigation closes the sheet.
  React.useEffect(() => setMoreOpen(false), [pathname]);

  const matchesPath = (item: NavItem) =>
    pathname === item.href || (item.href !== "/admin" && pathname.startsWith(item.href + "/"));
  // Nested consoles (e.g. /admin/school/sped/reviews under /admin/school/sped):
  // only the longest matching registry href is active, so a parent console
  // never highlights alongside its child.
  const isActive = (item: NavItem) =>
    matchesPath(item)
    && !items.some((other) => other.href.length > item.href.length && matchesPath(other));
  // Phone tabs are NAMED per role (doc 11), not positional — a principal tabs
  // Classes/Import/Reports while a SPED lead tabs their own consoles.
  const { tabs, more: moreItems } = adminPhoneLayout(role);

  return (
    <>
      {/* ≥1280: full sidebar */}
      <aside className="hidden w-[256px] shrink-0 flex-col border-r border-default bg-card xl:flex">
        <div className="flex h-16 items-center px-6">
          <img src="/assets/aivo-logo-purple.png" alt="AIVO Learning" className="h-7 w-auto" />
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-2" aria-label={t("nav.primary")}>
          {items.map((item) => {
            const active = isActive(item);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
                  active ? "bg-primary/10 font-extrabold text-primary" : "font-bold text-muted-strong hover:bg-surface hover:text-ink",
                )}
              >
                <Icon className="size-[18px] shrink-0" aria-hidden />
                {t(item.key)}
              </Link>
            );
          })}
        </nav>
      </aside>

      {/* 768–1279: labeled rail */}
      <aside className="hidden w-[88px] shrink-0 flex-col border-r border-default bg-card md:flex xl:hidden">
        <div className="flex h-16 items-center justify-center px-2">
          <img src="/assets/aivo-logo-purple.png" alt="AIVO Learning" className="h-6 w-auto max-w-full object-contain" />
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto px-1.5 py-2" aria-label={t("nav.primary")}>
          {items.map((item) => {
            const active = isActive(item);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex flex-col items-center gap-1 rounded-xl px-1 py-2 text-center text-[11px] leading-tight",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                  active ? "bg-primary/10 font-extrabold text-primary" : "font-bold text-muted hover:bg-surface hover:text-ink",
                )}
              >
                <Icon className="size-[20px] shrink-0" aria-hidden />
                <span className="line-clamp-2">{t(item.key)}</span>
              </Link>
            );
          })}
        </nav>
      </aside>

      {/* <768: bottom tabs + More sheet */}
      <nav
        aria-label={t("nav.primary")}
        className="fixed inset-x-0 bottom-0 z-[90] flex border-t border-default bg-card pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {tabs.map((item) => {
          const active = isActive(item);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex min-w-0 flex-1 flex-col items-center gap-0.5 px-1 py-2 text-[11px] leading-tight",
                active ? "font-extrabold text-primary" : "font-bold text-muted",
              )}
            >
              <Icon className="size-[20px] shrink-0" aria-hidden />
              <span className="w-full truncate text-center">{t(item.key)}</span>
            </Link>
          );
        })}
        {moreItems.length > 0 ? (
          <button
            type="button"
            aria-expanded={moreOpen}
            aria-haspopup="dialog"
            onClick={() => setMoreOpen(true)}
            className="flex min-w-0 flex-1 flex-col items-center gap-0.5 px-1 py-2 text-[11px] font-bold leading-tight text-muted"
          >
            <Menu className="size-[20px] shrink-0" aria-hidden />
            <span className="w-full truncate text-center">{t("nav.more")}</span>
          </button>
        ) : null}
      </nav>

      {moreOpen ? (
        <div role="dialog" aria-modal="true" aria-label={t("nav.more")} className="fixed inset-0 z-[100] md:hidden">
          <div className="absolute inset-0 bg-ink/40" onClick={() => setMoreOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 max-h-[75vh] overflow-y-auto rounded-t-3xl border-t border-default bg-card p-4 pb-[calc(16px+env(safe-area-inset-bottom))]">
            <div className="mb-2 flex items-center">
              <h2 className="text-[14px] font-extrabold text-ink">{t("nav.more")}</h2>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                aria-label={t("common.actions.close")}
                className="ml-auto grid size-9 place-items-center rounded-full text-muted hover:bg-surface"
              >
                <X className="size-5" aria-hidden />
              </button>
            </div>
            <ul className="space-y-1">
              {moreItems.map((item) => {
                const active = isActive(item);
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex items-center gap-3 rounded-xl px-3 py-2.5 text-[14px]",
                        active ? "bg-primary/10 font-extrabold text-primary" : "font-bold text-ink-2 hover:bg-surface",
                      )}
                    >
                      <Icon className="size-[18px] shrink-0" aria-hidden />
                      {t(item.key)}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      ) : null}
    </>
  );
}

/** Bottom padding so the fixed phone tab bar never covers the last row. */
export const ADMIN_CONTENT_BOTTOM_PADDING = "pb-[76px] md:pb-8";
