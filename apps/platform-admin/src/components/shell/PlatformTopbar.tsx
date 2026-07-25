"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Search, Command, ShieldCheck } from "lucide-react";
import { CommandPalette } from "./CommandPalette";
import { NotificationsMenu, type PlatformNotification } from "./NotificationsMenu";
import type { SerializableNavGroup } from "@/components/nav/platform-admin-nav";

/**
 * Topbar — breadcrumb, global search launcher (⌘K), notifications, environment
 * chip, and the live step-up status. The palette is fed the SAME role-filtered
 * nav + actions the server computed (no client-side full-nav import).
 */
export function PlatformTopbar({
  title,
  env = "Production",
  region,
  stepUpMinutes,
  notifications,
  navGroups,
  actions,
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
  /** Drawer menu button, rendered only below the rail breakpoint (doc 11). */
  menuSlot?: ReactNode;
}) {
  const [paletteOpen, setPaletteOpen] = useState(false);
  const pathname = usePathname();

  // Derive the breadcrumb from the active console (exact match, then prefix).
  const flat = navGroups.flatMap((g) => g.items);
  const active =
    flat.find((it) => it.href === pathname) ??
    flat.filter((it) => it.href !== "/platform").find((it) => pathname.startsWith(it.href + "/"));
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
          <button
            onClick={() => setPaletteOpen(true)}
            className="relative hidden h-9 w-[248px] items-center gap-2 rounded-xl border border-plane-200 bg-white pl-[11px] pr-2 text-slate-400 transition hover:border-plane-300 lg:flex"
            aria-label="Search consoles and actions"
          >
            <Search className="h-[15px] w-[15px]" />
            <span className="text-[13px]">Search… ⌘K for actions</span>
          </button>

          <button
            onClick={() => setPaletteOpen(true)}
            title="Command palette (⌘K)"
            className="flex h-9 items-center gap-2 rounded-xl border border-plane-200 bg-white pl-3 pr-[9px] text-slate-400 transition hover:border-plane-300 hover:text-slate-600"
          >
            <Command className="h-[15px] w-[15px]" />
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
        </div>
      </div>

      {paletteOpen ? <CommandPalette groups={navGroups} actions={actions} onClose={() => setPaletteOpen(false)} /> : null}
    </>
  );
}
