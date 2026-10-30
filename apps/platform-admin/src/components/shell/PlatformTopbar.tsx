"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Search, ShieldCheck, Settings2 } from "lucide-react";
import { CommandPalette } from "./CommandPalette";
import { NotificationsMenu, type PlatformNotificationFeed } from "./NotificationsMenu";
import { WorkflowPills } from "./WorkflowNav";
import { OPERATOR_MENU_ITEM, type SerializableNavGroup } from "@/components/nav/platform-admin-nav";
import { ROLES, type PlatformRole } from "@/lib/rbac/roles";

/** Environment IDs — compared for badge tone; the DISPLAY string is `envLabel`. */
export type PlatformEnv = "production" | "staging" | "sandbox";

/**
 * Workspace topbar: AIVO identity, the role's workflow pills (≥1280; the
 * drawer carries them below), ONE palette trigger labeled for what it does
 * ("Jump to console or action" — it does not search records), notifications,
 * environment chip, region, live step-up status, the language picker, and the
 * operator menu (profile, account Settings, sign-out — account scope lives
 * here, not in the operational nav). The location crumb and the second nav
 * level live in `ContextNav`, directly beneath. The palette is fed the SAME
 * role-filtered nav + actions the server computed, labels already translated.
 */
export function PlatformTopbar({
  env = "production",
  envLabel,
  region,
  stepUpMinutes,
  notifications,
  navGroups,
  actions,
  operator,
  role,
  languageSlot,
  menuSlot,
}: {
  /** Environment ID (compared for the dot colour) — never rendered directly. */
  env?: PlatformEnv;
  /** Translated environment label (rendered). */
  envLabel: string;
  /** Deployment region label; hidden when the deployment doesn't set one. */
  region?: string;
  stepUpMinutes?: number;
  notifications: PlatformNotificationFeed;
  navGroups: SerializableNavGroup[];
  actions: { label: string; href: string }[];
  operator: { name: string; email: string; initials: string };
  role: PlatformRole;
  /** Language picker, rendered before the operator menu (server-composed slot). */
  languageSlot?: ReactNode;
  /** Drawer menu button, rendered only below the workflow-pill breakpoint. */
  menuSlot?: ReactNode;
}) {
  const t = useTranslations("shell");
  const [paletteOpen, setPaletteOpen] = useState(false);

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

  const envDot = env === "production" ? "bg-emerald-500" : env === "staging" ? "bg-amber-500" : "bg-sky-500";

  return (
    <>
      <div className="border-b border-ws-border bg-white">
        <div className="mx-auto flex h-ws-topbar w-full max-w-[1680px] items-center gap-2 px-3 sm:gap-3 sm:px-6 plane-wide:gap-5 plane-wide:px-8">
          {menuSlot}
          <Link
            href="/platform"
            className="hidden shrink-0 items-center gap-2.5 rounded-xl min-[480px]:flex focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aivo-primary"
          >
            <Image src="/brand/aivo-icon.png" alt="AIVO" width={36} height={36} className="h-9 w-9 object-contain" />
            <span className="hidden leading-none md:block">
              <span className="block font-heading text-[17px] font-semibold text-ink">{t("sidebar.brand")}</span>
              <span className="mt-1 block text-[10px] font-bold uppercase tracking-[0.13em] text-slate-500">
                {t("sidebar.tagline")}
              </span>
            </span>
          </Link>

          <WorkflowPills groups={navGroups} className="mx-auto hidden plane-wide:block" />

          <div className="ms-auto flex min-w-0 items-center gap-1.5 sm:gap-2 [&>*]:shrink-0">
            {/* ONE palette trigger: a full field on very wide screens, a
                compact chip otherwise. Same control, same outcome. */}
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              aria-label={t("topbar.jump")}
              title={t("topbar.jumpTitle")}
              className="flex h-10 min-w-10 items-center justify-center gap-2 rounded-full border border-ws-border bg-white px-2.5 text-slate-600 sm:ps-3 sm:pe-2 transition hover:border-plane-300 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aivo-primary 2xl:w-[232px]"
            >
              <Search className="h-4 w-4 shrink-0" aria-hidden />
              <span className="hidden flex-1 truncate text-start text-[13px] 2xl:block">{t("topbar.jump")}</span>
              <kbd className="hidden rounded-md bg-ws-surface px-1.5 font-sans sm:inline text-[11px] font-extrabold text-slate-500">⌘K</kbd>
            </button>

            <NotificationsMenu feed={notifications} />

            <div
              className="flex h-10 min-w-0 !shrink items-center gap-[7px] rounded-full border border-ws-border bg-white px-2.5 sm:px-3"
              title={envLabel}
            >
              <span aria-hidden className={`inline-block h-2 w-2 shrink-0 rounded-full ${envDot}`} />
              <span className="min-w-0 truncate whitespace-nowrap text-[12px] font-extrabold tracking-[0.02em] text-slate-700">{envLabel}</span>
              {region ? (
                <span className="hidden border-s border-ws-border ps-[7px] text-[11px] font-semibold text-slate-500 2xl:inline">{region}</span>
              ) : null}
            </div>

            {typeof stepUpMinutes === "number" ? (
              <div
                className="hidden h-10 items-center gap-[7px] rounded-full border border-emerald-200 bg-emerald-50 px-3 sm:flex"
                title={t("topbar.stepUpValid")}
              >
                <ShieldCheck className="h-[15px] w-[15px] text-emerald-700" aria-hidden />
                <span className="whitespace-nowrap text-[12px] font-extrabold text-emerald-700">
                  {t("topbar.stepUpChip", { minutes: stepUpMinutes })}
                </span>
              </div>
            ) : null}

            {languageSlot}

            <OperatorMenu operator={operator} role={role} />
          </div>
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
  const t = useTranslations("shell");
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
        aria-label={t("operator.menuLabel", { name: operator.name })}
        className="flex h-10 w-10 items-center justify-center rounded-full text-[12px] font-extrabold text-white transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aivo-primary"
        style={{ background: "linear-gradient(150deg, rgb(var(--brand-600-rgb) / 0.8), var(--brand-600))" }}
      >
        {operator.initials}
      </button>
      {open ? (
        <div
          role="menu"
          aria-label={t("operator.menuAria")}
          className="absolute end-0 top-12 z-40 w-64 overflow-hidden rounded-card border border-ws-border bg-white shadow-lg"
        >
          <div className="border-b border-plane-100 px-4 py-3">
            <div className="truncate text-[13.5px] font-bold text-ink">{operator.name}</div>
            <div className="truncate text-[12px] text-slate-400" dir="ltr">{operator.email}</div>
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
            {t("nav.items.settings")}
          </Link>
          <form action="/api/auth/logout" method="post">
            <button
              role="menuitem"
              type="submit"
              className="flex w-full items-center gap-2.5 border-t border-plane-100 px-4 py-2.5 text-start text-[13px] font-semibold text-slate-600 transition hover:bg-red-50 hover:text-red-700"
            >
              {t("operator.signOut")}
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
