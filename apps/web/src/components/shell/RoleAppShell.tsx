import * as React from "react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { LogOut } from "lucide-react";
import type { User } from "@/lib/contracts/types";
import { signOutAction } from "@/lib/auth/actions";
import { roleLabelKey, roleSettings } from "@/lib/auth/roles";
import { Avatar } from "@/components/primitives/Avatar";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { Sidebar } from "./Sidebar";
import { navItemsForRole, type NavGroup } from "./nav-config";

export interface RoleAppShellProps {
  navGroup: NavGroup;
  user: User;
  areaLabel: string;
  children: React.ReactNode;
}

/** Sidebar + topbar shell for parent / caregiver / teacher / therapist / admin. */
export async function RoleAppShell({ navGroup, user, areaLabel, children }: RoleAppShellProps) {
  const t = await getTranslations();
  const roleLabel = t(roleLabelKey(user.role));

  return (
    <div className="min-h-screen bg-canvas lg:flex">
      <Sidebar navGroup={navGroup} items={navItemsForRole(navGroup, user.role)} />
      <div className="flex min-h-screen flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-default bg-card/85 px-5 backdrop-blur sm:px-6">
          <span className="font-heading text-lg font-bold text-ink">{areaLabel}</span>
          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            <LanguageSwitcher variant="light" />
            <div className="hidden text-right sm:block">
              <div className="text-sm font-extrabold leading-tight text-ink">{user.name}</div>
              <div className="text-xs text-muted">{roleLabel}</div>
            </div>
            <Link
              href={roleSettings(user.role)}
              aria-label={t("auth.shell.signedInAs", { name: user.name })}
              className="rounded-full transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              <Avatar src={user.avatarUrl} initials={user.initials} alt={user.name} size="sm" />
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
        <main className="flex-1 px-5 py-7 sm:px-6 sm:py-8">{children}</main>
      </div>
    </div>
  );
}
