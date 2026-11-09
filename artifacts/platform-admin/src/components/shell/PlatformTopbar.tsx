"use client";

import { apiUrl } from "@/lib/api-base";
import Link from "next/link";
import Image from "next/image";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Search, ShieldCheck, Settings2 } from "lucide-react";
import { CommandPalette } from "./CommandPalette";
import { NotificationsMenu, type PlatformNotificationFeed } from "./NotificationsMenu";
import { OPERATOR_MENU_ITEM, type SerializableNavGroup } from "@/components/nav/platform-admin-nav";
import { ROLES, type PlatformRole } from "@/lib/rbac/roles";

import type { PlatformEnv } from "@/lib/serve-mode/platform-env";

export type { PlatformEnv };

/** Chip tone per environment id. Production is filled so it can't be mistaken. */
const ENV_CHIP: Record<PlatformEnv, { chip: string; dot: string }> = {
  production: { chip: "border-[var(--danger-strong)] bg-[var(--danger-strong)] text-white", dot: "bg-white" },
  staging: { chip: "border-amber-300 bg-amber-50 text-amber-900", dot: "bg-amber-600" },
  sandbox: { chip: "border-sky-300 bg-sky-50 text-sky-900", dot: "bg-sky-600" },
  development: { chip: "border-slate-300 bg-ws-surface text-slate-700", dot: "bg-slate-600" },
  fixtures: { chip: "border-dashed border-slate-400 bg-slate-100 text-slate-800", dot: "bg-slate-800" },
};

/**
 * Workspace topbar: the Aivo logo image, ONE palette trigger labeled for what it does
 * ("Jump to console or action" — it does not search records), notifications,
 * environment chip, region, live step-up status, the language picker, and the
 * operator menu (profile, account Settings, sign-out — account scope lives
 * here, not in the operational nav). Console navigation lives in the grouped
 * left rail; the location crumb in `ContextNav`, directly beneath. The palette is fed the SAME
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
  /** Drawer menu button, rendered only below the rail breakpoint (834px). */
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

  const envTone = ENV_CHIP[env] ?? ENV_CHIP.production;

  return (
    <>
      <div className="border-b border-ws-border bg-white">
        <div className="mx-auto flex h-ws-topbar w-full max-w-[1680px] items-center gap-2 px-3 sm:gap-3 sm:px-6 plane-wide:gap-5 plane-wide:px-8">
          {menuSlot}
          <Link
            href="/platform"
            className="hidden shrink-0 items-center gap-3 rounded-md min-[480px]:flex focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
          >
            <Image
              src="/assets/aivo-logo-purple-sm.png"
              alt={t("logoAlt")}
              width={640}
              height={258}
              priority
              className="h-8 w-auto"
            />
            <span className="hidden border-s border-ws-border ps-3 text-xs font-bold leading-tight text-slate-600 md:block">
              {t("sidebar.tagline")}
            </span>
          </Link>

          <div className="ms-auto flex min-w-0 items-center gap-1.5 sm:gap-2 [&>*]:shrink-0">
            {/* ONE palette trigger: a full field on very wide screens, a
                compact chip otherwise. Same control, same outcome. */}
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              aria-label={t("topbar.jump")}
              title={t("topbar.jumpTitle")}
              className="flex h-10 min-w-10 items-center justify-center gap-2 rounded-md border border-ws-border bg-white px-2.5 text-slate-600 sm:ps-3 sm:pe-2 transition hover:border-plane-300 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action 2xl:w-[232px]"
            >
              <Search className="h-4 w-4 shrink-0" aria-hidden />
              <span className="hidden flex-1 truncate text-start text-sm 2xl:block">{t("topbar.jump")}</span>
              <kbd className="hidden rounded-md bg-ws-surface px-1.5 font-sans sm:inline text-xs font-extrabold text-slate-500">⌘K</kbd>
            </button>

            <NotificationsMenu feed={notifications} />

            <div
              data-env={env}
              className={`flex h-7 min-w-0 !shrink items-center gap-[7px] rounded-md border px-2.5 text-xs font-semibold sm:px-3 ${envTone.chip}`}
              title={t("env.chipLabel", { env: envLabel })}
            >
              <span aria-hidden className={`inline-block h-2 w-2 shrink-0 rounded-md ${envTone.dot}`} />
              <span className="sr-only">{t("env.chipLabel", { env: envLabel })}</span>
              <span aria-hidden className="min-w-0 truncate whitespace-nowrap text-xs font-semibold">{envLabel}</span>
              {region ? (
                <span className="hidden border-s border-current/30 ps-[7px] text-xs font-semibold 2xl:inline">{region}</span>
              ) : null}
            </div>

            {typeof stepUpMinutes === "number" ? (
              <div
                className="hidden h-10 items-center gap-[7px] rounded-md border border-emerald-200 bg-emerald-50 px-3 sm:flex"
                title={t("topbar.stepUpValid")}
              >
                <ShieldCheck className="h-[15px] w-[15px] text-emerald-700" aria-hidden />
                <span className="whitespace-nowrap text-xs font-extrabold text-emerald-700">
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
        className="flex h-10 w-10 items-center justify-center rounded-md text-xs font-extrabold text-white transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
        style={{ background: "linear-gradient(150deg, var(--brand-600), var(--brand-700))" }}
      >
        {operator.initials}
      </button>
      {open ? (
        <div
          role="menu"
          aria-label={t("operator.menuAria")}
          className="absolute end-0 top-12 z-40 w-64 overflow-hidden rounded-xl border border-ws-border bg-white "
        >
          <div className="border-b border-plane-100 px-4 py-3">
            <div className="truncate text-sm font-bold text-ink">{operator.name}</div>
            <div className="truncate text-xs text-slate-500" dir="ltr">{operator.email}</div>
            <span
              className="mt-1.5 inline-flex items-center rounded-md px-2 py-px text-xs font-extrabold tracking-[0.05em]"
              style={{ background: `${meta.color}14`, border: `1px solid ${meta.color}33`, color: meta.color }}
            >
              {meta.short}
            </span>
          </div>
          <Link
            role="menuitem"
            href={OPERATOR_MENU_ITEM.href}
            onClick={() => setOpen(false)}
            className="flex items-center gap-2.5 px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-plane-50 hover:text-ink"
          >
            <Settings2 className="h-4 w-4 text-slate-500" aria-hidden />
            {t("nav.items.settings")}
          </Link>
          <form action={apiUrl("/api/auth/logout")} method="post">
            <button
              role="menuitem"
              type="submit"
              className="flex w-full items-center gap-2.5 border-t border-plane-100 px-4 py-2.5 text-start text-sm font-semibold text-slate-600 transition hover:bg-red-50 hover:text-red-700"
            >
              {t("operator.signOut")}
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
