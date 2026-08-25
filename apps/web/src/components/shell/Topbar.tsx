import * as React from "react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { LogOut } from "lucide-react";
import { initialsFrom } from "@aivo/identity-display";
import type { User } from "@/lib/contracts/types";
import { signOutAction } from "@/lib/auth/actions";
import { roleLabelKey, roleSettings } from "@/lib/auth/roles";
import { Avatar } from "@/components/primitives/Avatar";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { isCustomerAdminRole } from "@/lib/admin/access";
import { AdminJumpPalette } from "./AdminJumpPalette";
import { AdminNotificationsBell } from "@/components/admin/AdminNotificationsBell";
import { AdminScopeSwitcher } from "@/components/admin/AdminScopeSwitcher";

/**
 * The shared top bar: area label, role chip, language, and the authenticated
 * user's own avatar and name (initials generated from that name — never a
 * canned persona). Customer-admin roles additionally get (Round 2, all
 * backed by real endpoints):
 *  - the workspace scope switcher (identity-svc memberships; renders only
 *    when the account truly has ≥2 workspaces),
 *  - the "Jump to…" palette (SPEC §14) — role-filtered navigation plus
 *    role-scoped learner/staff search over the real directory endpoints,
 *  - the notifications bell (durable notification_tasks task-center via
 *    comms-svc; server unread counts, audited read receipts).
 */
export async function Topbar({ user, areaLabel }: { user: User; areaLabel: string }) {
  const t = await getTranslations();
  const roleLabel = t(roleLabelKey(user.role));

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-default bg-card/85 px-4 backdrop-blur sm:px-6">
      <span className="truncate font-heading text-lg font-bold text-ink">{areaLabel}</span>
      <span className="hidden rounded-pill bg-primary/10 px-2.5 py-1 text-[11px] font-extrabold text-primary sm:inline">
        {roleLabel}
      </span>
      <div className="ms-auto flex items-center gap-2 sm:gap-3">
        {isCustomerAdminRole(user.role) ? (
          <>
            <AdminScopeSwitcher />
            <AdminJumpPalette role={user.role} />
            <AdminNotificationsBell />
          </>
        ) : null}
        <LanguageSwitcher variant="light" />
        <div className="hidden text-end sm:block">
          <div className="text-sm font-extrabold leading-tight text-ink">{user.name}</div>
          <div className="text-xs font-semibold text-muted-strong">{roleLabel}</div>
        </div>
        <Link
          href={roleSettings(user.role)}
          aria-label={t("auth.shell.signedInAs", { name: user.name })}
          className="rounded-full transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          <Avatar src={user.avatarUrl} initials={initialsFrom(user.name) || user.initials} alt={user.name} size="sm" />
        </Link>
        <form action={signOutAction}>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-pill border border-default bg-card px-3 py-2 text-xs font-extrabold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            <LogOut className="size-4" aria-hidden />
            <span className="hidden sm:inline">{t("auth.shell.signOut")}</span>
          </button>
        </form>
      </div>
    </header>
  );
}

/** Keyboard users land here first: one Tab, one Enter, straight to content. */
export async function SkipLink() {
  const t = await getTranslations();
  return (
    <a
      href="#main"
      className="sr-only focus:not-sr-only focus:absolute focus:start-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-card focus:px-4 focus:py-2 focus:text-sm focus:font-extrabold focus:text-primary focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-primary"
    >
      {t("nav.skipToContent")}
    </a>
  );
}
