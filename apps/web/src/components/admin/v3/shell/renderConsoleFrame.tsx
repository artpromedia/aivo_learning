import { Fragment, type ReactNode } from "react";
import { getLocale, getTranslations } from "next-intl/server";
import { LogOut, Settings2 } from "lucide-react";
import { displayNameFor } from "@aivo/identity-display";
import { SkipLink } from "@/components/shell/Topbar";
import { SignOutForm } from "@/components/auth/SignOutForm";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { roleSettings } from "@/lib/auth/roles";
import type { User } from "@/lib/contracts/types";
import { AdminAccountAvatar } from "../../shell/AdminAccountAvatar";
import { AdminSectionStateProvider } from "../../ui/AdminSectionState";
import { campusOptions } from "../../v2/shell/OrgShell";
import { orgSections, sectionLabel } from "../../v2/sections";
import labels from "../../v2/shell/labels.json";
import { ConsoleFrame } from "./ConsoleFrame";
import styles from "./console.module.css";

// Keep the session server-side. Supply the same filtered campus list as the
// existing workspace and only the account fields the controls actually draw.
export async function renderConsoleFrame({ user, orgName, fallback, children }: {
  user: User;
  orgName?: string;
  fallback: ReactNode;
  children: ReactNode;
}) {
  const [t, locale, campus] = await Promise.all([
    getTranslations(), getLocale(),
    orgName ? campusOptions(user) : { primary: null, campuses: [], allowed: [] },
  ]);
  const words = labels[locale.split("-")[0] as keyof typeof labels] ?? labels.en;
  const name = displayNameFor({
    name: user.name.trim() === "?" ? null : user.name,
    email: user.email,
    userId: user.id,
  }) ?? t("auth.shell.displayNameFallback");

  const frame = (
    <ConsoleFrame
      {...campus}
      fallback={fallback}
      role={user.role}
      words={{ ...words, home: sectionLabel(locale, "Home") }}
      orgName={orgName}
      personId={user.id}
      organizationId={user.tenantId ?? null}
      sections={orgName ? orgSections(user.role, locale) : []}
      name={name}
      skipLink={<SkipLink />}
      avatar={<AdminAccountAvatar user={user} />}
      account={
        <>
          <bdi>{name}</bdi>
          <bdi>{user.email}</bdi>
          <a className={styles.action} href={roleSettings(user.role)}>
            <Settings2 size={19} aria-hidden />{t("common.actions.manage")}
          </a>
          <SignOutForm>
            <button className={styles.action} type="submit">
              <LogOut size={19} aria-hidden />{t("auth.shell.signOut")}
            </button>
          </SignOutForm>
          <LanguageSwitcher panel="fitHost" />
        </>
      }
    >
      <AdminSectionStateProvider>{children}</AdminSectionStateProvider>
    </ConsoleFrame>
  );

  // Next renders the layout beside its assets. Keep that tree position on a
  // keyed fragment so retrying the lazy client boundary during hydration
  // cannot change useId values in the frame or its page. An unkeyed fragment
  // is transparent to React and would leave the frame itself in that slot.
  return <Fragment key="admin-console-frame">{frame}</Fragment>;
}
