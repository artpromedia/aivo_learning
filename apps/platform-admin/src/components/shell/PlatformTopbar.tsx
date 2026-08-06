"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Search, ShieldCheck, Settings2 } from "lucide-react";
import { CommandPalette } from "./CommandPalette";
import { NotificationsMenu, type PlatformNotification } from "./NotificationsMenu";
import { OPERATOR_MENU_ITEM, type SerializableNavGroup } from "@/components/nav/platform-admin-nav";
import { isNavItemActive } from "./PlatformSidebar";
import { ROLES, type PlatformRole } from "@/lib/rbac/roles";

/**
 * Topbar v2 (command-center spec §7.9): breadcrumb, ONE palette trigger
 * labeled for what it does ("Jump to console or action" — it does not search
 * records, so it does not say search), notifications, environment chip,
 * region, live step-up status, and the operator menu (profile, account
 * Settings, sign-out — account scope lives here, not in the operational nav).
 * The palette is fed the SAME role-filtered nav + actions the server computed.
 */
export function PlatformTopbar({
  title,
  env = "Production",
  region,
  stepUpMinutes,
  notifications,
  navGroups,
  actions,
  operator,
  role,
  menuSlot,
}: {
  title: string;
  env?: "Production" | "Staging" | "Sandbox";
  /** Deployment region label; hidden when the deployment doesn't set one. */
  region?: string;
  stepUpMinutes?: number;
  notifications: PlatformNotification[];
  navGroups: SerializableNavGroup[];
  actions: { label: string; href: string }[];
  operator: { name: string; email: string; initials: string };
  role: PlatformRole;
  /** Drawer menu button, rendered only below the rail breakpoint (doc 11). */
  menuSlot?: ReactNode;
}) {
  const [paletteOpen, setPaletteOpen] = useState(false);
  const pathname = usePathname();

  // Derive the breadcrumb from the active console (exact match, then prefix).
  const flat = navGroups.flatMap((g) => g.items);
  const active =
    flat.find((it) => it.href === pathname) ??
    flat.filter((it) => it.href !== "/platform").find((it) => isNavItemActive(pathname, it.href)) ??
    (isNavItemActive(pathname, OPERATOR_MENU_ITEM.href) ? OPERATOR_MENU_ITEM : undefined);
  const crumb = active?.label ?? title;

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen(true);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const envDot = env === "Production" ? "bg-emerald-500" : env === "Staging" ? "bg-amber-500" : "bg-sky-500";

  return (
    <>
      <div className="sticky top-0 z-20 flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-plane-200 bg-plane-100/80 px-4 py-3 backdrop-blur sm:px-7">
        {menuSlot}
        <div className="flex items-center gap-2 text-[12.5px] font-semibold text-slate-400">
          <span>Control plane</span>
          <span>/</span>
          <span className="font-bold text-slate-600">{crumb}</span>
        </div>

        <div className="ml-auto flex items-center gap-2.5">
          {/* ONE palette trigger. ≥1280 it reads as a full field; below, a
              compact chip. Same control, same outcome, honest label. */}
          <button
            onClick={() => setPaletteOpen(true)}
            className="hidden h-9 w-[248px] items-center gap-2 rounded-xl border border-plane-200 bg-white pl-[11px] pr-2 text-slate-500 transition hover:border-plane-300 plane-wide:flex"
            aria-label="Jump to console or action"
          >
            <Search className="h-[15px] w-[15px]" aria-hidden />
            <span className="flex-1 text-left text-[13px]">Jump to console or action</span>
            <span className="rounded-md border border-plane-100 bg-plane-100 px-1.5 text-[11px] font-extrabold text-slate-400">⌘K</span>
          </button>
          <button
            onClick={() => setPaletteOpen(true)}
            aria-label="Jump to console or action"
            title="Jump to console or action (⌘K)"
            className="flex h-9 items-center gap-1.5 rounded-xl border border-plane-200 bg-white px-2.5 text-slate-500 transition hover:border-plane-300 hover:text-slate-600 plane-wide:hidden"
          >
            <Search className="h-[15px] w-[15px]" aria-hidden />
            <span className="rounded-md border border-plane-100 bg-plane-100 px-1.5 text-[11px] font-extrabold text-slate-400">⌘K</span>
          </button>

          <NotificationsMenu notifications={notifications} />

          <div className="flex h-9 items-center gap-[7px] rounded-xl border border-plane-200 bg-white px-3">
            <span className={`inline-block h-2 w-2 rounded-full ${envDot}`} />
            <span className="text-[12px] font-extrabold tracking-[0.02em] text-slate-700">{env}</span>
            {region ? (
              <span className="border-l border-plane-100 pl-[7px] text-[11px] font-semibold text-slate-400">{region}</span>
            ) : null}
          </div>

          {typeof stepUpMinutes === "number" ? (
            <div className="flex h-9 items-center gap-[7px] rounded-xl border border-emerald-200 bg-emerald-50 px-3" title="Step-up authentication is valid">
              <ShieldCheck className="h-[15px] w-[15px] text-emerald-700" />
              <span className="text-[12px] font-extrabold text-emerald-700">Step-up · {stepUpMinutes}m</span>
            </div>
          ) : null}

          <OperatorMenu operator={operator} role={role} />
        </div>
      </div>

      {paletteOpen ? <CommandPalette groups={navGroups} actions={actions} onClose={() => setPaletteOpen(false)} /> : null}
    </>
  );
}

/**
 * Operator menu (command-center spec §7.8): account-scoped destinations that
 * do not belong in the operational sidebar — profile identity, Settings &
 * integrations (/platform/settings), sign-out.
 */
function OperatorMenu({
  operator,
  role,
}: {
  operator: { name: string; email: string; initials: string };
  role: PlatformRole;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const meta = ROLES[role];

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={`Operator menu — ${operator.name}`}
        className="flex h-9 w-9 items-center justify-center rounded-full text-[12px] font-extrabold text-white transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aivo-primary"
        style={{ background: `linear-gradient(150deg, ${meta.color}cc, ${meta.color})` }}
      >
        {operator.initials}
      </button>
      {open ? (
        <div
          role="menu"
          aria-label="Operator"
          className="absolute right-0 top-11 z-30 w-64 overflow-hidden rounded-2xl border border-plane-200 bg-white shadow-lg"
        >
          <div className="border-b border-plane-100 px-4 py-3">
            <div className="truncate text-[13.5px] font-bold text-ink">{operator.name}</div>
            <div className="truncate text-[12px] text-slate-400">{operator.email}</div>
            <span
              className="mt-1.5 inline-flex items-center rounded-full px-2 py-px text-[10px] font-extrabold tracking-[0.05em]"
              style={{ background: `${meta.color}14`, border: `1px solid ${meta.color}33`, color: meta.color }}
            >
              {meta.short}
            </span>
          </div>
          <Link
            role="menuitem"
            href={OPERATOR_MENU_ITEM.href}
            onClick={() => setOpen(false)}
            className="flex items-center gap-2.5 px-4 py-2.5 text-[13px] font-semibold text-slate-600 transition hover:bg-plane-50 hover:text-ink"
          >
            <Settings2 className="h-4 w-4 text-slate-400" aria-hidden />
            {OPERATOR_MENU_ITEM.label}
          </Link>
          <form action="/api/auth/logout" method="post">
            <button
              role="menuitem"
              type="submit"
              className="flex w-full items-center gap-2.5 border-t border-plane-100 px-4 py-2.5 text-left text-[13px] font-semibold text-slate-600 transition hover:bg-red-50 hover:text-red-700"
            >
              Sign out
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
