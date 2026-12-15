import * as React from "react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { LogOut, Settings2 } from "lucide-react";
import { displayNameFor } from "@aivo/identity-display";
import { selectSchoolForScope } from "@aivo/admin-contracts";
import type { User } from "@/lib/contracts/types";
import { SignOutForm } from "@/components/auth/SignOutForm";
import { roleLabelKey, roleSettings } from "@/lib/auth/roles";
import { Popover } from "@/components/primitives/Popover";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { getSession } from "@/lib/auth/session";
import { AdminJumpPalette } from "@/components/shell/AdminJumpPalette";
import { AdminNotificationsBell } from "@/components/admin/AdminNotificationsBell";
import { AdminScopeSwitcher } from "@/components/admin/AdminScopeSwitcher";
import { AivoLogo } from "@/components/brand/AivoLogo";
import { AdminAccountAvatar } from "./AdminAccountAvatar";
import { AdminNavDrawer } from "./AdminNavDrawer";

/**
 * The customer-admin top bar (R4 mockup): menu button (<834), the Aivo logo,
 * the area chip, then the real workspace tools — scope switcher (renders only
 * with ≥2 memberships), jump palette, notifications bell — language, the
 * signed-in user's own name/avatar and sign out. Same data sources as the
 * shared Topbar; only the chrome is the admin console's.
 */
export async function AdminConsoleTopbar({ user, areaLabel }: { user: User; areaLabel: string }) {
  const t = await getTranslations();
  const roleLabel = t(roleLabelKey(user.role));
  const displayName =
    displayNameFor({
      name: user.name.trim() === "?" ? null : user.name,
      email: user.email,
      userId: user.id,
    }) ?? t("auth.shell.displayNameFallback");

  let paletteSchoolId: string | null = null;
  const session = await getSession();
  if (session?.tenantId) {
    const selection = selectSchoolForScope({
      primarySchoolId: session.schoolId ?? null,
      availableSchoolIds: session.availableSchoolIds ?? null,
      tenantId: session.tenantId,
      allowLegacyTenantAlias: true,
    });
    if (selection.ok) paletteSchoolId = selection.schoolId;
  }

  return (
    <header
      data-e2e="admin-topbar"
      className="sticky top-0 z-30 flex h-14 items-center gap-1 border-b border-default bg-canvas px-3 md:gap-3 md:px-4"
    >
      <AdminNavDrawer role={user.role} />
      <Link
        href="/admin"
        aria-label={t("admin.consoleShell.homeLink")}
        className="hidden shrink-0 rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action md:inline-flex"
      >
        <AivoLogo className="h-7 w-auto" />
      </Link>
      {/* The area label gives way before the controls do: it truncates (its
          full text stays in `title`), while a control pushed past the edge of a
          320px screen cannot be reached. Without the weight, the tools on the
          right take most of any shortfall, and the account button (48px since
          the adult target size applied to it) left the viewport for the role
          with the longest label. */}
      <span
        title={areaLabel}
        className="min-w-0 max-w-[8rem] shrink-[1000] truncate rounded-sm border border-default px-2 py-0.5 text-xs font-bold text-ink-2 md:max-w-[14rem]"
      >
        {areaLabel}
      </span>
      <div className="ms-auto flex min-w-0 items-center gap-1 md:gap-2.5">
        <AdminScopeSwitcher />
        <AdminJumpPalette role={user.role} schoolId={paletteSchoolId} />
        <AdminNotificationsBell />
        <LanguageSwitcher variant="light" compact="belowLg" />
        <div className="hidden text-end lg:block">
          <div className="text-sm font-bold leading-tight text-ink">{displayName}</div>
        </div>
        <Popover
          buttonAriaLabel={t("auth.shell.signedInAs", { name: displayName })}
          buttonClassName="grid size-10 shrink-0 place-items-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
          button={<AdminAccountAvatar user={user} />}
          className="w-64"
        >
          <div className="mb-2 border-b border-subtle px-2 pb-2">
            <p className="truncate text-sm font-bold text-ink">{displayName}</p>
            <p className="truncate text-xs text-muted">{user.email}</p>
            <p className="mt-1 text-xs font-bold text-muted">{roleLabel}</p>
          </div>
          <Link
            href={roleSettings(user.role)}
            role="menuitem"
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm font-bold text-ink hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <Settings2 className="size-4" aria-hidden />
            {t("common.actions.manage")}
          </Link>
          <SignOutForm>
            <button
              type="submit"
              role="menuitem"
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm font-bold text-ink hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <LogOut className="size-4" aria-hidden />
              {t("auth.shell.signOut")}
            </button>
          </SignOutForm>
        </Popover>
      </div>
    </header>
  );
}
