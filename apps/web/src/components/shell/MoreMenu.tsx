"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Accessibility, LifeBuoy, LogOut, UserRound, X } from "lucide-react";
import { moreMenu, type NavRole } from "@aivo/nav-registry";
import { initialsFrom } from "@aivo/identity-display";
import { SignOutForm } from "@/components/auth/SignOutForm";
import { roleLabelKey, roleSettings } from "@/lib/auth/roles";
import { Avatar } from "@/components/primitives/Avatar";
import type { Role } from "@/lib/contracts/types";
import { NavEntry, NavSectionHeading, visibleDestinations, type NavContext } from "./navPrimitives";
import { DialogTrap } from "@aivo/overlay-kit";

export interface ShellUser {
  name: string;
  email: string;
  role: Role;
  avatarUrl?: string;
}

/**
 * The full destination list, opened from the More control.
 *
 * The header shows the AUTHENTICATED user — real name, real avatar, generated
 * initials, active-role chip. The menu icon ONLY opens this menu; it never
 * doubles as a "back to home" button.
 */
export function MoreMenu({
  role,
  user,
  ctx,
  open,
  onClose,
}: {
  role: NavRole;
  user: ShellUser;
  ctx: NavContext;
  open: boolean;
  onClose: () => void;
}) {
  const t = useTranslations();
  const displayName = user.name || t("auth.shell.displayNameFallback");
  const accountInitials = initialsFrom(displayName);
  const panelRef = React.useRef<HTMLDivElement>(null);
  const closeRef = React.useRef<HTMLButtonElement>(null);

  React.useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const menu = moreMenu(role);
  const top = visibleDestinations(menu.top, ctx);
  const utility = visibleDestinations(menu.utility, ctx);

  return (
    <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label={t("nav.more")}>
      <DialogTrap onClose={onClose} />
      <button
        type="button"
        aria-label={t("common.actions.close")}
        onClick={onClose}
        className="absolute inset-0 bg-slate-900/40"
      />
      <div
        ref={panelRef}
        className="safe-bottom absolute inset-x-0 bottom-0 max-h-[85vh] overflow-y-auto rounded-t-3xl border-t border-default bg-card p-4 shadow-modal"
      >
        <div className="mx-auto mb-3 h-1.5 w-11 rounded-full bg-surface-hover" aria-hidden />

        <div className="flex items-center gap-3 px-1 pb-3">
          {accountInitials || user.avatarUrl ? (
            <Avatar src={user.avatarUrl} initials={accountInitials} alt={displayName} size="md" />
          ) : (
            <span className="grid size-12 shrink-0 place-items-center rounded-full bg-surface text-muted-strong">
              <UserRound className="size-6" aria-hidden />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <div className="truncate text-base font-extrabold text-ink">{displayName}</div>
            <div className="truncate text-xs text-muted">{user.email}</div>
          </div>
          <span className="rounded-pill bg-primary/10 px-2.5 py-1 text-xs font-extrabold text-primary">
            {t(roleLabelKey(user.role))}
          </span>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label={t("common.actions.close")}
            className="grid size-9 place-items-center rounded-full text-muted hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <X className="size-[18px]" aria-hidden />
          </button>
        </div>

        <nav aria-label={t("nav.more")}>
          {top.length > 0 ? (
            <>
              <NavSectionHeading section="workspace" />
              <ul className="flex flex-col gap-0.5">
                {top.map((destination) => (
                  <li key={destination.id}>
                    <NavEntry destination={destination} ctx={ctx} variant="menu" onNavigate={onClose} />
                  </li>
                ))}
              </ul>
            </>
          ) : null}

          {utility.length > 0 ? (
            <>
              <NavSectionHeading section="utility" />
              <ul className="flex flex-col gap-0.5">
                {utility.map((destination) => (
                  <li key={destination.id}>
                    <NavEntry destination={destination} ctx={ctx} variant="menu" onNavigate={onClose} />
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </nav>

        <div className="mt-3 border-t border-subtle pt-2">
          <a
            href="https://help.aivolearning.com"
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-[--nav-tap-min] items-center gap-3 rounded-xl px-3 text-sm font-bold text-muted-strong hover:bg-surface"
          >
            <LifeBuoy className="size-[18px]" aria-hidden />
            {t("nav.support")}
          </a>
          <Link
            href={`${roleSettings(user.role)}?tab=accessibility`}
            onClick={onClose}
            className="flex min-h-[--nav-tap-min] items-center gap-3 rounded-xl px-3 text-sm font-bold text-muted-strong hover:bg-surface"
          >
            <Accessibility className="size-[18px]" aria-hidden />
            {t("nav.accessibilitySettings")}
          </Link>
          <SignOutForm>
            <button
              type="submit"
              className="flex min-h-[--nav-tap-min] w-full items-center gap-3 rounded-xl px-3 text-start text-sm font-bold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <LogOut className="size-[18px]" aria-hidden />
              {t("nav.signOut")}
            </button>
          </SignOutForm>
        </div>
      </div>
    </div>
  );
}
