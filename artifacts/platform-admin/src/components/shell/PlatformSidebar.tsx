"use client";

import { apiUrl } from "@/lib/api-base";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";
import { NAV_ICONS, type SerializableNavGroup } from "@/components/nav/platform-admin-nav";
import { ROLES, type PlatformRole } from "@/lib/rbac/roles";
import { isNavItemActive } from "@/lib/nav-active";

/**
 * Sidebar — branded header, six collapsible workflow groups (already filtered
 * to the operator's role server-side and passed in via serialisable `groups`),
 * operator card, sign-out. Icons are resolved from NAV_ICONS by navKey
 * (functions can't cross RSC props).
 *
 * Collapse behavior (command-center spec §10):
 *   · group headers toggle with Enter/Space and carry aria-expanded;
 *   · the group containing the active route auto-expands on route change;
 *   · a collapsed group with the active route inside shows a purple edge tick;
 *   · collapsed state persists locally per operator role (there is no
 *     operator-preference API yet — localStorage is the documented store);
 *   · chevron rotation is ≤200ms and snaps under prefers-reduced-motion.
 *
 * Responsive modes (F13 — grouped left rail, no clipped tab strip):
 *   ≥1024 (`plane-rail`)     variant "rail": full grouped rail beside the page
 *   834–1023 (`plane-compact`) variant "rail" collapses to icons; each link
 *                            keeps its label for screen readers + a tooltip
 *   <834                     variant "drawer": this sidebar inside
 *                            `PlatformNavDrawer`, behind the topbar menu button
 * The internal banner and environment chip live in PlatformShell/Topbar and
 * never collapse at any width.
 */

const storageKey = (role: PlatformRole) => `plane.nav.collapsed.${role}`;

