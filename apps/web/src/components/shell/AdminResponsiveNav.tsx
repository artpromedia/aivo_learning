"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { ChevronDown, Menu, X } from "lucide-react";
import { useFocusTrap } from "@aivo/overlay-kit";
import { cn } from "@/lib/cn";
import type { Role } from "@/lib/contracts/types";
import {
  adminNavGroups,
  adminPhoneLayout,
  navItemsForRole,
  type NavGroup,
  type NavItem,
} from "./nav-config";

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
export function AdminResponsiveNav({
  navGroup,
  role,
  orgId,
}: {
  navGroup: NavGroup;
  role: Role;
  /** Tenant/organization id — scopes the persisted collapse state. */
  orgId?: string | null;
}) {
  const t = useTranslations();
  const pathname = usePathname() ?? "";
  const items = navItemsForRole(navGroup, role);
  const groups = React.useMemo(() => adminNavGroups(role), [role]);
  const [moreOpen, setMoreOpen] = React.useState(false);
  // The More sheet is a real modal surface: the shared overlay primitive
  // gives it what a bare role="dialog" never had — focus capture + trap +
  // restoration, Escape, body scroll lock, and an inert page behind
  // (@aivo/overlay-kit; Prompt 5 overlay consolidation).
  const moreSheetRef = useFocusTrap<HTMLDivElement>({
    active: moreOpen,
    onClose: () => setMoreOpen(false),
  });

  // Collapse state persists per role AND organization (redesign Phase 11).
  const storageKey = `aivo-admin-nav-collapsed:${role}:${orgId ?? "default"}`;
  const [collapsed, setCollapsed] = React.useState<Record<string, boolean>>({});
  React.useEffect(() => {
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw) setCollapsed(JSON.parse(raw) as Record<string, boolean>);
    } catch {
      /* first visit / private mode — every group starts expanded */
    }
  }, [storageKey]);
  const toggleGroup = (id: string) => {
    setCollapsed((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        /* persistence is best-effort */
      }
      return next;
    });
  };

  // Any navigation closes the sheet.
  React.useEffect(() => setMoreOpen(false), [pathname]);

  // The canonical school SPED workspace (/admin/school/[schoolId]/sped, the
  // ONE SPED route — design handoff 2026-09 S15) is reached from the retired
  // /admin/school/sped/* hrefs the registry still carries via a 308, so it
  // counts as that console for highlighting.
  const navPath = /^\/admin\/school\/[^/]+\/sped$/.test(pathname) ? "/admin/school/sped" : pathname;
  const matchesPath = (item: NavItem) =>
    navPath === item.href || (item.href !== "/admin" && navPath.startsWith(item.href + "/"));
  // Nested consoles (e.g. /admin/school/sped/reviews under /admin/school/sped):
  // only the longest matching registry href is active, so a parent console
  // never highlights alongside its child.
  const isActive = (item: NavItem) =>
    matchesPath(item)
    && !items.some((other) => other.href.length > item.href.length && matchesPath(other));
  // Phone tabs are NAMED per role (doc 11), not positional — a principal tabs
  // Classes/Import/Reports while a SPED lead tabs their own consoles.
  const { tabs, more: moreItems } = adminPhoneLayout(role);

  const renderItem = (item: NavItem, dense = false) => {
    const active = isActive(item);
    const Icon = item.icon;
    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={active ? "page" : undefined}
        className={cn(
          "flex items-center gap-3 rounded-full px-3.5 text-sm transition-colors",
          dense ? "py-2" : "py-2.5",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
          active ? "bg-ws-pill font-extrabold text-ws-pill-fg" : "font-bold text-muted-strong hover:bg-ws-pill-hover hover:text-ink",
        )}
      >
        <Icon className="size-[18px] shrink-0" aria-hidden />
        <span className="min-w-0 break-words">{t(item.key)}</span>
      </Link>
    );
  };

  return (
    <>
      {/* ≥1280: full sidebar — grouped, collapsible, active group auto-expands */}
      <aside className="hidden w-[256px] shrink-0 flex-col border-e border-default bg-card xl:flex">
        <div className="flex h-16 items-center px-6">
          <img src="/assets/aivo-logo-purple.png" alt="AIVO Learning" className="h-7 w-auto" />
        </div>
        <nav className="flex-1 space-y-2 overflow-y-auto px-3 py-2" aria-label={t("nav.primary")}>
          {groups.map((group) => {
            // The command-center anchor renders as a plain top-level link.
            if (group.id === "command-center") {
              return <div key={group.id}>{group.items.map((item) => renderItem(item))}</div>;
            }
            const containsActive = group.items.some((item) => isActive(item));
            // The active route's group always shows its items.
            const isOpen = containsActive || !collapsed[group.id];
            return (
              <div key={group.id}>
                <button
                  type="button"
                  onClick={() => toggleGroup(group.id)}
                  aria-expanded={isOpen}
                  aria-controls={`admin-nav-group-${group.id}`}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-extrabold uppercase tracking-wide text-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <span className="min-w-0 break-words text-start">{t(group.labelKey)}</span>
                  <ChevronDown
                    className={cn("ms-auto size-4 shrink-0 transition-transform", isOpen ? "" : "-rotate-90 rtl:rotate-90")}
                    aria-hidden
                  />
                </button>
                {isOpen ? (
                  <div id={`admin-nav-group-${group.id}`} className="mt-0.5 space-y-0.5">
                    {group.items.map((item) => renderItem(item, true))}
                  </div>
                ) : null}
              </div>
            );
          })}
        </nav>
      </aside>

      {/* 768–1279: labeled rail */}
      <aside className="hidden w-[88px] shrink-0 flex-col border-e border-default bg-card md:flex xl:hidden">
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
                  "flex flex-col items-center gap-1 rounded-ws-row px-1 py-2 text-center text-[11px] leading-tight",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                  active ? "font-extrabold text-ink" : "font-bold text-muted hover:bg-ws-pill-hover hover:text-ink",
                )}
              >
                <span className={cn("grid h-8 w-12 place-items-center rounded-full", active && "bg-ws-pill text-ws-pill-fg")}>
                  <Icon className="size-[20px] shrink-0" aria-hidden />
                </span>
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
                active ? "font-extrabold text-ink" : "font-bold text-muted",
              )}
            >
              <span className={cn("grid h-7 w-12 place-items-center rounded-full", active && "bg-ws-pill text-ws-pill-fg")}>
                <Icon className="size-[20px] shrink-0" aria-hidden />
              </span>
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
        <div
          ref={moreSheetRef}
          role="dialog"
          aria-modal="true"
          aria-label={t("nav.more")}
          className="fixed inset-0 z-[100] md:hidden"
        >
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
                        "flex items-center gap-3 rounded-full px-3.5 py-2.5 text-[14px]",
                        active ? "bg-ws-pill font-extrabold text-ws-pill-fg" : "font-bold text-ink-2 hover:bg-ws-pill-hover",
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
