"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";
import { NAV_ICONS, type SerializableNavGroup } from "@/components/nav/platform-admin-nav";
import { ROLES, type PlatformRole } from "@/lib/rbac/roles";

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
 * Responsive modes (doc 11; D4 fix):
 *   ≥1280 (`plane-wide`)  this full 264px sidebar
 *   1024–1279             `PlatformRail` — 76px icon rail with tooltips
 *   <1024 / 200% zoom     `PlatformNavDrawer` behind the topbar menu button
 * The internal banner and environment chip live in PlatformShell/Topbar and
 * never collapse at any width.
 */

/** Active when exact, or when inside a nested route (prefix match, spec §7). */
export function isNavItemActive(pathname: string, href: string): boolean {
  return pathname === href || (href !== "/platform" && pathname.startsWith(href + "/"));
}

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
  drawer = false,
}: {
  groups: SerializableNavGroup[];
  role: PlatformRole;
  operator: { name: string; email: string; initials: string };
  /** Render for the <1024 drawer: always visible inside its container. */
  drawer?: boolean;
}) {
  const pathname = usePathname();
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
      if (!prev.has(activeGroup.label)) return prev;
      const next = new Set(prev);
      next.delete(activeGroup.label);
      return next;
    });
  }, [pathname, groups]);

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
        "h-full w-[264px] shrink-0 flex-col border-r border-plane-200 bg-white",
        drawer ? "flex" : "hidden plane-wide:flex",
      )}
    >
      <div className="border-b border-plane-100 px-[18px] py-4">
        <div className="flex items-center gap-3">
          <Image src="/brand/aivo-icon.png" alt="AIVO" width={40} height={40} className="h-10 w-10 object-contain" />
          <div>
            <div className="font-heading text-base font-semibold leading-none text-ink">AIVO Platform</div>
            <div className="mt-0.5 text-[10.5px] font-bold uppercase tracking-[0.13em] text-slate-400">
              Internal control plane
            </div>
          </div>
        </div>
      </div>

      <nav className="min-h-0 flex-1 overflow-y-auto px-[11px] py-3">
        {groups.map((group) => {
          const isCollapsed = collapsed.has(group.label);
          const hasActiveChild = group.items.some((it) => isNavItemActive(pathname, it.href));
          return (
            <div key={group.label} className="mb-2.5">
              <button
                type="button"
                onClick={() => toggle(group.label)}
                aria-expanded={!isCollapsed}
                className={cn(
                  "relative flex w-full items-center gap-1.5 rounded-lg px-[10px] py-[7px] text-left text-[10px] font-extrabold uppercase tracking-[0.14em] text-slate-400 transition hover:bg-plane-50 hover:text-slate-500",
                  "focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-aivo-primary",
                )}
              >
                {/* Collapsed group holding the ACTIVE route: purple edge tick so
                    the current location never disappears entirely. */}
                {isCollapsed && hasActiveChild ? (
                  <span aria-hidden className="absolute -left-px top-1 bottom-1 w-[4px] rounded-full bg-aivo-primary" />
                ) : null}
                <ChevronDown
                  aria-hidden
                  className={cn(
                    "h-3 w-3 shrink-0 transition-transform duration-200 motion-reduce:transition-none",
                    isCollapsed ? "-rotate-90" : "",
                  )}
                />
                <span className="flex-1">{group.label}</span>
              </button>
              {!isCollapsed ? (
                <div className="mt-0.5 flex flex-col gap-0.5">
                  {group.items.map((item) => {
                    const active = isNavItemActive(pathname, item.href);
                    const Icon = NAV_ICONS[item.navKey];
                    return (
                      <Link
                        key={item.navKey}
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "flex items-center gap-2.5 rounded-xl px-[11px] py-2 text-[13.5px] font-semibold transition",
                          active
                            ? "bg-gradient-to-r from-aivo-primary to-aivo-primary-dark text-white shadow-purple"
                            : "text-slate-600 hover:bg-aivo-primary/5 hover:text-aivo-primary-dark",
                        )}
                      >
                        {Icon ? <Icon className={cn("h-[18px] w-[18px] shrink-0", active ? "text-white" : "text-slate-400")} /> : null}
                        <span className="flex-1 whitespace-nowrap">{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              ) : null}
            </div>
          );
        })}
      </nav>

      <div className="mt-auto shrink-0 border-t border-plane-100 p-[13px]">
        <div className="flex items-center gap-[11px] rounded-2xl border border-plane-100 bg-plane-50 px-2.5 py-[9px]">
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[13px] font-extrabold text-white"
            style={{ background: `linear-gradient(150deg, ${meta.color}cc, ${meta.color})` }}
          >
            {operator.initials}
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[13px] font-bold text-ink">{operator.name}</div>
            <div className="truncate text-[11px] text-slate-400">{meta.team} workspace</div>
            <span
              className="mt-1 inline-flex items-center rounded-full px-[7px] py-px text-[9.5px] font-extrabold tracking-[0.05em]"
              style={{ background: `${meta.color}14`, border: `1px solid ${meta.color}33`, color: meta.color }}
            >
              {meta.short}
            </span>
          </div>
        </div>
        <form action="/api/auth/logout" method="post">
          <button
            type="submit"
            className="mt-[9px] flex w-full items-center justify-center gap-[7px] rounded-xl border border-plane-200 bg-white py-2 text-[12.5px] font-bold text-slate-600 transition hover:border-red-300 hover:bg-red-50 hover:text-red-700"
          >
            Sign out
          </button>
        </form>
      </div>
    </aside>
  );
}

/**
 * 76px icon rail for 1024–1279px (doc 11). Grouped separators survive; each
 * item keeps an accessible name via `title` + sr-only text. The ⌘K palette is
 * the primary jump at this width — the topbar advertises it.
 */
export function PlatformRail({ groups }: { groups: SerializableNavGroup[] }) {
  const pathname = usePathname();
  return (
    <aside className="hidden h-full w-[76px] shrink-0 flex-col overflow-y-auto border-r border-plane-200 bg-white plane-rail:flex plane-wide:hidden">
      <div className="flex justify-center border-b border-plane-100 py-3">
        <Image src="/brand/aivo-icon.png" alt="AIVO" width={32} height={32} className="h-8 w-8 object-contain" />
      </div>
      <nav className="flex-1 px-2 py-2">
        {groups.map((group) => (
          <div key={group.label} className="mb-2 border-b border-plane-100 pb-2 last:border-b-0">
            {group.items.map((item) => {
              const active = isNavItemActive(pathname, item.href);
              const Icon = NAV_ICONS[item.navKey];
              return (
                <Link
                  key={item.navKey}
                  href={item.href}
                  title={item.label}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "mb-0.5 flex items-center justify-center rounded-xl py-2.5",
                    active
                      ? "bg-gradient-to-r from-aivo-primary to-aivo-primary-dark text-white shadow-purple"
                      : "text-slate-500 hover:bg-aivo-primary/5 hover:text-aivo-primary-dark",
                  )}
                >
                  {Icon ? <Icon className="h-[19px] w-[19px]" aria-hidden /> : null}
                  <span className="sr-only">{item.label}</span>
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
    </aside>
  );
}