function readCollapsed(role: PlatformRole): string[] {
  try {
    const raw = window.localStorage.getItem(storageKey(role));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function PlatformSidebar({
  groups,
  role,
  operator,
  variant = "drawer",
}: {
  groups: SerializableNavGroup[];
  role: PlatformRole;
  operator: { name: string; email: string; initials: string };
  variant?: "drawer" | "rail";
}) {
  const rail = variant === "rail";
  const pathname = usePathname();
  const t = useTranslations("shell");
  const access = useTranslations("operatorLifecycle");
  const meta = ROLES[role];
  // Server render: all groups expanded (stable markup, no storage access).
  // After mount the persisted collapse state applies — minus the active group,
  // which always auto-expands so the current route stays visible.
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    setCollapsed(new Set(readCollapsed(role)));
  }, [role]);
  useEffect(() => {
    const activeGroup = groups.find((g) => g.items.some((it) => isNavItemActive(pathname, it.href)));
    if (!activeGroup) return;
    setCollapsed((prev) => {
      if (!prev.has(activeGroup.groupKey)) return prev;
      const next = new Set(prev);
      next.delete(activeGroup.groupKey);
      return next;
    });
  }, [pathname, groups]);

  // The rail sits under the sticky header; track its height (the internal
  // banner can wrap in longer locales) so the rail never hides beneath it.
  const [headerH, setHeaderH] = useState(0);
  useLayoutEffect(() => {
    if (!rail) return;
    const header = document.getElementById("platform-header");
    if (!header) return;
    const update = () => setHeaderH(header.getBoundingClientRect().height);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(header);
    return () => ro.disconnect();
  }, [rail]);

  const toggle = (label: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(label)) next.delete(label);
      else next.add(label);
      try {
        window.localStorage.setItem(storageKey(role), JSON.stringify([...next]));
      } catch {
        // Storage may be unavailable (private mode) — collapse still works for
        // the session; it just won't persist.
      }
      return next;
    });
  };

  return (
    <aside
      className={cn(
        "flex shrink-0 flex-col border-e border-ws-border bg-white",
        rail
          ? "sticky hidden w-nav-plane-rail self-start plane-compact:flex plane-rail:w-nav-plane"
          : "h-full w-nav-plane",
      )}
      style={rail ? { top: headerH, height: `calc(100vh - ${headerH}px)` } : undefined}
    >
      {rail ? null : (
        <div className="border-b border-ws-border px-4 py-4">
          <div className="flex flex-col items-start gap-1.5">
            <Image src="/assets/aivo-logo-purple-sm.png" alt={t("logoAlt")} width={640} height={258} className="h-8 w-auto" />
            <div className="text-xs font-bold text-slate-600">{t("sidebar.tagline")}</div>
          </div>
        </div>
      )}

      <nav aria-label={t("drawer.navLabel")} className={cn("min-h-0 flex-1 overflow-y-auto py-3", rail ? "px-2 plane-rail:px-3" : "px-3")}>
        {groups.map((group) => {
          const isCollapsed = collapsed.has(group.groupKey);
          const hasActiveChild = group.items.some((it) => isNavItemActive(pathname, it.href));
          return (
            <div key={group.groupKey} className="mb-2.5">
              {rail ? <hr aria-hidden className="mx-2 mb-2 border-ws-border plane-rail:hidden" /> : null}
              <button
                type="button"
                onClick={() => toggle(group.groupKey)}
                aria-expanded={!isCollapsed}
                className={cn(
                  "relative w-full items-center gap-1.5 rounded-md px-2.5 py-1.5 text-start text-xs font-bold text-slate-600 transition hover:bg-ws-pill-hover hover:text-slate-700",
                  rail ? "hidden plane-rail:flex" : "flex",
                  "focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-action",
                )}
              >
                {/* Collapsed group holding the ACTIVE route: purple edge tick so
                    the current location never disappears entirely. */}
                {isCollapsed && hasActiveChild ? (
                  <span aria-hidden className="absolute -start-px top-1 bottom-1 w-[4px] rounded-md bg-aivo-primary" />
                ) : null}
                <ChevronDown
                  aria-hidden
                  className={cn(
                    "h-3 w-3 shrink-0 transition-transform duration-200 motion-reduce:transition-none",
                    isCollapsed ? "-rotate-90 rtl:rotate-90" : "",
                  )}
                />
                <span className="flex-1">{group.label}</span>
              </button>
              {/* Icon mode (rail, <1024) has no group headers, so every
                  group's consoles stay reachable even if collapsed. */}
              {!isCollapsed || rail ? (
                <div className={cn("mt-0.5 flex-col gap-0.5", isCollapsed ? "flex plane-rail:hidden" : "flex")}>
                  {group.items.map((item) => {
                    const active = isNavItemActive(pathname, item.href);
                    const Icon = NAV_ICONS[item.navKey];
                    return (
                      <Link
                        key={item.navKey}
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        title={rail ? item.label : undefined}
                        className={cn(
                          "flex min-h-9 items-center gap-2.5 rounded-md py-2 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action",
                          rail ? "justify-center px-0 plane-rail:justify-start plane-rail:px-3" : "px-3",
                          active
                            ? "bg-ws-pill text-white "
                            : "text-slate-600 hover:bg-ws-pill-hover hover:text-ink",
                        )}
                      >
                        {Icon ? <Icon className={cn("h-[18px] w-[18px] shrink-0", active ? "text-white" : "text-slate-500")} /> : null}
                        <span className={cn("flex-1", rail && "sr-only plane-rail:not-sr-only")}>{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              ) : null}
            </div>
          );
        })}
      </nav>

      {rail ? null : (
      <div className="mt-auto shrink-0 border-t border-ws-border p-3">
        <div className="flex items-center gap-[11px] rounded-xl bg-ws-surface px-2.5 py-[9px]">
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-sm font-extrabold text-white"
            style={{ background: "linear-gradient(150deg, var(--brand-600), var(--brand-700))" }}
          >
            {operator.initials}
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-bold text-ink">{operator.name}</div>
            <div className="truncate text-xs text-slate-500">{t("sidebar.workspace", { team: access(meta.teamKey) })}</div>
            <span
              className="mt-1 inline-flex items-center rounded-md px-[7px] py-px text-xs font-extrabold"
              style={{ background: `${meta.color}14`, border: `1px solid ${meta.color}33`, color: meta.color }}
            >
              {meta.short}
            </span>
          </div>
        </div>
        <form action={apiUrl("/api/auth/logout")} method="post">
          <button
            type="submit"
            className="mt-[9px] flex h-8 w-full items-center justify-center gap-[7px] rounded-md border border-ws-border bg-white py-2 text-xs font-bold text-slate-600 transition hover:border-red-300 hover:bg-red-50 hover:text-red-700"
          >
            {t("operator.signOut")}
          </button>
        </form>
      </div>
      )}
    </aside>
  );
}
